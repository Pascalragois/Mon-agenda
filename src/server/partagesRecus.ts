import { randomBytes } from 'node:crypto';

import { effacerFichier, ecrireFichier, lireFichier, modifier } from './stockage';

/**
 * Fichiers partagés vers l'application web installée (Android : « Partager › Mon Agenda »).
 * Le navigateur les envoie au serveur ; ils sont gardés 10 minutes au plus,
 * le temps que la page les reprenne, et effacés dès la première lecture.
 */
const DOSSIER = 'partages';
const INDEX = 'partages-index';
const DUREE_MS = 10 * 60_000;
export const TAILLE_MAX = 10_000_000; // octets

type Entree = { id: string; recuLe: number };

/** Retire de l'index les dépôts trop anciens et renvoie leurs identifiants (fichiers à effacer). */
function expirer(index: Entree[], ajout?: Entree) {
  const limite = Date.now() - DUREE_MS;
  const vieux = index.filter((e) => e.recuLe < limite).map((e) => e.id);
  return { valeur: [...index.filter((e) => e.recuLe >= limite), ...(ajout ? [ajout] : [])], resultat: vieux };
}

export async function deposer(nom: string, mimeType: string, octets: ArrayBuffer) {
  const id = randomBytes(32).toString('hex');
  await ecrireFichier(DOSSIER, id, JSON.stringify({ nom, mimeType, base64: Buffer.from(octets).toString('base64') }));
  const vieux = await modifier<Entree[], string[]>(INDEX, [], (index) => expirer(index, { id, recuLe: Date.now() }));
  for (const v of vieux) await effacerFichier(DOSSIER, v);
  return id;
}

export async function reprendre(id: string) {
  let present = false;
  const vieux = await modifier<Entree[], string[]>(INDEX, [], (index) => {
    present = index.some((e) => e.id === id && e.recuLe >= Date.now() - DUREE_MS);
    return expirer(index.filter((e) => e.id !== id));
  });
  for (const v of vieux) await effacerFichier(DOSSIER, v);
  const contenu = present ? await lireFichier(DOSSIER, id) : null;
  await effacerFichier(DOSSIER, id);
  return contenu ? (JSON.parse(contenu) as { nom: string; mimeType: string; base64: string }) : null;
}
