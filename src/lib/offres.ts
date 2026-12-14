import { envoyerLead, envoyerLeadControle, retirerLeads } from './api';
import { domainesAcceptes, nouveauConsentement, offresAcceptees } from './consentement';
import { estControle } from './controles';
import { categorie as infoCategorie, domaine } from './nomenclature';
import type { Alerte, Contrat, Profil } from './types';

/** Envoie ou retire le lead d'un contrat selon son option « Recevoir des offres » et les domaines acceptés. */
export async function synchroniserLead(c: Contrat, ancien: Contrat | undefined, profil: Profil) {
  try {
    if (c.recevoirOffres && offresAcceptees(profil, c.categorie)) await envoyerLead(c, profil);
    else if (ancien?.recevoirOffres) await retirerLeads(profil.appareilId, c.id);
  } catch (e) {
    console.warn('Synchronisation des offres impossible', e);
  }
}

/**
 * Même chose pour un contrôle obligatoire : lead actif tant que le contrôle est à faire.
 * Contrôle effectué (fiche terminée) ou supprimé : le lead est retiré ; le suivant envoie le sien.
 */
export async function synchroniserLeadControle(a: Alerte, ancien: Alerte | undefined, profil: Profil) {
  try {
    if (estControle(a.categorie) && a.recevoirOffres && !a.terminee && offresAcceptees(profil, a.categorie)) {
      await envoyerLeadControle(a, profil);
    } else if (ancien?.recevoirOffres || a.recevoirOffres) {
      await retirerLeads(profil.appareilId, a.id);
    }
  } catch (e) {
    console.warn('Synchronisation des offres impossible', e);
  }
}

type Actions = {
  profil: Profil;
  contrats: Contrat[]; // tous les espaces
  alertes: Alerte[]; // les contrôles obligatoires peuvent aussi recevoir des offres
  enregistrerProfil: (p: Profil) => Promise<void>;
  enregistrerContrat: (c: Contrat) => Promise<void>;
  enregistrerAlerte: (a: Alerte) => Promise<void>;
};

/**
 * Change les domaines pour lesquels l'utilisateur accepte des offres.
 * Domaine retiré : données supprimées chez nous (et donc plus transmises) pour ses contrats et contrôles.
 * Domaine ajouté : ses contrats comparables et ses contrôles à venir de ce domaine sont proposés aux partenaires.
 * Lève une erreur si le serveur est injoignable pour un retrait (l'accord n'est alors pas modifié).
 */
export async function changerDomainesOffres(
  { profil, contrats, alertes, enregistrerProfil, enregistrerContrat, enregistrerAlerte }: Actions,
  domaines: string[],
) {
  const avant = domainesAcceptes(profil);
  const consentementOffres = nouveauConsentement(domaines);
  const nouveau: Profil = { ...profil, consentementOffres };
  const retires = avant.filter((d) => !domaines.includes(d));
  const controles = alertes.filter((a) => estControle(a.categorie));
  const fiches: { id: string; categorie?: string; recevoirOffres?: boolean }[] = [...contrats, ...controles];

  if (!consentementOffres) {
    if (profil.consentementOffres) await retirerLeads(profil.appareilId);
  } else {
    for (const f of fiches.filter((x) => x.recevoirOffres && retires.includes(domaine(x.categorie).code))) {
      await retirerLeads(profil.appareilId, f.id);
    }
  }
  await enregistrerProfil(nouveau);

  const ajoute = (categorie: string | undefined) => {
    const d = domaine(categorie).code;
    return infoCategorie(categorie).comparable && domaines.includes(d) && !avant.includes(d);
  };
  for (const c of contrats) {
    if (c.recevoirOffres && !domaines.includes(domaine(c.categorie).code)) {
      await enregistrerContrat({ ...c, recevoirOffres: false });
    } else if (!c.recevoirOffres && ajoute(c.categorie)) {
      const active = { ...c, recevoirOffres: true };
      await enregistrerContrat(active);
      await synchroniserLead(active, c, nouveau);
    }
  }
  for (const a of controles) {
    if (a.recevoirOffres && !domaines.includes(domaine(a.categorie).code)) {
      await enregistrerAlerte({ ...a, recevoirOffres: false });
    } else if (!a.recevoirOffres && !a.terminee && ajoute(a.categorie)) {
      const active = { ...a, recevoirOffres: true };
      await enregistrerAlerte(active);
      await synchroniserLeadControle(active, a, nouveau);
    }
  }
}
