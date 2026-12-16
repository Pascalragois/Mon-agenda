/**
 * Textes à traduire : node scripts/i18n.mjs
 *   - liste les textes passés à t('…') ou tx('…') dans src/ ;
 *   - signale les appels t(`… ${x} …`) (à écrire t('… {x} …', { x })) ;
 *   - indique les textes absents de src/i18n/en.ts et es.ts.
 * Options : --json (écrit scripts/i18n-cles.json), --manquants en|es (écrit les textes manquants en JSON).
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const racine = path.resolve(import.meta.dirname, '..');
const fichiers = [];
const parcourir = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'i18n') parcourir(p); }
    else if (/\.tsx?$/.test(e.name)) fichiers.push(p);
  }
};
parcourir(path.join(racine, 'src'));

const cles = new Map();
const problemes = [];
for (const f of fichiers) {
  const src = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visiter = (n) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && (n.expression.text === 't' || n.expression.text === 'tx') && n.arguments.length) {
      const a = n.arguments[0];
      const ligne = src.getLineAndCharacterOfPosition(n.getStart()).line + 1;
      const ou = `${path.relative(racine, f)}:${ligne}`;
      if (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a)) {
        if (!cles.has(a.text)) cles.set(a.text, ou);
      } else if (ts.isTemplateExpression(a)) problemes.push(`${ou} : t(\`…\${…}…\`) → écrire t('… {x} …', { x })`);
    }
    ts.forEachChild(n, visiter);
  };
  visiter(src);
}

const charger = (l) => {
  const texte = fs.readFileSync(path.join(racine, 'src/i18n', `${l}.ts`), 'utf8');
  const corps = texte.slice(texte.indexOf('{', texte.indexOf('=')), texte.lastIndexOf('}') + 1);
  return Function(`return (${corps});`)();
};
const args = process.argv.slice(2);
const dicos = { en: charger('en'), es: charger('es') };
console.log(`${cles.size} textes à traduire dans ${fichiers.length} fichiers.`);
for (const l of ['en', 'es']) {
  const manquants = [...cles.keys()].filter((k) => !dicos[l][k]);
  const inutiles = Object.keys(dicos[l]).filter((k) => !cles.has(k));
  console.log(`${l} : ${manquants.length} manquant(s), ${inutiles.length} inutilisé(s).`);
}
// Accolades : la traduction doit garder les mêmes {variables}
for (const l of ['en', 'es'])
  for (const [k, v] of Object.entries(dicos[l])) {
    const vars = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
    if (vars(k) !== vars(v)) problemes.push(`${l} : variables différentes pour « ${k} »`);
  }
problemes.forEach((p) => console.log('⚠ ' + p));
if (args.includes('--json')) fs.writeFileSync(path.join(racine, 'scripts/i18n-cles.json'), JSON.stringify(Object.fromEntries(cles), null, 1));
const iM = args.indexOf('--manquants');
if (iM >= 0) {
  const l = args[iM + 1];
  process.stdout.write(JSON.stringify([...cles.keys()].filter((k) => !dicos[l][k]), null, 1) + '\n');
}
process.exitCode = problemes.length ? 1 : 0;
