import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Linking, Platform } from 'react-native';

import { depuisBase64 } from './chiffrement';
import { nouvelId } from './dates';
import { t } from './i18n';
import type { DocumentJoint } from './types';

/** Copie le fichier choisi/photographié dans le dossier de l'app pour qu'il ne soit pas effacé. */
export function conserverFichier(uri: string, nom: string, type: 'image' | 'pdf'): DocumentJoint {
  const doc: DocumentJoint = { id: nouvelId(), nom, type, uri, ajouteLe: new Date().toISOString() };
  if (Platform.OS === 'web') return doc; // sur le web on garde l'URL du navigateur
  try {
    const dossier = new Directory(Paths.document, 'documents');
    dossier.create({ idempotent: true });
    const extension = type === 'pdf' ? 'pdf' : 'jpg';
    const cible = new File(dossier, `${doc.id}.${extension}`);
    new File(uri).copy(cible);
    return { ...doc, uri: cible.uri };
  } catch (e) {
    console.warn('Copie du document impossible', e);
    return doc;
  }
}

export function documentTexte(texte: string): DocumentJoint {
  return { id: nouvelId(), nom: t('Texte copié'), type: 'texte', texte, ajouteLe: new Date().toISOString() };
}

export async function lireBase64(uri: string): Promise<string> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    return new Promise((resolve, reject) => {
      const lecteur = new FileReader();
      lecteur.onload = () => resolve(String(lecteur.result).split(',')[1] ?? '');
      lecteur.onerror = reject;
      lecteur.readAsDataURL(blob);
    });
  }
  return new File(uri).base64();
}

export async function ouvrirDocument(doc: DocumentJoint) {
  if (!doc.uri) return;
  if (Platform.OS === 'web') {
    globalThis.open?.(doc.uri, '_blank');
  } else if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(doc.uri);
  } else {
    await Linking.openURL(doc.uri);
  }
}

export function supprimerFichier(doc: DocumentJoint) {
  if (Platform.OS === 'web' || !doc.uri) return;
  try {
    new File(doc.uri).delete();
  } catch {
    // déjà supprimé
  }
}

/** Recrée un document reçu en base64 (PV envoyé par un tiers…). Web : adresse data:, qui survit au rechargement. */
export function documentDepuisBase64(base64: string, nom: string, type: 'image' | 'pdf'): DocumentJoint {
  const doc: DocumentJoint = { id: nouvelId(), nom, type, ajouteLe: new Date().toISOString() };
  const mime = type === 'pdf' ? 'application/pdf' : /\.png$/i.test(nom) ? 'image/png' : 'image/jpeg';
  if (Platform.OS === 'web') return { ...doc, uri: `data:${mime};base64,${base64}` };
  const dossier = new Directory(Paths.document, 'documents');
  dossier.create({ idempotent: true });
  const fichier = new File(dossier, `${doc.id}.${type === 'pdf' ? 'pdf' : 'jpg'}`);
  fichier.create();
  fichier.write(depuisBase64(base64));
  return { ...doc, uri: fichier.uri };
}
