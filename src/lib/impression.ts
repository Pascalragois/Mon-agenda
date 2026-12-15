import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/** Échappe le texte pour l'insérer dans une page HTML. */
export const html = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Page A4 simple, lisible à l'impression. */
export function pageA4(titre: string, corps: string) {
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${html(titre)}</title>
<style>
@page { size: A4; margin: 20mm; }
body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 11.5pt; line-height: 1.45; color: #111; }
h1 { font-size: 16pt; margin: 0 0 8px; } h2 { font-size: 12.5pt; margin: 18px 0 6px; }
table { width: 100%; border-collapse: collapse; font-size: 10pt; } th, td { border: 1px solid #ccc; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #f1f5f9; } .doux { color: #555; } .retard { color: #b91c1c; font-weight: 600; } .bientot { color: #c2410c; font-weight: 600; } .ok { color: #15803d; }
.lettre { white-space: pre-wrap; }
</style></head><body>${corps}</body></html>`;
}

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
