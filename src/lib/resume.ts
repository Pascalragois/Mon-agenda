import { elementsAgenda, type ElementAgenda } from './agenda';
import { formatHeure } from './dates';
import type { Alerte, Contrat, RendezVous } from './types';

export type ReglageResume = { actif: boolean; /** minutes après minuit */ heure: number };

/** Par défaut : un résumé chaque matin à 7 h 30 (désactivable dans le profil). */
export const RESUME_PAR_DEFAUT: ReglageResume = { actif: true, heure: 7 * 60 + 30 };
export const HEURES_RESUME = [6 * 60 + 30, 7 * 60, 7 * 60 + 30, 8 * 60, 9 * 60];
/** Nombre de jours de résumés planifiés à l'avance (replanifiés à chaque changement). */
export const JOURS_RESUMES = 7;

export const libelleHeure = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;

export type ResumeJour = {
  jour: Date;
  aujourdhui: ElementAgenda[];
  /** Alertes non faites dont l'échéance est passée. */
  enRetard: Alerte[];
  /** Les jours suivants (7 jours), pour ne pas être pris de court. */
  bientot: ElementAgenda[];
};

const debut = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function resumeJour(rendezVous: RendezVous[], alertes: Alerte[], contrats: Contrat[], jour = new Date()): ResumeJour {
  const d0 = debut(jour);
  const d1 = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 1);
  const d8 = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 8);
  // Une résiliation déjà envoyée n'est plus à faire
  const elements = elementsAgenda(rendezVous, alertes, contrats.filter((c) => !c.resiliationEnvoyeeLe)).filter((e) => !e.terminee);
  const entre = (e: ElementAgenda, a: Date, b: Date) => {
    const t = new Date(e.date).getTime();
    return t >= a.getTime() && t < b.getTime();
  };
  return {
    jour: d0,
    aujourdhui: elements.filter((e) => entre(e, d0, d1)),
    enRetard: alertes.filter((a) => !a.terminee && new Date(a.date).getTime() < d0.getTime()),
    bientot: elements.filter((e) => entre(e, d1, d8)),
  };
}

export const resumeVide = (r: ResumeJour) => r.aujourdhui.length === 0 && r.enRetard.length === 0;

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** « 2 rendez-vous, 1 alerte et 1 contrat aujourd'hui · 1 alerte en retard » */
export function phraseResume(r: ResumeJour): string {
  const n = (t: ElementAgenda['type']) => r.aujourdhui.filter((e) => e.type === t).length;
  const morceaux = [
    n('rdv') && `${n('rdv')} rendez-vous`,
    n('alerte') && pluriel(n('alerte'), 'alerte'),
    n('contrat') && `${pluriel(n('contrat'), 'contrat')} à traiter`,
  ].filter(Boolean) as string[];
  const jour = morceaux.length
    ? `${morceaux.length > 1 ? `${morceaux.slice(0, -1).join(', ')} et ${morceaux[morceaux.length - 1]}` : morceaux[0]} aujourd'hui`
    : "Rien de prévu aujourd'hui";
  return r.enRetard.length ? `${jour} · ${pluriel(r.enRetard.length, 'alerte')} en retard` : jour;
}

export const ligneElement = (e: ElementAgenda) => (e.journeeEntiere ? e.titre : `${formatHeure(e.date)} ${e.titre}`);

/** Contenu de la notification du matin (null : rien à signaler ce jour-là). */
export function notificationResume(r: ResumeJour): { titre: string; corps: string } | null {
  if (resumeVide(r)) return null;
  const lignes = r.aujourdhui.slice(0, 3).map(ligneElement);
  if (r.aujourdhui.length > 3) lignes.push(`+ ${r.aujourdhui.length - 3} autre${r.aujourdhui.length > 4 ? 's' : ''}`);
  if (r.enRetard.length) lignes.push(`⚠️ ${pluriel(r.enRetard.length, 'alerte')} en retard`);
  return { titre: `☀️ ${phraseResume({ ...r, enRetard: [] })}`, corps: lignes.join('\n') };
}
