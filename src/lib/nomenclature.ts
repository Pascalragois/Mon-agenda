/**
 * Nomenclature de rangement : DOMAINE-CATÉGORIE (ex. TEL-MOB, ASS-AUTO, EVT-MAR).
 * `comparable` = un concurrent peut proposer une offre de remplacement (éligible aux offres partenaires).
 * L'utilisateur peut ajouter ses propres domaines et catégories (`perso: true`), enregistrés sur son téléphone.
 * Ce fichier est partagé entre l'app et le serveur (route /api/analyser).
 */
export type Domaine = {
  code: string;
  libelle: string;
  icone: string; // nom Ionicons
  couleur: string;
  nature: 'evenement' | 'contrat' | 'rappel';
  perso?: boolean;
};

export type Categorie = {
  code: string;
  domaine: string;
  libelle: string;
  comparable: boolean;
  perso?: boolean;
};

const DOMAINES_BASE: Domaine[] = [
  { code: 'EVT', libelle: 'Événements & invitations', icone: 'gift-outline', couleur: '#DB2777', nature: 'evenement' },
  { code: 'TEL', libelle: 'Télécom', icone: 'phone-portrait-outline', couleur: '#2563EB', nature: 'contrat' },
  { code: 'ENE', libelle: 'Énergie & eau', icone: 'flash-outline', couleur: '#CA8A04', nature: 'contrat' },
  { code: 'ASS', libelle: 'Assurances', icone: 'shield-checkmark-outline', couleur: '#7C3AED', nature: 'contrat' },
  { code: 'BAN', libelle: 'Banque & crédit', icone: 'card-outline', couleur: '#0F766E', nature: 'contrat' },
  { code: 'ABO', libelle: 'Abonnements', icone: 'tv-outline', couleur: '#EA580C', nature: 'contrat' },
  { code: 'VEH', libelle: 'Véhicule', icone: 'car-outline', couleur: '#475569', nature: 'contrat' },
  { code: 'LOG', libelle: 'Logement', icone: 'home-outline', couleur: '#65A30D', nature: 'contrat' },
  { code: 'EDU', libelle: 'École & études', icone: 'school-outline', couleur: '#0891B2', nature: 'rappel' },
  { code: 'TRA', libelle: 'Travail', icone: 'briefcase-outline', couleur: '#4F46E5', nature: 'rappel' },
  { code: 'SAN', libelle: 'Santé', icone: 'medkit-outline', couleur: '#DC2626', nature: 'rappel' },
  { code: 'ADM', libelle: 'Administratif', icone: 'folder-open-outline', couleur: '#64748B', nature: 'rappel' },
  { code: 'DIV', libelle: 'Divers', icone: 'ellipsis-horizontal-circle-outline', couleur: '#94A3B8', nature: 'rappel' },
];

const c = (code: string, libelle: string, comparable = false): Categorie => ({
  code,
  domaine: code.split('-')[0],
  libelle,
  comparable,
});

const CATEGORIES_BASE: Categorie[] = [
  c('EVT-MAR', 'Mariage / PACS'),
  c('EVT-ANN', 'Anniversaire'),
  c('EVT-BAP', 'Baptême / communion'),
  c('EVT-NAI', 'Naissance'),
  c('EVT-FET', 'Fête / soirée'),
  c('EVT-PRO', 'Événement professionnel'),
  c('EVT-DEU', 'Obsèques'),
  c('EVT-AUT', 'Autre événement'),

  c('TEL-MOB', 'Forfait mobile', true),
  c('TEL-BOX', 'Box internet / fibre', true),
  c('TEL-FIX', 'Ligne fixe', true),

  c('ENE-ELE', 'Électricité', true),
  c('ENE-GAZ', 'Gaz', true),
  c('ENE-EAU', 'Eau'),

  c('ASS-AUTO', 'Assurance auto / moto', true),
  c('ASS-HAB', 'Assurance habitation', true),
  c('ASS-SAN', 'Mutuelle santé', true),
  c('ASS-EMP', 'Assurance emprunteur', true),
  c('ASS-VIE', 'Prévoyance / assurance vie', true),
  c('ASS-ANI', 'Assurance animaux', true),
  c('ASS-AUT', 'Autre assurance', true),

  c('BAN-CPT', 'Compte / carte bancaire', true),
  c('BAN-CRE', 'Crédit consommation', true),
  c('BAN-IMM', 'Crédit immobilier', true),

  c('ABO-TV', 'TV / streaming'),
  c('ABO-SPO', 'Salle de sport', true),
  c('ABO-PRE', 'Presse / magazines'),
  c('ABO-LOG', 'Logiciels / cloud'),
  c('ABO-AUT', 'Autre abonnement'),

  c('VEH-LOA', 'Leasing / LOA / LLD', true),
  c('VEH-ENT', 'Entretien / contrôle technique'),

  c('LOG-BAIL', 'Bail / loyer'),
  c('LOG-ENT', 'Entretien (chaudière, alarme…)', true),

  c('EDU-DEV', 'Devoir à rendre'),
  c('EDU-EXA', 'Contrôle / examen'),
  c('EDU-INS', 'Inscription / dossier'),
  c('EDU-REU', 'Réunion / parents-profs'),
  c('EDU-AUT', 'Autre (école)'),

  c('TRA-TAC', 'Tâche / échéance'),
  c('TRA-REU', 'Réunion'),
  c('TRA-ADM', 'Démarche RH / note de frais'),

  c('SAN-RDV', 'Rendez-vous médical'),
  c('SAN-VAC', 'Vaccin / suivi'),

  c('ADM-IMP', 'Impôts'),
  c('ADM-PAP', "Papiers d'identité"),
  c('ADM-AUT', 'Autre démarche'),

  c('DIV-AUT', 'Divers'),
];

/** Codes de base (stables) : utilisés par le serveur pour valider les leads. */
export const CODES_CATEGORIES = CATEGORIES_BASE.map((x) => x.code) as [string, ...string[]];

// Domaines et catégories créés par l'utilisateur (mis à jour par le store)
let domainesPerso: Domaine[] = [];
let categoriesPerso: Categorie[] = [];

export function definirPersonnalisees(domaines: Domaine[], categories: Categorie[]) {
  domainesPerso = domaines.map((d) => ({ ...d, perso: true }));
  categoriesPerso = categories.map((c) => ({ ...c, comparable: false, perso: true }));
}

export function tousLesDomaines(): Domaine[] {
  const divers = DOMAINES_BASE[DOMAINES_BASE.length - 1];
  return [...DOMAINES_BASE.slice(0, -1), ...domainesPerso, divers];
}

export function toutesLesCategories(): Categorie[] {
  return [...CATEGORIES_BASE, ...categoriesPerso];
}

export function categorie(code?: string | null): Categorie {
  return toutesLesCategories().find((x) => x.code === code) ?? CATEGORIES_BASE[CATEGORIES_BASE.length - 1];
}

export function domaine(code?: string | null): Domaine {
  const d = categorie(code).domaine;
  return tousLesDomaines().find((x) => x.code === d) ?? DOMAINES_BASE[DOMAINES_BASE.length - 1];
}

export function categoriesDuDomaine(codeDomaine: string) {
  return toutesLesCategories().filter((x) => x.domaine === codeDomaine);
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

export function nouveauDomaine(libelle: string, couleur: string, icone: string): Domaine {
  const code = codeUnique(libelle, 3, tousLesDomaines().map((d) => d.code));
  return { code, libelle: libelle.trim(), couleur, icone, nature: 'rappel', perso: true };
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

/** Texte compact injecté dans le prompt d'extraction. */
export function nomenclatureTexte() {
  return DOMAINES_BASE.map(
    (d) => `${d.code} ${d.libelle}: ` + CATEGORIES_BASE.filter((x) => x.domaine === d.code).map((x) => `${x.code} (${x.libelle})`).join(', '),
  ).join('\n');
}
