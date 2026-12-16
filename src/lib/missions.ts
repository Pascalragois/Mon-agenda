import { Platform } from 'react-native';

import { estControle } from './controles';
import { formatDate } from './dates';
import { documentDepuisBase64, lireBase64 } from './documents';
import { t, tx } from './i18n';
import type { Alerte, DocumentJoint, EtatMission, EvenementMission, StatutMission } from './types';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? '';

async function appel<T>(corps: Record<string, unknown>, jeton?: string): Promise<T> {
  let r: Response;
  try {
    r = await fetch(BASE + '/api/missions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(jeton ? { authorization: `Bearer ${jeton}` } : {}) },
      body: JSON.stringify(corps),
    });
  } catch {
    throw new Error(t('Pas de connexion au serveur.'));
  }
  const res = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(res.erreur ? t(res.erreur) : t('Erreur {statut}', { statut: r.status })), { statut: r.status, code: res.code });
  return res as T;
}

export type NouvelleMission = {
  titre: string;
  details: string;
  lieu?: string;
  organisme?: string;
  equipement?: string;
  dateLimite: string;
  pour: string;
  de: string;
  societe?: string;
  etapes: string[];
};

export const creerMissionServeur = (n: NouvelleMission) =>
  appel<{ mission: EtatMission; jetonDemandeur: string; jetonTiers: string }>({ action: 'creer', ...n });

export const lireMissionServeur = async (jeton: string) => (await appel<{ mission: EtatMission }>({ action: 'lire' }, jeton)).mission;

export type ActionMission =
  | { action: 'etape'; etapeId: string; faite: boolean }
  | { action: 'commentaire'; texte: string }
  | { action: 'date'; date: string }
  | { action: 'terminer' }
  | { action: 'reouvrir' }
  | { action: 'relance' };

export const agirMissionServeur = async (jeton: string, a: ActionMission) => (await appel<{ mission: EtatMission }>(a, jeton)).mission;

export async function joindrePvServeur(jeton: string, doc: DocumentJoint) {
  if (!doc.uri || doc.type === 'texte') throw new Error(t('Choisissez une photo ou un PDF.'));
  const base64 = await lireBase64(doc.uri);
  if (base64.length > 8_000_000) throw new Error(t('Fichier trop lourd (6 Mo au maximum).'));
  return (await appel<{ mission: EtatMission }>({ action: 'pv', nom: doc.nom, type: doc.type, base64 }, jeton)).mission;
}

/** Télécharge le PV joint et le garde sur cet appareil. */
export async function telechargerPv(jeton: string): Promise<DocumentJoint> {
  const pv = await appel<{ nom: string; type: 'image' | 'pdf'; base64: string }>({ action: 'lirePv' }, jeton);
  return documentDepuisBase64(pv.base64, pv.nom, pv.type);
}

export const retirerMissionServeur = (jeton: string, effacer = false) => appel<{ ok: true }>({ action: 'retirer', effacer }, jeton);

/** Adresse publique de l'appli (le lien doit s'ouvrir sur le téléphone du tiers). */
export function adresseAppli() {
  if (Platform.OS === 'web' && typeof location !== 'undefined') return location.origin;
  return BASE;
}

/** Lien à envoyer : le jeton est après « # », il n'est donc jamais transmis au serveur dans l'adresse. */
export const lienMission = (jetonTiers: string) => `${adresseAppli()}/mission#${jetonTiers}`;

/** Étapes proposées par défaut : contrôle obligatoire ou action simple. */
export function etapesParDefaut(a: Pick<Alerte, 'categorie' | 'organisme'>) {
  if (estControle(a.categorie)) {
    return [
      a.organisme ? t('Prendre rendez-vous avec {organisme}', { organisme: a.organisme }) : t("Prendre rendez-vous avec l'organisme"),
      t('Être présent le jour du contrôle'),
      t('Joindre le PV (rapport) du contrôle'),
    ];
  }
  return [t('Faire le nécessaire'), t('Confirmer quand c’est fait')];
}

export function messageMission(o: { pour: string; de: string; titre: string; dateLimite: string; lien: string; relance?: boolean }) {
  const debut = o.relance
    ? t('Bonjour {pour}, petit rappel : « {titre} » est à faire avant le {date}.', { pour: o.pour, titre: o.titre, date: formatDate(o.dateLimite) })
    : t('Bonjour {pour}, {de} vous confie : « {titre} », à faire avant le {date}.', { pour: o.pour, de: o.de, titre: o.titre, date: formatDate(o.dateLimite) });
  return `${debut}\n${t('Suivez les étapes et cochez-les ici (sans compte) :')}\n${o.lien}`;
}

export const LIBELLES_STATUT_MISSION: Record<StatutMission, string> = {
  envoyee: tx('Envoyée'),
  vue: tx('Vue'),
  en_cours: tx('En cours'),
  terminee: tx('Terminée'),
  retiree: tx('Accès retiré'),
};

export const COULEURS_STATUT_MISSION: Record<StatutMission, string> = {
  envoyee: '#64748B',
  vue: '#2563EB',
  en_cours: '#D97706',
  terminee: '#15803D',
  retiree: '#94A3B8',
};

/** Phrase lisible d'un événement du journal ; moi : qui lit (ses propres actions sont à la 2e personne). */
export function texteEvenement(e: EvenementMission, pour: string, de: string, moi?: 'demandeur' | 'tiers') {
  const etape = (e.texte ?? '').slice(2);
  const coche = e.texte?.startsWith('✓');
  const date = e.texte && e.type === 'date' ? formatDate(e.texte) : '';
  if (e.par === moi) {
    switch (e.type) {
      case 'creee':
        return t('Vous avez confié la demande');
      case 'vue':
        return t('Vous avez ouvert le lien');
      case 'etape':
        return coche ? t('Vous avez coché « {etape} »', { etape }) : t('Vous avez décoché « {etape} »', { etape });
      case 'commentaire':
        return t('Vous : « {texte} »', { texte: e.texte ?? '' });
      case 'date':
        return t('Vous proposez le {date}', { date });
      case 'pv':
        return t('Vous avez joint le PV ({nom})', { nom: e.texte ?? '' });
      case 'terminee':
        return t('Vous avez indiqué que c’est fait');
      case 'reouverte':
        return t('Vous avez rouvert la demande');
      case 'relance':
        return t('Vous avez relancé');
      case 'retiree':
        return t('Vous avez retiré l’accès');
    }
  }
  const qui = e.par === 'tiers' ? pour : de;
  switch (e.type) {
    case 'creee':
      return t('{qui} a confié la demande', { qui });
    case 'vue':
      return t('{qui} a ouvert le lien', { qui });
    case 'etape':
      return coche ? t('{qui} a coché « {etape} »', { qui, etape }) : t('{qui} a décoché « {etape} »', { qui, etape });
    case 'commentaire':
      return t('{qui} : « {texte} »', { qui, texte: e.texte ?? '' });
    case 'date':
      return t('{qui} propose le {date}', { qui, date });
    case 'pv':
      return t('{qui} a joint le PV ({nom})', { qui, nom: e.texte ?? '' });
    case 'terminee':
      return t('{qui} a indiqué que c’est fait', { qui });
    case 'reouverte':
      return t('{qui} a rouvert la demande', { qui });
    case 'relance':
      return t('{qui} a relancé', { qui });
    case 'retiree':
      return t('{qui} a retiré l’accès', { qui });
  }
}

/** Nouveautés du tiers depuis le dernier passage (pour la notification). */
export const nouveautesTiers = (etat: EtatMission, depuis: string) => etat.journal.filter((e) => e.par === 'tiers' && e.le > depuis);

/** Progression « 2/3 étapes ». */
export const progression = (etat: EtatMission) => ({ faites: etat.etapes.filter((e) => e.faite).length, total: etat.etapes.length });
