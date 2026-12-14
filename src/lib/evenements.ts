import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';

import type { Alerte } from './types';

const normaliser = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Empreinte d'un événement : même date + mêmes organisateurs => même empreinte chez tous les invités,
 * sans envoyer au serveur ni le nom des organisateurs ni le lieu.
 */
export async function empreinteEvenement(a: Alerte): Promise<string | null> {
  const organisateurs = (a.organisateurs ?? []).map(normaliser).filter(Boolean).sort();
  if (organisateurs.length === 0) return null;
  const jour = a.date.slice(0, 10);
  return digestStringAsync(CryptoDigestAlgorithm.SHA256, `${a.categorie}|${jour}|${organisateurs.join('|')}`);
}
