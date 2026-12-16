import { coutAnnuel, dateLimiteResiliation, statutContrat } from './contrats';
import { t } from './i18n';
import { domaine } from './nomenclature';
import type { Domaine } from './nomenclature';
import type { Contrat } from './types';

/** Nombre de jours pendant lesquels une date limite de résiliation est « à décider bientôt ». */
export const HORIZON_DECISION_JOURS = 90;

export type LigneDomaine = { domaine: Domaine; annuel: number; contrats: Contrat[] };
export type Decision = { contrat: Contrat; limite: Date; jours: number; coutEngage: number };

export type ResumeBudget = {
  annuel: number;
  mensuel: number;
  /** Contrats en cours qui comptent dans le total. */
  enCours: Contrat[];
  parDomaine: LigneDomaine[];
  /** Reconduction tacite dont la date limite de résiliation approche : un an de plus si on ne fait rien. */
  aDecider: Decision[];
  /** Abonnements en cours sans montant connu : le total est sous-estimé. */
  sansMontant: Contrat[];
  plusChers: Contrat[];
};

/** Un contrat compte dans le budget s'il est en cours (ni expiré, ni résilié) et payé périodiquement. */
export function compteDansBudget(c: Contrat) {
  return c.periodicite !== 'unique' && !['expire', 'resilie'].includes(statutContrat(c));
}

export function resumeBudget(contrats: Contrat[], aujourdhui = new Date()): ResumeBudget {
  const enCours = contrats.filter(compteDansBudget);
  const annuel = enCours.reduce((s, c) => s + coutAnnuel(c), 0);

  const groupes = new Map<string, LigneDomaine>();
  for (const c of enCours) {
    const d = domaine(c.categorie);
    const g = groupes.get(d.code) ?? { domaine: d, annuel: 0, contrats: [] };
    g.annuel += coutAnnuel(c);
    g.contrats.push(c);
    groupes.set(d.code, g);
  }
  const parDomaine = [...groupes.values()]
    .filter((g) => g.annuel > 0)
    .sort((a, b) => b.annuel - a.annuel || a.domaine.libelle.localeCompare(b.domaine.libelle));

  const debutJour = new Date(aujourdhui);
  debutJour.setHours(0, 0, 0, 0);
  const aDecider = enCours
    .filter((c) => c.reconductionTacite)
    .map((c) => {
      const limite = dateLimiteResiliation(c);
      const jours = limite ? Math.floor((limite.getTime() - debutJour.getTime()) / 86_400_000) : -1;
      return { contrat: c, limite: limite!, jours, coutEngage: coutAnnuel(c) };
    })
    .filter((d) => d.limite && d.jours >= 0 && d.jours <= HORIZON_DECISION_JOURS)
    .sort((a, b) => a.jours - b.jours);

  return {
    annuel,
    mensuel: annuel / 12,
    enCours,
    parDomaine,
    aDecider,
    sansMontant: enCours.filter((c) => c.montant == null),
    plusChers: enCours
      .filter((c) => coutAnnuel(c) > 0)
      .sort((a, b) => coutAnnuel(b) - coutAnnuel(a))
      .slice(0, 5),
  };
}

/** « dans 12 jours », « demain », « aujourd'hui ». */
export function delaiEnJours(jours: number) {
  if (jours <= 0) return t("aujourd'hui");
  if (jours === 1) return t('demain');
  return t('dans {n} jours', { n: jours });
}
