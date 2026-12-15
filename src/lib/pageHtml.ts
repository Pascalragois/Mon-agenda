/** Échappe le texte pour l'insérer dans une page HTML. */
export const html = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Page A4 simple, lisible à l'impression. */
export function pageA4(titre: string, corps: string) {
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${html(titre)}</title>
<style>
@page { size: A4; margin: 20mm; }
body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 11.5pt; line-height: 1.45; color: #111; }
h1 { font-size: 16pt; margin: 0 0 8px; } h2 { font-size: 12.5pt; margin: 18px 0 6px; } h3 { font-size: 11pt; margin: 12px 0 4px; color: #333; }
table { width: 100%; border-collapse: collapse; font-size: 10pt; } th, td { border: 1px solid #ccc; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #f1f5f9; } .doux { color: #555; } .retard { color: #b91c1c; font-weight: 600; } .bientot { color: #c2410c; font-weight: 600; } .ok { color: #15803d; }
.lettre { white-space: pre-wrap; }
</style></head><body>${corps}</body></html>`;
}
