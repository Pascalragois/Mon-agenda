/**
 * Contrôles et vérifications périodiques obligatoires : contrôle technique (voitures, utilitaires, camions),
 * chronotachygraphe, extincteurs, appareils de levage (VGP), installations électriques, alarme incendie,
 * portes automatiques, chaudière…
 *
 * Chaque catégorie CTL-* a une périodicité par défaut (droit français, à vérifier selon l'équipement).
 * Quand un contrôle est effectué, le suivant est planifié automatiquement à la date du contrôle + la périodicité.
 */
import type { Alerte, DocumentJoint, PassageControle } from './types';

export type RegleControle = {
  categorie: string;
  /** Libellé court pour le titre : « Contrôle technique », « VGP »… */
  court: string;
  periodiciteMois: number;
  regle: string;
  /** Reconnaissance dans un document (texte sans accents, en minuscules). */
  motif: RegExp;
};

/** Du plus précis au plus général : le premier motif reconnu l'emporte. */
export const CONTROLES: RegleControle[] = [
  {
    categorie: 'CTL-TAC',
    court: 'Chronotachygraphe',
    periodiciteMois: 24,
    regle: 'Contrôle périodique du chronotachygraphe tous les 2 ans.',
    motif: /chronotachygraphe|tachygraphe/,
  },
  {
    categorie: 'CTL-POL',
    court: 'Contrôle pollution',
    periodiciteMois: 12,
    regle: 'Utilitaire léger : contrôle complémentaire pollution 1 an après chaque contrôle technique.',
    motif: /controle (?:complementaire|anti-?pollution|pollution)|visite complementaire/,
  },
  {
    categorie: 'CTL-CTP',
    court: 'Contrôle technique',
    periodiciteMois: 12,
    regle: 'Poids lourds, camions, tracteurs routiers et remorques de plus de 3,5 t : contrôle technique tous les ans.',
    motif: /(?:controle technique|visite technique|dreal).{0,300}(?:poids lourds?|camion|tracteur routier|semi-remorque|remorque|porteur|autocar|ptac\s*(?:>|superieur)\s*3[,.]5)|(?:poids lourds?|camion|semi-remorque|tracteur routier).{0,300}(?:controle technique|visite technique)/,
  },
  {
    categorie: 'CTL-CTV',
    court: 'Contrôle technique',
    periodiciteMois: 24,
    regle: 'Voitures et utilitaires de moins de 3,5 t : contrôle technique tous les 2 ans (le premier 4 ans après la mise en circulation).',
    motif: /controle technique|proces-verbal de controle|centre de controle|autosur|dekra automotive|securitest|autovision|norisko|contre-visite/,
  },
  {
    categorie: 'CTL-LEV',
    court: 'VGP',
    periodiciteMois: 6,
    regle:
      'Appareils de levage mobiles (chariots élévateurs, nacelles, grues, palans, hayons) : vérification générale périodique tous les 6 mois ; 12 mois pour les appareils fixes manuels et certains accessoires (arrêté du 1er mars 2004).',
    motif: /\bvgp\b|verification generale periodique|appareils? de levage|levage|nacelle|chariot(?:s)? (?:elevateur|automoteur)|grue|palan|pont roulant|hayon elevateur|gerbeur|transpalette/,
  },
  {
    categorie: 'CTL-EXT',
    court: 'Vérification extincteurs',
    periodiciteMois: 12,
    regle: 'Extincteurs et robinets d’incendie armés : vérification annuelle par un organisme qualifié (Code du travail R4227-39, règle APSAD R4).',
    motif: /extincteur|\bria\b|robinets? d.incendie arme/,
  },
  {
    categorie: 'CTL-INC',
    court: 'Vérification sécurité incendie',
    periodiciteMois: 12,
    regle: 'Alarme incendie, désenfumage, système de sécurité incendie (SSI), éclairage de sécurité : vérification annuelle.',
    motif: /alarme incendie|desenfumage|\bssi\b|systeme de securite incendie|eclairage de securite|detection incendie|baes/,
  },
  {
    categorie: 'CTL-ELE',
    court: 'Vérification électrique',
    periodiciteMois: 12,
    regle: 'Installations électriques des lieux de travail : vérification périodique annuelle (arrêté du 26 décembre 2011).',
    motif: /installations? electriques?|verification electrique|rapport electrique|q18/,
  },
  {
    categorie: 'CTL-POR',
    court: 'Entretien porte automatique',
    periodiciteMois: 6,
    regle: 'Portes et portails automatiques des lieux de travail : entretien et vérification au moins tous les 6 mois.',
    motif: /porte (?:automatique|sectionnelle|de garage motorisee)|portail (?:automatique|motorise)|rideau metallique/,
  },
  {
    categorie: 'CTL-CHA',
    court: 'Entretien chaudière',
    periodiciteMois: 12,
    regle: 'Chaudière (gaz, fioul, bois) : entretien annuel obligatoire ; ramonage 1 à 2 fois par an selon le règlement local.',
    motif: /chaudiere|ramonage|pompe a chaleur|climatisation|attestation d.entretien/,
  },
  {
    categorie: 'CTL-AUT',
    court: 'Contrôle',
    periodiciteMois: 12,
    regle: 'Contrôle périodique : vérifiez la périodicité exacte dans le rapport.',
    motif: /rapport de verification|verification periodique|controle periodique|visite periodique|prochaine verification|prochain controle/,
  },
];

/** Organismes de contrôle et centres de contrôle technique reconnus. */
export const ORGANISMES: { nom: string; motif: RegExp }[] = [
  { nom: 'Apave', motif: /\bapave\b/i },
  { nom: 'Bureau Veritas', motif: /\bbureau veritas\b|\bveritas\b/i },
  { nom: 'Socotec', motif: /\bsocotec\b/i },
  { nom: 'Dekra', motif: /\bdekra\b/i },
  { nom: 'Qualiconsult', motif: /\bqualiconsult\b/i },
  { nom: 'SGS', motif: /\bsgs\b/i },
  { nom: 'Sicli', motif: /\bsicli\b/i },
  { nom: 'Desautel', motif: /\bdesautel\b/i },
  { nom: 'Eurofeu', motif: /\beurofeu\b/i },
  { nom: 'Chubb', motif: /\bchubb\b/i },
  { nom: 'Autosur', motif: /\bautosur\b/i },
  { nom: 'Sécuritest', motif: /\bs[ée]curitest\b/i },
  { nom: 'Autovision', motif: /\bautovision\b/i },
  { nom: 'Norisko', motif: /\bnorisko\b/i },
];

/** Contrôle d'un véhicule : l'équipement est une immatriculation (jamais transmise aux partenaires). */
export const controleVehicule = (categorie?: string | null) => /^CTL-(CTV|CTP|POL|TAC)$/.test(categorie ?? '');

export const estControle = (categorie?: string | null) => !!categorie?.startsWith('CTL-');

export function regleControle(categorie?: string | null): RegleControle | null {
  return CONTROLES.find((c) => c.categorie === categorie) ?? null;
}

/** Catégorie de contrôle reconnue dans un texte (sans accents, en minuscules), ou null. */
export function reconnaitreControle(t: string): RegleControle | null {
  return CONTROLES.find((c) => c.motif.test(t)) ?? null;
}

export function reconnaitreOrganisme(texte: string): string | null {
  return ORGANISMES.find((o) => o.motif.test(texte))?.nom ?? null;
}

export function libellePeriodicite(mois?: number | null) {
  if (!mois) return 'Pas de répétition';
  if (mois % 12 === 0) return mois === 12 ? 'Tous les ans' : `Tous les ${mois / 12} ans`;
  return `Tous les ${mois} mois`;
}

export const PERIODICITES_CONTROLE = [3, 6, 12, 24, 36, 48];

export function ajouterMois(d: Date, n: number) {
  const r = new Date(d);
  const jour = r.getDate();
  r.setMonth(r.getMonth() + n);
  if (r.getDate() !== jour) r.setDate(0); // 31 août + 6 mois -> 28/29 février
  return r;
}

/**
 * Contrôle effectué : la fiche passe en « terminée » avec la date du contrôle,
 * et la suivante est créée à cette date + la périodicité (même rappel, service, responsable…).
 */
export function controleEffectue(
  a: Alerte,
  fait: Date,
  nouvelId: string,
  par?: string,
  pv?: DocumentJoint,
): { fait: Alerte; suivant: Alerte | null } {
  const passage: PassageControle = {
    fait: fait.toISOString(),
    prevu: a.date,
    ...(par ? { par } : {}),
    ...(a.organisme ? { organisme: a.organisme } : {}),
    ...(pv ? { pv } : {}),
  };
  const historique = [...(a.historique ?? []), passage];
  const documents = pv ? [...(a.documents ?? []), pv] : a.documents;
  const termine: Alerte = { ...a, terminee: true, dernierControle: fait.toISOString(), notificationId: null, historique, documents };
  if (!a.periodiciteMois) return { fait: termine, suivant: null };
  const prochaine = ajouterMois(fait, a.periodiciteMois);
  const echeance = new Date(a.date);
  prochaine.setHours(echeance.getHours(), echeance.getMinutes(), 0, 0);
  const suivant: Alerte = {
    ...a,
    id: nouvelId,
    date: prochaine.toISOString(),
    terminee: false,
    dernierControle: fait.toISOString(),
    historique,
    documents: [],
    notificationId: null,
    auteur: undefined,
    majLe: undefined,
    aEnvoyer: undefined,
    notes: a.notes,
  };
  return { fait: termine, suivant };
}

/** Numéro composable pour un lien tel: (chiffres et + initial). */
export function numeroAppel(tel: string | undefined): string | null {
  const n = (tel ?? '').replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
  return n.replace(/\D/g, '').length >= 4 ? n : null;
}

/** E-mail de demande de devis pour un contrôle, à envoyer à plusieurs organismes pour comparer. */
export function demandeDevis(
  a: Pick<Alerte, 'titre' | 'categorie' | 'equipement' | 'date' | 'periodiciteMois'>,
  p: { prenom?: string; nom?: string; entreprise?: string; ville?: string; codePostal?: string; telephone?: string; telephonePro?: string },
  dateTexte: (iso: string) => string,
): { sujet: string; corps: string; lien: string } {
  const r = regleControle(a.categorie);
  const objet = r?.court ?? a.titre;
  const sujet = `Demande de devis : ${objet}${a.equipement ? ` – ${a.equipement}` : ''}`;
  const signataire = [p.prenom, p.nom].filter(Boolean).join(' ');
  const lieu = [p.codePostal, p.ville].filter(Boolean).join(' ');
  const tel = p.telephonePro || p.telephone;
  const lignes = [
    'Madame, Monsieur,',
    '',
    `Je souhaite recevoir un devis pour : ${a.titre}.`,
    a.equipement ? `Équipement / véhicule : ${a.equipement}` : null,
    `À réaliser avant le ${dateTexte(a.date)}.`,
    a.periodiciteMois ? `Périodicité : ${libellePeriodicite(a.periodiciteMois).toLowerCase()}.` : null,
    lieu ? `Lieu : ${lieu}` : null,
    '',
    "Merci de m'indiquer le prix, vos disponibilités et le délai de remise du rapport.",
    '',
    'Cordialement,',
    signataire || null,
    p.entreprise || null,
    tel || null,
  ].filter((l): l is string => l !== null);
  const corps = lignes.join('\n').trim();
  return { sujet, corps, lien: `mailto:?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}` };
}
