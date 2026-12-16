/**
 * Texte des fichiers bureautiques (Word, Excel, PowerPoint, LibreOffice), lu sur l'appareil :
 * ce sont des archives zip de XML. Rien n'est envoyé ailleurs pour cette lecture.
 */
import { strFromU8, unzipSync } from 'fflate';

export const extension = (nom: string) => /\.([a-z0-9]{1,5})$/i.exec(nom)?.[1]?.toLowerCase() ?? '';

/** Fichiers lisibles comme du texte brut. */
export const TEXTE_BRUT = new Set(['txt', 'csv', 'tsv', 'md', 'eml', 'html', 'htm', 'ics', 'vcs', 'json', 'xml', 'rtf']);
/** Fichiers dont on extrait le texte des XML. */
export const BUREAUTIQUE = new Set(['docx', 'docm', 'xlsx', 'xlsm', 'pptx', 'odt', 'ods', 'odp']);

const entites: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decoder = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (entites[e.toLowerCase()] ?? m),
  );

/** XML → texte : un retour à la ligne par paragraphe, une tabulation par cellule. */
function texteXml(xml: string) {
  return decoder(
    xml
      .replace(/<(w:tab|text:tab)\b[^>]*\/>/g, '\t')
      .replace(/<\/(w:p|a:p|text:p|text:h|table:table-row)>/g, '\n')
      .replace(/<\/table:table-cell>/g, '\t')
      .replace(/<(w:br|text:line-break)\b[^>]*\/>/g, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Excel : numéro de série → date (les dates y sont des nombres de jours depuis 1899). */
const dateExcel = (n: number) => {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
};

function texteExcel(fichiers: Record<string, Uint8Array>) {
  const partages = fichiers['xl/sharedStrings.xml']
    ? [...strFromU8(fichiers['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texteXml(m[1]))
    : [];
  // Styles de date : formats intégrés 14-22 et 45-47, ou formats personnalisés contenant d/m/y
  const styles = fichiers['xl/styles.xml'] ? strFromU8(fichiers['xl/styles.xml']) : '';
  const formatsDate = new Set<number>([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
  for (const m of styles.matchAll(/<numFmt [^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)) if (/[dmy]/i.test(m[2].replace(/\[[^\]]*\]|"[^"]*"/g, ''))) formatsDate.add(+m[1]);
  const xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? '';
  const stylesDate = [...xfs.matchAll(/<xf\b[^>]*?numFmtId="(\d+)"/g)].map((m) => formatsDate.has(+m[1]));
  const feuilles = Object.keys(fichiers)
    .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => +a.replace(/\D/g, '') - +b.replace(/\D/g, ''));
  const lignes: string[] = [];
  for (const f of feuilles) {
    for (const ligne of strFromU8(fichiers[f]).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const cellules: string[] = [];
      for (const c of ligne[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attributs = c[1];
        const contenu = c[2] ?? '';
        const type = /\bt="(\w+)"/.exec(attributs)?.[1];
        const style = +(/\bs="(\d+)"/.exec(attributs)?.[1] ?? -1);
        const v = /<v>([\s\S]*?)<\/v>/.exec(contenu)?.[1];
        if (type === 's' && v != null) cellules.push(partages[+v] ?? '');
        else if (type === 'inlineStr') cellules.push(texteXml(contenu));
        else if (v != null) {
          const n = Number(v);
          cellules.push(!isNaN(n) && stylesDate[style] && n > 1 && n < 200000 ? dateExcel(n) : decoder(v));
        }
      }
      if (cellules.some((x) => x.trim())) lignes.push(cellules.join('\t'));
    }
  }
  return lignes.join('\n');
}

/** Texte d'un fichier bureautique, ou null s'il n'est pas lisible. */
export function texteBureautique(nom: string, octets: Uint8Array): string | null {
  const ext = extension(nom);
  try {
    const fichiers = unzipSync(octets, { filter: (f) => /\.xml$/.test(f.name) && !/^(customXml|docProps)\//.test(f.name) });
    if (ext.startsWith('xls')) return texteExcel(fichiers);
    if (ext.startsWith('doc')) {
      const parties = Object.keys(fichiers).filter((n) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n));
      return parties.map((n) => texteXml(strFromU8(fichiers[n]))).join('\n');
    }
    if (ext === 'pptx') {
      return Object.keys(fichiers)
        .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
        .sort((a, b) => +a.replace(/\D/g, '') - +b.replace(/\D/g, ''))
        .map((n) => texteXml(strFromU8(fichiers[n])))
        .join('\n\n');
    }
    if (fichiers['content.xml']) return texteXml(strFromU8(fichiers['content.xml']));
  } catch {
    // archive abîmée ou protégée par mot de passe
  }
  return null;
}
