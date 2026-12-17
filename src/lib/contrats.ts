import { avantPreavis, joursAvant } from './dates';
import { formatEuros, t } from './i18n';
import type { Contrat } from './types';

/** Date de la notification : celle choisie par l'utilisateur, sinon 7 jours avant la date limite, à 9 h. */
export function dateRappelContrat(c: Contrat): Date | null {
  if (c.dateRappel) return new Date(c.dateRappel);
  const limite = dateLimiteResiliation(c);
  if (!limite) return null;
  const d = new Date(limite.getTime() - 7 * 86_400_000);
  d.setHours(9, 0, 0, 0);
  return d;
}

export type StatutContrat = 'actif' | 'a_surveiller' | 'expire' | 'sans_fin' | 'resilie';

/** Date limite pour résilier (date de fin moins le préavis). */
export function dateLimiteResiliation(c: Contrat): Date | null {
  if (!c.dateFin) return null;
  return avantPreavis(new Date(c.dateFin), c.preavisJours);
}

export function statutContrat(c: Contrat, seuilJours = 60): StatutContrat {
  if (c.resiliationEnvoyeeLe) return 'resilie';
  if (!c.dateFin) return 'sans_fin';
  const j = joursAvant(c.dateFin);
  if (j < 0) return 'expire';
  const limite = dateLimiteResiliation(c)!;
  if (joursAvant(limite.toISOString()) <= seuilJours) return 'a_surveiller';
  return 'actif';
}

/** Libellés traduits au moment de la lecture (dans la langue choisie). */
export const LIBELLES_STATUT: Record<StatutContrat, string> = {
  get actif() {
    return t('Actif');
  },
  get a_surveiller() {
    return t('Échéance proche');
  },
  get expire() {
    return t('Expiré');
  },
  get sans_fin() {
    return t('Sans échéance');
  },
  get resilie() {
    return t('Résiliation envoyée');
  },
};

export const COULEURS_STATUT: Record<StatutContrat, string> = {
  actif: '#16A34A',
  a_surveiller: '#EA580C',
  expire: '#DC2626',
  sans_fin: '#64748B',
  resilie: '#7C3AED',
};

/** Coût ramené à l'année, pour le total affiché. */
export function coutAnnuel(c: Contrat) {
  if (c.montant == null) return 0;
  switch (c.periodicite) {
    case 'mensuel':
      return c.montant * 12;
    case 'trimestriel':
      return c.montant * 4;
    case 'annuel':
      return c.montant;
    default:
      return 0;
  }
}

export function formatMontant(n: number) {
  return formatEuros(n);
}
