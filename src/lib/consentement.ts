import { t } from './i18n';
import { domaine, domainesAvecOffres } from './nomenclature';
import type { Consentement, Profil } from './types';

/** Doit correspondre à VERSION_CONSENTEMENT côté serveur (src/server/leads.ts). */
export const VERSION_CONSENTEMENT = '2026-12-v4';

/** Libellés lisibles des domaines acceptés (« Assurances, Télécom »). */
export function libellesDomaines(codes: string[]) {
  const tous = domainesAvecOffres(['perso', 'pro']);
  return codes.map((c) => { const l = tous.find((d) => d.code === c)?.libelle; return l ? t(l) : c; }).join(', ');
}

/** Texte présenté à l'utilisateur : il nomme les domaines acceptés (consentement spécifique). */
export function texteConsentement(domaines: string[]) {
  // Le texte est traduit ; la version (VERSION_CONSENTEMENT) reste la même dans toutes les langues.
  return (
    t("J'accepte de recevoir des offres commerciales de partenaires de Mon Agenda pour : {domaines}.", {
      domaines: libellesDomaines(domaines) || t('(aucun domaine)'),
    }) +
    ' ' +
    t(
      "Pour mes contrats et contrôles obligatoires de ces domaines, Mon Agenda peut leur transmettre mes coordonnées (prénom, nom, e-mail, téléphone, code postal ; nom de l'entreprise et coordonnées professionnelles pour l'espace Pro) et leurs caractéristiques (contrat : type, fournisseur actuel, montant, date d'échéance ; contrôle : type, organisme actuel, équipement contrôlé hors immatriculation, date du prochain contrôle), afin qu'ils me proposent une offre de remplacement ou un devis.",
    ) +
    ' ' +
    t(
      'Ce partage peut être rémunéré. Je peux désactiver un domaine ou un contrat, ou retirer mon accord à tout moment depuis mon profil : mes données sont alors supprimées et ne sont plus transmises.',
    )
  );
}

/** Accord donné sur le texte actuel (un accord sur un ancien texte doit être redemandé). */
export function consentementAJour(p: Profil) {
  return p.consentementOffres?.version === VERSION_CONSENTEMENT && p.consentementOffres.domaines.length > 0;
}

/** Domaines acceptés (vide si l'accord est absent ou ancien). */
export function domainesAcceptes(p: Profil): string[] {
  return consentementAJour(p) ? p.consentementOffres!.domaines : [];
}

/** L'utilisateur accepte-t-il les offres pour la catégorie de ce contrat ou de ce contrôle ? */
export function offresAcceptees(p: Profil, categorie: string | undefined) {
  return domainesAcceptes(p).includes(domaine(categorie).code);
}

export function nouveauConsentement(domaines: string[]): Consentement | null {
  const d = [...new Set(domaines)].sort();
  if (!d.length) return null;
  return { version: VERSION_CONSENTEMENT, texte: texteConsentement(d), date: new Date().toISOString(), domaines: d };
}

/** Coordonnées minimales pour être recontacté. */
export const profilComplet = (p: Profil) => !!(p.prenom && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email) && /^\d{5}$/.test(p.codePostal));
