import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { depuisPayloads, type PartageRecu } from './partageRecu';

/**
 * Ce qu'une autre app (WhatsApp, Mail, Fichiers…) a partagé avec Mon Agenda, via le menu « Partager ».
 * Nécessite l'application installée (pas Expo Go) : sinon, rien n'est reçu et rien ne plante.
 */
export function partagesEnAttente(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    return Sharing.getSharedPayloads().length > 0;
  } catch {
    return false;
  }
}

export type { PartageRecu };

export async function lirePartages(): Promise<PartageRecu> {
  const vide = { texte: '', fichier: null, autresFichiers: 0 };
  if (Platform.OS === 'web') return vide;
  let recus: Sharing.ResolvedSharePayload[];
  try {
    recus = await Sharing.getResolvedSharedPayloadsAsync();
  } catch {
    return vide;
  }
  return depuisPayloads(recus);
}

/** Efface les copies temporaires (le fichier lu a déjà été copié dans les documents de l'app). */
export function oublierPartages() {
  if (Platform.OS === 'web') return;
  try {
    Sharing.clearSharedPayloads();
  } catch {
    // module absent (Expo Go)
  }
}
