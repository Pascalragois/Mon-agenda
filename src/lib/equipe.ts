import { t } from './i18n';
import type { Alerte, Contrat, EquipeLocale, RendezVous, TypeFiche } from './types';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? '';

async function appel<T>(chemin: string, init: RequestInit & { jeton?: string }): Promise<T> {
  let r: Response;
  try {
    r = await fetch(BASE + chemin, {
      ...init,
      headers: { 'content-type': 'application/json', ...(init.jeton ? { authorization: `Bearer ${init.jeton}` } : {}) },
    });
  } catch {
    throw new Error(t('Pas de connexion au serveur.'));
  }
  const corps = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(corps.erreur ? t(corps.erreur) : t('Erreur {statut}', { statut: r.status })), { statut: r.status });
  return corps as T;
}

type EquipePublique = { id: string; nom: string; code: string; membres: string[]; services: string[]; affectations: Record<string, string[]> };
type Reponse = { equipe: EquipePublique; jeton: string };

const versLocale = (r: Reponse, pseudo: string): EquipeLocale => ({
  ...r.equipe,
  jeton: r.jeton,
  pseudo,
  curseur: null,
  synchroniseLe: null,
  suppressions: [],
  mesServices: r.equipe.affectations[pseudo] ?? [],
});

export async function creerEquipe(nom: string, pseudo: string) {
  return versLocale(await appel<Reponse>('/api/equipes', { method: 'POST', body: JSON.stringify({ action: 'creer', nom, pseudo }) }), pseudo);
}

export async function rejoindreEquipe(code: string, pseudo: string) {
  return versLocale(await appel<Reponse>('/api/equipes', { method: 'POST', body: JSON.stringify({ action: 'rejoindre', code, pseudo }) }), pseudo);
}

export async function modifierServicesServeur(jeton: string, changement: { services?: string[]; mesServices?: string[] }) {
  const { equipe } = await appel<{ equipe: EquipePublique }>('/api/equipes/services', {
    method: 'POST',
    jeton,
    body: JSON.stringify(changement),
  });
  return equipe;
}

/** La fiche concerne-t-elle ce membre (reçoit-il le rappel) ? Responsable, ou service suivi, ou fiche sans affectation. */
export function concerne(f: { partage?: boolean; service?: string; responsable?: string }, equipe: EquipeLocale | null) {
  if (!f.partage || !equipe) return true;
  if (f.responsable === equipe.pseudo) return true;
  if (f.service && equipe.mesServices.includes(f.service)) return true;
  return !f.responsable && !f.service;
}

export async function quitterEquipeServeur(jeton: string) {
  await appel('/api/equipes', { method: 'DELETE', jeton });
}

export type Fiche = RendezVous | Alerte | Contrat;
export type Envoi = { type: TypeFiche; id: string; donnees: Record<string, unknown> | null; majLe: string; supprime: boolean };
export type ElementRecu = Envoi & { auteur: string; recuLe: string };

/** Ce qui part chez les collègues : sans les données propres à l'appareil (notifications, fichiers locaux, accord d'offres). */
export function versEnvoi(type: TypeFiche, f: Fiche): Envoi {
  const { notificationId, aEnvoyer, ...reste } = f;
  const donnees: Record<string, unknown> = {
    ...reste,
    documents: (f.documents ?? []).filter((d) => d.type === 'texte'),
  };
  // Accord personnel pour les offres : jamais partagé avec les collègues
  if (type !== 'rdv') delete (donnees as { recevoirOffres?: boolean }).recevoirOffres;
  // Action confiée : suivie aussi par les collègues, mais le rappel planifié est propre à l'appareil
  const mission = (donnees as { mission?: { rappelId?: string | null } | null }).mission;
  if (mission) donnees.mission = { ...mission, rappelId: null };
  return { type, id: f.id, donnees, majLe: f.majLe ?? new Date(0).toISOString(), supprime: false };
}

export function synchroniserEquipe(jeton: string, depuis: string | null, elements: Envoi[]) {
  return appel<{ equipe: EquipePublique; elements: ElementRecu[]; curseur: string }>('/api/equipes/synchro', {
    method: 'POST',
    jeton,
    body: JSON.stringify({ depuis, elements }),
  });
}
