import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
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
