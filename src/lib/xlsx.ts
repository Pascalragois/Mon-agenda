/**
 * Fichier Excel (.xlsx) minimal, sans bibliothèque : une ou plusieurs feuilles,
 * ligne d'en-tête en gras figée, filtres automatiques, largeurs de colonnes,
 * vraies dates (triables dans Excel) et montants en euros.
 *
 * Un .xlsx est une archive ZIP de fichiers XML ; on l'écrit sans compression.
 */

export type TypeColonne = 'texte' | 'date' | 'dateHeure' | 'nombre' | 'montant';
export type Colonne = { titre: string; largeur?: number; type?: TypeColonne };
export type Cellule = string | number | Date | null | undefined;
export type Feuille = { nom: string; colonnes: Colonne[]; lignes: Cellule[][] };

// ---------- ZIP (méthode « stockée », sans compression)
const TABLE_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(o: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < o.length; i++) c = TABLE_CRC[(c ^ o[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}
function zip(fichiers: { nom: string; contenu: string }[]): Uint8Array {
  const parties: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let decalage = 0;
  for (const f of fichiers) {
    const nom = utf8(f.nom);
    const data = utf8(f.contenu);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // noms en UTF-8
    local.setUint16(8, 0, true); // stocké
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nom.length, true);
    parties.push(new Uint8Array(local.buffer), nom, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, data.length, true);
    c.setUint16(28, nom.length, true);
    c.setUint32(42, decalage, true);
    central.push(new Uint8Array(c.buffer), nom);
    decalage += 30 + nom.length + data.length;
  }
  const tailleCentral = central.reduce((s, p) => s + p.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, fichiers.length, true);
  fin.setUint16(10, fichiers.length, true);
  fin.setUint32(12, tailleCentral, true);
  fin.setUint32(16, decalage, true);
  const tout = [...parties, ...central, new Uint8Array(fin.buffer)];
  const sortie = new Uint8Array(tout.reduce((s, p) => s + p.length, 0));
  let i = 0;
  for (const p of tout) {
    sortie.set(p, i);
    i += p.length;
  }
  return sortie;
}

// ---------- Feuilles
const xml = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function lettre(col: number) {
  let s = '';
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
/** Date Excel : nombre de jours depuis le 30/12/1899, à l'heure locale (ce que voit l'utilisateur). */
export function dateExcel(d: Date) {
  return (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) - Date.UTC(1899, 11, 30)) / 86_400_000;
}
// Styles : 0 normal · 1 en-tête · 2 date · 3 date et heure · 4 montant · 5 texte retour à la ligne
const STYLE: Record<TypeColonne, number> = { texte: 5, date: 2, dateHeure: 3, nombre: 0, montant: 4 };

function nomFeuille(nom: string, pris: Set<string>) {
  let n = nom.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Feuille';
  for (let i = 2; pris.has(n.toLowerCase()); i++) n = `${n.slice(0, 28)} ${i}`;
  pris.add(n.toLowerCase());
  return n;
}

function feuilleXml(f: Feuille) {
  const cols = f.colonnes.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.largeur ?? 16}" customWidth="1"/>`).join('');
  const entete = `<row r="1">${f.colonnes.map((c, i) => `<c r="${lettre(i)}1" t="inlineStr" s="1"><is><t>${xml(c.titre)}</t></is></c>`).join('')}</row>`;
  const lignes = f.lignes
    .map((l, r) => {
      const n = r + 2;
      const cellules = l
        .map((v, i) => {
          const ref = `${lettre(i)}${n}`;
          const type = f.colonnes[i]?.type ?? 'texte';
          if (v == null || v === '') return '';
          if (v instanceof Date) {
            if (isNaN(v.getTime())) return '';
            return `<c r="${ref}" s="${type === 'date' ? 2 : 3}"><v>${dateExcel(v)}</v></c>`;
          }
          if (typeof v === 'number') return Number.isFinite(v) ? `<c r="${ref}" s="${STYLE[type] === 5 ? 0 : STYLE[type]}"><v>${v}</v></c>` : '';
          return `<c r="${ref}" t="inlineStr" s="5"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
        })
        .join('');
      return `<row r="${n}">${cellules}</row>`;
    })
    .join('');
  const derniere = `${lettre(Math.max(0, f.colonnes.length - 1))}${f.lignes.length + 1}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>${entete}${lignes}</sheetData>${f.colonnes.length ? `<autoFilter ref="A1:${derniere}"/>` : ''}<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm"/><numFmt numFmtId="166" formatCode="#,##0.00 &quot;€&quot;"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** Classeur Excel (.xlsx) prêt à enregistrer. */
export function classeurXlsx(feuilles: Feuille[], o: { titre?: string; auteur?: string } = {}): Uint8Array {
  const liste = feuilles.length ? feuilles : [{ nom: 'Feuille', colonnes: [], lignes: [] }];
  const pris = new Set<string>();
  const noms = liste.map((f) => nomFeuille(f.nom, pris));
  const maintenant = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const fichiers = [
    {
      nom: '[Content_Types].xml',
      contenu: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${liste.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    },
    {
      nom: '_rels/.rels',
      contenu: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    },
    {
      nom: 'docProps/core.xml',
      contenu: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(o.titre ?? '')}</dc:title><dc:creator>${xml(o.auteur ?? 'Mon Agenda')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${maintenant}</dcterms:created></cp:coreProperties>`,
    },
    {
      nom: 'xl/workbook.xml',
      contenu: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${noms.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${liste
        .map((f, i) => (f.colonnes.length ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(noms[i].replace(/'/g, "''"))}'!$A$1:$${lettre(f.colonnes.length - 1)}$${f.lignes.length + 1}</definedName>` : ''))
        .join('')}</definedNames></workbook>`,
    },
    {
      nom: 'xl/_rels/workbook.xml.rels',
      contenu: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${liste.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${liste.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    { nom: 'xl/styles.xml', contenu: STYLES },
    ...liste.map((f, i) => ({ nom: `xl/worksheets/sheet${i + 1}.xml`, contenu: feuilleXml(f) })),
  ];
  return zip(fichiers);
}

export const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
