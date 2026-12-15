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
import { estPhrase, lirePhrase } from './phrase';
import { ajouterMois as ajouterMoisControle, estControle, reconnaitreControle, reconnaitreOrganisme, regleControle, type RegleControle } from './controles';
import { preciserCategorie, reconnaitreFournisseur, regleResiliation } from './fournisseurs';
import { categorie as infoCategorie, codesDeLEspace, type Espace } from './nomenclature';
import { dureeGarantie, PAPIERS, reconnaitrePapier, type ReglePapier } from './papiers';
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
  const t = sansAccents(texte).toLowerCase();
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
    const apres = t.slice(fin, fin + 30).match(/^[^.\n]{0,15}?\b(\d{1,2})\s*(?:h|:)\s*(\d{2})?\b/);
    let heure = false;
    if (apres && +apres[1] < 24) {
      d.setHours(+apres[1], apres[2] ? +apres[2] : 0);
      heure = true;
    }
    trouvees.push({ date: d, heure, anneeDeduite: a === null, index, fin });
  };

  for (const m of t.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g)) {
    ajouter(m.index!, m.index! + m[0].length, +m[1], +m[2] - 1, +m[3]);
  }
  const mois = MOIS.join('|');
  for (const m of t.matchAll(new RegExp(`\\b(1er|\\d{1,2})\\s+(${mois})\\b(?:\\s+(\\d{4}))?`, 'g'))) {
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
  { role: 'debut', motif: /effet|debut|souscri\w*|a compter du|depuis le|activation|mise en service|signe le|date de signature|adhesion/g },
  { role: 'rendu', motif: /rendre|remettre|a faire pour|pour le|deposer|envoyer|a renvoyer/g },
];

/** Rôle d'une date : l'indice le plus proche dans les 80 caractères qui précèdent. */
function roleDe(t: string, d: DateTrouvee): Role {
  const debut = Math.max(0, d.index - 80);
  const avant = t.slice(debut, d.index);
  let meilleur: { role: Role; pos: number } | null = null;
  for (const { role, motif } of INDICES) {
    for (const m of avant.matchAll(motif)) {
      if (!meilleur || m.index! > meilleur.pos) meilleur = { role, pos: m.index! };
    }
  }
  return meilleur?.role ?? 'evenement';
}

const compte = (t: string, motif: RegExp) => (t.match(motif) ?? []).length;

function natureDe(t: string, fournisseur: boolean): Extraction['nature'] {
  const contrat = compte(t, /contrat|abonnement|forfait|police|souscri|echeance|engagement|resili|assur|mensualite|prelevement|tarif|conditions (generales|particulieres)|avenant/g);
  const invitation = compte(t, /invit|mariage|anniversaire|bapteme|communion|pacs|fete|soiree|vin d'honneur|cocktail|salon|seminaire|conference|afterwork/g);
  const devoir = compte(t, /devoir|expose|a rendre|exercice|controle|interro|dossier a|formulaire|a faire|declaration|relancer|livrable/g);
  const rdv = compte(t, /rendez-vous|\brdv\b|consultation|docteur|\bdr\b|cabinet|dentiste|medecin/g);
  if ((fournisseur && contrat >= 1) || contrat >= 2) return 'contrat';
  if (invitation > 0) return 'invitation';
  if (devoir > 0) return 'rappel';
  if (rdv > 0) return 'rendez_vous';
  if (contrat > 0 || fournisseur) return 'contrat';
  return 'rappel';
}

function premier(t: string, regles: [RegExp, string][], parDefaut: string) {
  return regles.find(([m]) => m.test(t))?.[1] ?? parDefaut;
}

function categorieDe(nature: Extraction['nature'], t: string, espace: Espace): string {
  const pro = espace === 'pro';
  if (nature === 'invitation') {
    return pro
      ? premier(t, [[/salon|foire/, 'EVP-SAL'], [/seminaire|conference/, 'EVP-SEM'], [/soiree|afterwork|cocktail/, 'EVP-SOI']], 'EVP-AUT')
      : premier(
          t,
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
    return pro ? premier(t, [[/client|prospect/, 'CLI-RDV']], 'PRJ-REU') : premier(t, [[/docteur|\bdr\b|medecin|dentiste|consultation/, 'SAN-RDV']], 'DIV-AUT');
  }
  if (nature === 'rappel') {
    return pro
      ? premier(
          t,
          [
            [/devis|relance/, 'CLI-DEV'],
            [/note de frais/, 'RHA-FRA'],
            [/formation/, 'RHA-FOR'],
            [/conges|absence/, 'RHA-CON'],
            [/facture.*(payer|regler)|a payer/, 'FOU-FAC'],
            [/facture/, 'CLI-FAC'],
            [/livrable/, 'PRJ-LIV'],
            [/reunion/, 'PRJ-REU'],
          ],
          'PRJ-TAC',
        )
      : premier(
          t,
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

function montantDe(t: string): { montant: number; periodicite: Periodicite | null } | null {
  const re = /(\d{1,3}(?:[ .]\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:€|eur(?:os?)?\b)\s*(?:ttc\s*)?(?:(?:\/|par|chaque|tous les)\s*(mois|an|annee|trimestre))?/g;
  let premierTrouve: { montant: number; periodicite: Periodicite | null } | null = null;
  for (const m of t.matchAll(re)) {
    const montant = Number(m[1].replace(/[ .](?=\d{3})/g, '').replace(',', '.'));
    if (!isFinite(montant) || montant <= 0) continue;
    const p = m[2];
    const periodicite: Periodicite | null = p === 'mois' ? 'mensuel' : p === 'trimestre' ? 'trimestriel' : p ? 'annuel' : null;
    if (periodicite) return { montant, periodicite };
    premierTrouve ??= { montant, periodicite: null };
  }
  if (premierTrouve) {
    const p: Periodicite | null = /mensuel|par mois|\/mois/.test(t) ? 'mensuel' : /annuel|par an/.test(t) ? 'annuel' : /trimestr/.test(t) ? 'trimestriel' : null;
    return { ...premierTrouve, periodicite: p };
  }
  return null;
}

function preavisDe(t: string): number | null {
  const m =
    t.match(/preavis\s*(?:de\s*|d'au moins\s*|minimum\s*(?:de\s*)?)?(\d+)\s*(jours?|mois)/) ??
    t.match(/(\d+)\s*(jours?|mois)\s*(?:au moins\s*)?avant\s*(?:la date d'|l')?(?:echeance|renouvellement|reconduction|date anniversaire)/);
  if (!m) return null;
  return m[2].startsWith('mois') ? +m[1] * 30 : +m[1];
}

function referenceDe(texte: string): string | null {
  const m = texte.match(
    /(?:^|[^A-Za-zÀ-ÿ])(?:n°|no\.?|num[ée]ro|identifiant|r[ée]f(?:[ée]rence)?\.?)\s*(?:de\s*|d')?(?:contrat|client|ligne|police|abonn[ée]|adh[ée]rent|soci[ée]taire|dossier)?\s*:?\s*([A-Z0-9][A-Z0-9\-/]{4,})/i,
  );
  return m?.[1] ?? null;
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
      return { titre: `${quoi} de ${couple[1]} et ${couple[2]}`, organisateurs: [couple[1], couple[2]] };
    }
    const de = texte.match(new RegExp(`(?:anniversaire|f[êe]te|bapt[êe]me|communion)\\s+(?:de|d')\\s*(${MAJ})`, 'i'));
    if (de) return { titre: `${quoi} de ${de[1]}`, organisateurs: [de[1]] };
  }
  if (nature === 'rappel') {
    const rendre = texte.match(/(?:rendre|remettre|envoyer|renvoyer|d[ée]poser)\s+((?:l[ae']\s?|les |le |un |une |mon |ma |son |sa )?[^.,\n]{3,50}?)(?=\s+(?:pour|avant|le|au plus tard|d'ici)\b|[.,\n]|$)/i);
    if (rendre && !/^(pour|avant|le|au|d'ici)\b/i.test(rendre[1])) return { titre: `Rendre ${rendre[1].trim()}`, organisateurs: [] };
  }
  const ligne = (texte.split('\n').map((l) => l.trim()).find((l) => l.length > 2) ?? 'Document')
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

/** Contrôle périodique : contrôle technique, extincteurs, VGP, électricité… */
function lireControle(texte: string, t: string, aujourdhui: Date, aujourdhuiISO: string, regle: RegleControle): Extraction {
  const points: string[] = [];
  const dates = trouverDates(texte, aujourdhui).map((d) => {
    const avant = t.slice(Math.max(0, d.index - 60), d.index);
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

  const contreVisite = /contre-visite (?:obligatoire|requise|a effectuer|a presenter)|defavorable/.test(t) && !/sans contre-visite|pas de contre-visite/.test(t);
  let resultat: string | null = null;
  if (contreVisite) {
    resultat = 'Défavorable : contre-visite à faire sous 2 mois';
    if (fait) prochaine = ajouterMoisControle(fait, 2);
    points.push('Contre-visite obligatoire dans les 2 mois : la date du rappel est celle de la contre-visite.');
  } else if (/favorable|conforme|aucune (?:anomalie|observation)|sans (?:reserve|observation)/.test(t)) {
    resultat = /non[- ]conforme|avec (?:reserves|observations)|anomalies? (?:relevees|constatees)/.test(t) ? 'Observations à lever' : 'Favorable';
  }
  if (!prochaine && fait) {
    prochaine = ajouterMoisControle(fait, regle.periodiciteMois);
    points.push(`Prochaine date calculée : ${regle.periodiciteMois} mois après le contrôle du ${fait.toLocaleDateString('fr-FR')}.`);
  }
  if (!prochaine) points.push('Aucune date trouvée : indiquez la date du prochain contrôle.');
  if (prochaine && prochaine < aujourdhui) points.push(`Contrôle en retard depuis le ${prochaine.toLocaleDateString('fr-FR')} : à faire au plus vite.`);

  const organisme = reconnaitreOrganisme(texte);
  const equipement = equipementDe(texte);
  if (!equipement && /^CTL-(CTV|CTP|POL|TAC)$/.test(regle.categorie)) points.push('Immatriculation non trouvée : indiquez le véhicule.');
  const titre = `${regle.court}${equipement ? ` ${equipement}` : ''}`;
  const resume = [
    fait ? `Dernier contrôle le ${fait.toLocaleDateString('fr-FR')}${organisme ? ` par ${organisme}` : ''}${resultat ? ` (${resultat.toLowerCase()})` : ''}.` : '',
    prochaine ? `Prochain contrôle avant le ${prochaine.toLocaleDateString('fr-FR')}.` : '',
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
 * Papier d'identité (date d'expiration) ou achat (fin de garantie, fin du délai de rétractation).
 * Si seule la date de délivrance ou d'achat figure, l'expiration est calculée avec la durée habituelle.
 */
function lirePapier(texte: string, t: string, aujourdhui: Date, espace: Espace, regleLue: ReglePapier): Extraction {
  const points: string[] = [];
  const dates = trouverDates(texte, aujourdhui).map((d) => {
    const avant = t.slice(Math.max(0, d.index - 60), d.index);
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
  let expiration = lue('expiration');
  // Une seule date sans indice : dans le futur, c'est l'expiration ; dans le passé, la délivrance ou l'achat
  const autre = utiles.find((d) => d.role === 'autre')?.date ?? null;
  if (!expiration && !depart && autre) {
    if (autre > aujourdhui) expiration = autre;
    else depart = autre;
  }

  let regle = regleLue;
  if (regle.categorie === 'ACH-RET' && depart && ajouterJours(depart, 14) < aujourdhui) {
    // Délai de rétractation passé : on garde la garantie, si le document en parle
    const garantie = PAPIERS.find((p) => p.categorie === 'ACH-GAR')!;
    if (/garantie/.test(t)) regle = garantie;
  }

  if (!expiration && depart) {
    if (regle.categorie === 'ACH-RET') {
      expiration = ajouterJours(depart, 14);
      points.push('Fin du délai de rétractation calculée : 14 jours après la date du document (comptez à partir de la réception du colis).');
    } else {
      const duree = regle.categorie === 'ACH-GAR' ? (dureeGarantie(t) ?? regle.validiteMois) : regle.validiteMois;
      if (duree) {
        expiration = ajouterMois(depart, duree);
        points.push(
          regle.categorie === 'ACH-GAR'
            ? `Fin de garantie calculée : ${duree % 12 === 0 ? `${duree / 12} an(s)` : `${duree} mois`} après l'achat du ${depart.toLocaleDateString('fr-FR')}.`
            : `Date d'expiration calculée : ${duree / 12} ans après la délivrance. Vérifiez-la sur le document.`,
        );
      }
    }
  }
  if (!expiration) points.push("Date d'expiration non trouvée : indiquez-la.");
  else if (expiration < aujourdhui) points.push(`Déjà expiré depuis le ${expiration.toLocaleDateString('fr-FR')} : à renouveler au plus vite.`);

  const fournisseur = reconnaitreFournisseur(texte);
  const produit = regle.categorie.startsWith('ACH') ? produitDe(texte) : null;
  const titre =
    regle.categorie === 'ACH-GAR'
      ? `Fin de garantie${produit ? ` ${produit}` : ''}${fournisseur ? ` (${fournisseur.nom})` : ''}`
      : regle.categorie === 'ACH-RET'
        ? `Dernier jour pour retourner${produit ? ` ${produit}` : ' la commande'}`
        : `Renouveler ${regle.court.toLowerCase().replace(/^carte/, 'la carte').replace(/^passeport/, 'le passeport').replace(/^permis/, 'le permis').replace(/^titre/, 'le titre')}`;
  let categorie = regle.categorie;
  if (!codesDeLEspace(espace).includes(categorie)) categorie = espace === 'pro' ? 'RHA-AUT' : 'DIV-AUT';
  return {
    nature: 'rappel',
    categorie,
    titre,
    resume: [
      expiration ? `${regle.categorie.startsWith('ACH') ? 'Jusqu’au' : 'Expire le'} ${expiration.toLocaleDateString('fr-FR')}.` : '',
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

/** Lecture d'un texte par règles (sans IA). */
export function lireTexte(texte: string, aujourdhuiISO: string, espace: Espace = 'perso'): Extraction {
  const aujourdhui = new Date(`${aujourdhuiISO}T12:00:00`);
  const t = sansAccents(texte).toLowerCase();
  const ctl = reconnaitreControle(t);
  if (ctl) return lireControle(texte, t, aujourdhui, aujourdhuiISO, ctl);
  const papier = reconnaitrePapier(t);
  if (papier) return lirePapier(texte, t, aujourdhui, espace, papier);
  const fournisseur = reconnaitreFournisseur(texte);
  let nature = natureDe(t, !!fournisseur);
  const points: string[] = [];
  // Phrase courte tapée ou dictée : « Dentiste mardi à 15h », « rappelle-moi de payer la cantine demain »
  const maintenant = versTexte(new Date()) === aujourdhuiISO ? new Date() : aujourdhui;
  const phrase = nature !== 'contrat' && estPhrase(texte) ? lirePhrase(texte, maintenant) : null;
  if (phrase?.heure && nature === 'rappel' && /reunion|rendez|\brdv\b|dejeuner|diner|apero|visite|entretien|seance|consultation|coiffeur|kine|osteo/.test(t)) {
    nature = 'rendez_vous';
  }

  let categorie =
    nature === 'contrat'
      ? (preciserCategorie(t, fournisseur?.categorie ?? null) ?? categorieDe(nature, t, espace))
      : categorieDe(nature, t, espace);
  if (!codesDeLEspace(espace).includes(categorie)) categorie = espace === 'pro' ? (nature === 'contrat' ? 'FOU-PRE' : 'PRJ-TAC') : 'DIV-AUT';

  const dates = trouverDates(texte, aujourdhui).map((d) => ({ ...d, role: roleDe(t, d) }));
  if (dates.some((d) => d.anneeDeduite)) points.push("L'année n'est pas indiquée : vérifiez la date.");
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
    if (!evt) points.push('Aucune date trouvée : indiquez-la.');
    base.resume = [
      base.titre,
      evt ? `le ${evt.date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${evt.heure ? ` à ${evt.date.getHours()}h${deux(evt.date.getMinutes()).replace('00', '')}` : ''}` : '',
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
  const engagement =
    t.match(/engagement\s*(?:de\s*)?(\d+)\s*mois/) ?? t.match(/duree\s*(?:d'engagement\s*|initiale\s*|ferme\s*)?(?:de\s*)?(\d+)\s*mois/);
  const sansEngagement = /sans engagement/.test(t);
  if (!fin && debut && engagement) {
    fin = ajouterMois(debut, +engagement[1]);
    points.push(`Fin d'engagement calculée : ${engagement[1]} mois après la date de début.`);
  }
  if (!fin && !limiteLue && dates.length && !sansEngagement) {
    // Une seule date non classée sur un contrat : on la prend pour l'échéance
    const autre = dates.find((d) => d.role === 'evenement');
    if (autre) {
      fin = autre.date;
      points.push("Date d'échéance déduite du document : à confirmer.");
    }
  }
  const m = montantDe(t);
  base.contrat = {
    partenaire: fournisseur?.nom ?? null,
    reference: referenceDe(texte),
    montant: m?.montant ?? null,
    periodicite: m?.periodicite ?? null,
    date_debut: debut ? versTexte(debut) : null,
    date_fin: fin ? versTexte(fin) : null,
    preavis_jours: preavisDe(t),
    reconduction_tacite: /tacite|reconduit\w* (?:automatiquement|tacitement)|renouvel\w* (?:automatiquement|tacitement)|reconduction/.test(t)
      ? true
      : sansEngagement
        ? false
        : null,
    date_limite_resiliation: limiteLue ? versTexte(limiteLue) : null,
    explication_resiliation: sansEngagement ? 'Contrat sans engagement : résiliable à tout moment.' : '',
  };
  if (!fournisseur) points.push('Fournisseur non reconnu : indiquez-le.');
  if (!m) points.push('Montant non trouvé.');
  const complet = completerExtraction(base, aujourdhuiISO);
  const c = complet.contrat!;
  complet.resume = [
    `${titre}${c.reference ? ` (réf. ${c.reference})` : ''}.`,
    c.date_fin ? `Échéance le ${new Date(c.date_fin).toLocaleDateString('fr-FR')}.` : '',
    c.date_limite_resiliation ? `À résilier avant le ${new Date(c.date_limite_resiliation).toLocaleDateString('fr-FR')} pour éviter la reconduction.` : '',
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
    points.push("Échéance annuelle calculée à partir de la date d'effet.");
  }
  if (c.preavis_jours == null && c.date_fin && c.date_limite_resiliation) {
    const ecart = Math.round((+new Date(c.date_fin) - +new Date(c.date_limite_resiliation)) / 86_400_000);
    if (ecart >= 0) c.preavis_jours = ecart;
  }
  if (c.preavis_jours == null && regle && c.date_fin) {
    c.preavis_jours = regle.preavisJours;
    points.push(`Préavis non indiqué : ${regle.preavisJours} jours retenus par défaut.`);
  }
  if (regle && !explications.some((x) => x.includes(regle.explication.slice(0, 20)))) explications.push(regle.explication);
  const limiteDe = (fin: Date) => ajouterJours(fin, -(c.preavis_jours ?? 0));
  if (!c.date_limite_resiliation && c.date_fin) {
    c.date_limite_resiliation = versTexte(limiteDe(new Date(`${c.date_fin.slice(0, 10)}T09:00:00`)));
  }
  // Date limite déjà passée
  if (c.date_fin && c.date_limite_resiliation && new Date(`${c.date_limite_resiliation.slice(0, 10)}T23:59:00`) < aujourdhui) {
    const finLue = new Date(`${c.date_fin.slice(0, 10)}T09:00:00`);
    if (e.categorie.startsWith('TEL-') && finLue < aujourdhui) {
      // Télécom après l'engagement : résiliable à tout moment, sans frais
      points.push(`Engagement terminé depuis le ${finLue.toLocaleDateString('fr-FR')} : résiliable à tout moment, sans frais.`);
      c.date_fin = null;
      c.date_limite_resiliation = null;
    } else if (c.reconduction_tacite !== false) {
      // Reconduction : prochaine échéance annuelle dont la date limite est encore à venir
      let fin = finLue;
      while (limiteDe(fin) < aujourdhui) fin = ajouterMois(fin, 12);
      points.push(`La date limite de l'échéance du ${finLue.toLocaleDateString('fr-FR')} est passée : prochaine échéance le ${fin.toLocaleDateString('fr-FR')} (reconduction d'un an supposée).`);
      c.date_fin = versTexte(fin);
      c.date_limite_resiliation = versTexte(limiteDe(fin));
    }
  }
  const site = fournisseur ? reconnaitreFournisseur(fournisseur)?.resiliation : undefined;
  if (site) explications.push(`Où résilier : ${site}.`);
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
    points.push(`Prochaine date calculée : ${c.periodicite_mois} mois après le contrôle.`);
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
