export type RendezVous = {
  id: string;
  titre: string;
  date: string; // ISO
  dureeMinutes: number;
  lieu: string;
  contact: string;
  notes: string;
  rappelMinutes: number | null; // null = pas de rappel
  notificationId?: string | null;
};

export type Priorite = 'basse' | 'normale' | 'haute';

export type Alerte = {
  id: string;
  titre: string;
  date: string; // ISO
  priorite: Priorite;
  notes: string;
  terminee: boolean;
  notificationId?: string | null;
};

export type Periodicite = 'mensuel' | 'trimestriel' | 'annuel' | 'unique';

export type Contrat = {
  id: string;
  nom: string;
  partenaire: string; // fournisseur / client
  reference: string;
  montant: number | null;
  periodicite: Periodicite;
  dateDebut: string; // ISO
  dateFin: string | null; // ISO
  preavisJours: number; // délai de résiliation
  reconductionTacite: boolean;
  notes: string;
  notificationId?: string | null;
};

export type Donnees = {
  rendezVous: RendezVous[];
  alertes: Alerte[];
  contrats: Contrat[];
};
