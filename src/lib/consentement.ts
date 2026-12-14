import type { Consentement, Profil } from './types';

/** Doit correspondre à VERSION_CONSENTEMENT côté serveur (src/server/leads.ts). */
export const VERSION_CONSENTEMENT = '2026-12-v2';

export const TEXTE_CONSENTEMENT =
  "J'accepte que Mon Agenda transmette à ses partenaires commerciaux (opérateurs télécom, fournisseurs d'énergie, " +
  'assureurs, banques et organismes de crédit) mes coordonnées (prénom, nom, e-mail, téléphone, code postal) ' +
  "et, pour les contrats de mon espace Pro, le nom de mon entreprise et mes coordonnées professionnelles, " +
  "ainsi que les caractéristiques des contrats pour lesquels j'active « Recevoir des offres » (type de contrat, " +
  "fournisseur actuel, montant, date d'échéance), afin qu'ils me contactent avec des offres de remplacement. " +
  'Ce partage peut être rémunéré. Je peux retirer mon accord à tout moment depuis mon profil : mes données ' +
  'sont alors supprimées et ne sont plus transmises.';

/** Accord donné sur le texte actuel (un accord sur un ancien texte doit être redemandé). */
export function consentementAJour(p: Profil) {
  return p.consentementOffres?.version === VERSION_CONSENTEMENT;
}

export function nouveauConsentement(): Consentement {
  return { version: VERSION_CONSENTEMENT, texte: TEXTE_CONSENTEMENT, date: new Date().toISOString() };
}
