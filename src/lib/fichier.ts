import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

/**
 * Propose d'enregistrer ou d'envoyer un fichier texte :
 * navigateur : téléchargement ; téléphone : menu de partage (Fichiers, e-mail, Calendrier, Drive…).
 */
export async function partagerFichierTexte(texte: string, nom: string, o: { mime: string; uti?: string; titre: string }) {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([texte], { type: o.mime }));
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = nom;
    document.body.appendChild(lien);
    lien.click();
    lien.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const cible = new File(Paths.cache, nom);
  if (cible.exists) cible.delete();
  cible.create();
  cible.write(texte);
  await Sharing.shareAsync(cible.uri, { mimeType: o.mime, dialogTitle: o.titre, UTI: o.uti });
}

/** Même chose pour un fichier binaire (Excel…). */
export async function partagerFichierOctets(octets: Uint8Array, nom: string, o: { mime: string; uti?: string; titre: string }) {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([octets as BlobPart], { type: o.mime }));
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = nom;
    document.body.appendChild(lien);
    lien.click();
    lien.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const cible = new File(Paths.cache, nom);
  if (cible.exists) cible.delete();
  cible.create();
  cible.write(octets);
  await Sharing.shareAsync(cible.uri, { mimeType: o.mime, dialogTitle: o.titre, UTI: o.uti });
}
