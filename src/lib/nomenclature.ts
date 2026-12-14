/**
 * Nomenclature de rangement : DOMAINE-CATÉGORIE (ex. TEL-MOB, ASS-AUTO, EVT-MAR).
 * `comparable` = un concurrent peut proposer une offre de remplacement (éligible aux offres partenaires).
 * Ce fichier est partagé entre l'app et le serveur (route /api/analyser).
 */
export type Domaine = {
  code: string;
  libelle: string;
  icone: string; // nom Ionicons
  couleur: string;
  nature: 'evenement' | 'contrat' | 'rappel';
};

export type Categorie = {
  code: string;
  domaine: string;
  libelle: string;
  comparable: boolean;
};

export const DOMAINES: Domaine[] = [
  { code: 'EVT', libelle: 'Événements & invitations', icone: 'gift-outline', couleur: '#DB2777', nature: 'evenement' },
  { code: 'TEL', libelle: 'Télécom', icone: 'phone-portrait-outline', couleur: '#2563EB', nature: 'contrat' },
  { code: 'ENE', libelle: 'Énergie & eau', icone: 'flash-outline', couleur: '#CA8A04', nature: 'contrat' },
  { code: 'ASS', libelle: 'Assurances', icone: 'shield-checkmark-outline', couleur: '#7C3AED', nature: 'contrat' },
  { code: 'BAN', libelle: 'Banque & crédit', icone: 'card-outline', couleur: '#0F766E', nature: 'contrat' },
  { code: 'ABO', libelle: 'Abonnements', icone: 'tv-outline', couleur: '#EA580C', nature: 'contrat' },
  { code: 'VEH', libelle: 'Véhicule', icone: 'car-outline', couleur: '#475569', nature: 'contrat' },
  { code: 'LOG', libelle: 'Logement', icone: 'home-outline', couleur: '#65A30D', nature: 'contrat' },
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

export const CATEGORIES: Categorie[] = [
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

  c('SAN-RDV', 'Rendez-vous médical'),
  c('SAN-VAC', 'Vaccin / suivi'),

  c('ADM-IMP', 'Impôts'),
  c('ADM-PAP', "Papiers d'identité"),
  c('ADM-AUT', 'Autre démarche'),

  c('DIV-AUT', 'Divers'),
];

export const CODES_CATEGORIES = CATEGORIES.map((x) => x.code) as [string, ...string[]];

export function categorie(code?: string | null): Categorie {
  return CATEGORIES.find((x) => x.code === code) ?? CATEGORIES[CATEGORIES.length - 1];
}

export function domaine(code?: string | null): Domaine {
  const d = categorie(code).domaine;
  return DOMAINES.find((x) => x.code === d) ?? DOMAINES[DOMAINES.length - 1];
}

export function categoriesDuDomaine(codeDomaine: string) {
  return CATEGORIES.filter((x) => x.domaine === codeDomaine);
}

/** Texte compact injecté dans le prompt d'extraction. */
export function nomenclatureTexte() {
  return DOMAINES.map(
    (d) => `${d.code} ${d.libelle}: ` + categoriesDuDomaine(d.code).map((x) => `${x.code} (${x.libelle})`).join(', '),
  ).join('\n');
}
