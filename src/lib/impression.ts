import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export { html, pageA4 } from './pageHtml';

/** Impression (ou « Enregistrer en PDF » dans la fenêtre d'impression). */
export async function imprimer(page: string) {
  if (Platform.OS !== 'web') return Print.printAsync({ html: page });
  // Web : on imprime la page seule, dans un cadre invisible, sans le reste de l'application
  const cadre = document.createElement('iframe');
  cadre.style.position = 'fixed';
  cadre.style.width = '0';
  cadre.style.height = '0';
  cadre.style.border = '0';
  document.body.appendChild(cadre);
  const doc = cadre.contentDocument!;
  doc.open();
  doc.write(page);
  doc.close();
  await new Promise((r) => setTimeout(r, 100));
  cadre.contentWindow!.focus();
  cadre.contentWindow!.print();
  setTimeout(() => cadre.remove(), 60_000);
}

/** Crée un PDF et propose de l'envoyer ou de l'enregistrer (téléphone) ; sur le web, ouvre l'impression. */
export async function partagerPdf(page: string, titre: string) {
  if (Platform.OS === 'web') return imprimer(page);
  const { uri } = await Print.printToFileAsync({ html: page });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: titre, UTI: 'com.adobe.pdf' });
}
