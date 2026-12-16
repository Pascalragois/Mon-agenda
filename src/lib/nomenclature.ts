/**
 * Nomenclature de rangement : DOMAINE-CATÉGORIE (ex. TEL-MOB, ASS-AUTO, EVT-MAR).
 * `comparable` = un concurrent peut proposer une offre de remplacement (éligible aux offres partenaires).
 * L'utilisateur peut ajouter ses propres domaines et catégories (`perso: true`), enregistrés sur son téléphone.
 * Chaque domaine appartient à l'espace personnel, professionnel, ou aux deux (`espaces`).
 * Ce fichier est partagé entre l'app et le serveur (route /api/analyser).
 */
import { t, tx } from './i18n';

export type Espace = 'perso' | 'pro';

// Libellés traduits à la lecture (la langue n'est pas connue au chargement du module)
export const ESPACES: Record<Espace, { libelle: string; couleur: string; icone: string }> = {
  perso: {
    get libelle() {
      return t('Perso');
    },
    couleur: '#2563EB',
    icone: 'home-outline',
  },
  pro: {
    get libelle() {
      return t('Pro');
    },
    couleur: '#0F766E',
    icone: 'briefcase-outline',
  },
};

export type Domaine = {
  code: string;
  libelle: string;
  icone: string; // nom Ionicons
  couleur: string;
  nature: 'evenement' | 'contrat' | 'rappel';
  espaces?: Espace[]; // absent = les deux espaces
  perso?: boolean;
};

export type Categorie = {
  code: string;
  domaine: string;
  libelle: string;
  comparable: boolean;
  perso?: boolean;
  /** Réservée à certains espaces (absent = comme son domaine). */
  espaces?: Espace[];
};

const DOMAINES_BASE: Domaine[] = [
  { code: 'EVT', libelle: tx('Événements & invitations'), icone: 'gift-outline', couleur: '#DB2777', nature: 'evenement', espaces: ['perso'] },
  { code: 'TEL', libelle: tx('Télécom'), icone: 'phone-portrait-outline', couleur: '#2563EB', nature: 'contrat' },
  { code: 'ENE', libelle: tx('Énergie & eau'), icone: 'flash-outline', couleur: '#CA8A04', nature: 'contrat' },
  { code: 'ASS', libelle: tx('Assurances'), icone: 'shield-checkmark-outline', couleur: '#7C3AED', nature: 'contrat' },
  { code: 'BAN', libelle: tx('Banque & crédit'), icone: 'card-outline', couleur: '#0F766E', nature: 'contrat' },
  { code: 'ABO', libelle: tx('Abonnements'), icone: 'tv-outline', couleur: '#EA580C', nature: 'contrat' },
  { code: 'VEH', libelle: tx('Véhicule'), icone: 'car-outline', couleur: '#475569', nature: 'contrat' },
  { code: 'CTL', libelle: tx('Contrôles & vérifications'), icone: 'checkmark-done-circle-outline', couleur: '#B91C1C', nature: 'rappel' },
  { code: 'LOG', libelle: tx('Logement'), icone: 'home-outline', couleur: '#65A30D', nature: 'contrat', espaces: ['perso'] },
  { code: 'EDU', libelle: tx('École & études'), icone: 'school-outline', couleur: '#0891B2', nature: 'rappel', espaces: ['perso'] },
  { code: 'SAN', libelle: tx('Santé'), icone: 'medkit-outline', couleur: '#DC2626', nature: 'rappel', espaces: ['perso'] },
  { code: 'ACH', libelle: tx('Achats & garanties'), icone: 'receipt-outline', couleur: '#9333EA', nature: 'rappel' },
  { code: 'ADM', libelle: tx('Administratif'), icone: 'folder-open-outline', couleur: '#64748B', nature: 'rappel', espaces: ['perso'] },
  // Espace professionnel
  // Clients et projets : le logiciel métier de l'entreprise s'en charge souvent : masqués par défaut (MASQUES_PAR_DEFAUT)
  { code: 'CLI', libelle: tx('Clients & prospects'), icone: 'people-outline', couleur: '#0F766E', nature: 'rappel', espaces: ['pro'] },
  { code: 'PRJ', libelle: tx('Projets & tâches'), icone: 'checkbox-outline', couleur: '#4F46E5', nature: 'rappel', espaces: ['pro'] },
  { code: 'EVP', libelle: tx('Événements pro'), icone: 'mic-outline', couleur: '#BE185D', nature: 'evenement', espaces: ['pro'] },
  { code: 'RHA', libelle: tx('RH & administratif'), icone: 'id-card-outline', couleur: '#B45309', nature: 'rappel', espaces: ['pro'] },
  { code: 'DEP', libelle: tx('Déplacements'), icone: 'airplane-outline', couleur: '#0369A1', nature: 'rappel', espaces: ['pro'] },
  { code: 'LOC', libelle: tx('Locaux & bail'), icone: 'business-outline', couleur: '#65A30D', nature: 'contrat', espaces: ['pro'] },
  { code: 'FOU', libelle: tx('Fournisseurs & matériel'), icone: 'construct-outline', couleur: '#57534E', nature: 'contrat', espaces: ['pro'] },
  { code: 'DIV', libelle: tx('Divers'), icone: 'ellipsis-horizontal-circle-outline', couleur: '#94A3B8', nature: 'rappel' },
];

/** Catégorie réservée à l'espace Pro (contrôles des entreprises : un particulier ne les voit pas). */
const pro = (x: Categorie): Categorie => ({ ...x, espaces: ['pro'] });
const c = (code: string, libelle: string, comparable = false): Categorie => ({
  code,
  domaine: code.split('-')[0],
  libelle,
  comparable,
});

const CATEGORIES_BASE: Categorie[] = [
  c('EVT-MAR', tx('Mariage / PACS')),
  c('EVT-ANN', tx('Anniversaire')),
  c('EVT-BAP', tx('Baptême / communion')),
  c('EVT-NAI', tx('Naissance')),
  c('EVT-FET', tx('Fête / soirée')),
  c('EVT-DEU', tx('Obsèques')),
  c('EVT-AUT', tx('Autre événement')),

  c('TEL-MOB', tx('Forfait mobile'), true),
  c('TEL-BOX', tx('Box internet / fibre'), true),
  c('TEL-FIX', tx('Ligne fixe'), true),

  c('ENE-ELE', tx('Électricité'), true),
  c('ENE-GAZ', tx('Gaz'), true),
  c('ENE-EAU', tx('Eau')),

  c('ASS-AUTO', tx('Assurance auto / moto'), true),
  c('ASS-HAB', tx('Assurance habitation'), true),
  c('ASS-SAN', tx('Mutuelle santé'), true),
  c('ASS-EMP', tx('Assurance emprunteur'), true),
  c('ASS-VIE', tx('Prévoyance / assurance vie'), true),
  c('ASS-ANI', tx('Assurance animaux'), true),
  c('ASS-AUT', tx('Autre assurance'), true),

  c('BAN-CPT', tx('Compte / carte bancaire'), true),
  c('BAN-CRE', tx('Crédit consommation'), true),
  c('BAN-IMM', tx('Crédit immobilier'), true),

  c('ABO-TV', tx('TV / streaming')),
  c('ABO-SPO', tx('Salle de sport'), true),
  c('ABO-PRE', tx('Presse / magazines')),
  c('ABO-LOG', tx('Logiciels / cloud')),
  c('ABO-AUT', tx('Autre abonnement')),

  c('VEH-LOA', tx('Leasing / LOA / LLD'), true),
  c('VEH-ENT', tx('Entretien véhicule')),

  c('CTL-CTV', tx('Contrôle technique voiture / utilitaire'), true),
  pro(c('CTL-CTP', tx('Contrôle technique camion / poids lourd'), true)),
  pro(c('CTL-POL', tx('Contrôle pollution (utilitaire)'), true)),
  pro(c('CTL-TAC', tx('Chronotachygraphe'), true)),
  pro(c('CTL-LEV', tx('Appareils de levage (VGP)'), true)),
  pro(c('CTL-EXT', tx('Extincteurs / RIA'), true)),
  pro(c('CTL-INC', tx('Alarme incendie / désenfumage'), true)),
  pro(c('CTL-ELE', tx('Installations électriques'), true)),
  pro(c('CTL-POR', tx('Portes et portails automatiques'), true)),
  c('CTL-CHA', tx('Chaudière / climatisation / ramonage'), true),
  c('CTL-AUT', tx('Autre contrôle périodique')),

  c('LOG-BAIL', tx('Bail / loyer')),
  c('LOG-ENT', tx('Entretien (chaudière, alarme…)'), true),

  c('EDU-DEV', tx('Devoir à rendre')),
  c('EDU-EXA', tx('Contrôle / examen')),
  c('EDU-INS', tx('Inscription / dossier')),
  c('EDU-REU', tx('Réunion / parents-profs')),
  c('EDU-AUT', tx('Autre (école)')),

  c('CLI-RDV', tx('Rendez-vous client')),
  c('CLI-DEV', tx('Devis / relance')),
  c('CLI-COM', tx('Commande / livraison')),
  c('CLI-FAC', tx('Facture à encaisser')),
  c('CLI-AUT', tx('Autre (clients)')),

  c('PRJ-TAC', tx('Tâche / échéance')),
  c('PRJ-LIV', tx('Livrable')),
  c('PRJ-REU', tx('Réunion')),
  c('PRJ-AUT', tx('Autre (projets)')),

  c('EVP-SAL', tx('Salon / foire')),
  c('EVP-SEM', tx('Séminaire / conférence')),
  c('EVP-SOI', tx('Soirée / afterwork')),
  c('EVP-AUT', tx('Autre événement pro')),

  c('RHA-FRA', tx('Note de frais')),
  c('RHA-CON', tx('Congés / absence')),
  c('RHA-ENT', tx('Entretien annuel')),
  c('RHA-FOR', tx('Formation')),
  c('RHA-AUT', tx('Autre (RH)')),

  c('DEP-TRA', tx('Train / avion')),
  c('DEP-HOT', tx('Hôtel')),
  c('DEP-VEH', tx('Location de véhicule')),

  pro(c('LOC-BAIL', tx('Bail commercial (3-6-9)'))),
  pro(c('LOC-AUT', tx('Autre (locaux)'))),
  c('FOU-MAT', tx('Maintenance / matériel'), true),
  c('FOU-LOC', tx('Location / leasing matériel'), true),
  c('FOU-PRE', tx('Prestataire / sous-traitant')),
  c('FOU-FAC', tx('Facture fournisseur à payer')),

  c('SAN-RDV', tx('Rendez-vous médical')),
  c('SAN-VAC', tx('Vaccin / suivi')),

  c('ADM-IMP', tx('Impôts')),
  c('ADM-CNI', tx("Carte d'identité")),
  c('ADM-PAS', tx('Passeport')),
  c('ADM-PER', tx('Permis de conduire')),
  c('ADM-SEJ', tx('Titre de séjour')),
  c('ADM-PAP', tx("Autre papier d'identité")),
  c('ADM-AUT', tx('Autre démarche')),

  c('ACH-GAR', tx("Garantie d'achat")),
  c('ACH-RET', tx('Retour / rétractation')),
  c('ACH-AUT', tx('Autre (achats)')),

  c('DIV-AUT', tx('Divers')),
];

/** Libellé dans la langue choisie (les domaines et catégories créés par l'utilisateur restent tels quels). */
function traduit<T extends { libelle: string; perso?: boolean }>(x: T): T {
  return x.perso ? x : { ...x, libelle: t(x.libelle) };
}

/** Espaces ouverts selon le type de compte choisi à la création. */
export function espacesDuCompte(type: 'particulier' | 'entreprise' | 'les_deux' | null): Espace[] {
  if (type === 'entreprise') return ['pro'];
  if (type === 'particulier') return ['perso'];
  return ['perso', 'pro'];
}

/** Domaines pour lesquels des partenaires peuvent proposer des offres (au moins une catégorie comparable). */
export function domainesAvecOffres(espaces: Espace[]): Domaine[] {
  return DOMAINES_BASE.filter(
    (d) => espaces.some((e) => dansEspace(d, e)) && CATEGORIES_BASE.some((x) => x.domaine === d.code && x.comparable),
  ).map(traduit);
}

/**
 * Domaines et catégories masqués par l'utilisateur pour alléger les choix (les fiches existantes restent intactes).
 * Sans réglage enregistré : ce que le logiciel métier d'une entreprise gère déjà (clients, projets, factures).
 */
export const MASQUES_PAR_DEFAUT = ['CLI', 'PRJ', 'FOU-FAC'];
let masques: string[] = MASQUES_PAR_DEFAUT;

export function definirMasques(m?: string[] | null) {
  masques = m ?? MASQUES_PAR_DEFAUT;
}

/** Domaine (code DOM) ou catégorie (code DOM-CAT) masqué, directement ou par son domaine. */
export function estMasque(code: string) {
  return masques.includes(code) || masques.includes(code.split('-')[0]);
}

/** Codes de base (stables) : utilisés par le serveur pour valider les leads. */
export const CODES_CATEGORIES = CATEGORIES_BASE.map((x) => x.code) as [string, ...string[]];

/** Codes de base proposés dans un espace (pour la lecture automatique). */
export function codesDeLEspace(espace: Espace) {
  const domaines = DOMAINES_BASE.filter((d) => dansEspace(d, espace)).map((d) => d.code);
  return CATEGORIES_BASE.filter((c) => domaines.includes(c.domaine) && categorieDansEspace(c, espace) && !estMasque(c.code)).map((c) => c.code) as [string, ...string[]];
}

/** La catégorie est-elle proposée dans cet espace ? */
export function categorieDansEspace(c: Pick<Categorie, 'espaces'>, espace: Espace) {
  return !c.espaces || c.espaces.includes(espace);
}

// Domaines et catégories créés par l'utilisateur (mis à jour par le store)
let domainesPerso: Domaine[] = [];
let categoriesPerso: Categorie[] = [];

export function definirPersonnalisees(domaines: Domaine[], categories: Categorie[]) {
  domainesPerso = domaines.map((d) => ({ ...d, perso: true }));
  categoriesPerso = categories.map((c) => ({ ...c, comparable: false, perso: true }));
}

/** Le domaine est-il proposé dans cet espace ? */
export function dansEspace(d: Domaine, espace: Espace) {
  return !d.espaces || d.espaces.includes(espace);
}

/** Domaines proposés dans l'espace ; avecMasques : y compris ceux que l'utilisateur a masqués. */
export function domainesDeLEspace(espace: Espace, avecMasques = false): Domaine[] {
  return tousLesDomaines().filter((d) => dansEspace(d, espace) && (avecMasques || !estMasque(d.code)));
}

export function tousLesDomaines(): Domaine[] {
  const divers = DOMAINES_BASE[DOMAINES_BASE.length - 1];
  return [...DOMAINES_BASE.slice(0, -1), ...domainesPerso, divers].map(traduit);
}

export function toutesLesCategories(): Categorie[] {
  return [...CATEGORIES_BASE, ...categoriesPerso].map(traduit);
}

export function categorie(code?: string | null): Categorie {
  return traduit([...CATEGORIES_BASE, ...categoriesPerso].find((x) => x.code === code) ?? CATEGORIES_BASE[CATEGORIES_BASE.length - 1]);
}

export function domaine(code?: string | null): Domaine {
  const d = categorie(code).domaine;
  return traduit([...DOMAINES_BASE, ...domainesPerso].find((x) => x.code === d) ?? DOMAINES_BASE[DOMAINES_BASE.length - 1]);
}

export function categoriesDuDomaine(codeDomaine: string, espace?: Espace, avecMasques = false) {
  return toutesLesCategories().filter(
    (x) => x.domaine === codeDomaine && (!espace || categorieDansEspace(x, espace)) && (avecMasques || !masques.includes(x.code)),
  );
}

const sansAccents = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

/** Code unique à partir d'un libellé : « Sport » -> SPO, puis SPO2… */
function codeUnique(base: string, longueur: number, existants: string[]) {
  const racine = (sansAccents(base).slice(0, longueur) || 'PER').padEnd(3, 'X');
  let code = racine;
  for (let i = 2; existants.includes(code); i++) code = `${racine}${i}`;
  return code;
}

export function nouveauDomaine(libelle: string, couleur: string, icone: string, espace: Espace): Domaine {
  const code = codeUnique(libelle, 3, tousLesDomaines().map((d) => d.code));
  return { code, libelle: libelle.trim(), couleur, icone, nature: 'rappel', espaces: [espace], perso: true };
}

export function nouvelleCategorie(codeDomaine: string, libelle: string): Categorie {
  const existants = toutesLesCategories().map((c) => c.code);
  const suffixe = codeUnique(libelle, 4, []);
  let code = `${codeDomaine}-${suffixe}`;
  for (let i = 2; existants.includes(code); i++) code = `${codeDomaine}-${suffixe}${i}`;
  return { code, domaine: codeDomaine, libelle: libelle.trim(), comparable: false, perso: true };
}

/** Couleurs et icônes proposées pour un nouveau domaine. */
export const COULEURS_PERSO = ['#0EA5E9', '#14B8A6', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#84CC16', '#6B7280'];
export const ICONES_PERSO = [
  'star-outline',
  'football-outline',
  'musical-notes-outline',
  'airplane-outline',
  'paw-outline',
  'heart-outline',
  'construct-outline',
  'people-outline',
  'book-outline',
  'cart-outline',
];

/** Texte compact injecté dans le prompt d'extraction (toujours en français, langue du prompt). */
export function nomenclatureTexte(espace?: Espace) {
  const propose = (x: { code: string; espaces?: Espace[] }) => (!espace || !x.espaces || x.espaces.includes(espace)) && !estMasque(x.code);
  return DOMAINES_BASE.filter(propose).map(
    (d) => `${d.code} ${d.libelle}: ` + CATEGORIES_BASE.filter((x) => x.domaine === d.code && propose(x)).map((x) => `${x.code} (${x.libelle})`).join(', '),
  ).join('\n');
}
