/**
 * Nomenclature de rangement : DOMAINE-CATÉGORIE (ex. TEL-MOB, ASS-AUTO, EVT-MAR).
 * `comparable` = un concurrent peut proposer une offre de remplacement (éligible aux offres partenaires).
 * L'utilisateur peut ajouter ses propres domaines et catégories (`perso: true`), enregistrés sur son téléphone.
 * Chaque domaine appartient à l'espace personnel, professionnel, ou aux deux (`espaces`).
 * Ce fichier est partagé entre l'app et le serveur (route /api/analyser).
 */
export type Espace = 'perso' | 'pro';

export const ESPACES: Record<Espace, { libelle: string; couleur: string; icone: string }> = {
  perso: { libelle: 'Perso', couleur: '#2563EB', icone: 'home-outline' },
  pro: { libelle: 'Pro', couleur: '#0F766E', icone: 'briefcase-outline' },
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
};

const DOMAINES_BASE: Domaine[] = [
  { code: 'EVT', libelle: 'Événements & invitations', icone: 'gift-outline', couleur: '#DB2777', nature: 'evenement', espaces: ['perso'] },
  { code: 'TEL', libelle: 'Télécom', icone: 'phone-portrait-outline', couleur: '#2563EB', nature: 'contrat' },
  { code: 'ENE', libelle: 'Énergie & eau', icone: 'flash-outline', couleur: '#CA8A04', nature: 'contrat' },
  { code: 'ASS', libelle: 'Assurances', icone: 'shield-checkmark-outline', couleur: '#7C3AED', nature: 'contrat' },
  { code: 'BAN', libelle: 'Banque & crédit', icone: 'card-outline', couleur: '#0F766E', nature: 'contrat' },
  { code: 'ABO', libelle: 'Abonnements', icone: 'tv-outline', couleur: '#EA580C', nature: 'contrat' },
  { code: 'VEH', libelle: 'Véhicule', icone: 'car-outline', couleur: '#475569', nature: 'contrat' },
  { code: 'CTL', libelle: 'Contrôles & vérifications', icone: 'checkmark-done-circle-outline', couleur: '#B91C1C', nature: 'rappel' },
  { code: 'LOG', libelle: 'Logement', icone: 'home-outline', couleur: '#65A30D', nature: 'contrat', espaces: ['perso'] },
  { code: 'EDU', libelle: 'École & études', icone: 'school-outline', couleur: '#0891B2', nature: 'rappel', espaces: ['perso'] },
  { code: 'SAN', libelle: 'Santé', icone: 'medkit-outline', couleur: '#DC2626', nature: 'rappel', espaces: ['perso'] },
  { code: 'ACH', libelle: 'Achats & garanties', icone: 'receipt-outline', couleur: '#9333EA', nature: 'rappel' },
  { code: 'ADM', libelle: 'Administratif', icone: 'folder-open-outline', couleur: '#64748B', nature: 'rappel', espaces: ['perso'] },
  // Espace professionnel
  { code: 'CLI', libelle: 'Clients & prospects', icone: 'people-outline', couleur: '#0F766E', nature: 'rappel', espaces: ['pro'] },
  { code: 'PRJ', libelle: 'Projets & tâches', icone: 'checkbox-outline', couleur: '#4F46E5', nature: 'rappel', espaces: ['pro'] },
  { code: 'EVP', libelle: 'Événements pro', icone: 'mic-outline', couleur: '#BE185D', nature: 'evenement', espaces: ['pro'] },
  { code: 'RHA', libelle: 'RH & administratif', icone: 'id-card-outline', couleur: '#B45309', nature: 'rappel', espaces: ['pro'] },
  { code: 'DEP', libelle: 'Déplacements', icone: 'airplane-outline', couleur: '#0369A1', nature: 'rappel', espaces: ['pro'] },
  { code: 'FOU', libelle: 'Fournisseurs & matériel', icone: 'construct-outline', couleur: '#57534E', nature: 'contrat', espaces: ['pro'] },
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
  c('VEH-ENT', 'Entretien véhicule'),

  c('CTL-CTV', 'Contrôle technique voiture / utilitaire', true),
  c('CTL-CTP', 'Contrôle technique camion / poids lourd', true),
  c('CTL-POL', 'Contrôle pollution (utilitaire)', true),
  c('CTL-TAC', 'Chronotachygraphe', true),
  c('CTL-LEV', 'Appareils de levage (VGP)', true),
  c('CTL-EXT', 'Extincteurs / RIA', true),
  c('CTL-INC', 'Alarme incendie / désenfumage', true),
  c('CTL-ELE', 'Installations électriques', true),
  c('CTL-POR', 'Portes et portails automatiques', true),
  c('CTL-CHA', 'Chaudière / climatisation / ramonage', true),
  c('CTL-AUT', 'Autre contrôle périodique'),

  c('LOG-BAIL', 'Bail / loyer'),
  c('LOG-ENT', 'Entretien (chaudière, alarme…)', true),

  c('EDU-DEV', 'Devoir à rendre'),
  c('EDU-EXA', 'Contrôle / examen'),
  c('EDU-INS', 'Inscription / dossier'),
  c('EDU-REU', 'Réunion / parents-profs'),
  c('EDU-AUT', 'Autre (école)'),

  c('CLI-RDV', 'Rendez-vous client'),
  c('CLI-DEV', 'Devis / relance'),
  c('CLI-COM', 'Commande / livraison'),
  c('CLI-FAC', 'Facture à encaisser'),
  c('CLI-AUT', 'Autre (clients)'),

  c('PRJ-TAC', 'Tâche / échéance'),
  c('PRJ-LIV', 'Livrable'),
  c('PRJ-REU', 'Réunion'),
  c('PRJ-AUT', 'Autre (projets)'),

  c('EVP-SAL', 'Salon / foire'),
  c('EVP-SEM', 'Séminaire / conférence'),
  c('EVP-SOI', 'Soirée / afterwork'),
  c('EVP-AUT', 'Autre événement pro'),

  c('RHA-FRA', 'Note de frais'),
  c('RHA-CON', 'Congés / absence'),
  c('RHA-ENT', 'Entretien annuel'),
  c('RHA-FOR', 'Formation'),
  c('RHA-AUT', 'Autre (RH)'),

  c('DEP-TRA', 'Train / avion'),
  c('DEP-HOT', 'Hôtel'),
  c('DEP-VEH', 'Location de véhicule'),

  c('FOU-MAT', 'Maintenance / matériel', true),
  c('FOU-LOC', 'Location / leasing matériel', true),
  c('FOU-PRE', 'Prestataire / sous-traitant'),
  c('FOU-FAC', 'Facture fournisseur à payer'),

  c('SAN-RDV', 'Rendez-vous médical'),
  c('SAN-VAC', 'Vaccin / suivi'),

  c('ADM-IMP', 'Impôts'),
  c('ADM-CNI', "Carte d'identité"),
  c('ADM-PAS', 'Passeport'),
  c('ADM-PER', 'Permis de conduire'),
  c('ADM-SEJ', 'Titre de séjour'),
  c('ADM-PAP', "Autre papier d'identité"),
  c('ADM-AUT', 'Autre démarche'),

  c('ACH-GAR', "Garantie d'achat"),
  c('ACH-RET', 'Retour / rétractation'),
  c('ACH-AUT', 'Autre (achats)'),

  c('DIV-AUT', 'Divers'),
];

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
  );
}

/** Codes de base (stables) : utilisés par le serveur pour valider les leads. */
export const CODES_CATEGORIES = CATEGORIES_BASE.map((x) => x.code) as [string, ...string[]];

/** Codes de base proposés dans un espace (pour la lecture automatique). */
export function codesDeLEspace(espace: Espace) {
  const domaines = DOMAINES_BASE.filter((d) => dansEspace(d, espace)).map((d) => d.code);
  return CATEGORIES_BASE.filter((c) => domaines.includes(c.domaine)).map((c) => c.code) as [string, ...string[]];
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

export function domainesDeLEspace(espace: Espace): Domaine[] {
  return tousLesDomaines().filter((d) => dansEspace(d, espace));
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

/** Texte compact injecté dans le prompt d'extraction. */
export function nomenclatureTexte(espace?: Espace) {
  return DOMAINES_BASE.filter((d) => !espace || dansEspace(d, espace)).map(
    (d) => `${d.code} ${d.libelle}: ` + CATEGORIES_BASE.filter((x) => x.domaine === d.code).map((x) => `${x.code} (${x.libelle})`).join(', '),
  ).join('\n');
}
