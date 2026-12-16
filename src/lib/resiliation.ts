import { t, tx } from './i18n';
import type { Contrat, Profil } from './types';

/**
 * Lettre de résiliation : le motif est proposé selon la catégorie du contrat et son ancienneté.
 * Les textes restent prudents : ils citent la loi seulement quand la règle est bien établie,
 * et l'utilisateur peut tout modifier avant l'envoi.
 */
export type Motif = 'echeance' | 'hamon' | 'telecom' | 'energie' | 'emprunteur' | 'bail' | 'bailcommercial' | 'libre' | 'pro';

/** Libellé et conseil traduits au moment de la lecture (la lettre elle-même reste en français). */
const motif = (valeur: Motif, libelle: string, conseil: string) => ({
  valeur,
  get libelle() {
    return t(libelle);
  },
  get conseil() {
    return t(conseil);
  },
});

export const MOTIFS: { valeur: Motif; libelle: string; conseil: string }[] = [
  motif(
    'echeance',
    tx('À l’échéance'),
    tx('Le contrat s’arrête à sa date d’échéance. Envoyez la lettre avant la date limite, préavis compris.'),
  ),
  motif(
    'hamon',
    tx('Assurance de plus d’un an (loi Hamon)'),
    tx('Après un an de contrat, une assurance auto, habitation ou santé se résilie à tout moment, avec effet un mois après réception. Si vous changez d’assureur en auto ou habitation, le nouvel assureur peut s’en charger pour vous.'),
  ),
  motif(
    'telecom',
    tx('Box, mobile, ligne fixe'),
    tx('Si vous partez chez un autre opérateur en gardant votre numéro (code RIO), le nouvel opérateur résilie pour vous : ce courrier est inutile. Après 12 mois d’engagement, les frais sont plafonnés au quart des mois restants.'),
  ),
  motif(
    'energie',
    tx('Électricité ou gaz'),
    tx('Résiliable à tout moment et sans frais. Si vous changez de fournisseur, le nouveau s’occupe de la résiliation.'),
  ),
  motif(
    'emprunteur',
    tx('Assurance emprunteur (loi Lemoine)'),
    tx('Résiliable à tout moment, à condition d’avoir un nouveau contrat aux garanties équivalentes. Envoyez la demande à votre banque et à votre assureur.'),
  ),
  motif(
    'bail',
    tx('Congé du logement (locataire)'),
    tx('Préavis de 3 mois, ou 1 mois en zone tendue ou logement meublé. Le préavis court à partir de la réception par le propriétaire.'),
  ),
  motif(
    'bailcommercial',
    tx('Congé du bail commercial (3-6-9)'),
    tx('Le locataire donne congé pour la fin de la période de 3 ans en cours, au moins 6 mois avant, par lettre recommandée avec accusé de réception ou par commissaire de justice (articles L145-4 et L145-9 du Code de commerce). Faites-le vérifier en cas de doute : passé la date, le bail continue.'),
  ),
  motif(
    'libre',
    tx('Résiliation simple'),
    tx('Pour un contrat sans engagement ou résiliable à tout moment.'),
  ),
  motif(
    'pro',
    tx('Contrat professionnel'),
    tx('Entre professionnels, les conditions générales du contrat s’appliquent : respectez le préavis et la forme prévus.'),
  ),
];

const UN_AN = 365 * 86_400_000;

/** Motif le plus probable pour ce contrat. */
export function motifSuggere(c: Contrat, aujourdhui = new Date()): Motif {
  const cat = c.categorie ?? '';
  if (cat === 'LOC-BAIL') return 'bailcommercial';
  if (c.espace === 'pro') return 'pro';
  const ancien = aujourdhui.getTime() - new Date(c.dateDebut).getTime() >= UN_AN;
  if (['ASS-AUTO', 'ASS-HAB', 'ASS-SAN'].includes(cat)) return ancien ? 'hamon' : 'echeance';
  if (cat === 'ASS-EMP') return 'emprunteur';
  if (cat.startsWith('TEL-')) return 'telecom';
  if (cat === 'ENE-ELE' || cat === 'ENE-GAZ') return 'energie';
  if (cat === 'LOG-BAIL') return 'bail';
  if (cat === 'BAN-CPT') return 'libre';
  return c.reconductionTacite && c.dateFin ? 'echeance' : 'libre';
}

export type Coordonnees = { prenom: string; nom: string; adresse: string; codePostal: string; ville: string; entreprise: string };

export const coordonneesDuProfil = (p: Profil): Coordonnees => ({
  prenom: p.prenom,
  nom: p.nom,
  adresse: p.adresse ?? '',
  codePostal: p.codePostal,
  ville: p.ville ?? '',
  entreprise: p.entreprise,
});

// Le corps de la lettre reste en français (adressée à une entreprise française) : date et montant au format français
const dateLongue = (d: Date | string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const montantFr = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

function paragraphe(m: Motif, c: Contrat, nous: boolean): string {
  /** Choisit la forme « je » ou « nous » (lettre d'entreprise). */
  const f = (je: string, nousForme: string) => (nous ? nousForme : je);
  const fin = c.dateFin ? `, le ${dateLongue(c.dateFin)}` : '';
  const preavis = c.preavisJours ? `, en respectant le préavis de ${c.preavisJours % 30 === 0 ? `${c.preavisJours / 30} mois` : `${c.preavisJours} jours`} prévu au contrat` : '';
  const ref = (texte: string) => (c.reference ? ` (${texte} ${c.reference})` : '');
  switch (m) {
    case 'echeance':
      return `${f('Je vous informe', 'Nous vous informons')} par la présente de ${f('ma', 'notre')} décision de résilier le contrat cité en référence à sa prochaine échéance${fin}${preavis}.`;
    case 'hamon':
      return (
        `${f('Je vous demande', 'Nous vous demandons')} de résilier le contrat cité en référence. Ce contrat ayant été souscrit il y a plus d'un an, ` +
        `${f("j'exerce", 'nous exerçons')} le droit de résiliation à tout moment prévu par la loi (article L113-15-2 du Code des assurances, dit « loi Hamon »). ` +
        `La résiliation prendra effet un mois après la réception de ce courrier.\n\n` +
        `${f('Je vous remercie de me rembourser', 'Nous vous remercions de nous rembourser')} la part de cotisation correspondant à la période non couverte.`
      );
    case 'telecom':
      return (
        `${f('Je vous demande', 'Nous vous demandons')} de résilier ${f('mon', 'notre')} abonnement « ${c.nom} »${ref('ligne ou contrat n°')}. ` +
        `${f("Si je suis encore en période d'engagement, je prends note", "Si nous sommes encore en période d'engagement, nous prenons note")} que des frais pourront s'appliquer dans les limites prévues par l'article L224-39 du Code de la consommation.\n\n` +
        `${f("Je vous remercie de m'indiquer", 'Nous vous remercions de nous indiquer')} les modalités de restitution du matériel éventuel.`
      );
    case 'energie':
      return (
        `${f('Je vous demande', 'Nous vous demandons')} de résilier ${f('mon', 'notre')} contrat de fourniture « ${c.nom} »${ref('référence')}. ` +
        `${f("Je vous remercie de m'indiquer", 'Nous vous remercions de nous indiquer')} la date de relève du compteur et de ${f("m'adresser", 'nous adresser')} la facture de clôture.`
      );
    case 'emprunteur':
      return (
        `En application de la loi n° 2022-270 du 28 février 2022 (dite « loi Lemoine »), ${f('je vous demande', 'nous vous demandons')} de résilier ${f('mon', 'notre')} contrat d'assurance emprunteur cité en référence. ` +
        `${f('Je joins', 'Nous joignons')} le nouveau contrat souscrit, qui présente des garanties équivalentes.\n\n` +
        `La résiliation prendra effet dès l'acceptation de ce nouveau contrat par l'établissement prêteur.`
      );
    case 'bail':
      return (
        `Par la présente, ${f('je vous donne', 'nous vous donnons')} congé du logement que ${f('je loue', 'nous louons')}${ref('bail')}. ` +
        `Le préavis${c.preavisJours ? ` de ${Math.max(1, Math.round(c.preavisJours / 30))} mois` : ''} commence à courir à la date de réception de ce courrier.\n\n` +
        `${f('Je vous propose', 'Nous vous proposons')} de convenir ensemble de la date de l'état des lieux de sortie et ${f('vous remercie de me restituer', 'vous remercions de nous restituer')} le dépôt de garantie dans les délais légaux.`
      );
    case 'bailcommercial':
      return (
        `Par la présente, ${f('je vous donne', 'nous vous donnons')} congé du bail commercial portant sur les locaux que ${f('je loue', 'nous louons')}${ref('bail')}, ` +
        `pour la fin de la période triennale en cours${fin}, conformément aux articles L145-4 et L145-9 du Code de commerce.\n\n` +
        `${f('Je vous propose', 'Nous vous proposons')} de convenir ensemble de la date de l'état des lieux de sortie et ${f('vous remercie de me restituer', 'vous remercions de nous restituer')} le dépôt de garantie dans les conditions prévues au bail.`
      );
    case 'pro':
      return `Nous vous informons de notre décision de résilier le contrat cité en référence à sa prochaine échéance${fin}, conformément à ses conditions générales${preavis}.`;
    default:
      return `${f('Je vous demande', 'Nous vous demandons')} de résilier le contrat cité en référence dans les meilleurs délais.`;
  }
}

/** Texte complet de la lettre, prêt à copier, envoyer ou imprimer. */
export function texteLettre(c: Contrat, m: Motif, moi: Coordonnees, aujourdhui = new Date()): string {
  const pro = m === 'pro' || m === 'bailcommercial' || c.espace === 'pro';
  const nomComplet = [moi.prenom, moi.nom].filter(Boolean).join(' ');
  const expediteur = [pro && moi.entreprise ? moi.entreprise : '', nomComplet, moi.adresse, [moi.codePostal, moi.ville].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join('\n');
  const destinataire = m === 'bailcommercial' ? c.partenaire || 'Le bailleur' : [c.partenaire || 'Service clients', 'Service résiliation'].join('\n');
  const lieu = moi.ville ? `À ${moi.ville}, le ${dateLongue(aujourdhui)}` : `Le ${dateLongue(aujourdhui)}`;
  const objet = m === 'bailcommercial'
    ? `Objet : congé du bail commercial « ${c.nom} »${c.reference ? ` n° ${c.reference}` : ''}`
    : `Objet : résiliation du contrat « ${c.nom} »${c.reference ? ` n° ${c.reference}` : ''}`;
  const montant = c.montant != null ? `\n${m === 'bailcommercial' ? 'Loyer actuel' : 'Montant actuel'} : ${montantFr(c.montant)}` : '';
  const confirmation =
    m === 'bail' || m === 'bailcommercial'
      ? ''
      : `${pro ? 'Nous vous remercions' : 'Je vous remercie'} de bien vouloir ${pro ? 'nous adresser' : "m'adresser"} une confirmation écrite de cette résiliation, avec sa date de prise d'effet${m === 'energie' ? '' : ', ainsi que la facture de clôture le cas échéant'}.`;
  return [
    expediteur || '[Vos nom et adresse]',
    '',
    destinataire,
    '',
    lieu,
    '',
    'Lettre recommandée avec accusé de réception',
    objet + montant,
    '',
    'Madame, Monsieur,',
    '',
    paragraphe(m, c, pro),
    ...(confirmation ? ['', confirmation] : []),
    '',
    `${pro ? 'Nous vous prions' : 'Je vous prie'} d'agréer, Madame, Monsieur, l'expression de ${pro ? 'nos' : 'mes'} salutations distinguées.`,
    '',
    nomComplet || '[Signature]',
    pro && moi.entreprise ? moi.entreprise : '',
  ]
    .join('\n')
    .trimEnd();
}

/** Lien e-mail pré-rempli (le destinataire est à compléter par l'utilisateur). */
export function lienEmail(c: Contrat, texte: string) {
  const sujet = `Résiliation du contrat ${c.nom}${c.reference ? ` n° ${c.reference}` : ''}`;
  return `mailto:?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(texte)}`;
}

/** Rappel de suivi : vérifier qu'on a bien reçu la confirmation, 15 jours après l'envoi. */
export const JOURS_SUIVI_RESILIATION = 15;
