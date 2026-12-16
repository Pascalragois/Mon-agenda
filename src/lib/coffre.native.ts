/** Sur téléphone, les fichiers sont copiés dans le dossier de l'app (voir documents.ts) : pas de coffre. */
export const COFFRE_DISPONIBLE = false;
export const uriCoffre = (id: string) => id;
export const idCoffre = (_uri: string | undefined): string | null => null;
export function rangerAuCoffre(_id: string, _source: string | Blob) {}
export async function blobDuCoffre(_id: string): Promise<Blob | null> {
  return null;
}
export async function adresseDuCoffre(_id: string): Promise<string | null> {
  return null;
}
export function adresseConnue(_id: string): string | null {
  return null;
}
export function retirerDuCoffre(_id: string) {}
