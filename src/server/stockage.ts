import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Stockage serveur minimal (fichiers JSON) pour le développement.
 * En production, remplacer par une vraie base (PostgreSQL / Supabase…) :
 * les hébergements serverless n'ont pas de disque persistant.
 */
const DOSSIER = process.env.DATA_DIR ?? path.join(process.cwd(), '.donnees-serveur');

let file: Promise<unknown> = Promise.resolve();

/**
 * Hébergement sans disque (EAS Hosting…) : les données restent en mémoire, le temps de vie de l'instance.
 * Suffisant pour une démonstration ; à remplacer par une base de données pour un usage réel.
 */
const memoire = new Map<string, unknown>();
let sansDisque = false;

async function lire<T>(nom: string, defaut: T): Promise<T> {
  if (memoire.has(nom)) return memoire.get(nom) as T;
  if (sansDisque) return defaut;
  try {
    return JSON.parse(await readFile(path.join(DOSSIER, `${nom}.json`), 'utf8')) as T;
  } catch {
    return defaut;
  }
}

async function ecrire(nom: string, valeur: unknown) {
  if (!sansDisque) {
    try {
      await mkdir(DOSSIER, { recursive: true });
      const cible = path.join(DOSSIER, `${nom}.json`);
      await writeFile(cible + '.tmp', JSON.stringify(valeur, null, 2));
      await rename(cible + '.tmp', cible);
      return;
    } catch (e) {
      sansDisque = true;
      console.warn('Stockage sur disque impossible : données gardées en mémoire', e);
    }
  }
  memoire.set(nom, valeur);
}

/** Lecture-modification-écriture sérialisée pour éviter les écritures concurrentes. */
export function modifier<T, R>(nom: string, defaut: T, fn: (valeur: T) => { valeur: T; resultat: R }): Promise<R> {
  const suite = file.then(async () => {
    const { valeur, resultat } = fn(await lire(nom, defaut));
    await ecrire(nom, valeur);
    return resultat;
  });
  file = suite.catch(() => undefined);
  return suite;
}

export function consulter<T>(nom: string, defaut: T): Promise<T> {
  return file.then(() => lire(nom, defaut));
}

/* ---------- Fichiers volumineux (sauvegardes chiffrées), un fichier par entrée ---------- */

const fichiersMemoire = new Map<string, string>();

function cheminFichier(dossier: string, nom: string) {
  if (!/^[a-z0-9-]+$/.test(dossier) || !/^[a-f0-9]{64}$/.test(nom)) throw new Error('Nom de fichier invalide');
  return path.join(DOSSIER, dossier, `${nom}.json`);
}

/** Vrai si les données survivent à un redémarrage du serveur (disque disponible). */
export function stockageDurable() {
  return !sansDisque;
}

export async function lireFichier(dossier: string, nom: string): Promise<string | null> {
  const cle = `${dossier}/${nom}`;
  if (fichiersMemoire.has(cle)) return fichiersMemoire.get(cle)!;
  if (sansDisque) return null;
  try {
    return await readFile(cheminFichier(dossier, nom), 'utf8');
  } catch {
    return null;
  }
}

export async function ecrireFichier(dossier: string, nom: string, contenu: string) {
  const cible = cheminFichier(dossier, nom);
  if (!sansDisque) {
    try {
      await mkdir(path.dirname(cible), { recursive: true });
      await writeFile(cible + '.tmp', contenu);
      await rename(cible + '.tmp', cible);
      return;
    } catch (e) {
      sansDisque = true;
      console.warn('Stockage sur disque impossible : données gardées en mémoire', e);
    }
  }
  fichiersMemoire.set(`${dossier}/${nom}`, contenu);
}

export async function effacerFichier(dossier: string, nom: string) {
  fichiersMemoire.delete(`${dossier}/${nom}`);
  if (sansDisque) return;
  await unlink(cheminFichier(dossier, nom)).catch(() => undefined);
}
