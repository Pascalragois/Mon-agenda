import type { Categorie, Domaine, Espace } from './nomenclature';

export type { Espace };

export type DocumentJoint = {
  id: string;
  nom: string;
  type: 'image' | 'pdf' | 'texte' | 'fichier'; // fichier : Word, Excel, e-mail… joint tel quel
  uri?: string; // fichier local (image / pdf)
  texte?: string; // texte collé
  ajouteLe: string; // ISO
  empreinte?: string; // contenu du fichier résumé : reconnaît le même fichier ajouté deux fois
};

/** Fiches Pro partagées avec l'équipe. */
export type Partageable = {
  partage?: boolean; // partagée avec l'équipe (espace Pro uniquement)
  auteur?: string; // nom du collègue qui l'a créée ou modifiée en dernier
  majLe?: string; // ISO, dernière modification (le plus récent l'emporte)
  aEnvoyer?: boolean; // modification locale pas encore envoyée au serveur
  pasDoublonAvec?: string[]; // fiches que l'utilisateur a déclarées distinctes (pas des doublons)
  service?: string; // service de l'entreprise (Achats, RH…)
  responsable?: string; // collègue qui suit la fiche (reçoit le rappel)
  /** Espace Pro : société du groupe à laquelle appartient la fiche (identifiant propre à cet appareil). */
  societeId?: string;
};

export type RendezVous = Partageable & {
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

export type PassageControle = {
  fait: string;
  /** prévu pour cette date */
  prevu?: string;
  par?: string;
  organisme?: string;
  /** Procès-verbal / rapport du contrôle. */
  pv?: DocumentJoint;
};

export type Alerte = Partageable & {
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
  // Contrôles périodiques (CTL-*) : contrôle technique, extincteurs, VGP…
  periodiciteMois?: number | null; // le suivant est planifié à la date du contrôle + N mois
  equipement?: string; // véhicule (immatriculation), appareil, site…
  organisme?: string; // Apave, Bureau Veritas, centre de contrôle technique…
  dernierControle?: string | null; // ISO, date du dernier contrôle effectué
  /** Contrôles déjà faits sur cet équipement (le plus récent en dernier), transmis au contrôle suivant. */
  historique?: PassageControle[];
  telephoneOrganisme?: string;
  recevoirOffres?: boolean; // contrôle : accord pour recevoir des devis d'organismes concurrents
  /** Action confiée à un tiers (lien secret) et son suivi. */
  mission?: MissionLocale | null;
  notificationId?: string | null;
};

export type StatutMission = 'envoyee' | 'vue' | 'en_cours' | 'terminee' | 'retiree';
export type EtapeMission = { id: string; texte: string; faite: boolean; faiteLe?: string };
export type EvenementMission = {
  le: string;
  par: 'demandeur' | 'tiers';
  type: 'creee' | 'vue' | 'etape' | 'commentaire' | 'date' | 'pv' | 'terminee' | 'reouverte' | 'relance' | 'retiree';
  texte?: string;
};
/** État de la mission tel que le serveur le renvoie. */
export type EtatMission = {
  id: string;
  titre: string;
  details: string;
  lieu?: string;
  organisme?: string;
  equipement?: string;
  dateLimite: string;
  pour: string;
  de: string;
  societe?: string;
  etapes: EtapeMission[];
  journal: EvenementMission[];
  statut: StatutMission;
  dateProposee?: string;
  pv?: { nom: string; type: 'image' | 'pdf'; ajouteLe: string };
  creeLe: string;
  majLe: string;
  role: 'demandeur' | 'tiers';
};
/** Côté demandeur : jetons (secrets) + dernier état connu. */
export type MissionLocale = {
  jetonDemandeur: string;
  jetonTiers: string;
  /** Téléphone ou e-mail du tiers, pour renvoyer le lien. */
  contact?: string;
  etat: EtatMission;
  /** Dernier événement déjà signalé (pour ne notifier que les nouveautés). */
  vuJusquA: string;
  /** Rappel « relancer ? » planifié avant la date limite. */
  rappelId?: string | null;
  /** Le passage a été validé dans l'agenda (PV rattaché, contrôle suivant planifié). */
  validee?: boolean;
};

export type Periodicite = 'mensuel' | 'trimestriel' | 'annuel' | 'unique';

export type Contrat = Partageable & {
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
  dateRappel?: string | null; // date choisie pour être prévenu (absent = 7 jours avant la date limite, à 9 h)
  /** Date d'envoi de la lettre de résiliation (le rappel devient « vérifier la confirmation »). */
  resiliationEnvoyeeLe?: string | null;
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
  /** Pour les courriers (lettre de résiliation). */
  adresse?: string;
  ville?: string;
  pseudo: string; // nom affiché aux autres invités
  // Espace professionnel
  entreprise: string;
  emailPro: string;
  telephonePro: string;
  consentementOffres: Consentement | null;
  /** Notification du matin résumant la journée (absent = activée à 7 h 30). */
  resumeMatin?: { actif: boolean; heure: number };
  /** Adresse de transfert d'e-mails (<jeton>@<domaine>), si le serveur l'a activée. */
  adresseCourriel?: { jeton: string; domaine: string; adresse?: string };
  /** Point du mois (notification le 1er), actif par défaut. */
  pointDuMois?: boolean;
  /** Langue de l'application (absent = langue du téléphone). */
  langue?: 'fr' | 'en' | 'es';
};

export type TypeFiche = 'rdv' | 'alerte' | 'contrat';

/** Équipe Pro rejointe sur cet appareil. */
export type EquipeLocale = {
  id: string;
  nom: string;
  code: string; // code d'invitation à transmettre aux collègues
  membres: string[];
  jeton: string; // secret de ce membre (identifie l'appareil auprès du serveur)
  pseudo: string; // nom affiché aux collègues
  curseur: string | null; // dernière synchronisation (horloge serveur)
  synchroniseLe: string | null;
  suppressions: { type: TypeFiche; id: string; majLe: string }[]; // à envoyer
  services: string[]; // services de l'entreprise
  affectations: Record<string, string[]>; // services suivis par chaque collègue
  mesServices: string[]; // services suivis sur cet appareil : leurs rappels sont reçus
  /** Direction / responsable conformité : prévenu des contrôles en retard de tous les services. */
  recevoirRetards?: boolean;
};

/** Société de l'espace Pro. Un groupe peut en gérer plusieurs, chacune avec son logo et son équipe. */
export type Societe = {
  id: string;
  nom: string;
  /** Logo (image) gardé sur l'appareil ; à défaut, les initiales sur la couleur. */
  logo?: DocumentJoint | null;
  couleur: string;
  /** Équipe Pro de cette société (collègues, services). */
  equipe: EquipeLocale | null;
};

export type Donnees = {
  rendezVous: RendezVous[];
  alertes: Alerte[];
  contrats: Contrat[];
  profil: Profil;
  domainesPerso: Domaine[];
  categoriesPerso: Categorie[];
  /** Domaines et catégories masqués (absent = réglage par défaut, voir MASQUES_PAR_DEFAUT). */
  masques?: string[];
  /** Papiers du dossier que l'utilisateur n'a pas (pas de voiture…) : exclus du pourcentage. */
  dossierSansObjet?: string[];
  espaceActif: Espace;
  /** Sociétés de l'espace Pro (au moins une dès que le compte a l'espace Pro). */
  societes: Societe[];
  /** Société sur laquelle on travaille ; null = « Tout le groupe ». */
  societeActive: string | null;
  /** Famille (espace Perso) : même mécanisme de partage que l'équipe Pro, sans services. */
  famille: EquipeLocale | null;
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
    /** Durée ferme : pas de congé possible avant le terme. */
    duree_ferme?: boolean;
    date_limite_resiliation: string | null;
    explication_resiliation: string;
  } | null;
  /** Texte lu dans le document (lecture par les règles), pour reconnaître la société concernée. */
  texte_lu?: string;
  /** Locataire ou preneur nommé dans un bail (pour retrouver la société du groupe). */
  preneur?: string;
  /** Contrôle périodique (contrôle technique, extincteurs, VGP…), si le document en est un. */
  controle?: {
    organisme: string | null;
    equipement: string | null;
    date_controle: string | null;
    prochaine_date: string | null;
    periodicite_mois: number | null;
    resultat: string | null;
  } | null;
  points_a_verifier: string[];
  /** Fournisseur reconnu (Free, EDF, AXA…), ajouté par le lecteur. */
  fournisseur?: string | null;
  /** Lecture par Claude, par les règles locales (texte, PDF numérique), ou aucune (fiche à compléter). */
  moteur?: 'claude' | 'local' | 'aucun';
};

/** Brouillon pré-rempli par l'analyse d'un document, consommé par les formulaires. */
export type Brouillon = {
  extraction: Extraction;
  /** Société du groupe nommée dans le document (Pro). */
  societeId?: string;
  /** Absent pour une phrase tapée ou dictée (rien à joindre). */
  document: DocumentJoint | null;
};
