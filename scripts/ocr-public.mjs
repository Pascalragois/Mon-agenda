/**
 * Lecture des photos sur l'appareil (version web) : copie le moteur de reconnaissance de texte
 * (tesseract.js, gratuit, sans service extérieur), le modèle de langue et le lecteur de PDF (pdf.js) dans public/ocr,
 * servi tel quel par l'application. Lancé automatiquement après `npm install`.
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = (...p) => join(racine, 'node_modules', ...p);
const cible = join(racine, 'public', 'ocr');
const fichiers = [
  [nm('tesseract.js', 'dist', 'tesseract.min.js'), 'tesseract.min.js'],
  [nm('tesseract.js', 'dist', 'worker.min.js'), 'worker.min.js'],
  [nm('tesseract.js-core', 'tesseract-core-lstm.wasm.js'), 'tesseract-core-lstm.wasm.js'],
  [nm('tesseract.js-core', 'tesseract-core-simd-lstm.wasm.js'), 'tesseract-core-simd-lstm.wasm.js'],
  [nm('@tesseract.js-data', 'fra', '4.0.0_best_int', 'fra.traineddata.gz'), join('lang', 'fra.traineddata.gz')],
  // PDF scanné : chaque page est d'abord dessinée en image (pdf.js)
  [nm('pdfjs-dist', 'build', 'pdf.min.mjs'), 'pdf.min.mjs'],
  [nm('pdfjs-dist', 'build', 'pdf.worker.min.mjs'), 'pdf.worker.min.mjs'],
];
if (!fichiers.every(([src]) => existsSync(src))) {
  console.warn('ocr-public : modules de lecture absents, lecture des photos sur l’appareil désactivée.');
  process.exit(0);
}
mkdirSync(join(cible, 'lang'), { recursive: true });
for (const [src, nom] of fichiers) copyFileSync(src, join(cible, nom));
console.log('ocr-public : moteur de lecture copié dans public/ocr');
