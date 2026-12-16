import { dateLimiteResiliation } from './contrats';
import { locale, t } from './i18n';
import type { Alerte, Contrat, RendezVous } from './types';

/**
 * Export vers Outlook, Google Agenda, Calendrier Apple… : fichier iCalendar (.ics, RFC 5545)
 * et liens « ajouter » de Google Agenda et d'Outlook pour un seul événement.
 */
export type EvenementIcs = {
  uid: string;
  titre: string;
  debut: Date;
  /** Fin (exclue). Par défaut : 1 h après le début, ou le lendemain pour une journée entière. */
  fin?: Date;
  journee: boolean;
  lieu?: string;
  description?: string;
  /** Alarme : minutes avant le début (null : aucune). */
  rappelMinutes?: number | null;
};

const deux = (n: number) => String(n).padStart(2, '0');
const dateUtc = (d: Date) =>
  `${d.getUTCFullYear()}${deux(d.getUTCMonth() + 1)}${deux(d.getUTCDate())}T${deux(d.getUTCHours())}${deux(d.getUTCMinutes())}${deux(d.getUTCSeconds())}Z`;
const dateJour = (d: Date) => `${d.getFullYear()}${deux(d.getMonth() + 1)}${deux(d.getDate())}`;
const lendemain = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);

/** Échappement des textes (RFC 5545 §3.3.11). */
const texte = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Lignes de 75 octets au plus, continuées par une espace (RFC 5545 §3.1), sans couper un caractère. */
function plier(ligne: string) {
  const morceaux: string[] = [];
  let courant = '';
  let octets = 0;
  for (const c of ligne) {
    const cp = c.codePointAt(0) ?? 0;
    const n = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4; // octets UTF-8
    if (octets + n > (morceaux.length ? 74 : 75)) {
      morceaux.push(courant);
      courant = '';
      octets = 0;
    }
    courant += c;
    octets += n;
  }
  morceaux.push(courant);
  return morceaux.join('\r\n ');
}

function alarme(minutes: number) {
  const j = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  const duree = `-P${j ? `${j}D` : ''}${h || m ? `T${h ? `${h}H` : ''}${m ? `${m}M` : ''}` : ''}`;
  return ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${texte(t('Rappel'))}`, `TRIGGER:${duree === '-P' ? '-PT0M' : duree}`, 'END:VALARM'];
}

export function calendrierIcs(evenements: EvenementIcs[], nom = 'Mon Agenda', maintenant = new Date()) {
  const lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mon Agenda//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${texte(nom)}`];
  for (const e of evenements) {
    const fin = e.fin ?? (e.journee ? lendemain(e.debut) : new Date(e.debut.getTime() + 3_600_000));
    lignes.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}`,
      `DTSTAMP:${dateUtc(maintenant)}`,
      ...(e.journee ? [`DTSTART;VALUE=DATE:${dateJour(e.debut)}`, `DTEND;VALUE=DATE:${dateJour(fin)}`] : [`DTSTART:${dateUtc(e.debut)}`, `DTEND:${dateUtc(fin)}`]),
      `SUMMARY:${texte(e.titre)}`,
      ...(e.lieu ? [`LOCATION:${texte(e.lieu)}`] : []),
      ...(e.description ? [`DESCRIPTION:${texte(e.description)}`] : []),
      ...(e.rappelMinutes != null && e.rappelMinutes >= 0 ? alarme(e.rappelMinutes) : []),
      'END:VEVENT',
    );
  }
  lignes.push('END:VCALENDAR');
  return lignes.map(plier).join('\r\n') + '\r\n';
}

export function evenementRendezVous(r: RendezVous): EvenementIcs {
  return {
    uid: `rdv-${r.id}@mon-agenda`,
    titre: r.titre,
    debut: new Date(r.date),
    fin: new Date(new Date(r.date).getTime() + (r.dureeMinutes || 60) * 60_000),
    journee: false,
    lieu: r.lieu || undefined,
    description: [r.contact && t('Contact : {contact}', { contact: r.contact }), r.notes].filter(Boolean).join('\n') || undefined,
    rappelMinutes: r.rappelMinutes ?? null,
  };
}

export function evenementAlerte(a: Alerte): EvenementIcs {
  return {
    uid: `alerte-${a.id}@mon-agenda`,
    titre: a.titre,
    debut: new Date(a.date),
    fin: new Date(new Date(a.date).getTime() + 30 * 60_000),
    journee: false,
    lieu: a.lieu || undefined,
    description: [a.equipement && t('Équipement : {equipement}', { equipement: a.equipement }), a.organisme && t('Organisme : {organisme}', { organisme: a.organisme }), a.notes].filter(Boolean).join('\n') || undefined,
    rappelMinutes: a.rappelMinutes ?? 0,
  };
}

/** La date limite de résiliation d'un contrat (null : pas de date, ou résiliation déjà envoyée). */
export function evenementContrat(c: Contrat): EvenementIcs | null {
  const limite = dateLimiteResiliation(c);
  if (!limite || c.resiliationEnvoyeeLe) return null;
  return {
    uid: `contrat-${c.id}@mon-agenda`,
    titre: t('Résilier avant : {nom}', { nom: c.nom }),
    debut: limite,
    journee: true,
    description: [c.partenaire && t('Fournisseur : {fournisseur}', { fournisseur: c.partenaire }), c.reference && t('Référence : {reference}', { reference: c.reference }), c.dateFin && t('Échéance du contrat : {date}', { date: new Date(c.dateFin).toLocaleDateString(locale()) })]
      .filter(Boolean)
      .join('\n') || undefined,
    rappelMinutes: 7 * 1440,
  };
}

/** Tout l'agenda : à venir et des 30 derniers jours (alertes faites exclues). */
export function evenementsAgenda(d: { rendezVous: RendezVous[]; alertes: Alerte[]; contrats: Contrat[] }, maintenant = new Date()) {
  const depuis = maintenant.getTime() - 30 * 86_400_000;
  return [
    ...d.rendezVous.map(evenementRendezVous),
    ...d.alertes.filter((a) => !a.terminee).map(evenementAlerte),
    ...d.contrats.map(evenementContrat).filter((e): e is EvenementIcs => !!e),
  ]
    .filter((e) => e.debut.getTime() >= depuis)
    .sort((a, b) => a.debut.getTime() - b.debut.getTime());
}

/** Lien « ajouter à Google Agenda » pour un événement. */
export function lienGoogle(e: EvenementIcs) {
  const fin = e.fin ?? (e.journee ? lendemain(e.debut) : new Date(e.debut.getTime() + 3_600_000));
  const dates = e.journee ? `${dateJour(e.debut)}/${dateJour(fin)}` : `${dateUtc(e.debut)}/${dateUtc(fin)}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.titre, dates, details: e.description ?? '', location: e.lieu ?? '' });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** Lien « nouvel événement » d'Outlook (compte personnel ou professionnel Microsoft 365). */
export function lienOutlook(e: EvenementIcs, pro = false) {
  const fin = e.fin ?? (e.journee ? lendemain(e.debut) : new Date(e.debut.getTime() + 3_600_000));
  const iso = (d: Date) => (e.journee ? `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}` : d.toISOString());
  const q = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: e.titre,
    startdt: iso(e.debut),
    enddt: iso(fin),
    allday: String(e.journee),
    body: e.description ?? '',
    location: e.lieu ?? '',
  });
  return `https://${pro ? 'outlook.office.com' : 'outlook.live.com'}/calendar/0/deeplink/compose?${q}`;
}
