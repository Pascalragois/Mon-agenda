/**
 * Papiers qui expirent (carte d'identité, passeport, permis, titre de séjour) et achats
 * (garantie, délai de rétractation) : on retient la date d'expiration et on prévient assez tôt
 * pour avoir le temps de faire la démarche.
 */
import { t, tx } from './i18n';

export type ReglePapier = {
  categorie: string;
  /** Nom court, pour le titre de l'alerte. */
  court: string;
  /** Prévenir N mois (ou N jours) avant l'expiration. */
  rappelMois?: number;
  rappelJours?: number;
  /** Durée de validité habituelle, pour calculer l'expiration à partir de la date de délivrance ou d'achat. */
  validiteMois: number | null;
  conseil: string;
  /** Mots du document (sans accents, en minuscules). */
  motif: RegExp;
  /** Mots qui montrent qu'il s'agit d'autre chose (un contrat d'assurance qui cite le permis…). */
  exclure?: RegExp;
};

const PAS_UN_CONTRAT = /\bassur|cotisation|contrat d'assurance|sinistre|prime annuelle|souscri/;

export const PAPIERS: ReglePapier[] = [
  {
    categorie: 'ADM-PAS',
    court: tx('Passeport'),
    rappelMois: 6,
    validiteMois: 120,
    conseil:
      tx('Prévenu 6 mois avant : les rendez-vous en mairie peuvent prendre plusieurs semaines, et certains pays exigent un passeport encore valable 6 mois après le retour.'),
    motif: /\bpasseport\b|\bpassport\b/,
    exclure: PAS_UN_CONTRAT,
  },
  {
    categorie: 'ADM-CNI',
    court: tx("Carte d'identité"),
    rappelMois: 6,
    validiteMois: 120,
    conseil:
      tx('Prévenu 6 mois avant : les rendez-vous en mairie peuvent prendre plusieurs semaines. Une carte délivrée à un adulte entre 2004 et 2013 reste valable 15 ans.'),
    motif: /carte (nationale )?d'identite|\bcni\b/,
    exclure: PAS_UN_CONTRAT,
  },
  {
    categorie: 'ADM-PER',
    court: tx('Permis de conduire'),
    rappelMois: 3,
    validiteMois: 180,
    conseil: tx('Le titre du permis au format carte est valable 15 ans. Le renouvellement se demande en ligne, sur le site de l’ANTS.'),
    motif: /permis de conduire|driving licence/,
    exclure: PAS_UN_CONTRAT,
  },
  {
    categorie: 'ADM-SEJ',
    court: tx('Titre de séjour'),
    rappelMois: 4,
    validiteMois: null,
    conseil: tx('La demande de renouvellement se fait dans les mois qui précèdent l’expiration : ne la laissez pas pour la dernière semaine.'),
    motif: /titre de sejour|carte de sejour|carte de resident/,
  },
  {
    categorie: 'ACH-RET',
    court: tx('Retour possible'),
    rappelJours: 3,
    validiteMois: null,
    conseil: tx('Pour un achat à distance, vous avez 14 jours après la réception pour changer d’avis, sans avoir à vous justifier.'),
    motif: /retractation/,
    exclure: PAS_UN_CONTRAT,
  },
  {
    categorie: 'ACH-GAR',
    court: tx('Garantie'),
    rappelMois: 1,
    validiteMois: 24,
    conseil:
      tx('La garantie légale de conformité couvre pendant 2 ans tout produit neuf acheté à un professionnel. Gardez la facture : elle est indispensable pour faire jouer la garantie.'),
    motif: /garantie[\s\S]{0,80}(facture|achat|ticket|commande|produit|article|appareil)|(facture|ticket de caisse|achat|commande)[\s\S]{0,300}garantie/,
    exclure: PAS_UN_CONTRAT,
  },
];

/** Règle avec le nom court et le conseil dans la langue choisie. */
export function traduirePapier(p: ReglePapier): ReglePapier {
  return { ...p, court: t(p.court), conseil: t(p.conseil) };
}

export function reglePapier(categorie?: string | null): ReglePapier | null {
  const p = PAPIERS.find((x) => x.categorie === categorie);
  return p ? traduirePapier(p) : null;
}
export const estPapier = (categorie?: string | null) => !!reglePapier(categorie);

/** Type de papier ou d'achat reconnu dans un texte (sans accents, en minuscules). */
export function reconnaitrePapier(texte: string): ReglePapier | null {
  const p = PAPIERS.find((x) => x.motif.test(texte) && !x.exclure?.test(texte));
  return p ? traduirePapier(p) : null;
}

/** Durée de garantie écrite sur le document (« garantie 3 ans », « garantie de 6 mois »), en mois. */
export function dureeGarantie(texte: string): number | null {
  const m = texte.match(/garantie[^.\n]{0,30}?(\d{1,2})\s*(ans?|mois)\b/) ?? texte.match(/(\d{1,2})\s*(ans?|mois)\s*de garantie/);
  if (!m) return null;
  return m[2].startsWith('an') ? +m[1] * 12 : +m[1];
}

/** Minutes entre la notification et l'échéance : N mois (ou jours) avant, à 9 h. */
export function rappelPapierMinutes(regle: ReglePapier, echeance: Date): number {
  const r = new Date(echeance);
  if (regle.rappelJours) r.setDate(r.getDate() - regle.rappelJours);
  else r.setMonth(r.getMonth() - (regle.rappelMois ?? 1));
  r.setHours(9, 0, 0, 0);
  return Math.max(0, Math.round((echeance.getTime() - r.getTime()) / 60000));
}
