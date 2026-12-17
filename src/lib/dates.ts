import { locale, t } from './i18n';

const JOUR = 24 * 60 * 60 * 1000;

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(locale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatHeure(iso: string) {
  return new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
}

export function formatDateHeure(iso: string) {
  return t('{date} à {heure}', { date: formatDate(iso), heure: formatHeure(iso) });
}

/** Nombre de jours (arrondi) entre aujourd'hui et la date donnée. Négatif si passée. */
export function joursAvant(iso: string) {
  const debutJour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((debutJour(new Date(iso)) - debutJour(new Date())) / JOUR);
}

export function libelleEcheance(iso: string) {
  const j = joursAvant(iso);
  if (j === 0) return t("aujourd'hui");
  if (j === 1) return t('demain');
  if (j === -1) return t('hier');
  if (j > 0) return t('dans {n} jours', { n: j });
  return t('il y a {n} jours', { n: -j });
}

export function memeJour(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  );
}

export function ajouterJours(iso: string, jours: number) {
  return new Date(new Date(iso).getTime() + jours * JOUR);
}

/**
 * Dernier jour pour agir avant une échéance, préavis déduit.
 * Un préavis en mois (180 jours = 6 mois) se compte en mois de calendrier :
 * on retient la plus prudente des deux dates (6 mois avant le 15 mars = le 15 septembre, pas le 16).
 */
export function avantPreavis(fin: Date, jours: number) {
  const enJours = new Date(fin);
  enJours.setDate(enJours.getDate() - jours);
  if (jours < 30 || jours % 30 !== 0) return enJours;
  const enMois = new Date(fin);
  const jour = enMois.getDate();
  enMois.setMonth(enMois.getMonth() - jours / 30);
  if (enMois.getDate() !== jour) enMois.setDate(0);
  return enMois < enJours ? enMois : enJours;
}

export function nouvelId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Convertit une date extraite ("AAAA-MM-JJ" ou "AAAA-MM-JJTHH:MM") en Date locale. */
export function depuisDateExtraite(s: string | null | undefined, heureParDefaut = 9): Date | null {
  const m = s?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : heureParDefaut, m[5] ? +m[5] : 0);
  return isNaN(d.getTime()) ? null : d;
}
