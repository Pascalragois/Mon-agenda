/**
 * Fusionne les traductions scripts/i18n-parts/*.json ({ "texte français": { en, es } }) dans src/i18n/en.ts et es.ts.
 * Les traductions déjà présentes dans les dictionnaires sont gardées (une traduction relue n'est pas écrasée).
 * Usage : node scripts/i18n-fusion.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const racine = path.resolve(import.meta.dirname, '..');
const dossier = path.join(racine, 'scripts/i18n-parts');
const charger = (l) => {
  const texte = fs.readFileSync(path.join(racine, 'src/i18n', `${l}.ts`), 'utf8');
  return Function(`return (${texte.slice(texte.indexOf('{', texte.indexOf('=')), texte.lastIndexOf('}') + 1)});`)();
};
const dicos = { en: charger('en'), es: charger('es') };
const conflits = [];
for (const f of fs.existsSync(dossier) ? fs.readdirSync(dossier).filter((x) => x.endsWith('.json')).sort() : []) {
  const parts = JSON.parse(fs.readFileSync(path.join(dossier, f), 'utf8'));
  for (const [fr, tr] of Object.entries(parts))
    for (const l of ['en', 'es']) {
      if (!tr?.[l]) continue;
      if (dicos[l][fr] && dicos[l][fr] !== tr[l]) conflits.push(`${f} ${l} « ${fr} » : « ${dicos[l][fr]} » gardé, « ${tr[l]} » ignoré`);
      else dicos[l][fr] = tr[l];
    }
}
const entete = {
  en: "/** Traductions anglaises : texte français d'origine → texte anglais. Les textes absents restent en français. */",
  es: "/** Traductions espagnoles : texte français d'origine → texte espagnol. Les textes absents restent en français. */",
};
for (const l of ['en', 'es']) {
  const lignes = Object.keys(dicos[l])
    .sort((a, b) => a.localeCompare(b, 'fr'))
    .map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(dicos[l][k])},`);
  fs.writeFileSync(path.join(racine, 'src/i18n', `${l}.ts`), `${entete[l]}\nconst ${l}: Record<string, string> = {\n${lignes.join('\n')}\n};\nexport default ${l};\n`);
  console.log(`${l} : ${lignes.length} traductions`);
}
conflits.forEach((c) => console.log('≠ ' + c));
