import { estControle, libellePeriodicite, passagesControles, type PassageFait } from './controles';
import { coutAnnuel, dateLimiteResiliation, formatMontant, statutContrat } from './contrats';
import { economieResiliation } from './enjeu';
import { locale, t } from './i18n';
import { categorie as infoCategorie } from './nomenclature';
import { html, pageA4 } from './pageHtml';
import type { Alerte, Contrat } from './types';

export type LigneService = { service: string; faits: number; aTemps: number; avecPv: number; enRetard: number };

export type RapportAnnuel = {
  annee: number;
  /** Année en cours : les chiffres s'arrêtent à aujourd'hui. */
  enCours: boolean;
  passages: PassageFait[];
  aTemps: number;
  ponctualite: number | null;
  retardMoyen: number | null;
  avecPv: number;
  enRetard: Alerte[];
  resilies: Contrat[];
  economies: number;
  contratsActifs: number;
  budget: number;
  aPrevoir: { controles: Alerte[]; contrats: { contrat: Contrat; limite: Date }[] };
  parService: LigneService[];
};

const pct = (n: number, sur: number) => (sur ? Math.round((n / sur) * 100) : null);

/**
 * Bilan d'une année pour la direction : contrôles effectués (à temps, en retard, PV joints),
 * contrats résiliés et économies, points d'attention, échéances de l'année suivante.
 * `alertes` et `contrats` = les fiches Pro du périmètre (une société ou le groupe), terminées comprises.
 */
export function rapportAnnuel(o: {
  annee: number;
  alertes: Alerte[];
  contrats: Contrat[];
  serviceDe: (f: Alerte | Contrat) => string;
  maintenant?: Date;
}): RapportAnnuel {
  const maintenant = o.maintenant ?? new Date();
  const dans = (iso: string | null | undefined, annee: number) => !!iso && new Date(iso).getFullYear() === annee;
  const controles = o.alertes.filter((a) => estControle(a.categorie));
  const passages = passagesControles(controles).filter((p) => dans(p.fait, o.annee));
  const enRetard = controles.filter((a) => !a.terminee && new Date(a.date) < maintenant).sort((a, b) => a.date.localeCompare(b.date));
  const enRetardFaits = passages.filter((p) => !p.aTemps);
  const resilies = o.contrats.filter((c) => dans(c.resiliationEnvoyeeLe, o.annee));
  const actifs = o.contrats.filter((c) => statutContrat(c) !== 'expire' && !c.resiliationEnvoyeeLe);
  const suivante = o.annee + 1;
  const services = [...new Set([...passages.map((p) => o.serviceDe(p.alerte)), ...enRetard.map(o.serviceDe)])].sort((a, b) => a.localeCompare(b));
  return {
    annee: o.annee,
    enCours: maintenant.getFullYear() === o.annee,
    passages,
    aTemps: passages.length - enRetardFaits.length,
    ponctualite: pct(passages.length - enRetardFaits.length, passages.length),
    retardMoyen: enRetardFaits.length ? Math.round(enRetardFaits.reduce((s, p) => s + p.joursRetard, 0) / enRetardFaits.length) : null,
    avecPv: passages.filter((p) => p.pv).length,
    enRetard,
    resilies,
    economies: resilies.reduce((s, c) => s + economieResiliation(c), 0),
    contratsActifs: actifs.length,
    budget: actifs.reduce((s, c) => s + coutAnnuel(c), 0),
    aPrevoir: {
      controles: controles.filter((a) => !a.terminee && dans(a.date, suivante)).sort((a, b) => a.date.localeCompare(b.date)),
      contrats: actifs
        .map((contrat) => ({ contrat, limite: dateLimiteResiliation(contrat) }))
        .filter((x): x is { contrat: Contrat; limite: Date } => !!x.limite && x.limite.getFullYear() === suivante)
        .sort((a, b) => a.limite.getTime() - b.limite.getTime()),
    },
    parService: services.map((service) => {
      const ps = passages.filter((p) => o.serviceDe(p.alerte) === service);
      return {
        service,
        faits: ps.length,
        aTemps: ps.filter((p) => p.aTemps).length,
        avecPv: ps.filter((p) => p.pv).length,
        enRetard: enRetard.filter((a) => o.serviceDe(a) === service).length,
      };
    }),
  };
}

/** Rapport annuel imprimable (PDF), pour la direction, l'assureur ou un audit. */
export function pageRapportAnnuel(r: RapportAnnuel, o: { entreprise: string; logos?: string[]; maintenant?: Date }) {
  const maintenant = o.maintenant ?? new Date();
  const d = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(locale()) : '—');
  const titre = o.entreprise
    ? t('Rapport annuel {annee} — {entreprise}', { annee: r.annee, entreprise: o.entreprise })
    : t('Rapport annuel {annee}', { annee: r.annee });
  const nomControle = (a: Alerte) => `${html(a.titre)}${a.equipement ? `<br><span class="doux">${html(a.equipement)}</span>` : ''}`;
  const valeur = (n: number | null, suffixe = '') => (n == null ? '—' : `${n}${suffixe}`);

  const synthese = `<table>
<tr><th>${t('Contrôles effectués')}</th><td>${r.passages.length}</td></tr>
<tr><th>${t('Faits à temps')}</th><td class="${r.ponctualite != null && r.ponctualite < 100 ? 'bientot' : 'ok'}">${r.aTemps} (${valeur(r.ponctualite, ' %')})</td></tr>
<tr><th>${t('Retard moyen des contrôles faits en retard')}</th><td>${r.retardMoyen == null ? '—' : t('{n} j', { n: r.retardMoyen })}</td></tr>
<tr><th>${t('Procès-verbal joint')}</th><td>${r.avecPv} / ${r.passages.length}</td></tr>
<tr><th>${t('Contrôles en retard aujourd’hui')}</th><td class="${r.enRetard.length ? 'retard' : 'ok'}">${r.enRetard.length}</td></tr>
<tr><th>${t('Contrats résiliés à temps')}</th><td>${r.resilies.length}${r.economies ? ` · ${html(t('{montant} évités', { montant: formatMontant(r.economies) }))}` : ''}</td></tr>
<tr><th>${t('Contrats en cours')}</th><td>${r.contratsActifs} · ${html(t('{montant} par an', { montant: formatMontant(r.budget) }))}</td></tr>
</table>`;

  const parService = r.parService.length
    ? `<h2>${t('Par service')}</h2><table><tr><th>${t('Service')}</th><th>${t('Effectués')}</th><th>${t('À temps')}</th><th>${t('PV joint')}</th><th>${t('En retard aujourd’hui')}</th></tr>
${r.parService.map((s) => `<tr><td>${html(s.service)}</td><td>${s.faits}</td><td>${s.aTemps}${s.faits ? ` (${pct(s.aTemps, s.faits)} %)` : ''}</td><td>${s.avecPv}</td><td class="${s.enRetard ? 'retard' : ''}">${s.enRetard}</td></tr>`).join('\n')}</table>`
    : '';

  const registre = r.passages.length
    ? `<h2>${t('Contrôles effectués en {annee}', { annee: r.annee })}</h2><table><tr><th>${t('Fait le')}</th><th>${t('Contrôle')}</th><th>${t('Catégorie')}</th><th>${t('Organisme')}</th><th>${t('Prévu le')}</th><th>${t('Délai')}</th><th>${t('Par')}</th><th>${t('PV')}</th></tr>
${r.passages
  .map(
    (p) =>
      `<tr><td>${d(p.fait)}</td><td>${nomControle(p.alerte)}</td><td>${html(t(infoCategorie(p.alerte.categorie).libelle))}</td><td>${html(p.organisme ?? p.alerte.organisme ?? '')}</td><td>${d(p.prevu)}</td><td class="${p.aTemps ? 'ok' : 'retard'}">${p.aTemps ? html(t('À temps')) : html(t('{n} j de retard', { n: p.joursRetard }))}</td><td>${html(p.par ?? '—')}</td><td>${p.pv ? html(t('Oui')) : '—'}</td></tr>`,
  )
  .join('\n')}</table>`
    : `<h2>${t('Contrôles effectués en {annee}', { annee: r.annee })}</h2><p class="doux">${t('Aucun contrôle enregistré comme effectué cette année-là.')}</p>`;

  const resilies = r.resilies.length
    ? `<h2>${t('Contrats résiliés en {annee}', { annee: r.annee })}</h2><table><tr><th>${t('Contrat')}</th><th>${t('Fournisseur')}</th><th>${t('Lettre envoyée le')}</th><th>${t('Montant évité')}</th></tr>
${r.resilies.map((c) => `<tr><td>${html(c.nom)}</td><td>${html(c.partenaire)}</td><td>${d(c.resiliationEnvoyeeLe)}</td><td>${economieResiliation(c) ? formatMontant(economieResiliation(c)) : '—'}</td></tr>`).join('\n')}</table>`
    : '';

  const attention = r.enRetard.length
    ? `<h2>${t('Points d’attention')}</h2><table><tr><th>${t('Contrôle')}</th><th>${t('Organisme')}</th><th>${t('Prévu le')}</th><th>${t('Retard')}</th><th>${t('Suivi par')}</th></tr>
${r.enRetard.map((a) => `<tr><td>${nomControle(a)}</td><td>${html(a.organisme ?? '')}</td><td>${d(a.date)}</td><td class="retard">${html(t('{n} j', { n: Math.floor((maintenant.getTime() - new Date(a.date).getTime()) / 86_400_000) }))}</td><td>${html(a.responsable ?? '—')}</td></tr>`).join('\n')}</table>`
    : '';

  const suivante = r.annee + 1;
  const aPrevoir =
    r.aPrevoir.controles.length + r.aPrevoir.contrats.length
      ? `<h2>${t('À prévoir en {annee}', { annee: suivante })}</h2>${
          r.aPrevoir.controles.length
            ? `<h3>${t('Contrôles')}</h3><table><tr><th>${t('Avant le')}</th><th>${t('Contrôle')}</th><th>${t('Organisme')}</th><th>${t('Périodicité')}</th></tr>
${r.aPrevoir.controles.map((a) => `<tr><td>${d(a.date)}</td><td>${nomControle(a)}</td><td>${html(a.organisme ?? '')}</td><td>${html(libellePeriodicite(a.periodiciteMois))}</td></tr>`).join('\n')}</table>`
            : ''
        }${
          r.aPrevoir.contrats.length
            ? `<h3>${t('Contrats : dates limites de résiliation')}</h3><table><tr><th>${t('Résilier avant le')}</th><th>${t('Contrat')}</th><th>${t('Fournisseur')}</th><th>${t('Coût annuel')}</th></tr>
${r.aPrevoir.contrats.map(({ contrat: c, limite }) => `<tr><td>${d(limite.toISOString())}</td><td>${html(c.nom)}</td><td>${html(c.partenaire)}</td><td>${c.montant != null ? formatMontant(coutAnnuel(c)) : '—'}</td></tr>`).join('\n')}</table>`
            : ''
        }`
      : '';

  const periode = r.enCours
    ? t('Du 1er janvier au {date}', { date: maintenant.toLocaleDateString(locale()) })
    : t('Du 1er janvier au 31 décembre {annee}', { annee: r.annee });
  return pageA4(
    titre,
    `${o.logos?.length ? `<div style="display:flex;gap:10px;margin-bottom:8px">${o.logos.map((l) => `<img src="${html(l)}" alt="" style="height:48px;max-width:140px;object-fit:contain">`).join('')}</div>` : ''}<h1>${html(titre)}</h1>
<p class="doux">${html(periode)} · ${html(t('Édité le {date}', { date: maintenant.toLocaleDateString(locale()) }))}</p>
<h2>${t('Synthèse')}</h2>${synthese}${parService}${attention}${registre}${resilies}${aPrevoir}
<p class="doux" style="margin-top:18px">${html(t('Établi avec Reminder à partir des fiches, des dates de contrôle et des procès-verbaux enregistrés.'))}</p>`,
  );
}
