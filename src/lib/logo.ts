import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { conserverFichier } from './documents';
import { nouvelId } from './dates';
import type { DocumentJoint } from './types';

/** Côté le plus long d'un logo enregistré (en pixels). */
const TAILLE_LOGO = 256;

/** Réduit une image (web) : le logo est gardé en data URL pour survivre au rechargement de la page. */
function reduireSurLeWeb(uri: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new (globalThis as unknown as { Image: new () => HTMLImageElement }).Image();
    img.onload = () => {
      const echelle = Math.min(1, TAILLE_LOGO / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * echelle));
      canvas.height = Math.max(1, Math.round(img.height * echelle));
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = reject;
    img.src = uri;
  });
}

/** Choisit une image dans la galerie / les fichiers et la prépare comme logo. null si annulé. */
export async function choisirLogo(): Promise<DocumentJoint | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: Platform.OS !== 'web' });
  if (r.canceled) return null;
  const a = r.assets[0];
  if (Platform.OS === 'web') {
    const uri = await reduireSurLeWeb(a.uri);
    return { id: nouvelId(), nom: a.fileName ?? 'Logo', type: 'image', uri, ajouteLe: new Date().toISOString() };
  }
  return conserverFichier(a.uri, a.fileName ?? 'Logo', 'image');
}
