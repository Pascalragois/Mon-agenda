/** Assemble ce qu'une autre app partage : titre, texte et lien, sans répéter un morceau déjà contenu dans un autre. */
export function texteDuPartage(p: { title?: string; text?: string; url?: string; texte?: string }) {
  const morceaux = [p.texte, p.title, p.text, p.url].map((x) => (x ?? '').trim()).filter(Boolean);
  return morceaux
    .filter((m, i) => !morceaux.some((autre, j) => j !== i && (autre === m ? j < i : autre.includes(m))))
    .join('\n');
}
