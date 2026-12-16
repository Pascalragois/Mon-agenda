import { libellePeriodicite } from './controles';
import { coutAnnuel, dateLimiteResiliation, formatMontant, LIBELLES_STATUT, statutContrat } from './contrats';
import { html, pageA4 } from './pageHtml';
import { categorie as infoCategorie } from './nomenclature';
import type { Alerte, Contrat } from './types';

/** Un contrôle « bientôt » : dans les 30 jours. */
export const JOURS_BIENTOT = 30;

export type EtatControle = 'retard' | 'bientot' | 'ok';

export const LIBELLES_ETAT: Record<EtatControle, string> = { retard: 'En retard', bientot: 'Bientôt', ok: 'À jour' };
export const COULEURS_ETAT: Record<EtatControle, string> = { retard: '#DC2626', bientot: '#D97706', ok: '#15803D' };

const debutJour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export const joursRestants = (iso: string, maintenant = new Date()) => Math.round((debutJour(new Date(iso)) - debutJour(maintenant)) / 86_400_000);

export function etatControle(a: Alerte, maintenant = new Date()): EtatControle {
  const j = joursRestants(a.date, maintenant);
  return j < 0 ? 'retard' : j <= JOURS_BIENTOT ? 'bientot' : 'ok';
}

export type Bilan = { total: number; ok: number; bientot: number; retard: number; /** % de contrôles non en retard */ taux: number | null };

export function bilan(controles: Alerte[], maintenant = new Date()): Bilan {
  const b = { total: controles.length, ok: 0, bientot: 0, retard: 0 };
  for (const a of controles) b[etatControle(a, maintenant)]++;
  return { ...b, taux: b.total ? Math.round(((b.total - b.retard) / b.total) * 100) : null };
}

export type GroupeService = { service: string; contrats: Contrat[]; controles: Alerte[]; bilan: Bilan };

/** Texte du taux : « 100 % à jour », « 67 % à jour ». */
export const libelleTaux = (b: Bilan) => (b.taux == null ? 'Aucun contrôle' : `${b.taux} % à jour`);

/** Registre imprimable (PDF) : synthèse, puis contrôles et contrats par service, avec l'historique des contrôles. */
export function pageRegistre(o: { entreprise: string; filtre: string; groupes: GroupeService[]; maintenant?: Date }) {
  const maintenant = o.maintenant ?? new Date();
  const d = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '—');
  const tous = o.groupes.flatMap((g) => g.controles);
  const global = bilan(tous, maintenant);
  const budget = o.groupes.flatMap((g) => g.contrats).reduce((t, c) => t + coutAnnuel(c), 0);
  const titre = `Registre des contrôles et contrats${o.entreprise ? ` — ${o.entreprise}` : ''}`;

  const synthese = `<table><tr><th>Service</th><th>Contrôles</th><th>À jour</th><th>Bientôt (≤ ${JOURS_BIENTOT} j)</th><th>En retard</th><th>Taux</th><th>Contrats</th><th>Coût annuel</th></tr>
${o.groupes
  .map(
    (g) =>
      `<tr><td>${html(g.service)}</td><td>${g.bilan.total}</td><td class="ok">${g.bilan.ok}</td><td class="${g.bilan.bientot ? 'bientot' : ''}">${g.bilan.bientot}</td><td class="${g.bilan.retard ? 'retard' : ''}">${g.bilan.retard}</td><td>${g.bilan.taux == null ? '—' : `${g.bilan.taux} %`}</td><td>${g.contrats.length}</td><td>${formatMontant(g.contrats.reduce((t, c) => t + coutAnnuel(c), 0))}</td></tr>`,
  )
  .join('\n')}
<tr><th>Total</th><th>${global.total}</th><th>${global.ok}</th><th>${global.bientot}</th><th>${global.retard}</th><th>${global.taux == null ? '—' : `${global.taux} %`}</th><th>${o.groupes.reduce((t, g) => t + g.contrats.length, 0)}</th><th>${formatMontant(budget)}</th></tr></table>`;

  const sections = o.groupes
    .map((g) => {
      const controles = g.controles.length
        ? `<h3>Contrôles obligatoires</h3><table><tr><th>Contrôle</th><th>Équipement</th><th>Organisme</th><th>Périodicité</th><th>Dernier fait</th><th>Prochain avant le</th><th>État</th><th>Suivi par</th></tr>
${g.controles
  .map((a) => {
    const e = etatControle(a, maintenant);
    const hist = (a.historique ?? []).slice(-3).reverse().map((h) => `${d(h.fait)}${h.par ? ` (${html(h.par)})` : ''}${h.pv ? ' · PV' : ''}`).join('<br>');
    return `<tr><td>${html(a.titre)}<br><span class="doux">${html(infoCategorie(a.categorie).libelle)}</span></td><td>${html(a.equipement ?? '')}</td><td>${html(a.organisme ?? '')}</td><td>${html(libellePeriodicite(a.periodiciteMois))}</td><td>${hist || d(a.dernierControle)}</td><td>${d(a.date)}</td><td class="${e === 'retard' ? 'retard' : e === 'bientot' ? 'bientot' : 'ok'}">${LIBELLES_ETAT[e]}${e === 'retard' ? ` (${-joursRestants(a.date, maintenant)} j)` : ''}</td><td>${html(a.responsable ?? '—')}</td></tr>`;
  })
  .join('\n')}</table>`
        : '';
      const contrats = g.contrats.length
        ? `<h3>Contrats</h3><table><tr><th>Contrat</th><th>Fournisseur</th><th>Coût annuel</th><th>Échéance</th><th>Résilier avant le</th><th>Statut</th><th>Suivi par</th></tr>
${g.contrats
  .map((c) => {
    const l = dateLimiteResiliation(c);
    return `<tr><td>${html(c.nom)}</td><td>${html(c.partenaire)}</td><td>${c.montant != null ? formatMontant(coutAnnuel(c)) : '—'}</td><td>${d(c.dateFin)}</td><td>${l ? d(l.toISOString()) : '—'}</td><td>${html(LIBELLES_STATUT[statutContrat(c)])}</td><td>${html(c.responsable ?? '—')}</td></tr>`;
  })
  .join('\n')}</table>`
        : '';
      return `<h2>${html(g.service)} — ${html(libelleTaux(g.bilan))}</h2>${controles}${contrats}`;
    })
    .join('\n');

  return pageA4(
    titre,
    `<h1>${html(titre)}</h1>
<p class="doux">Édité le ${maintenant.toLocaleDateString('fr-FR')} à ${maintenant.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · ${html(o.filtre)} · ${global.retard ? `<span class="retard">${global.retard} contrôle(s) en retard</span>` : 'aucun contrôle en retard'}</p>
<h2>Synthèse</h2>${synthese}${sections}`,
  );
}
