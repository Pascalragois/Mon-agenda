/**
 * Coffre à fichiers du navigateur (IndexedDB) : sur le web, un fichier choisi n'a qu'une adresse
 * temporaire (blob:…) qui disparaît à la fermeture de la page. On en garde une copie ici,
 * et la fiche pointe vers « coffre:<id> ».
 */
const BASE = 'reminder-fichiers';
const MAGASIN = 'fichiers';
const PREFIXE = 'coffre:';

let base: Promise<IDBDatabase> | null = null;
const ouvrir = () =>
  (base ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => {
      base = null;
      reject(r.error);
    };
  }));

const requete = async <T>(mode: IDBTransactionMode, action: (m: IDBObjectStore) => IDBRequest): Promise<T> => {
  const db = await ouvrir();
  return new Promise<T>((resolve, reject) => {
    const r = action(db.transaction(MAGASIN, mode).objectStore(MAGASIN));
    r.onsuccess = () => resolve(r.result as T);
    r.onerror = () => reject(r.error);
  });
};

// Adresses affichables de la session (id → blob:…), et copies en cours d'écriture
const adresses = new Map<string, string>();
const ecritures = new Map<string, Promise<void>>();

export const COFFRE_DISPONIBLE = typeof indexedDB !== 'undefined';
export const uriCoffre = (id: string) => PREFIXE + id;
export const idCoffre = (uri: string | undefined) => (uri?.startsWith(PREFIXE) ? uri.slice(PREFIXE.length) : null);

/** Copie le fichier (adresse du navigateur ou contenu) dans le coffre. */
export function rangerAuCoffre(id: string, source: string | Blob) {
  if (typeof source === 'string') adresses.set(id, source);
  const ecriture = (async () => {
    const blob = typeof source === 'string' ? await (await fetch(source)).blob() : source;
    await requete('readwrite', (m) => m.put(blob, id));
  })();
  ecritures.set(id, ecriture);
  ecriture.catch((e) => console.warn('Copie du fichier impossible', e)).finally(() => ecritures.delete(id));
}

export async function blobDuCoffre(id: string): Promise<Blob | null> {
  await ecritures.get(id)?.catch(() => undefined);
  const blob = await requete<Blob | undefined>('readonly', (m) => m.get(id)).catch(() => undefined);
  if (blob) return blob;
  const adresse = adresses.get(id);
  return adresse ? (await fetch(adresse)).blob().catch(() => null) : null;
}

/** Adresse à afficher ou ouvrir dans cette session (null : fichier introuvable). */
export async function adresseDuCoffre(id: string): Promise<string | null> {
  const connue = adresses.get(id);
  if (connue) return connue;
  const blob = await blobDuCoffre(id);
  if (!blob) return null;
  const adresse = URL.createObjectURL(blob);
  adresses.set(id, adresse);
  return adresse;
}

export function adresseConnue(id: string) {
  return adresses.get(id) ?? null;
}

export function retirerDuCoffre(id: string) {
  adresses.delete(id);
  void requete('readwrite', (m) => m.delete(id)).catch(() => undefined);
}
