import { coutAnnuel } from './contrats';
import { regleResiliation } from './fournisseurs';
import { formatEuros, t } from './i18n';
import type { Alerte, Contrat } from './types';

/**
 * Ce que coûte un oubli : la raison d'être de Reminder, affichée sur la fiche.
 * Les montants viennent du contrat (on ne les invente pas) ; sans montant, seule la durée est donnée.
 */
export type Enjeu = { montant: number | null; texte: string };

/** Durée pour laquelle le contrat repart si la date limite est ratée. */
function moisReconduction(c: Contrat) {
  return c.categorie === 'LOC-BAIL' ? 36 : 12;
}

export function enjeuContrat(c: Contrat): Enjeu | null {
  if (c.resiliationEnvoyeeLe || !c.dateFin || !c.reconductionTacite || c.periodicite === 'unique') return null;
  // Résiliable à tout moment (énergie, abonnement sans engagement) : rater la date ne coûte rien de plus
  if (regleResiliation(c.categorie ?? '')?.aToutMoment) return null;
  const mois = moisReconduction(c);
  const montant = coutAnnuel(c) > 0 ? Math.round((coutAnnuel(c) * mois) / 12) : null;
  const duree = mois === 36 ? t('3 ans de plus') : t('1 an de plus');
  return {
    montant,
    texte: montant
      ? c.categorie === 'LOC-BAIL'
        ? t('Si la date est ratée : engagé pour {duree}, soit {montant} de loyer.', { duree, montant: formatEuros(montant) })
        : t('Si la date est ratée : reconduit pour {duree}, soit {montant}.', { duree, montant: formatEuros(montant) })
      : t('Si la date est ratée : reconduit pour {duree}.', { duree }),
  };
}

/** Contrôle technique d'une voiture : circuler sans contrôle valide est sanctionné. */
export function enjeuAlerte(a: Alerte): Enjeu | null {
  if (a.terminee) return null;
  if (a.categorie === 'CTL-CTV') return { montant: 135, texte: t('Si la date est ratée : amende de 135 € en cas de contrôle routier.') };
  return null;
}

/** Montant évité par une résiliation envoyée à temps (la période qui aurait été reconduite). */
export function economieResiliation(c: Contrat) {
  if (!c.resiliationEnvoyeeLe || c.periodicite === 'unique') return 0;
  return Math.round((coutAnnuel(c) * moisReconduction(c)) / 12);
}

export type Bilan = {
  annee: number;
  /** Résiliations envoyées cette année et ce qu'elles ont évité. */
  economies: number;
  resiliations: number;
  /** Contrôles faits au plus tard à leur échéance cette année. */
  controlesATemps: number;
};

export function bilanAnnee(contrats: Contrat[], alertes: Alerte[], aujourdhui = new Date()): Bilan {
  const annee = aujourdhui.getFullYear();
  const cetteAnnee = (iso?: string | null) => !!iso && new Date(iso).getFullYear() === annee;
  const resilies = contrats.filter((c) => cetteAnnee(c.resiliationEnvoyeeLe));
  let controlesATemps = 0;
  for (const a of alertes)
    for (const p of a.historique ?? [])
      if (cetteAnnee(p.fait) && (!p.prevu || new Date(p.fait).getTime() <= new Date(p.prevu).getTime() + 86_400_000)) controlesATemps++;
  return {
    annee,
    economies: resilies.reduce((s, c) => s + economieResiliation(c), 0),
    resiliations: resilies.length,
    controlesATemps,
  };
}

export const bilanVide = (b: Bilan) => b.economies === 0 && b.resiliations === 0 && b.controlesATemps === 0;
