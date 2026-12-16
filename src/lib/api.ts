import { estPhrase } from './phrase';
import { consentementAJour } from './consentement';
import { lireTexte } from './lecteur';
import { dateLimiteResiliation } from './contrats';
import { dansEspace, domaine, toutesLesCategories, type Espace } from './nomenclature';
import { controleVehicule } from './controles';
import { t } from './i18n';
import type { Alerte, Contrat, Extraction, Profil } from './types';

/**
 * En développement, les routes /api sont servies par le serveur Expo (`npx expo start`).
 * En production, définir EXPO_PUBLIC_API_URL (ex. https://mon-agenda.expo.app) ou l'option `origin` du plugin expo-router.
 */
const BASE = process.env.EXPO_PUBLIC_API_URL ?? '';

async function appel<T>(chemin: string, init?: RequestInit): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(BASE + chemin, {
      ...init,
      headers: { 'content-type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new Error(t('Pas de connexion au serveur.'));
  }
  const corps = await reponse.json().catch(() => ({}));
  // Message du serveur (en français) : traduit s'il est connu
  if (!reponse.ok) throw new Error(corps.erreur ? t(corps.erreur) : t('Erreur {statut}', { statut: reponse.status }));
  return corps as T;
}

export type SourceAnalyse =
  | { type: 'image'; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'; base64: string }
  | { type: 'pdf'; base64: string }
  | { type: 'texte'; texte: string };

const aujourdhui = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export async function analyserDocument(source: SourceAnalyse, espace: Espace): Promise<Extraction> {
  // Phrase courte (« Dentiste mardi à 15h ») : lue sur l'appareil, instantané, hors connexion et à l'heure locale
  if (source.type === 'texte' && estPhrase(source.texte)) return lireTexte(source.texte, aujourdhui(), espace);
  try {
    return await analyserEnLigne(source, espace);
  } catch (e) {
    // Hors connexion : un texte collé est quand même lu, par les règles locales
    if (source.type === 'texte') return lireTexte(source.texte, aujourdhui(), espace);
    throw e;
  }
}

async function analyserEnLigne(source: SourceAnalyse, espace: Espace) {
  const { extraction } = await appel<{ extraction: Extraction }>('/api/analyser', {
    method: 'POST',
    body: JSON.stringify({
      source,
      aujourdhui: aujourdhui(),
      espace,
      categoriesPerso: toutesLesCategories()
        .filter((c) => c.perso && dansEspace(domaine(c.code), espace))
        .map((c) => ({ code: c.code, libelle: c.libelle, domaine: domaine(c.code).libelle })),
    }),
  });
  return extraction;
}

export type Offre = {
  id: string;
  categorie: string;
  partenaire: string;
  titre: string;
  prixMensuel: number | null;
  argument: string;
  lien: string | null;
  demo: boolean;
};

/** Les offres de démonstration du serveur sont en français : traduites ici si le texte est connu. */
const traduireOffre = (o: Offre): Offre => ({ ...o, partenaire: t(o.partenaire), titre: t(o.titre), argument: t(o.argument) });

export async function chargerOffres(categorie: string) {
  const { offres } = await appel<{ offres: Offre[] }>(`/api/offres?categorie=${encodeURIComponent(categorie)}`);
  return offres.map(traduireOffre);
}

export async function chargerOffresDomaine(domaine: string) {
  const { offres } = await appel<{ offres: Offre[] }>(`/api/offres?domaine=${encodeURIComponent(domaine)}`);
  return offres.map(traduireOffre);
}

/** Coordonnées transmises : professionnelles pour une fiche Pro si renseignées. */
function contactPour(espace: Espace | undefined, profil: Profil) {
  const pro = espace === 'pro';
  return {
    prenom: profil.prenom,
    nom: profil.nom,
    email: (pro && profil.emailPro) || profil.email,
    telephone: (pro && profil.telephonePro) || profil.telephone,
    codePostal: profil.codePostal,
    entreprise: pro ? profil.entreprise : '',
  };
}

export async function envoyerLead(contrat: Contrat, profil: Profil) {
  if (!consentementAJour(profil)) throw new Error(t('Consentement manquant ou à renouveler.'));
  await appel('/api/leads', {
    method: 'POST',
    body: JSON.stringify({
      type: 'contrat',
      contratId: contrat.id,
      appareilId: profil.appareilId,
      espace: contrat.espace ?? 'perso',
      contact: contactPour(contrat.espace, profil),
      contrat: {
        categorie: contrat.categorie ?? 'DIV-AUT',
        partenaire: contrat.partenaire,
        montant: contrat.montant,
        periodicite: contrat.periodicite,
        dateFin: contrat.dateFin,
        dateLimiteResiliation: dateLimiteResiliation(contrat)?.toISOString() ?? null,
      },
      consentement: profil.consentementOffres,
    }),
  });
}

/** Contrôle obligatoire : les organismes concurrents peuvent proposer un devis avant la prochaine date. */
export async function envoyerLeadControle(a: Alerte, profil: Profil) {
  if (!consentementAJour(profil)) throw new Error(t('Consentement manquant ou à renouveler.'));
  await appel('/api/leads', {
    method: 'POST',
    body: JSON.stringify({
      type: 'controle',
      contratId: a.id,
      appareilId: profil.appareilId,
      espace: a.espace ?? 'perso',
      contact: contactPour(a.espace, profil),
      controle: {
        categorie: a.categorie,
        organisme: a.organisme ?? '',
        // Véhicule : l'immatriculation n'est jamais transmise (le type de véhicule est dans la catégorie)
        equipement: controleVehicule(a.categorie) ? '' : (a.equipement ?? '').slice(0, 120),
        prochaineDate: a.date,
        periodiciteMois: a.periodiciteMois ?? null,
      },
      consentement: profil.consentementOffres,
    }),
  });
}

export async function retirerLeads(appareilId: string, contratId?: string) {
  const q = new URLSearchParams({ appareilId, ...(contratId ? { contratId } : {}) });
  await appel(`/api/leads?${q}`, { method: 'DELETE' });
}

export async function oublierParticipations(appareilId: string) {
  await appel(`/api/evenements/participation?${new URLSearchParams({ appareilId })}`, { method: 'DELETE' });
}

export async function partagerParticipation(p: {
  empreinte: string;
  appareilId: string;
  pseudo: string;
  partager: boolean;
}) {
  const { autres } = await appel<{ autres: { pseudo: string }[] }>('/api/evenements/participation', {
    method: 'POST',
    body: JSON.stringify(p),
  });
  return autres;
}
