/**
 * Fournisseurs connus et règles de résiliation par catégorie.
 * Sert au lecteur automatique (src/lib/lecteur.ts) et complète l'analyse par Claude côté serveur.
 * Les règles sont des valeurs par défaut du droit français : toujours signalées « à vérifier ».
 */
import { t, tx } from './i18n';

export type Fournisseur = {
  nom: string;
  /** Expression reconnue dans le document (insensible à la casse). */
  motif: RegExp;
  /** Catégorie la plus probable ; affinée par les mots du document (box, mobile, auto…). */
  categorie: string;
  /** Où résilier (texte marqué tx(), traduit par reconnaitreFournisseur). */
  resiliation?: string;
};

export const FOURNISSEURS: Fournisseur[] = [
  // Télécom
  { nom: 'Free', motif: /\bfree(?:box| mobile)?\b|\bfree\.fr\b|\bfree sas\b|\biliad\b/i, categorie: 'TEL-BOX', resiliation: tx('Espace abonné Free (rubrique « Mon abonnement » ou « Résilier »)') },
  { nom: 'Orange', motif: /\borange\b(?! mécanique)|\blivebox\b/i, categorie: 'TEL-BOX', resiliation: tx('Espace client Orange ou 3900') },
  { nom: 'Sosh', motif: /\bsosh\b/i, categorie: 'TEL-MOB', resiliation: tx('Espace client Sosh') },
  { nom: 'SFR', motif: /\bsfr\b|\bred by sfr\b/i, categorie: 'TEL-BOX', resiliation: tx('Espace client SFR') },
  { nom: 'Bouygues Telecom', motif: /\bbouygues\b|\bbbox\b|\bb&you\b/i, categorie: 'TEL-BOX', resiliation: tx('Espace client Bouygues Telecom') },
  // Énergie
  { nom: 'EDF', motif: /\bedf\b|\belectricit[ée] de france\b/i, categorie: 'ENE-ELE', resiliation: tx('Espace client EDF (sans frais, à tout moment)') },
  { nom: 'Engie', motif: /\bengie\b/i, categorie: 'ENE-GAZ', resiliation: tx('Espace client Engie (sans frais, à tout moment)') },
  { nom: 'TotalEnergies', motif: /\btotal ?energies\b|\btotal direct energie\b/i, categorie: 'ENE-ELE', resiliation: tx('Espace client TotalEnergies') },
  { nom: 'Ekwateur', motif: /\bekwateur\b/i, categorie: 'ENE-ELE' },
  // Assurances
  { nom: 'AXA', motif: /\baxa\b/i, categorie: 'ASS-AUT' },
  { nom: 'MAIF', motif: /\bmaif\b/i, categorie: 'ASS-AUT' },
  { nom: 'MACIF', motif: /\bmacif\b/i, categorie: 'ASS-AUT' },
  { nom: 'MAAF', motif: /\bmaaf\b/i, categorie: 'ASS-AUT' },
  { nom: 'MMA', motif: /\bmma\b/i, categorie: 'ASS-AUT' },
  { nom: 'Matmut', motif: /\bmatmut\b/i, categorie: 'ASS-AUT' },
  { nom: 'GMF', motif: /\bgmf\b/i, categorie: 'ASS-AUT' },
  { nom: 'Groupama', motif: /\bgroupama\b/i, categorie: 'ASS-AUT' },
  { nom: 'Allianz', motif: /\ballianz\b/i, categorie: 'ASS-AUT' },
  { nom: 'Generali', motif: /\bgenerali\b/i, categorie: 'ASS-AUT' },
  { nom: 'Direct Assurance', motif: /\bdirect assurance\b/i, categorie: 'ASS-AUTO' },
  { nom: 'Harmonie Mutuelle', motif: /\bharmonie mutuelle\b/i, categorie: 'ASS-SAN' },
  // Banques
  { nom: 'Crédit Agricole', motif: /\bcr[ée]dit agricole\b/i, categorie: 'BAN-CPT' },
  { nom: 'BNP Paribas', motif: /\bbnp\b/i, categorie: 'BAN-CPT' },
  { nom: 'Société Générale', motif: /\bsoci[ée]t[ée] g[ée]n[ée]rale\b/i, categorie: 'BAN-CPT' },
  { nom: 'LCL', motif: /\blcl\b/i, categorie: 'BAN-CPT' },
  { nom: "Caisse d'Épargne", motif: /\bcaisse d.[ée]pargne\b/i, categorie: 'BAN-CPT' },
  { nom: 'Boursorama', motif: /\bboursorama\b|\bboursobank\b/i, categorie: 'BAN-CPT' },
  // Abonnements
  { nom: 'Netflix', motif: /\bnetflix\b/i, categorie: 'ABO-TV' },
  { nom: 'Canal+', motif: /\bcanal ?\+|\bcanal plus\b/i, categorie: 'ABO-TV' },
  { nom: 'Disney+', motif: /\bdisney ?\+/i, categorie: 'ABO-TV' },
  { nom: 'Spotify', motif: /\bspotify\b/i, categorie: 'ABO-AUT' },
  { nom: 'Basic-Fit', motif: /\bbasic.?fit\b/i, categorie: 'ABO-SPO' },
  { nom: 'Fitness Park', motif: /\bfitness park\b/i, categorie: 'ABO-SPO' },
  // Matériel / leasing pro
  { nom: 'Grenke', motif: /\bgrenke\b/i, categorie: 'FOU-LOC' },
  { nom: 'Leasecom', motif: /\bleasecom\b/i, categorie: 'FOU-LOC' },
];

/** Affinage de la catégorie d'après les mots du document. */
const PRECISIONS: { motif: RegExp; categorie: string }[] = [
  // Locaux et logement (avant les assurances : un bail parle d'« assurance » et de « locataire »)
  { motif: /bail commercial|bail professionnel|\b3[ -/]6[ -/]9\b|l\.? ?145-|sous-location|sous-lou[ée]/i, categorie: 'LOC-BAIL' },
  { motif: /convention d'occupation|cr[ée]dit-bail immobilier/i, categorie: 'LOC-AUT' },
  { motif: /bail d'habitation|bail (de location )?(meubl[ée]|vide)|contrat de location (d'un |du |de l')?(logement|appartement|maison|studio)|loyer (mensuel )?(hors charges|charges comprises)/i, categorie: 'LOG-BAIL' },
  { motif: /forfait (mobile|\d+ ?go)|carte sim|\bmobile\b|\b\d+ ?go\b/i, categorie: 'TEL-MOB' },
  { motif: /\bbox\b|fibre|adsl|freebox|livebox|bbox|internet/i, categorie: 'TEL-BOX' },
  { motif: /assurance (auto|automobile|moto|v[ée]hicule)|flotte (automobile|de v[ée]hicules)|\bauto\b.*\bassur|\bassur\w*.{0,40}\b(auto|moto)\b|contrat (auto|moto|automobile)\b|certificat d'immatriculation|immatriculation (du v[ée]hicule|:)|bonus.malus/i, categorie: 'ASS-AUTO' },
  { motif: /(assurance )?(multirisque )?habitation|locataire|propri[ée]taire non occupant|\bmrh\b/i, categorie: 'ASS-HAB' },
  { motif: /mutuelle|compl[ée]mentaire sant[ée]|tiers payant/i, categorie: 'ASS-SAN' },
  { motif: /assurance emprunteur|assurance de pr[eê]t/i, categorie: 'ASS-EMP' },
  { motif: /assurance (chien|chat|animaux)/i, categorie: 'ASS-ANI' },
  { motif: /[ée]lectricit[ée]|kwh|compteur linky|tarif bleu/i, categorie: 'ENE-ELE' },
  { motif: /\bgaz\b|gazpar/i, categorie: 'ENE-GAZ' },
  { motif: /cr[ée]dit (renouvelable|conso)|pr[eê]t personnel/i, categorie: 'BAN-CRE' },
  { motif: /cr[ée]dit immobilier|pr[eê]t immobilier/i, categorie: 'BAN-IMM' },
  { motif: /\blld\b|\bloa\b|location longue dur[ée]e|leasing (auto|v[ée]hicule)/i, categorie: 'VEH-LOA' },
  { motif: /baux commerciaux/i, categorie: 'LOC-BAIL' },
  { motif: /copieur|photocopieur|imprimante|location (de )?mat[ée]riel|leasing mat[ée]riel/i, categorie: 'FOU-LOC' },
  { motif: /contrat (de )?maintenance/i, categorie: 'FOU-MAT' },
  { motif: /salle de sport|fitness|musculation/i, categorie: 'ABO-SPO' },
  { motif: /streaming|abonnement tv|bouquet/i, categorie: 'ABO-TV' },
];

export type RegleResiliation = {
  /** Préavis appliqué quand le document ne le donne pas (jours). */
  preavisJours: number;
  /** Résiliable à tout moment (pas de date limite à surveiller hors engagement). */
  aToutMoment: boolean;
  explication: string;
};

const troisClics = () => t('Si le contrat a été souscrit en ligne, un bouton « résilier en 3 clics » doit être proposé.');

/** Règles par défaut par domaine (droit français, à confirmer sur le contrat). */
export function regleResiliation(categorie: string): RegleResiliation | null {
  const d = categorie.split('-')[0];
  if (d === 'TEL')
    return {
      preavisJours: 10,
      aToutMoment: false,
      explication:
        t("Télécom : résiliation possible à tout moment, effective sous 10 jours. Pendant l'engagement, des frais peuvent s'appliquer (au plus 1/4 des mensualités restantes après 12 mois).") + ' ' +
        troisClics(),
    };
  if (categorie === 'ASS-AUTO' || categorie === 'ASS-HAB')
    return {
      preavisJours: 60,
      aToutMoment: false,
      explication:
        t("Assurance : la première année, résiliation à l'échéance annuelle avec un préavis (souvent 2 mois). Après un an, résiliation à tout moment, effective 1 mois après (loi Hamon). L'assureur doit vous rappeler l'échéance (loi Chatel).") + ' ' +
        troisClics(),
    };
  if (categorie === 'ASS-SAN')
    return {
      preavisJours: 60,
      aToutMoment: false,
      explication:
        t("Mutuelle : après un an, résiliation à tout moment, effective 1 mois après. La première année, à l'échéance avec préavis (souvent 2 mois).") + ' ' + troisClics(),
    };
  if (categorie === 'ASS-EMP')
    return { preavisJours: 0, aToutMoment: true, explication: t('Assurance emprunteur : résiliable à tout moment (loi Lemoine), sous réserve de garanties équivalentes.') };
  if (d === 'ASS')
    return { preavisJours: 60, aToutMoment: false, explication: t("Assurance : en général à l'échéance annuelle avec un préavis de 2 mois.") + ' ' + troisClics() };
  if (d === 'ENE')
    return { preavisJours: 0, aToutMoment: true, explication: t("Énergie : un particulier peut changer de fournisseur à tout moment, sans frais ni préavis.") };
  if (categorie === 'ABO-SPO')
    return { preavisJours: 30, aToutMoment: false, explication: t("Salle de sport : vérifier la durée d'engagement et le préavis (souvent 1 mois).") + ' ' + troisClics() };
  if (d === 'ABO')
    return { preavisJours: 0, aToutMoment: true, explication: t('Abonnement sans engagement : résiliable à tout moment depuis le compte en ligne.') + ' ' + troisClics() };
  if (categorie === 'LOC-BAIL')
    return {
      preavisJours: 180,
      aToutMoment: false,
      explication: t('Bail commercial : le locataire peut donner congé à la fin de chaque période de 3 ans, au moins 6 mois avant, par lettre recommandée avec accusé de réception ou par commissaire de justice. Sans congé à temps, le bail continue pour une nouvelle période.'),
    };
  if (d === 'FOU' || categorie === 'VEH-LOA')
    return {
      preavisJours: 90,
      aToutMoment: false,
      explication: t("Location / leasing : contrat entre professionnels, la date et le préavis (souvent 3 à 6 mois, par lettre recommandée) sont ceux du contrat."),
    };
  return null;
}

export function reconnaitreFournisseur(texte: string): Fournisseur | null {
  const f = FOURNISSEURS.find((x) => x.motif.test(texte));
  if (!f) return null;
  return f.resiliation ? { ...f, resiliation: t(f.resiliation) } : f;
}

export function preciserCategorie(texte: string, parDefaut: string | null): string | null {
  const domaine = parDefaut?.split('-')[0];
  // Une précision ne change pas de domaine quand le fournisseur en donne un (ex. Free reste en Télécom)
  const p = PRECISIONS.find((x) => x.motif.test(texte) && (!domaine || x.categorie.split('-')[0] === domaine));
  return p?.categorie ?? parDefaut;
}
