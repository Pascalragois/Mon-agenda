import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Stockage serveur minimal (fichiers JSON) pour le développement.
 * En production, remplacer par une vraie base (PostgreSQL / Supabase…) :
 * les hébergements serverless n'ont pas de disque persistant.
 */
const DOSSIER = process.env.DATA_DIR ?? path.join(process.cwd(), '.donnees-serveur');

let file: Promise<unknown> = Promise.resolve();

async function lire<T>(nom: string, defaut: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path.join(DOSSIER, `${nom}.json`), 'utf8')) as T;
  } catch {
    return defaut;
  }
}

/** Lecture-modification-écriture sérialisée pour éviter les écritures concurrentes. */
export function modifier<T, R>(nom: string, defaut: T, fn: (valeur: T) => { valeur: T; resultat: R }): Promise<R> {
  const suite = file.then(async () => {
    const { valeur, resultat } = fn(await lire(nom, defaut));
    await mkdir(DOSSIER, { recursive: true });
    const cible = path.join(DOSSIER, `${nom}.json`);
    await writeFile(cible + '.tmp', JSON.stringify(valeur, null, 2));
    await rename(cible + '.tmp', cible);
    return resultat;
  });
  file = suite.catch(() => undefined);
  return suite;
}

export function consulter<T>(nom: string, defaut: T): Promise<T> {
  return file.then(() => lire(nom, defaut));
}
