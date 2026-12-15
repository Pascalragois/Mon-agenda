/**
 * Texte d'un PDF « numérique » (contrat, facture, rapport généré par un logiciel), sans IA.
 * Un PDF scanné (une image par page) n'a pas de texte : la fonction renvoie alors une chaîne vide.
 */
export async function texteDuPdf(base64: string): Promise<string> {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const octets = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const pdf = await getDocumentProxy(octets);
  const { text } = await extractText(pdf, { mergePages: true });
  return text.replace(/[ \t]+/g, ' ').trim();
}
