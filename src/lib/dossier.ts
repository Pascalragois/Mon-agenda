import { tx } from './i18n';
import type { Alerte, Contrat, Espace } from './types';

/** Papier essentiel : une échéance qui coûte cher si on l'oublie. */
export type PapierEssentiel = {
  id: string;
  libelle: string;
  /** Ce qu'il faut photographier ou saisir. */
  aide: string;
  /** Catégories qui couvrent ce papier ; la première sert à créer la fiche. */
  codes: string[];
  nature: 'alerte' | 'contrat';
  icone: string;
};

const PERSO: PapierEssentiel[] = [
  { id: 'identite', libelle: tx('Carte d’identité ou passeport'), aide: tx('Date de fin de validité'), codes: ['ADM-PAS'], nature: 'alerte', icone: 'id-card-outline' },
  { id: 'assurance-auto', libelle: tx('Assurance auto / moto'), aide: tx('Attestation ou avis d’échéance'), codes: ['ASS-AUTO'], nature: 'contrat', icone: 'car-outline' },
  { id: 'controle-technique', libelle: tx('Contrôle technique'), aide: tx('Dernier procès-verbal'), codes: ['CTL-CTV'], nature: 'alerte', icone: 'construct-outline' },
  { id: 'assurance-habitation', libelle: tx('Assurance habitation'), aide: tx('Attestation ou avis d’échéance'), codes: ['ASS-HAB'], nature: 'contrat', icone: 'home-outline' },
  { id: 'mobile', libelle: tx('Forfait mobile'), aide: tx('Dernière facture'), codes: ['TEL-MOB'], nature: 'contrat', icone: 'phone-portrait-outline' },
  { id: 'internet', libelle: tx('Box internet'), aide: tx('Dernière facture'), codes: ['TEL-BOX'], nature: 'contrat', icone: 'wifi-outline' },
  { id: 'energie', libelle: tx('Électricité / gaz'), aide: tx('Dernière facture'), codes: ['ENE-ELE', 'ENE-GAZ'], nature: 'contrat', icone: 'flash-outline' },
  { id: 'mutuelle', libelle: tx('Mutuelle santé'), aide: tx('Carte ou échéancier'), codes: ['ASS-SAN'], nature: 'contrat', icone: 'medkit-outline' },
  { id: 'permis', libelle: tx('Permis de conduire'), aide: tx('Date de fin de validité'), codes: ['ADM-PER'], nature: 'alerte', icone: 'card-outline' },
];

const PRO: PapierEssentiel[] = [
  { id: 'pro-bail', libelle: tx('Bail commercial'), aide: tx('Bail signé (date de prise d’effet)'), codes: ['LOC-BAIL', 'LOC-AUT'], nature: 'contrat', icone: 'business-outline' },
  { id: 'pro-assurance', libelle: tx('Assurances (RC, locaux, flotte)'), aide: tx('Attestation ou avis d’échéance'), codes: ['ASS-AUT', 'ASS-AUTO', 'ASS-HAB'], nature: 'contrat', icone: 'shield-checkmark-outline' },
  { id: 'pro-vgp', libelle: tx('VGP appareils de levage'), aide: tx('Dernier rapport de contrôle'), codes: ['CTL-LEV'], nature: 'alerte', icone: 'construct-outline' },
  { id: 'pro-extincteurs', libelle: tx('Extincteurs'), aide: tx('Dernier rapport de contrôle'), codes: ['CTL-EXT'], nature: 'alerte', icone: 'flame-outline' },
  { id: 'pro-electricite', libelle: tx('Installations électriques'), aide: tx('Dernier rapport de contrôle'), codes: ['CTL-ELE'], nature: 'alerte', icone: 'flash-outline' },
  { id: 'pro-telephonie', libelle: tx('Téléphonie'), aide: tx('Contrat ou dernière facture'), codes: ['TEL-MOB', 'TEL-FIX', 'TEL-BOX'], nature: 'contrat', icone: 'call-outline' },
  { id: 'pro-photocopieur', libelle: tx('Photocopieur / matériel loué'), aide: tx('Contrat de location'), codes: ['FOU-LOC'], nature: 'contrat', icone: 'print-outline' },
];

export function papiersEssentiels(espace: Espace): PapierEssentiel[] {
  return espace === 'perso' ? PERSO : espace === 'pro' ? PRO : [];
}

export type EtatDossier = {
  papiers: (PapierEssentiel & { present: boolean; sansObjet: boolean })[];
  /** Pourcentage sur les papiers concernés (hors « je n'en ai pas »). */
  pourcentage: number;
  manquants: PapierEssentiel[];
  presents: number;
  concernes: number;
};

export function etatDossier(espace: Espace, alertes: Alerte[], contrats: Contrat[], sansObjet: string[]): EtatDossier | null {
  const liste = papiersEssentiels(espace);
  if (!liste.length) return null;
  const codes = new Set([...alertes.filter((a) => !a.terminee).map((a) => a.categorie), ...contrats.map((c) => c.categorie)]);
  const papiers = liste.map((p) => ({ ...p, present: p.codes.some((c) => codes.has(c)), sansObjet: sansObjet.includes(p.id) }));
  const concernes = papiers.filter((p) => !p.sansObjet);
  const presents = concernes.filter((p) => p.present).length;
  return {
    papiers,
    pourcentage: concernes.length ? Math.round((presents / concernes.length) * 100) : 100,
    manquants: concernes.filter((p) => !p.present),
    presents,
    concernes: concernes.length,
  };
}

/** Lien vers le formulaire pré-réglé sur la catégorie du papier. */
export const lienPapier = (p: PapierEssentiel) =>
  ({ pathname: p.nature === 'contrat' ? '/contrat/[id]' : '/alerte/[id]', params: { id: 'nouveau', categorie: p.codes[0] } }) as const;
