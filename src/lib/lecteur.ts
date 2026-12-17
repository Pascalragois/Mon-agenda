/**
 * Lecteur automatique de documents texte (sans réseau) et règles de complément.
 *
 * - `lireTexte` : lit un texte collé (contrat, facture, invitation, consigne) et en tire une Extraction :
 *   fournisseur (Free, EDF, AXA…), catégorie, dates de début / échéance, préavis, date limite de résiliation,
 *   montant, référence, date et lieu d'un événement.
 * - `completerExtraction` : complète une Extraction (de Claude ou locale) avec les règles de résiliation connues.
 *
 * Utilisé par l'app quand le serveur est injoignable, et par le serveur quand Claude n'est pas configuré.
 */
import { avantPreavis } from './dates';
import { langue, locale, t, tx } from './i18n';
import { estPhrase, lirePhrase } from './phrase';
import { ajouterMois as ajouterMoisControle, estControle, reconnaitreControle, reconnaitreOrganisme, regleControle, type RegleControle } from './controles';
import { preciserCategorie, reconnaitreFournisseur, regleResiliation } from './fournisseurs';
import { categorie as infoCategorie, codesDeLEspace, type Espace } from './nomenclature';
import { dureeGarantie, PAPIERS, reconnaitrePapier, traduirePapier, type ReglePapier } from './papiers';
import type { Extraction, Periodicite } from './types';

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];

const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

type DateTrouvee = { date: Date; heure: boolean; anneeDeduite: boolean; index: number; fin: number };

const deux = (n: number) => String(n).padStart(2, '0');
function versTexte(d: Date, heure = false) {
  const j = `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
  return heure ? `${j}T${deux(d.getHours())}:${deux(d.getMinutes())}` : j;
}

function ajouterMois(d: Date, n: number) {
  const r = new Date(d);
  r.setMonth(r.getMonth() + n);
  return r;
}

function ajouterJours(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

/** Toutes les dates du texte (« 01/07/2027 », « 1er juillet 2027 », « samedi 4 juillet à 15h »). */
export function trouverDates(texte: string, aujourdhui: Date): DateTrouvee[] {
  const bas = sansAccents(texte).toLowerCase();
  const trouvees: DateTrouvee[] = [];
  const ajouter = (index: number, fin: number, j: number, m: number, a: number | null) => {
    let annee = a ?? aujourdhui.getFullYear();
    if (annee < 100) annee += 2000;
    let d = new Date(annee, m, j, 9, 0);
    if (d.getMonth() !== m || j < 1) return; // date impossible (31/02…)
    if (a === null && d < new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate())) {
      d = new Date(annee + 1, m, j, 9, 0);
    }
    // Heure juste après la date : « à 15h », « 15h30 », « 15:30 »
    const apres = bas.slice(fin, fin + 30).match(/^[^.\n]{0,15}?\b(\d{1,2})\s*(?:h|:)\s*(\d{2})?\b/);
    let heure = false;
    if (apres && +apres[1] < 24) {
      d.setHours(+apres[1], apres[2] ? +apres[2] : 0);
      heure = true;
    }
    trouvees.push({ date: d, heure, anneeDeduite: a === null, index, fin });
  };

  for (const m of bas.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g)) {
    ajouter(m.index!, m.index! + m[0].length, +m[1], +m[2] - 1, +m[3]);
  }
  // Passeport, carte d'identité : « 17 11 2035 »
  for (const m of bas.matchAll(/(?<!\d ?)(\d{2}) (\d{2}) ((?:19|20)\d{2})\b/g)) {
    ajouter(m.index!, m.index! + m[0].length, +m[1], +m[2] - 1, +m[3]);
  }
  const mois = MOIS.join('|');
  for (const m of bas.matchAll(new RegExp(`\\b(1er|\\d{1,2})\\s+(${mois})\\b(?:\\s+(\\d{4}))?`, 'g'))) {
    ajouter(m.index!, m.index! + m[0].length, m[1] === '1er' ? 1 : +m[1], MOIS.indexOf(m[2]), m[3] ? +m[3] : null);
  }
  return trouvees.sort((a, b) => a.index - b.index);
}

type Role = 'debut' | 'fin' | 'limite' | 'reponse' | 'rendu' | 'evenement';

const INDICES: { role: Role; motif: RegExp }[] = [
  { role: 'limite', motif: /resili\w*|denonc\w*|au plus tard/g },
  { role: 'reponse', motif: /repon(?:se|dre)|rsvp|confirmer (?:votre|ta) presence/g },
  {
    role: 'fin',
    motif: /echeance|date anniversaire|renouvel\w*|reconduction|reconduit|fin (?:de (?:la periode d'|l')|d')?engagement|expire\w*|jusqu'au|prend fin|terme du contrat|valable jusqu/g,
  },
  { role: 'debut', motif: /effet|debut|souscri\w*|a compter d|depuis le|activation|mise en service|signe le|date de signature|adhesion/g },
  { role: 'rendu', motif: /rendre|remettre|a faire pour|pour le|deposer|envoyer|a renvoyer/g },
];

/** Rôle d'une date : l'indice le plus proche dans les 80 caractères qui précèdent. */
function roleDe(bas: string, d: DateTrouvee): Role {
  const debut = Math.max(0, d.index - 80);
  const avant = bas.slice(debut, d.index);
  let meilleur: { role: Role; pos: number } | null = null;
  for (const { role, motif } of INDICES) {
    for (const m of avant.matchAll(motif)) {
      if (!meilleur || m.index! > meilleur.pos) meilleur = { role, pos: m.index! };
    }
  }
  return meilleur?.role ?? 'evenement';
}

const compte = (bas: string, motif: RegExp) => (bas.match(motif) ?? []).length;

function natureDe(bas: string, fournisseur: boolean): Extraction['nature'] {
  const contrat = compte(bas, /contrat|abonnement|forfait|police|souscri|echeance|engagement|resili|assur|mensualite|prelevement|tarif|conditions (generales|particulieres)|avenant|\bbail\b|\bbaux\b|loyer|bailleur|preneur/g);
  const invitation = compte(bas, /invit|mariage|anniversaire|bapteme|communion|pacs|fete|soiree|vin d'honneur|cocktail|salon|seminaire|conference|afterwork/g);
  const devoir = compte(bas, /devoir|expose|a rendre|exercice|controle|interro|dossier a|formulaire|a faire|declaration|relancer|livrable/g);
  const rdv = compte(bas, /rendez-vous|\brdv\b|consultation|docteur|\bdr\b|cabinet|dentiste|medecin|\bappointment\b|\bdoctor\b|\bdentist\b|\bcita\b|\bmedico\b|\bdentista\b|\bconsulta\b/g);
  if ((fournisseur && contrat >= 1) || contrat >= 2) return 'contrat';
  if (invitation > 0) return 'invitation';
  if (devoir > 0) return 'rappel';
  if (rdv > 0) return 'rendez_vous';
  if (contrat > 0 || fournisseur) return 'contrat';
  return 'rappel';
}

function premier(bas: string, regles: [RegExp, string][], parDefaut: string) {
  return regles.find(([m]) => m.test(bas))?.[1] ?? parDefaut;
}

function categorieDe(nature: Extraction['nature'], bas: string, espace: Espace): string {
  const pro = espace === 'pro';
  if (nature === 'invitation') {
    return pro
      ? premier(bas, [[/salon|foire/, 'EVP-SAL'], [/seminaire|conference/, 'EVP-SEM'], [/soiree|afterwork|cocktail/, 'EVP-SOI']], 'EVP-AUT')
      : premier(
          bas,
          [
            [/mariage|pacs|vin d'honneur/, 'EVT-MAR'],
            [/anniversaire/, 'EVT-ANN'],
            [/bapteme|communion/, 'EVT-BAP'],
            [/naissance/, 'EVT-NAI'],
            [/obseques|deces/, 'EVT-DEU'],
            [/fete|soiree/, 'EVT-FET'],
          ],
          'EVT-AUT',
        );
  }
  if (nature === 'rendez_vous') {
    return pro ? premier(bas, [[/client|prospect/, 'CLI-RDV']], 'PRJ-REU') : premier(bas, [[/docteur|\bdr\b|medecin|dentiste|consultation/, 'SAN-RDV']], 'DIV-AUT');
  }
  if (nature === 'rappel') {
    return pro
      ? premier(
          bas,
          [
            [/note de frais/, 'RHA-FRA'],
            [/devis|relance/, 'CLI-DEV'],
            [/formation/, 'RHA-FOR'],
            [/conges|absence/, 'RHA-CON'],
            [/facture.*(payer|regler)|a payer/, 'FOU-FAC'],
            [/facture/, 'CLI-FAC'],
            [/livrable/, 'PRJ-LIV'],
            [/reunion/, 'PRJ-REU'],
          ],
          'DIV-AUT',
        )
      : premier(
          bas,
          [
            [/controle|examen|interro|partiel|bac\b|brevet/, 'EDU-EXA'],
            [/devoir|expose|a rendre|exercice|dissertation/, 'EDU-DEV'],
            [/inscription/, 'EDU-INS'],
            [/impot|declaration de revenus/, 'ADM-IMP'],
            [/passeport|carte d'identite|permis/, 'ADM-PAP'],
            [/vaccin/, 'SAN-VAC'],
          ],
          'DIV-AUT',
        );
  }
  return pro ? 'FOU-PRE' : 'DIV-AUT';
}

/** Montants à ne jamais prendre pour le prix : capital social, dépôt de garantie, droit d'entrée… */
const PAS_UN_PRIX_AVANT = /(capital(?: social)?(?: de)?|depot de garantie(?: de)?|droit d'entree|pas-de-porte|taxe d'amenagement|indemnite\w*|penalite\w*|amende|franchise|plafond|valeur (?:assuree|a neuf)|caution|frais de dossier)[^.\n€]{0,40}$/;
const PAS_UN_PRIX_APRES = /^[^.\n]{0,40}(depot de garantie|droit d'entree|pas-de-porte|de capital)/;
/** Mots qui annoncent le prix payé (le plus proche avant le montant l'emporte). */
const PRIX = /loyer|lo\W{0,3}e?r mensuel|redevance|mensualite|cotisation|prime (?:annuelle|mensuelle|ttc|totale)|abonnement|forfait|prix|tarif|montant (?:du|de la|de l'|mensuel|annuel|total)|a payer|total ttc|net a payer/g;

function montantDe(bas: string): { montant: number; periodicite: Periodicite | null } | null {
  const re = /(\d{1,3}(?:[ .\u202f\u00a0]\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:€|eur(?:os?)?\b)\s*(?:ttc\s*|ht\s*)?(?:(?:\/|par|chaque|tous les)\s*(mois|an|annee|trimestre))?/g;
  type Candidat = { montant: number; periodicite: Periodicite | null; score: number };
  let meilleur: Candidat | null = null;
  for (const m of bas.matchAll(re)) {
    const montant = Number(m[1].replace(/[ .\u202f\u00a0](?=\d{3})/g, '').replace(',', '.'));
    if (!isFinite(montant) || montant <= 0) continue;
    const avant = bas.slice(Math.max(0, m.index! - 220), m.index);
    const apres = bas.slice(m.index! + m[0].length, m.index! + m[0].length + 90);
    if (PAS_UN_PRIX_AVANT.test(avant) || PAS_UN_PRIX_APRES.test(apres)) continue;
    const p = m[2];
    let periodicite: Periodicite | null = p === 'mois' ? 'mensuel' : p === 'trimestre' ? 'trimestriel' : p ? 'annuel' : null;
    // « un loyer mensuel de … », « … payable mensuellement »
    const proche = avant.slice(-120) + ' ' + apres;
    periodicite ??= /mensuel|par mois/.test(proche) ? 'mensuel' : /trimestr/.test(proche) ? 'trimestriel' : /annuel|par an\b/.test(proche) ? 'annuel' : null;
    const mots = [...avant.matchAll(PRIX)];
    const distance = mots.length ? avant.length - mots[mots.length - 1].index! : Infinity;
    const score = (distance < 220 ? 4 - distance / 110 : 0) + (p ? 3 : 0) + (periodicite ? 1 : 0);
    if (!meilleur || score > meilleur.score) meilleur = { montant, periodicite, score };
  }
  if (!meilleur) return null;
  const periodicite: Periodicite | null =
    meilleur.periodicite ?? (/mensuel|par mois|\/mois/.test(bas) ? 'mensuel' : /annuel|par an/.test(bas) ? 'annuel' : /trimestr/.test(bas) ? 'trimestriel' : null);
  return { montant: meilleur.montant, periodicite };
}

function preavisDe(bas: string): number | null {
  const m =
    bas.match(/preavis\s*(?:de\s*|d'au moins\s*|minimum\s*(?:de\s*)?)?(\d+)\s*(jours?|mois)/) ??
    bas.match(/(\d+)\s*(jours?|mois)\s*(?:au moins\s*)?avant\s*(?:la date d'|l')?(?:echeance|renouvellement|reconduction|date anniversaire)/);
  if (!m) return null;
  return m[2].startsWith('mois') ? +m[1] * 30 : +m[1];
}

function referenceDe(texte: string): string | null {
  for (const m of texte.matchAll(
    /(?:^|[^A-Za-zÀ-ÿ])(?:n°|no\.?|num[ée]ro|identifiant|r[ée]f(?:[ée]rence)?\.?)\s*(?:de\s*|d')?(?:contrat|client|ligne|police|abonn[ée]|adh[ée]rent|soci[ée]taire|dossier)?\s*:?\s*([A-Z0-9][A-Z0-9\-/]{4,})/gi,
  )) {
    // « Décret numéro 53-960 », « loi n° 89-462 » : une référence de texte de loi, pas du contrat
    if (/(?:d[ée]cret|loi|ordonnance|arr[êe]t[ée])\s*$/i.test(texte.slice(Math.max(0, m.index! - 20), m.index! + 1))) continue;
    // Une référence contient au moins un chiffre (« no uveau » n'en est pas une)
    if (!/\d/.test(m[1])) continue;
    return m[1];
  }
  return null;
}

/**
 * Parties d'un bail ou d'une convention : « La Société SCI NOVA GAP …, Ci-après dénommée : LE BAILLEUR ».
 * Le bailleur sert de « fournisseur », le preneur (locataire) dit quelle société du groupe est concernée.
 */
export function partiesDe(texte: string): { bailleur: string | null; preneur: string | null } {
  const noms = [
    ...texte.matchAll(
      /(?:la soci[ée]t[ée]|la sci|la sas|la sarl|la sa|monsieur|madame)\s+([A-ZÀ-Ý0-9][A-Za-zÀ-ÿ0-9&'.\- ]{1,60}?)(?=\s*,|\s+soci[ée]t[ée]|\s+S\.?A\.?S\b|\s+SARL\b|\s+au capital|\s*\()/gi,
    ),
  ].map((m) => ({ nom: m[1].trim(), fin: m.index! + m[0].length, personne: /^(?:monsieur|madame)/i.test(m[0]) }));
  const parties = { bailleur: null as string | null, preneur: null as string | null };
  let debutBloc = 0;
  for (const d of texte.matchAll(/ci-?apr[èe]s\s+d[ée]nomm[ée]e?s?\s*:?\s*([^\n]{0,120}(?:\n[^\n]{0,80})?)/gi)) {
    // Le premier nommé du bloc est la partie ; les suivants la représentent (« représentée par la société … »)
    const bloc = noms.filter((n) => n.fin > Math.max(debutBloc, d.index! - 900) && n.fin <= d.index!);
    debutBloc = d.index! + d[0].length;
    const nom = (bloc.find((n) => !n.personne) ?? bloc[0])?.nom;
    if (!nom) continue;
    const role = sansAccents(d[1]).toLowerCase();
    if (/bailleur|locataire principal|proprietaire/.test(role)) parties.bailleur ??= nom;
    else if (/locataire|preneur|occupant/.test(role)) parties.preneur ??= nom;
  }
  return parties;
}

const MAJ = "[A-ZÉÈÊÀÂÎÔÛÇ][a-zéèêëàâîïôûüç'-]+";

function titreDe(nature: Extraction['nature'], categorie: string, texte: string, partenaire: string | null): { titre: string; organisateurs: string[] } {
  if (nature === 'contrat' && partenaire) {
    return { titre: `${infoCategorie(categorie).libelle.split(' / ')[0]} ${partenaire}`, organisateurs: [] };
  }
  if (nature === 'invitation') {
    const couple = texte.match(new RegExp(`(${MAJ})\\s+(?:et|&)\\s+(${MAJ})`));
    const quoi = infoCategorie(categorie).libelle.split(' / ')[0];
    if (couple && /EVT-MAR|EVT-BAP|EVT-FET/.test(categorie)) {
      return { titre: t('{quoi} de {nom1} et {nom2}', { quoi, nom1: couple[1], nom2: couple[2] }), organisateurs: [couple[1], couple[2]] };
    }
    const de = texte.match(new RegExp(`(?:anniversaire|f[êe]te|bapt[êe]me|communion)\\s+(?:de|d')\\s*(${MAJ})`, 'i'));
    if (de) return { titre: t('{quoi} de {nom}', { quoi, nom: de[1] }), organisateurs: [de[1]] };
  }
  if (nature === 'rappel') {
    const rendre = texte.match(/(?:rendre|remettre|envoyer|renvoyer|d[ée]poser)\s+((?:l[ae']\s?|les |le |un |une |mon |ma |son |sa )?[^.,\n]{3,50}?)(?=\s+(?:pour|avant|le|au plus tard|d'ici)\b|[.,\n]|$)/i);
    if (rendre && !/^(pour|avant|le|au|d'ici)\b/i.test(rendre[1])) return { titre: t('Rendre {quoi}', { quoi: rendre[1].trim() }), organisateurs: [] };
  }
  const ligne = (texte.split('\n').map((l) => l.trim()).find((l) => l.length > 2) ?? t('Document'))
    .split(/\s*(?::|\s-\s|\bà rendre\b|\bpour le\b)/i)[0]
    .trim();
  return { titre: ligne.length > 60 ? ligne.slice(0, 57) + '…' : ligne, organisateurs: [] };
}

function lieuDe(texte: string): string | null {
  const m =
    texte.match(/(?:lieu|adresse)\s*:\s*([^\n]{3,80})/i) ??
    texte.match(/\b((?:mairie|[ée]glise|salle|domaine|ch[âa]teau|restaurant|cabinet|h[ôo]tel|parc des expositions|coll[èe]ge|lyc[ée]e)\b[^,.\n]{0,50})/i);
  return m?.[1].trim() ?? null;
}

const IMMATRICULATION = /\b([A-Z]{2})[- ]?(\d{3})[- ]?([A-Z]{2})\b/;

function equipementDe(texte: string): string | null {
  const immat = texte.match(IMMATRICULATION);
  if (immat) return `${immat[1]}-${immat[2]}-${immat[3]}`;
  const m = texte.match(/(?:[ée]quipement|appareil|mat[ée]riel|machine|d[ée]signation|v[ée]hicule|site|b[âa]timent)\s*(?:contr[ôo]l[ée]|v[ée]rifi[ée])?\s*:\s*([^\n;]{3,60})/i);
  return m?.[1].trim() ?? null;
}

/** « Dernier contrôle le 12/03/2026 par Apave (favorable). » */
function dernierControle(fait: Date, organisme: string | null, resultat: string | null) {
  const v = { date: fait.toLocaleDateString(locale()), organisme: organisme ?? '', resultat: resultat?.toLowerCase() ?? '' };
  if (organisme && resultat) return t('Dernier contrôle le {date} par {organisme} ({resultat}).', v);
  if (organisme) return t('Dernier contrôle le {date} par {organisme}.', v);
  if (resultat) return t('Dernier contrôle le {date} ({resultat}).', v);
  return t('Dernier contrôle le {date}.', v);
}

/** Titre d'un papier d'identité à renouveler. */
const RENOUVELER: Record<string, string> = {
  'ADM-PAS': tx('Renouveler le passeport'),
  'ADM-CNI': tx("Renouveler la carte d'identité"),
  'ADM-PER': tx('Renouveler le permis de conduire'),
  'ADM-SEJ': tx('Renouveler le titre de séjour'),
};

/** Contrôle périodique : contrôle technique, extincteurs, VGP, électricité… */
function lireControle(texte: string, bas: string, aujourdhui: Date, aujourdhuiISO: string, regle: RegleControle): Extraction {
  const points: string[] = [];
  const dates = trouverDates(texte, aujourdhui).map((d) => {
    const avant = bas.slice(Math.max(0, d.index - 60), d.index);
    const indices: [string, RegExp][] = [
      ['circulation', /mise en circulation|immatricul\w*|fabrication|mise en service/g],
      ['prochain', /prochain\w*|avant le|a presenter|limite|jusqu|validite|valable|echeance|au plus tard|a effectuer|a realiser/g],
      ['controle', /controle|verification|visite|intervention|effectue|realise|verifie|passage/g],
    ];
    let role = 'autre';
    let pos = -1;
    for (const [r, motif] of indices) for (const m of avant.matchAll(motif)) if (m.index! > pos) [role, pos] = [r, m.index!];
    return { ...d, role };
  });
  const lue = (r: string) => dates.find((d) => d.role === r)?.date ?? null;
  let fait = lue('controle') ?? dates.find((d) => d.role === 'autre')?.date ?? null;
  let prochaine = lue('prochain');
  if (fait && prochaine && fait > prochaine) [fait, prochaine] = [prochaine, fait];
  if (fait && fait > aujourdhui && !prochaine) {
    // Une seule date, dans le futur : c'est la date du prochain contrôle
    [fait, prochaine] = [null, fait];
  }

  const contreVisite = /contre-visite (?:obligatoire|requise|a effectuer|a presenter)|defavorable/.test(bas) && !/sans contre-visite|pas de contre-visite/.test(bas);
  let resultat: string | null = null;
  if (contreVisite) {
    resultat = t('Défavorable : contre-visite à faire sous 2 mois');
    if (fait) prochaine = ajouterMoisControle(fait, 2);
    points.push(t('Contre-visite obligatoire dans les 2 mois : la date du rappel est celle de la contre-visite.'));
  } else if (/favorable|conforme|aucune (?:anomalie|observation)|sans (?:reserve|observation)/.test(bas)) {
    resultat = /non[- ]conforme|avec (?:reserves|observations)|anomalies? (?:relevees|constatees)/.test(bas) ? t('Observations à lever') : t('Favorable');
  }
  if (!prochaine && fait) {
    prochaine = ajouterMoisControle(fait, regle.periodiciteMois);
    points.push(t('Prochaine date calculée : {n} mois après le contrôle du {date}.', { n: regle.periodiciteMois, date: fait.toLocaleDateString(locale()) }));
  }
  if (!prochaine) points.push(t('Aucune date trouvée : indiquez la date du prochain contrôle.'));
  if (prochaine && prochaine < aujourdhui) points.push(t('Contrôle en retard depuis le {date} : à faire au plus vite.', { date: prochaine.toLocaleDateString(locale()) }));

  const organisme = reconnaitreOrganisme(texte);
  const equipement = equipementDe(texte);
  if (!equipement && /^CTL-(CTV|CTP|POL|TAC)$/.test(regle.categorie)) points.push(t('Immatriculation non trouvée : indiquez le véhicule.'));
  const titre = `${regle.court}${equipement ? ` ${equipement}` : ''}`;
  const resume = [
    fait ? dernierControle(fait, organisme, resultat) : '',
    prochaine ? t('Prochain contrôle avant le {date}.', { date: prochaine.toLocaleDateString(locale()) }) : '',
    regle.regle,
  ]
    .filter(Boolean)
    .join(' ');
  return completerExtraction(
    {
      nature: 'rappel',
      categorie: regle.categorie,
      titre,
      resume,
      date: prochaine ? versTexte(prochaine) : null,
      lieu: null,
      organisateurs: [],
      date_limite_reponse: null,
      contrat: null,
      controle: {
        organisme,
        equipement,
        date_controle: fait ? versTexte(fait) : null,
        prochaine_date: prochaine ? versTexte(prochaine) : null,
        periodicite_mois: regle.periodiciteMois,
        resultat,
      },
      points_a_verifier: points.filter(Boolean),
      fournisseur: organisme,
      moteur: 'local',
    },
    aujourdhuiISO,
  );
}

/**
 * Bande lisible par machine (MRZ) au bas d'un passeport ou d'une carte d'identité récente :
 * … AAMMJJ (naissance) + clé + sexe + AAMMJJ (expiration) + clé. Plus fiable que la zone visuelle.
 */
export function expirationMrz(texte: string): Date | null {
  // La lecture d'une photo confond parfois O et 0, I et 1, S et 5… : on corrige les zones de chiffres
  const chiffres = (z: string) => z.replace(/[OQD]/g, '0').replace(/[IL|]/g, '1').replace(/Z/g, '2').replace(/S/g, '5').replace(/G/g, '6').replace(/T/g, '7').replace(/B/g, '8');
  const cle = (z: string) => [...z].reduce((s, c, i) => s + (c === '<' ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55) * [7, 3, 1][i % 3], 0) % 10;
  const D = '[0-9OQDILZSGTB|]';
  const lignes = texte.toUpperCase().replace(/[ \t]/g, '').replace(/«/g, '<<').split(/\n/);
  let plausible: Date | null = null;
  for (const l of lignes) {
    // Passeport (TD3) : pays (3 lettres), naissance AAMMJJ, clé, sexe, expiration AAMMJJ, clé ; carte (TD1) : naissance en début de ligne
    const m =
      l.match(new RegExp(`[A-Z<]{3}(${D}{6})(${D})[MFX<](${D}{6})(${D})`)) ?? l.match(new RegExp(`^(${D}{6})(${D})[MFX<](${D}{6})(${D})[A-Z<]{3}`));
    if (!m) continue;
    const exp = chiffres(m[3]);
    const [aa, mm, jj] = [+exp.slice(0, 2), +exp.slice(2, 4), +exp.slice(4, 6)];
    if (!/^\d{6}$/.test(exp) || mm < 1 || mm > 12 || jj < 1 || jj > 31) continue;
    const date = new Date(2000 + aa, mm - 1, jj, 9, 0, 0, 0);
    // Clé de contrôle juste : date sûre ; sinon on la garde faute de mieux
    if (cle(exp) === +chiffres(m[4])) return date;
    plausible ??= date;
  }
  return plausible;
}

/**
 * Papier d'identité (date d'expiration) ou achat (fin de garantie, fin du délai de rétractation).
 * Si seule la date de délivrance ou d'achat figure, l'expiration est calculée avec la durée habituelle.
 */
function lirePapier(texte: string, bas: string, aujourdhui: Date, espace: Espace, regleLue: ReglePapier): Extraction {
  const points: string[] = [];
  const dates = trouverDates(texte, aujourdhui).map((d) => {
    const avant = bas.slice(Math.max(0, d.index - 60), d.index);
    const indices: [string, RegExp][] = [
      ['expiration', /expir\w*|valable jusqu|valid until|fin de validite|date of expiry|\b4b\b|jusqu'au|fin de (?:la )?garantie/g],
      ['depart', /delivr\w*|date of issue|\b4a\b|emis\w*|achat|achete|facture|commande|command\w*|livr\w*|recu|reception|date de vente/g],
      ['naissance', /naissance|ne le|nee le|date of birth/g],
    ];
    let role = 'autre';
    let pos = -1;
    for (const [r, motif] of indices) for (const m of avant.matchAll(motif)) if (m.index! > pos) [role, pos] = [r, m.index!];
    return { ...d, role };
  });
  const utiles = dates.filter((d) => d.role !== 'naissance');
  const lue = (r: string) => utiles.find((d) => d.role === r)?.date ?? null;
  let depart = lue('depart');
  let expiration = lue('expiration') ?? expirationMrz(texte);
  // Une seule date sans indice : dans le futur, c'est l'expiration ; dans le passé, la délivrance ou l'achat
  const autre = utiles.find((d) => d.role === 'autre')?.date ?? null;
  if (!expiration && !depart && autre) {
    if (autre > aujourdhui) expiration = autre;
    else depart = autre;
  }

  let regle = regleLue;
  if (regle.categorie === 'ACH-RET' && depart && ajouterJours(depart, 14) < aujourdhui) {
    // Délai de rétractation passé : on garde la garantie, si le document en parle
    const garantie = traduirePapier(PAPIERS.find((p) => p.categorie === 'ACH-GAR')!);
    if (/garantie/.test(bas)) regle = garantie;
  }

  if (!expiration && depart) {
    if (regle.categorie === 'ACH-RET') {
      expiration = ajouterJours(depart, 14);
      points.push(t('Fin du délai de rétractation calculée : 14 jours après la date du document (comptez à partir de la réception du colis).'));
    } else {
      const duree = regle.categorie === 'ACH-GAR' ? (dureeGarantie(bas) ?? regle.validiteMois) : regle.validiteMois;
      if (duree) {
        expiration = ajouterMois(depart, duree);
        points.push(
          regle.categorie === 'ACH-GAR'
            ? duree % 12 === 0
              ? t("Fin de garantie calculée : {n} an(s) après l'achat du {date}.", { n: duree / 12, date: depart.toLocaleDateString(locale()) })
              : t("Fin de garantie calculée : {n} mois après l'achat du {date}.", { n: duree, date: depart.toLocaleDateString(locale()) })
            : t("Date d'expiration calculée : {n} an(s) après la délivrance. Vérifiez-la sur le document.", { n: duree / 12 }),
        );
      }
    }
  }
  if (!expiration) points.push(t("Date d'expiration non trouvée : indiquez-la."));
  else if (expiration < aujourdhui) points.push(t('Déjà expiré depuis le {date} : à renouveler au plus vite.', { date: expiration.toLocaleDateString(locale()) }));

  const fournisseur = reconnaitreFournisseur(texte);
  const produit = regle.categorie.startsWith('ACH') ? produitDe(texte) : null;
  const titre =
    regle.categorie === 'ACH-GAR'
      ? [t('Fin de garantie'), produit, fournisseur ? `(${fournisseur.nom})` : ''].filter(Boolean).join(' ')
      : regle.categorie === 'ACH-RET'
        ? produit
          ? t('Dernier jour pour retourner {produit}', { produit })
          : t('Dernier jour pour retourner la commande')
        : t(RENOUVELER[regle.categorie] ?? tx('Renouveler {papier}'), { papier: regle.court.toLowerCase() });
  let categorie = regle.categorie;
  if (!codesDeLEspace(espace).includes(categorie)) categorie = espace === 'pro' ? 'RHA-AUT' : 'DIV-AUT';
  return {
    nature: 'rappel',
    categorie,
    titre,
    resume: [
      expiration
        ? regle.categorie.startsWith('ACH')
          ? t('Jusqu’au {date}.', { date: expiration.toLocaleDateString(locale()) })
          : t('Expire le {date}.', { date: expiration.toLocaleDateString(locale()) })
        : '',
      regle.conseil,
    ]
      .filter(Boolean)
      .join(' '),
    date: expiration ? versTexte(expiration) : null,
    lieu: null,
    organisateurs: [],
    date_limite_reponse: null,
    contrat: null,
    points_a_verifier: points,
    fournisseur: fournisseur?.nom ?? null,
    moteur: 'local',
  };
}

/** Désignation du produit sur une facture : la ligne qui suit « Article », « Produit », « Désignation ». */
function produitDe(texte: string): string | null {
  const m = texte.match(/(?:article|produit|d[ée]signation|appareil)\s*:\s*([^\n€]{3,60})/i);
  if (!m) return null;
  // On s'arrête à la fin de la phrase ou à un séparateur « - »
  const nom = m[1].split(/\.\s|\s[-–]\s|\s{2,}/)[0].trim().replace(/[\s.,;-]+$/, '');
  return nom.length >= 3 ? nom : null;
}

/** « le samedi 4 juillet 2026 à 15h » */
function quand(d: Date, heure: boolean) {
  const date = d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (!heure) return t('le {date}', { date });
  const h =
    langue() === 'fr' ? `${d.getHours()}h${deux(d.getMinutes()).replace('00', '')}` : d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  return t('le {date} à {heure}', { date, heure: h });
}

/** Lecture d'un texte par règles (sans IA). */
/** Lecture par les règles ; le texte lu est gardé (société citée dans le document…). */
export function lireTexte(texte: string, aujourdhuiISO: string, espace: Espace = 'perso'): Extraction {
  return { ...lireTexteSansSource(texte, aujourdhuiISO, espace), texte_lu: texte.slice(0, 60_000) };
}

function lireTexteSansSource(texte: string, aujourdhuiISO: string, espace: Espace): Extraction {
  const aujourdhui = new Date(`${aujourdhuiISO}T12:00:00`);
  const bas = sansAccents(texte).toLowerCase();
  const ctl = reconnaitreControle(bas);
  if (ctl) return lireControle(texte, bas, aujourdhui, aujourdhuiISO, ctl);
  const papier = reconnaitrePapier(bas) ?? (/^p<[a-z<]{3}/m.test(bas.replace(/[ \t]/g, '')) && expirationMrz(texte) ? reconnaitrePapier('passeport') : null);
  if (papier) return lirePapier(texte, bas, aujourdhui, espace, papier);
  const fournisseur = reconnaitreFournisseur(texte);
  let nature = natureDe(bas, !!fournisseur);
  const points: string[] = [];
  // Phrase courte tapée ou dictée : « Dentiste mardi à 15h », « rappelle-moi de payer la cantine demain »
  const maintenant = versTexte(new Date()) === aujourdhuiISO ? new Date() : aujourdhui;
  const phrase = nature !== 'contrat' && estPhrase(texte) ? lirePhrase(texte, maintenant) : null;
  if (phrase?.heure && nature === 'rappel' && /reunion|rendez|\brdv\b|dejeuner|diner|apero|visite|entretien|seance|consultation|coiffeur|kine|osteo|meeting|appointment|lunch|dinner|interview|haircut|\bcita\b|almuerzo|\bcena\b|entrevista|peluqueria|consulta/.test(bas)) {
    nature = 'rendez_vous';
  }

  let categorie =
    nature === 'contrat'
      ? (preciserCategorie(bas, fournisseur?.categorie ?? null) ?? categorieDe(nature, bas, espace))
      : categorieDe(nature, bas, espace);
  // Bail : « Locaux & bail » en Pro, « Logement » en Perso
  if (espace === 'pro' && categorie === 'LOG-BAIL') categorie = 'LOC-AUT';
  if (espace !== 'pro' && categorie.startsWith('LOC-')) categorie = 'LOG-BAIL';
  if (!codesDeLEspace(espace).includes(categorie))
    categorie = espace === 'pro' ? (nature === 'contrat' ? 'FOU-PRE' : 'DIV-AUT') : categorie.startsWith('CTL-') ? 'CTL-AUT' : 'DIV-AUT';

  // « Décret n° 53-960 du 30 septembre 1953 », « loi du 6 juillet 1989 » : des références, pas des échéances
  const dates = trouverDates(texte, aujourdhui)
    .filter((d) => !/\b(?:decret|loi|ordonnance|arrete|directive)\b[^.\n]{0,40}$/.test(bas.slice(Math.max(0, d.index - 50), d.index)))
    .map((d) => ({ ...d, role: roleDe(bas, d) }));
  if (dates.some((d) => d.anneeDeduite)) points.push(t("L'année n'est pas indiquée : vérifiez la date."));
  const avec = (r: Role) => dates.find((d) => d.role === r);
  const { titre, organisateurs } = titreDe(nature, categorie, texte, fournisseur?.nom ?? null);

  const base: Extraction = {
    nature,
    categorie,
    titre,
    resume: '',
    date: null,
    lieu: nature === 'contrat' ? null : lieuDe(texte),
    organisateurs,
    date_limite_reponse: null,
    contrat: null,
    points_a_verifier: points,
    fournisseur: fournisseur?.nom ?? null,
    moteur: 'local',
  };

  if (nature !== 'contrat') {
    let evt: { date: Date; heure: boolean } | undefined =
      nature === 'rappel' ? (avec('rendu') ?? avec('evenement') ?? dates[0]) : (avec('evenement') ?? dates.find((d) => d.role !== 'reponse') ?? dates[0]);
    if (phrase) {
      if (phrase.date) evt = { date: phrase.date, heure: phrase.heure };
      if (phrase.titre && nature !== 'invitation') base.titre = phrase.titre;
      if (phrase.lieu) base.lieu = phrase.lieu;
    }
    base.date = evt ? versTexte(evt.date, evt.heure) : null;
    const rsvp = avec('reponse');
    base.date_limite_reponse = rsvp ? versTexte(rsvp.date) : null;
    if (!evt) points.push(t('Aucune date trouvée : indiquez-la.'));
    base.resume = [
      base.titre,
      evt ? quand(evt.date, evt.heure) : '',
      base.lieu ? `(${base.lieu})` : '',
    ]
      .filter(Boolean)
      .join(' ');
    return base;
  }

  // Contrat
  const debut = avec('debut')?.date ?? null;
  let fin = avec('fin')?.date ?? null;
  const limiteLue = avec('limite')?.date ?? null;
  // « engagement de 24 mois », « durée ferme et irrévocable de douze (12) ans »
  const duree =
    bas.match(/engagement\s*(?:de\s*)?(\d+)\s*(mois|ans?)\b/) ??
    bas.match(/duree\s*(?:d'engagement\s*|initiale\s*|ferme\s*(?:et irrevocable\s*)?)?(?:de\s*)?(?:[a-z-]+\s*)?\(?(\d+)\)?\s*(mois|ans?|annees?)\b/);
  const sansEngagement = /sans engagement/.test(bas);
  // Durée ferme, congé impossible avant le terme
  const dureeFerme = /duree ferme|renonc\w* a (?:la faculte de )?donner (?:son )?conge/.test(bas);
  if (!fin && debut && duree) {
    const enMois = duree[2].startsWith('mois') ? +duree[1] : +duree[1] * 12;
    fin = ajouterMois(debut, enMois);
    points.push(
      duree[2].startsWith('mois')
        ? t("Fin d'engagement calculée : {n} mois après la date de début.", { n: duree[1] })
        : t('Fin calculée : {n} an(s) après la date de début.', { n: +duree[1] }),
    );
  }
  if (!fin && !limiteLue && dates.length && !sansEngagement) {
    // Une seule date non classée sur un contrat : on la prend pour l'échéance
    const autre = dates.find((d) => d.role === 'evenement');
    if (autre) {
      fin = autre.date;
      points.push(t("Date d'échéance déduite du document : à confirmer."));
    }
  }
  const m = montantDe(bas);
  const bail = categorie.startsWith('LOC-') || categorie === 'LOG-BAIL';
  const parties = bail ? partiesDe(texte) : null;
  base.contrat = {
    partenaire: fournisseur?.nom ?? parties?.bailleur ?? null,
    reference: referenceDe(texte),
    montant: m?.montant ?? null,
    periodicite: m?.periodicite ?? null,
    date_debut: debut ? versTexte(debut) : null,
    date_fin: fin ? versTexte(fin) : null,
    preavis_jours: preavisDe(bas),
    // Bail commercial à durée ferme : pas de congé avant le terme, mais sans congé à temps le bail continue
    reconduction_tacite: dureeFerme
      ? categorie === 'LOC-BAIL'
      : /tacite|reconduit\w* (?:automatiquement|tacitement)|renouvel\w* (?:automatiquement|tacitement)|reconduction/.test(bas)
      ? true
      : sansEngagement
        ? false
        : null,
    date_limite_resiliation: limiteLue ? versTexte(limiteLue) : null,
    ...(dureeFerme ? { duree_ferme: true } : {}),
    explication_resiliation: sansEngagement
      ? t('Contrat sans engagement : résiliable à tout moment.')
      : dureeFerme && fin
        ? t('Durée ferme : pas de congé possible avant le terme, le {date}.', { date: fin.toLocaleDateString(locale()) })
        : '',
  };
  if (dureeFerme) points.push(t('Durée ferme, avec renonciation au congé : vérifiez la date de fin.'));
  if (parties?.preneur) base.preneur = parties.preneur;
  if (!fournisseur && !parties?.bailleur) points.push(t('Fournisseur non reconnu : indiquez-le.'));
  if (!m) points.push(t('Montant non trouvé.'));
  const complet = completerExtraction(base, aujourdhuiISO);
  const c = complet.contrat!;
  complet.resume = [
    c.reference ? t('{titre} (réf. {reference}).', { titre, reference: c.reference }) : `${titre}.`,
    c.date_fin ? t('Échéance le {date}.', { date: new Date(c.date_fin).toLocaleDateString(locale()) }) : '',
    c.date_limite_resiliation
      ? t('À résilier avant le {date} pour éviter la reconduction.', { date: new Date(c.date_limite_resiliation).toLocaleDateString(locale()) })
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  return complet;
}

/**
 * Complète un contrat avec les règles connues : préavis par défaut du type de contrat,
 * échéance annuelle d'une assurance, date limite de résiliation = échéance − préavis.
 */
export function completerExtraction(e: Extraction, aujourdhuiISO: string): Extraction {
  if (estControle(e.categorie)) return completerControle(e);
  if (e.nature !== 'contrat' || !e.contrat) return e;
  const aujourdhui = new Date(`${aujourdhuiISO}T12:00:00`);
  const c = { ...e.contrat };
  const points = [...e.points_a_verifier];
  const fournisseur = e.fournisseur ?? (c.partenaire ? reconnaitreFournisseur(c.partenaire)?.nom : null) ?? null;
  const regle = regleResiliation(e.categorie);
  const explications = c.explication_resiliation ? [c.explication_resiliation] : [];

  // Assurance sans échéance lue : échéance annuelle à la date anniversaire du contrat
  if (!c.date_fin && c.date_debut && e.categorie.startsWith('ASS-')) {
    let fin = new Date(`${c.date_debut}T09:00:00`);
    while (fin <= aujourdhui) fin = ajouterMois(fin, 12);
    c.date_fin = versTexte(fin);
    c.reconduction_tacite ??= true;
    points.push(t("Échéance annuelle calculée à partir de la date d'effet."));
  }
  // Bail commercial : congé possible à la fin de chaque période de 3 ans depuis la prise d'effet
  if (e.categorie === 'LOC-BAIL' && c.date_debut && c.reconduction_tacite !== false && !c.duree_ferme) {
    let fin = new Date(`${c.date_debut.slice(0, 10)}T09:00:00`);
    do fin = ajouterMois(fin, 36);
    while (fin <= aujourdhui);
    if (!c.date_fin || new Date(c.date_fin) > fin) {
      c.date_fin = versTexte(fin);
      points.push(t('Fin de la période de 3 ans en cours, calculée depuis la prise d’effet du bail.'));
    }
    c.reconduction_tacite ??= true;
  }
  if (c.preavis_jours == null && c.date_fin && c.date_limite_resiliation) {
    const ecart = Math.round((+new Date(c.date_fin) - +new Date(c.date_limite_resiliation)) / 86_400_000);
    if (ecart >= 0) c.preavis_jours = ecart;
  }
  if (c.preavis_jours == null && regle && c.date_fin) {
    c.preavis_jours = regle.preavisJours;
    points.push(
      regle.preavisJours >= 60 && regle.preavisJours % 30 === 0
        ? t('Préavis non indiqué : {n} mois retenus par défaut.', { n: regle.preavisJours / 30 })
        : t('Préavis non indiqué : {n} jours retenus par défaut.', { n: regle.preavisJours }),
    );
  }
  if (c.duree_ferme && e.categorie === 'LOC-BAIL') {
    explications.push(t('Congé au moins 6 mois avant le terme, par lettre recommandée avec accusé de réception ou par commissaire de justice. Sans congé à temps, le bail continue.'));
  } else if (regle && !explications.some((x) => x.includes(regle.explication.slice(0, 20)))) explications.push(regle.explication);
  const limiteDe = (fin: Date) => avantPreavis(fin, c.preavis_jours ?? 0);
  if (!c.date_limite_resiliation && c.date_fin) {
    c.date_limite_resiliation = versTexte(limiteDe(new Date(`${c.date_fin.slice(0, 10)}T09:00:00`)));
  }
  // Date limite déjà passée
  if (c.date_fin && c.date_limite_resiliation && new Date(`${c.date_limite_resiliation.slice(0, 10)}T23:59:00`) < aujourdhui) {
    const finLue = new Date(`${c.date_fin.slice(0, 10)}T09:00:00`);
    if (e.categorie.startsWith('TEL-') && finLue < aujourdhui) {
      // Télécom après l'engagement : résiliable à tout moment, sans frais
      points.push(t('Engagement terminé depuis le {date} : résiliable à tout moment, sans frais.', { date: finLue.toLocaleDateString(locale()) }));
      c.date_fin = null;
      c.date_limite_resiliation = null;
    } else if (c.reconduction_tacite !== false) {
      // Reconduction : prochaine échéance annuelle dont la date limite est encore à venir
      const bail = e.categorie === 'LOC-BAIL';
      let fin = finLue;
      while (limiteDe(fin) < aujourdhui) fin = ajouterMois(fin, bail ? 36 : 12);
      const vars = { date: finLue.toLocaleDateString(locale()), prochaine: fin.toLocaleDateString(locale()) };
      points.push(
        bail
          ? t('Trop tard pour donner congé au {date} : prochaine fin de période de 3 ans le {prochaine}.', vars)
          : t("La date limite de l'échéance du {date} est passée : prochaine échéance le {prochaine} (reconduction d'un an supposée).", vars),
      );
      c.date_fin = versTexte(fin);
      c.date_limite_resiliation = versTexte(limiteDe(fin));
    }
  }
  const site = fournisseur ? reconnaitreFournisseur(fournisseur)?.resiliation : undefined;
  if (site) explications.push(t('Où résilier : {site}.', { site }));
  return {
    ...e,
    fournisseur,
    contrat: { ...c, explication_resiliation: explications.join(' ') },
    date: c.date_limite_resiliation ?? c.date_fin ?? null,
    points_a_verifier: [...new Set(points)],
  };
}

/** Contrôle périodique lu par Claude ou par les règles : périodicité par défaut et date du prochain contrôle. */
function completerControle(e: Extraction): Extraction {
  const regle = regleControle(e.categorie);
  const c = {
    organisme: null,
    equipement: null,
    date_controle: null,
    prochaine_date: null,
    periodicite_mois: null,
    resultat: null,
    ...e.controle,
  };
  c.organisme ??= reconnaitreOrganisme(`${e.titre} ${e.resume}`);
  c.periodicite_mois ??= regle?.periodiciteMois ?? 12;
  const points = [...e.points_a_verifier];
  if (!c.prochaine_date && c.date_controle) {
    c.prochaine_date = versTexte(ajouterMoisControle(new Date(`${c.date_controle.slice(0, 10)}T09:00:00`), c.periodicite_mois));
    points.push(t('Prochaine date calculée : {n} mois après le contrôle.', { n: c.periodicite_mois }));
  }
  if (!c.prochaine_date && e.date) c.prochaine_date = e.date;
  return {
    ...e,
    nature: 'rappel',
    contrat: null,
    controle: c,
    fournisseur: e.fournisseur ?? c.organisme,
    date: c.prochaine_date ?? e.date,
    points_a_verifier: [...new Set(points)],
  };
}
