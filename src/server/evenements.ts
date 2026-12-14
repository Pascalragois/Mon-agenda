import { consulter, modifier } from './stockage';

type Participation = {
  empreinte: string; // hachage de l'événement calculé par l'app (date + organisateurs)
  appareilId: string;
  pseudo: string;
  majLe: string;
};

const NOM = 'participations';

/**
 * Enregistre (ou retire) la participation d'un utilisateur à un événement.
 * Ne renvoie les autres invités qu'à quelqu'un qui partage lui-même sa participation (réciprocité).
 */
export async function participer(p: { empreinte: string; appareilId: string; pseudo: string; partager: boolean }) {
  const toutes = await modifier<Participation[], Participation[]>(NOM, [], (liste) => {
    const autres = liste.filter((x) => !(x.empreinte === p.empreinte && x.appareilId === p.appareilId));
    const valeur = p.partager
      ? [...autres, { empreinte: p.empreinte, appareilId: p.appareilId, pseudo: p.pseudo, majLe: new Date().toISOString() }]
      : autres;
    return { valeur, resultat: valeur };
  });
  if (!p.partager) return [];
  return toutes
    .filter((x) => x.empreinte === p.empreinte && x.appareilId !== p.appareilId)
    .map((x) => ({ pseudo: x.pseudo }));
}

export async function supprimerParticipations(appareilId: string) {
  return modifier<Participation[], number>(NOM, [], (liste) => {
    const garder = liste.filter((x) => x.appareilId !== appareilId);
    return { valeur: garder, resultat: liste.length - garder.length };
  });
}

export function compterParticipants(empreinte: string) {
  return consulter<Participation[]>(NOM, []).then((l) => l.filter((x) => x.empreinte === empreinte).length);
}
