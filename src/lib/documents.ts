import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { Alert, Linking, Platform } from 'react-native';

import { adresseConnue, adresseDuCoffre, blobDuCoffre, COFFRE_DISPONIBLE, idCoffre, rangerAuCoffre, retirerDuCoffre, uriCoffre } from './coffre';

import { depuisBase64 } from './chiffrement';
import { nouvelId } from './dates';
import { t } from './i18n';
import type { DocumentJoint } from './types';

/** Copie le fichier choisi/photographié dans le dossier de l'app pour qu'il ne soit pas effacé. */
/** Empreinte du contenu (base64) : deux imports du même fichier ont la même. */
export function empreinte(base64: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < base64.length; i++) {
    const c = base64.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 + c, 0x5bd1e995) ^ (h2 >>> 15);
  }
  return `${base64.length}-${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
}

export function conserverFichier(uri: string, nom: string, type: 'image' | 'pdf' | 'fichier', base64?: string): DocumentJoint {
  const doc: DocumentJoint = { id: nouvelId(), nom, type, uri, ajouteLe: new Date().toISOString(), ...(base64 ? { empreinte: empreinte(base64) } : {}) };
  if (Platform.OS === 'web') {
    // L'adresse du navigateur (blob:…) disparaît à la fermeture de la page : copie dans le coffre
    if (!COFFRE_DISPONIBLE) return doc;
    rangerAuCoffre(doc.id, uri);
    return { ...doc, uri: uriCoffre(doc.id) };
  }
  try {
    const dossier = new Directory(Paths.document, 'documents');
    dossier.create({ idempotent: true });
    const extension = type === 'pdf' ? 'pdf' : type === 'fichier' ? (/\.([a-z0-9]{1,5})$/i.exec(nom)?.[1] ?? 'bin') : 'jpg';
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

const lireBlob = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resolve(String(lecteur.result).split(',')[1] ?? '');
    lecteur.onerror = reject;
    lecteur.readAsDataURL(blob);
  });

export async function lireBase64(uri: string): Promise<string> {
  const id = idCoffre(uri);
  if (id) {
    const blob = await blobDuCoffre(id);
    if (!blob) throw new Error(t('Fichier introuvable sur cet appareil.'));
    return lireBlob(blob);
  }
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
    const adresse = await adresseAffichable(doc.uri);
    if (adresse) ouvrirSurLeWeb(adresse, doc.nom);
    else Alert.alert(t('Fichier introuvable'), t('Ce fichier a été ajouté avant la mise à jour et n’a pas été conservé par le navigateur. Retirez-le puis ajoutez-le de nouveau.'));
  } else if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(doc.uri);
  } else {
    await Linking.openURL(doc.uri);
  }
}

export function supprimerFichier(doc: DocumentJoint) {
  const id = idCoffre(doc.uri);
  if (id) return retirerDuCoffre(id);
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
  if (Platform.OS === 'web') {
    if (!COFFRE_DISPONIBLE) return { ...doc, uri: `data:${mime};base64,${base64}` };
    rangerAuCoffre(doc.id, new Blob([depuisBase64(base64)], { type: mime }));
    return { ...doc, uri: uriCoffre(doc.id) };
  }
  const dossier = new Directory(Paths.document, 'documents');
  dossier.create({ idempotent: true });
  const fichier = new File(dossier, `${doc.id}.${type === 'pdf' ? 'pdf' : 'jpg'}`);
  fichier.create();
  fichier.write(depuisBase64(base64));
  return { ...doc, uri: fichier.uri };
}

/** Adresse utilisable par le navigateur (null : fichier perdu, comme les anciens liens blob:… après fermeture). */
async function adresseAffichable(uri: string): Promise<string | null> {
  const id = idCoffre(uri);
  if (id) return adresseDuCoffre(id);
  if (Platform.OS === 'web' && uri.startsWith('blob:')) {
    const vivant = await fetch(uri).then(
      () => true,
      () => false,
    );
    return vivant ? uri : null;
  }
  return uri;
}

/** Adresse d'un document pour l'afficher (miniature) ; perdu = le fichier n'existe plus. */
export function useAdresseDocument(uri: string | undefined): { adresse: string | null; perdu: boolean } {
  const immediate = !uri ? null : idCoffre(uri) ? adresseConnue(idCoffre(uri)!) : uri.startsWith('blob:') ? null : uri;
  const [etat, setEtat] = useState<{ uri?: string; adresse: string | null; perdu: boolean }>({ adresse: null, perdu: false });
  useEffect(() => {
    if (!uri || immediate) return;
    let annule = false;
    void adresseAffichable(uri).then((adresse) => !annule && setEtat({ uri, adresse, perdu: !adresse }));
    return () => {
      annule = true;
    };
  }, [uri, immediate]);
  if (immediate) return { adresse: immediate, perdu: false };
  return etat.uri === uri ? { adresse: etat.adresse, perdu: etat.perdu } : { adresse: null, perdu: false };
}

/** Images et PDF s'ouvrent dans un onglet ; les autres fichiers (Excel, Word…) se téléchargent sous leur nom. */
function ouvrirSurLeWeb(adresse: string, nom: string) {
  const lien = document.createElement('a');
  lien.href = adresse;
  lien.target = '_blank';
  lien.rel = 'noopener';
  if (!/\.(pdf|png|jpe?g|gif|webp|heic|txt)$/i.test(nom) && !adresse.startsWith('data:')) lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
}
