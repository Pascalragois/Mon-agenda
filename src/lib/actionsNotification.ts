/**
 * Boutons des notifications : ce que fait chaque bouton selon la fiche concernée.
 * Sans dépendance (testable seul) : l'écoute des notifications applique la décision.
 */
export const ACTIONS = { fait: 'fait', semaine: 'semaine', lettre: 'lettre' } as const;

/** Jeux de boutons : rappel simple, contrôle obligatoire, contrat à résilier. */
export const CATEGORIES = { alerte: 'reminder-alerte', controle: 'reminder-controle', contrat: 'reminder-contrat' } as const;

export type TypeNotification = 'alerte' | 'contrat' | 'rdv' | 'resume' | 'mission' | 'point';
export type DonneesNotification = { type?: TypeNotification; id?: string };

export type Decision =
  | { action: 'ouvrir'; route: string }
  | { action: 'terminer'; id: string }
  | { action: 'controle'; id: string }
  | { action: 'reporter'; jours: number }
  | { action: 'rien' };

export const JOURS_REPORT = 7;

export function routeNotification(d: DonneesNotification) {
  if (d.type === 'point') return '/point';
  if (!d.id) return '/';
  if (d.type === 'alerte' || d.type === 'mission') return `/alerte/${d.id}`;
  if (d.type === 'contrat') return `/contrat/${d.id}`;
  if (d.type === 'rdv') return `/rendez-vous/${d.id}`;
  return '/';
}

/**
 * @param fiche état de la fiche visée (undefined si elle n'existe plus)
 */
export function decider(action: string, d: DonneesNotification, fiche?: { terminee?: boolean; controle?: boolean }): Decision {
  if (d.id && (d.type === 'alerte' || d.type === 'contrat') && !fiche) return { action: 'ouvrir', route: '/' };
  if (action === ACTIONS.semaine) return { action: 'reporter', jours: JOURS_REPORT };
  if (action === ACTIONS.fait && d.type === 'alerte' && d.id) {
    if (fiche?.terminee) return { action: 'rien' };
    return fiche?.controle ? { action: 'controle', id: d.id } : { action: 'terminer', id: d.id };
  }
  if (action === ACTIONS.lettre && d.type === 'contrat' && d.id) return { action: 'ouvrir', route: `/resiliation/${d.id}` };
  return { action: 'ouvrir', route: routeNotification(d) };
}
