import type { Categorie, Domaine, Espace } from './nomenclature';

export type { Espace };

export type DocumentJoint = {
  id: string;
  nom: string;
  type: 'image' | 'pdf' | 'texte';
  uri?: string; // fichier local (image / pdf)
  texte?: string; // texte collé
  ajouteLe: string; // ISO
};

export type RendezVous = {
  id: string;
  titre: string;
  date: string; // ISO
  dureeMinutes: number;
  lieu: string;
  contact: string;
  notes: string;
  rappelMinutes: number | null; // null = pas de rappel
  categorie?: string;
  documents?: DocumentJoint[];
  espace?: Espace; // absent = perso (données d'avant les espaces)
  notificationId?: string | null;
};

export type Priorite = 'basse' | 'normale' | 'haute';

export type Alerte = {
  id: string;
  titre: string;
  date: string; // ISO : échéance (date de rendu, date de l'événement…)
  rappelMinutes?: number; // notification X minutes avant l'échéance (0 = à l'heure)
  priorite: Priorite;
  notes: string;
  terminee: boolean;
  categorie?: string; // code nomenclature, ex. EVT-MAR
  documents?: DocumentJoint[];
  espace?: Espace;
  // Spécifique aux invitations
  lieu?: string;
  organisateurs?: string[];
  dateLimiteReponse?: string | null;
  partagerParticipation?: boolean;
  notificationId?: string | null;
};

export type Periodicite = 'mensuel' | 'trimestriel' | 'annuel' | 'unique';

export type Contrat = {
  id: string;
  nom: string;
  partenaire: string; // fournisseur / opérateur actuel
  reference: string;
  montant: number | null;
  periodicite: Periodicite;
  dateDebut: string; // ISO
  dateFin: string | null; // ISO
  preavisJours: number; // délai de résiliation
  reconductionTacite: boolean;
  notes: string;
  categorie?: string; // ex. TEL-MOB, ASS-AUTO
  documents?: DocumentJoint[];
  espace?: Espace;
  recevoirOffres?: boolean; // consentement à être recontacté par des concurrents
  notificationId?: string | null;
};

export type Consentement = {
  version: string;
  texte: string;
  date: string; // ISO
  /** Domaines de la nomenclature pour lesquels l'utilisateur accepte des offres (TEL, ASS, ENE…). */
  domaines: string[];
};

/** Choisi à la création du compte : détermine les espaces disponibles. */
export type TypeCompte = 'particulier' | 'entreprise' | 'les_deux';

export type Profil = {
  appareilId: string; // identifiant anonyme généré à l'installation
  typeCompte: TypeCompte | null; // null = compte pas encore créé (écran de bienvenue)
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  codePostal: string;
  pseudo: string; // nom affiché aux autres invités
  // Espace professionnel
  entreprise: string;
  emailPro: string;
  telephonePro: string;
  consentementOffres: Consentement | null;
};

export type Donnees = {
  rendezVous: RendezVous[];
  alertes: Alerte[];
  contrats: Contrat[];
  profil: Profil;
  domainesPerso: Domaine[];
  categoriesPerso: Categorie[];
  espaceActif: Espace;
};

/** Résultat renvoyé par /api/analyser (voir src/server/extraction.ts). */
export type Extraction = {
  nature: 'invitation' | 'contrat' | 'rendez_vous' | 'rappel';
  categorie: string;
  titre: string;
  resume: string;
  date: string | null;
  lieu: string | null;
  organisateurs: string[];
  date_limite_reponse: string | null;
  contrat: {
    partenaire: string | null;
    reference: string | null;
    montant: number | null;
    periodicite: Periodicite | null;
    date_debut: string | null;
    date_fin: string | null;
    preavis_jours: number | null;
    reconduction_tacite: boolean | null;
    date_limite_resiliation: string | null;
    explication_resiliation: string;
  } | null;
  points_a_verifier: string[];
  /** Fournisseur reconnu (Free, EDF, AXA…), ajouté par le lecteur. */
  fournisseur?: string | null;
  /** Lecture par Claude ou par les règles locales (texte seulement). */
  moteur?: 'claude' | 'local';
};

/** Brouillon pré-rempli par l'analyse d'un document, consommé par les formulaires. */
export type Brouillon = {
  extraction: Extraction;
  document: DocumentJoint;
};
