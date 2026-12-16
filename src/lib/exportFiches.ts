/**
 * Export des fiches (alertes, rendez-vous, contrats) en Excel (.xlsx) ou en PDF,
 * à tout moment, pour l'espace choisi et, en Pro, la société active ou tout le groupe.
 */
import { coutAnnuel, dateLimiteResiliation, formatMontant, LIBELLES_STATUT, statutContrat } from './contrats';
import { libellePeriodicite } from './controles';
import { locale, t } from './i18n';
import { LIBELLES_STATUT_MISSION, progression } from './missions';
import { categorie as infoCategorie, domaine as infoDomaine, type Espace } from './nomenclature';
import { html, pageA4 } from './pageHtml';
import type { Alerte, Contrat, Donnees, Periodicite, Priorite, RendezVous, Societe } from './types';
import type { Cellule, Colonne, Feuille } from './xlsx';

export type TypeExport = 'alertes' | 'rendezVous' | 'contrats';
export type ChoixExport = {
  types: TypeExport[];
  /** en_cours : alertes non terminées, rendez-vous à venir, contrats en cours ; tout : aussi l'historique. */
  inclure: 'en_cours' | 'tout';
  espaces: Espace[];
};
export type ContexteExport = {
  societes: Societe[];
  /** Société active en Pro ; null = tout le groupe. */
  societe: Societe | null;
  maintenant?: Date;
};
export type Selection = { alertes: Alerte[]; rendezVous: RendezVous[]; contrats: Contrat[] };

const espaceDe = (f: { espace?: Espace }) => f.espace ?? 'perso';
const debutJour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const joursEntre = (iso: string, maintenant: Date) => Math.round((debutJour(new Date(iso)) - debutJour(maintenant)) / 86_400_000);

/** Les fiches à exporter, triées par date. */
export function selectionner(d: Pick<Donnees, 'alertes' | 'rendezVous' | 'contrats'>, choix: ChoixExport, ctx: ContexteExport): Selection {
  const maintenant = ctx.maintenant ?? new Date();
  const garder = (f: { espace?: Espace; societeId?: string }) => {
    const e = espaceDe(f);
    if (!choix.espaces.includes(e)) return false;
    // Fiche Pro sans société (anciennes données) : rattachée à la société active comme ailleurs dans l'appli
    return e !== 'pro' || !ctx.societe || !f.societeId || f.societeId === ctx.societe.id;
  };
  const tout = choix.inclure === 'tout';
  return {
    alertes: choix.types.includes('alertes')
      ? d.alertes.filter((a) => garder(a) && (tout || !a.terminee)).sort((a, b) => a.date.localeCompare(b.date))
      : [],
    rendezVous: choix.types.includes('rendezVous')
      ? d.rendezVous
          .filter((r) => garder(r) && (tout || new Date(r.date).getTime() + (r.dureeMinutes || 0) * 60_000 >= debutJour(maintenant)))
          .sort((a, b) => a.date.localeCompare(b.date))
      : [],
    contrats: choix.types.includes('contrats')
      ? d.contrats
          .filter((c) => garder(c) && (tout || !['expire', 'resilie'].includes(statutContrat(c))))
          .sort((a, b) => (dateLimiteResiliation(a)?.toISOString() ?? a.dateFin ?? '9').localeCompare(dateLimiteResiliation(b)?.toISOString() ?? b.dateFin ?? '9'))
      : [],
  };
}

export const nombreFiches = (s: Selection) => s.alertes.length + s.rendezVous.length + s.contrats.length;

// ---------- Libellés
const PRIORITE: Record<Priorite, () => string> = { basse: () => t('Basse'), normale: () => t('Normale'), haute: () => t('Haute') };
const PERIODICITE: Record<Periodicite, () => string> = {
  mensuel: () => t('Mensuel'),
  trimestriel: () => t('Trimestriel'),
  annuel: () => t('Annuel'),
  unique: () => t('Paiement unique'),
};
const libCategorie = (code?: string) => (code ? t(infoCategorie(code).libelle) : '');
const libDomaine = (code?: string) => (code ? t(infoDomaine(code).libelle) : '');
const libEspace = (e?: Espace) => (espaceDe({ espace: e }) === 'pro' ? t('Pro') : t('Perso'));

export function etatAlerte(a: Alerte, maintenant = new Date()) {
  if (a.terminee) return t('Terminée');
  const j = joursEntre(a.date, maintenant);
  return j < 0 ? t('En retard') : j === 0 ? t("Aujourd'hui") : t('À venir');
}
const libMission = (a: Alerte) => {
  const m = a.mission;
  if (!m) return '';
  const p = progression(m.etat);
  return `${m.etat.pour} · ${t(LIBELLES_STATUT_MISSION[m.etat.statut])} · ${p.faites}/${p.total}`;
};
const date = (iso?: string | null) => (iso ? new Date(iso) : null);

/** Ce que contient l'export, en une ligne (titre du fichier, en-tête du PDF). */
export function perimetre(choix: ChoixExport, ctx: ContexteExport) {
  const pro = ctx.societe ? ctx.societe.nom : ctx.societes.length > 1 ? t('Tout le groupe') : (ctx.societes[0]?.nom ?? t('Pro'));
  if (choix.espaces.length > 1) return t('Perso et {pro}', { pro });
  return choix.espaces[0] === 'pro' ? pro : t('Perso');
}

// ---------- Excel
export function feuillesExport(s: Selection, choix: ChoixExport, ctx: ContexteExport): Feuille[] {
  const maintenant = ctx.maintenant ?? new Date();
  const deuxEspaces = choix.espaces.length > 1;
  const avecSociete = choix.espaces.includes('pro') && !ctx.societe && ctx.societes.length > 1;
  const nomSociete = (f: { espace?: Espace; societeId?: string }) =>
    espaceDe(f) === 'pro' ? (ctx.societes.find((x) => x.id === f.societeId)?.nom ?? ctx.societe?.nom ?? ctx.societes[0]?.nom ?? '') : '';
  const debut = (f: { espace?: Espace; societeId?: string }): Cellule[] => [...(deuxEspaces ? [libEspace(f.espace)] : []), ...(avecSociete ? [nomSociete(f)] : [])];
  const colDebut: Colonne[] = [...(deuxEspaces ? [{ titre: t('Espace'), largeur: 9 }] : []), ...(avecSociete ? [{ titre: t('Société'), largeur: 18 }] : [])];
  const feuilles: Feuille[] = [];

  if (choix.types.includes('alertes'))
    feuilles.push({
      nom: t('Alertes'),
      colonnes: [
        ...colDebut,
        { titre: t('Titre'), largeur: 34 },
        { titre: t('Domaine'), largeur: 20 },
        { titre: t('Catégorie'), largeur: 24 },
        { titre: t('Échéance'), largeur: 17, type: 'dateHeure' },
        { titre: t('État'), largeur: 12 },
        { titre: t('Jours restants'), largeur: 10, type: 'nombre' },
        { titre: t('Priorité'), largeur: 10 },
        { titre: t('Lieu'), largeur: 22 },
        { titre: t('Équipement'), largeur: 24 },
        { titre: t('Organisme'), largeur: 18 },
        { titre: t('Périodicité'), largeur: 14 },
        { titre: t('Dernier contrôle'), largeur: 14, type: 'date' },
        { titre: t('Service'), largeur: 14 },
        { titre: t('Suivi par'), largeur: 14 },
        { titre: t('Confiée à'), largeur: 24 },
        { titre: t('Notes'), largeur: 40 },
      ],
      lignes: s.alertes.map((a) => [
        ...debut(a),
        a.titre,
        libDomaine(a.categorie),
        libCategorie(a.categorie),
        date(a.date),
        etatAlerte(a, maintenant),
        a.terminee ? null : joursEntre(a.date, maintenant),
        PRIORITE[a.priorite]?.() ?? '',
        a.lieu ?? '',
        a.equipement ?? '',
        a.organisme ?? '',
        a.periodiciteMois ? libellePeriodicite(a.periodiciteMois) : '',
        date(a.dernierControle),
        a.service ?? '',
        a.responsable ?? '',
        libMission(a),
        a.notes,
      ]),
    });

  if (choix.types.includes('rendezVous'))
    feuilles.push({
      nom: t('Rendez-vous'),
      colonnes: [
        ...colDebut,
        { titre: t('Titre'), largeur: 34 },
        { titre: t('Catégorie'), largeur: 24 },
        { titre: t('Début'), largeur: 17, type: 'dateHeure' },
        { titre: t('Durée (min)'), largeur: 10, type: 'nombre' },
        { titre: t('Lieu'), largeur: 28 },
        { titre: t('Contact'), largeur: 20 },
        { titre: t('Service'), largeur: 14 },
        { titre: t('Suivi par'), largeur: 14 },
        { titre: t('Notes'), largeur: 40 },
      ],
      lignes: s.rendezVous.map((r) => [
        ...debut(r),
        r.titre,
        libCategorie(r.categorie),
        date(r.date),
        r.dureeMinutes || null,
        r.lieu,
        r.contact,
        r.service ?? '',
        r.responsable ?? '',
        r.notes,
      ]),
    });

  if (choix.types.includes('contrats'))
    feuilles.push({
      nom: t('Contrats'),
      colonnes: [
        ...colDebut,
        { titre: t('Contrat'), largeur: 28 },
        { titre: t('Catégorie'), largeur: 22 },
        { titre: t('Fournisseur'), largeur: 18 },
        { titre: t('Référence'), largeur: 16 },
        { titre: t('Montant'), largeur: 12, type: 'montant' },
        { titre: t('Périodicité'), largeur: 14 },
        { titre: t('Coût annuel'), largeur: 13, type: 'montant' },
        { titre: t('Date de début'), largeur: 13, type: 'date' },
        { titre: t('Échéance'), largeur: 13, type: 'date' },
        { titre: t('Préavis (jours)'), largeur: 10, type: 'nombre' },
        { titre: t('Reconduction tacite'), largeur: 12 },
        { titre: t('Résilier avant le'), largeur: 14, type: 'date' },
        { titre: t('Statut'), largeur: 16 },
        { titre: t('Service'), largeur: 14 },
        { titre: t('Suivi par'), largeur: 14 },
        { titre: t('Notes'), largeur: 40 },
      ],
      lignes: s.contrats.map((c) => [
        ...debut(c),
        c.nom,
        libCategorie(c.categorie),
        c.partenaire,
        c.reference,
        c.montant,
        PERIODICITE[c.periodicite]?.() ?? '',
        c.montant != null ? Math.round(coutAnnuel(c) * 100) / 100 : null,
        date(c.dateDebut),
        date(c.dateFin),
        c.preavisJours,
        c.reconductionTacite ? t('Oui') : t('Non'),
        dateLimiteResiliation(c),
        LIBELLES_STATUT[statutContrat(c)],
        c.service ?? '',
        c.responsable ?? '',
        c.notes,
      ]),
    });
  return feuilles;
}

// ---------- PDF
export function pageExport(s: Selection, choix: ChoixExport, ctx: ContexteExport & { logos?: string[] }) {
  const maintenant = ctx.maintenant ?? new Date();
  const loc = locale();
  const j = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(loc) : '—');
  const jh = (iso: string) => `${new Date(iso).toLocaleDateString(loc)} ${new Date(iso).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })}`;
  const deuxEspaces = choix.espaces.length > 1;
  const avecSociete = choix.espaces.includes('pro') && !ctx.societe && ctx.societes.length > 1;
  const qui = (f: { espace?: Espace; societeId?: string }) =>
    [deuxEspaces ? libEspace(f.espace) : '', avecSociete && espaceDe(f) === 'pro' ? (ctx.societes.find((x) => x.id === f.societeId)?.nom ?? '') : '']
      .filter(Boolean)
      .join(' · ');
  const colQui = deuxEspaces || avecSociete;
  const court = (x?: string, n = 160) => (x && x.length > n ? `${x.slice(0, n - 1)}…` : (x ?? ''));
  const details = (...l: (string | undefined | null)[]) => l.filter(Boolean).map((x) => html(String(x))).join('<br>');

  const enRetard = s.alertes.filter((a) => !a.terminee && joursEntre(a.date, maintenant) < 0).length;
  const titre = t('Mes fiches — {perimetre}', { perimetre: perimetre(choix, ctx) });

  const blocAlertes = choix.types.includes('alertes')
    ? `<h2>${t('Alertes')} (${s.alertes.length})</h2>${
        s.alertes.length
          ? `<table><tr><th>${t('Échéance')}</th><th>${t('Alerte')}</th>${colQui ? `<th>${t('Espace / société')}</th>` : ''}<th>${t('État')}</th><th>${t('Détails')}</th><th>${t('Suivi')}</th><th>${t('Notes')}</th></tr>
${s.alertes
  .map((a) => {
    const etat = etatAlerte(a, maintenant);
    const cls = a.terminee ? 'doux' : joursEntre(a.date, maintenant) < 0 ? 'retard' : joursEntre(a.date, maintenant) <= 30 ? 'bientot' : 'ok';
    return `<tr><td>${jh(a.date)}</td><td><b>${html(a.titre)}</b><br><span class="doux">${html(libCategorie(a.categorie))}</span>${a.priorite === 'haute' ? ` <span class="retard">· ${t('Urgent')}</span>` : ''}</td>${colQui ? `<td>${html(qui(a))}</td>` : ''}<td class="${cls}">${html(etat)}</td><td>${details(a.lieu, a.equipement, a.organisme, a.periodiciteMois ? libellePeriodicite(a.periodiciteMois) : '', a.dernierControle ? t('Dernier : {date}', { date: j(a.dernierControle) }) : '')}</td><td>${details(a.responsable, a.service, libMission(a) ? t('Confiée à {qui}', { qui: libMission(a) }) : '')}</td><td>${html(court(a.notes))}</td></tr>`;
  })
  .join('\n')}</table>`
          : `<p class="doux">${t('Aucune alerte.')}</p>`
      }`
    : '';

  const blocRdv = choix.types.includes('rendezVous')
    ? `<h2>${t('Rendez-vous')} (${s.rendezVous.length})</h2>${
        s.rendezVous.length
          ? `<table><tr><th>${t('Date')}</th><th>${t('Rendez-vous')}</th>${colQui ? `<th>${t('Espace / société')}</th>` : ''}<th>${t('Lieu')}</th><th>${t('Contact')}</th><th>${t('Notes')}</th></tr>
${s.rendezVous
  .map(
    (r) =>
      `<tr><td>${jh(r.date)}${r.dureeMinutes ? `<br><span class="doux">${t('{n} min', { n: r.dureeMinutes })}</span>` : ''}</td><td><b>${html(r.titre)}</b><br><span class="doux">${html(libCategorie(r.categorie))}</span></td>${colQui ? `<td>${html(qui(r))}</td>` : ''}<td>${html(r.lieu)}</td><td>${html(r.contact)}</td><td>${html(court(r.notes))}</td></tr>`,
  )
  .join('\n')}</table>`
          : `<p class="doux">${t('Aucun rendez-vous.')}</p>`
      }`
    : '';

  const budget = s.contrats.reduce((x, c) => x + coutAnnuel(c), 0);
  const blocContrats = choix.types.includes('contrats')
    ? `<h2>${t('Contrats')} (${s.contrats.length})${s.contrats.length ? ` · ${html(formatMontant(budget))} ${t('par an')}` : ''}</h2>${
        s.contrats.length
          ? `<table><tr><th>${t('Contrat')}</th>${colQui ? `<th>${t('Espace / société')}</th>` : ''}<th>${t('Fournisseur')}</th><th>${t('Montant')}</th><th>${t('Coût annuel')}</th><th>${t('Échéance')}</th><th>${t('Résilier avant le')}</th><th>${t('Statut')}</th></tr>
${s.contrats
  .map((c) => {
    const l = dateLimiteResiliation(c);
    const st = statutContrat(c);
    return `<tr><td><b>${html(c.nom)}</b><br><span class="doux">${html(libCategorie(c.categorie))}${c.reference ? ` · ${html(c.reference)}` : ''}</span></td>${colQui ? `<td>${html(qui(c))}</td>` : ''}<td>${html(c.partenaire)}</td><td>${c.montant != null ? `${html(formatMontant(c.montant))}<br><span class="doux">${html(PERIODICITE[c.periodicite]?.() ?? '')}</span>` : '—'}</td><td>${c.montant != null ? html(formatMontant(coutAnnuel(c))) : '—'}</td><td>${j(c.dateFin)}</td><td class="${st === 'a_surveiller' ? 'bientot' : ''}">${l ? j(l.toISOString()) : '—'}</td><td>${html(LIBELLES_STATUT[st])}</td></tr>`;
  })
  .join('\n')}</table>`
          : `<p class="doux">${t('Aucun contrat.')}</p>`
      }`
    : '';

  const resume = [
    choix.inclure === 'tout' ? t('Toutes les fiches, historique compris') : t('Fiches en cours'),
    enRetard ? `<span class="retard">${html(t('{n} alerte(s) en retard', { n: enRetard }))}</span>` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const page = pageA4(
    titre,
    `${ctx.logos?.length ? `<div style="display:flex;gap:10px;margin-bottom:8px">${ctx.logos.map((l) => `<img src="${html(l)}" alt="" style="height:44px;max-width:140px;object-fit:contain">`).join('')}</div>` : ''}<h1>${html(titre)}</h1>
<p class="doux">${html(t('Édité le {date} à {heure}', { date: maintenant.toLocaleDateString(loc), heure: maintenant.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }) }))} · ${resume}</p>
${blocAlertes}${blocRdv}${blocContrats}`,
  );
  // Tableaux larges : page à l'italienne, marges réduites ; les en-têtes se répètent sur chaque page
  return page
    .replace('@page { size: A4; margin: 20mm; }', '@page { size: A4 landscape; margin: 12mm; } thead, tr:first-child { break-inside: avoid; } tr { break-inside: avoid; }')
    .replace('font-size: 11.5pt;', 'font-size: 10.5pt;');
}

/** Nom de fichier lisible : mon-agenda-alertes-2026-12-16.xlsx */
export function nomFichierExport(choix: ChoixExport, ext: 'xlsx' | 'pdf', maintenant = new Date()) {
  const quoi = choix.types.length === 1 ? { alertes: 'alertes', rendezVous: 'rendez-vous', contrats: 'contrats' }[choix.types[0]] : 'fiches';
  const jour = `${maintenant.getFullYear()}-${String(maintenant.getMonth() + 1).padStart(2, '0')}-${String(maintenant.getDate()).padStart(2, '0')}`;
  return `mon-agenda-${quoi}-${jour}.${ext}`;
}
