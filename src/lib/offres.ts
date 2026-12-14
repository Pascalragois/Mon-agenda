import { envoyerLead, retirerLeads } from './api';
import { domainesAcceptes, nouveauConsentement, offresAcceptees } from './consentement';
import { categorie as infoCategorie, domaine } from './nomenclature';
import type { Contrat, Profil } from './types';

/** Envoie ou retire le lead d'un contrat selon son option « Recevoir des offres » et les domaines acceptés. */
export async function synchroniserLead(c: Contrat, ancien: Contrat | undefined, profil: Profil) {
  try {
    if (c.recevoirOffres && offresAcceptees(profil, c.categorie)) await envoyerLead(c, profil);
    else if (ancien?.recevoirOffres) await retirerLeads(profil.appareilId, c.id);
  } catch (e) {
    console.warn('Synchronisation des offres impossible', e);
  }
}

type Actions = {
  profil: Profil;
  contrats: Contrat[]; // tous les espaces
  enregistrerProfil: (p: Profil) => Promise<void>;
  enregistrerContrat: (c: Contrat) => Promise<void>;
};

/**
 * Change les domaines pour lesquels l'utilisateur accepte des offres.
 * Domaine retiré : données supprimées chez nous (et donc plus transmises) pour ses contrats.
 * Domaine ajouté : ses contrats comparables de ce domaine sont proposés aux partenaires.
 * Lève une erreur si le serveur est injoignable pour un retrait (l'accord n'est alors pas modifié).
 */
export async function changerDomainesOffres({ profil, contrats, enregistrerProfil, enregistrerContrat }: Actions, domaines: string[]) {
  const avant = domainesAcceptes(profil);
  const consentementOffres = nouveauConsentement(domaines);
  const nouveau: Profil = { ...profil, consentementOffres };
  const retires = avant.filter((d) => !domaines.includes(d));

  if (!consentementOffres) {
    if (profil.consentementOffres) await retirerLeads(profil.appareilId);
  } else {
    for (const c of contrats.filter((x) => x.recevoirOffres && retires.includes(domaine(x.categorie).code))) {
      await retirerLeads(profil.appareilId, c.id);
    }
  }
  await enregistrerProfil(nouveau);

  for (const c of contrats) {
    const d = domaine(c.categorie).code;
    if (c.recevoirOffres && !domaines.includes(d)) {
      await enregistrerContrat({ ...c, recevoirOffres: false });
    } else if (!c.recevoirOffres && infoCategorie(c.categorie).comparable && domaines.includes(d) && !avant.includes(d)) {
      const active = { ...c, recevoirOffres: true };
      await enregistrerContrat(active);
      await synchroniserLead(active, c, nouveau);
    }
  }
}
