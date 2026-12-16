import { elementsAgenda, type ElementAgenda } from './agenda';
import { formatMontant } from './contrats';
import { formatDate } from './dates';
import { etatDossier, type EtatDossier } from './dossier';
import { bilanAnnee, type Bilan } from './enjeu';
import { locale, t } from './i18n';
import type { Alerte, Contrat, Espace, RendezVous } from './types';

export const JOURS_POINT = 90;

export type Point = {
  mois: string;
  /** Alertes et contrats à traiter dans les 3 prochains mois (les rendez-vous sont dans l'agenda). */
  echeances: ElementAgenda[];
  enRetard: number;
  dossier: EtatDossier | null;
  bilan: Bilan;
};

export function pointDuMois(
  fiches: { rendezVous: RendezVous[]; alertes: Alerte[]; contrats: Contrat[] },
  espace: Espace,
  sansObjet: string[],
  quand = new Date(),
): Point {
  const fin = new Date(quand.getTime() + JOURS_POINT * 86_400_000).toISOString();
  const debut = quand.toISOString();
  const echeances = elementsAgenda([], fiches.alertes, fiches.contrats).filter((e) => !e.terminee && e.date >= debut && e.date <= fin);
  return {
    mois: quand.toLocaleDateString(locale(), { month: 'long' }),
    echeances,
    enRetard: fiches.alertes.filter((a) => !a.terminee && a.date < debut).length,
    dossier: etatDossier(espace, fiches.alertes, fiches.contrats, sansObjet),
    bilan: bilanAnnee(fiches.contrats, fiches.alertes, quand),
  };
}

export function notificationPoint(p: Point) {
  const premier = p.echeances[0];
  const parties = [
    premier
      ? p.echeances.length > 1
        ? t('{n} échéances dans les 3 mois, la première : {titre} le {date}', { n: p.echeances.length, titre: premier.titre, date: formatDate(premier.date) })
        : t('1 échéance dans les 3 mois : {titre} le {date}', { titre: premier.titre, date: formatDate(premier.date) })
      : t('Rien à prévoir dans les 3 mois'),
    p.enRetard > 0 && t('{n} en retard', { n: p.enRetard }),
    p.dossier && p.dossier.pourcentage < 100 && t('dossier complet à {pourcentage} %', { pourcentage: p.dossier.pourcentage }),
    p.bilan.economies > 0 && t('{montant} évités cette année', { montant: formatMontant(p.bilan.economies) }),
  ];
  return { titre: t('📋 Votre point de {mois}', { mois: p.mois }), corps: parties.filter(Boolean).join(' · ') };
}

/** Le 1er du mois suivant, à 10 h. */
export function prochainPoint(maintenant = new Date()) {
  return new Date(maintenant.getFullYear(), maintenant.getMonth() + 1, 1, 10, 0, 0, 0);
}
