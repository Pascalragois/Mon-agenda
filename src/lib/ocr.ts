/**
 * Lecture d'une photo sur l'appareil (version web), gratuite et sans service extérieur :
 * le moteur tesseract.js et le modèle français sont servis par l'application (public/ocr).
 * La photo ne quitte pas le navigateur.
 *
 * Une photo peut être prise de travers : on essaie les quatre sens et on garde celui qui donne
 * le plus de mots lisibles (ou dès qu'une date utile est trouvée).
 */
import { expirationMrz } from './lecteur';
import { signalerProgression } from './progressionLecture';

type Mot = { text: string; confidence: number };
type Resultat = { data: { text: string; blocks: { paragraphs: { lines: { words: Mot[] }[] }[] }[] | null } };
type Travailleur = { recognize: (image: HTMLCanvasElement, options?: object, sortie?: object) => Promise<Resultat> };
type Tesseract = { createWorker: (langue: string, oem: number, options: object) => Promise<Travailleur> };

declare global {
  interface Window {
    Tesseract?: Tesseract;
  }
}

export const lectureSurAppareilDisponible = () => typeof window !== 'undefined' && typeof document !== 'undefined';

const adresse = (chemin: string) => new URL(chemin, window.location.origin).href;

function chargerScript(): Promise<Tesseract> {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  return new Promise((ok, echec) => {
    const s = document.createElement('script');
    s.src = adresse('/ocr/tesseract.min.js');
    s.onload = () => (window.Tesseract ? ok(window.Tesseract) : echec(new Error('tesseract')));
    s.onerror = () => echec(new Error('tesseract'));
    document.head.appendChild(s);
  });
}

let travailleur: Promise<Travailleur> | null = null;
function moteur() {
  travailleur ??= chargerScript()
    .then((T) =>
      T.createWorker('fra', 1, {
        workerPath: adresse('/ocr/worker.min.js'),
        corePath: adresse('/ocr/'),
        langPath: adresse('/ocr/lang'),
        gzip: true,
      }),
    )
    .catch((e) => {
      travailleur = null;
      throw e;
    });
  return travailleur;
}

async function image(base64: string, mediaType: string): Promise<ImageBitmap> {
  const octets = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return createImageBitmap(new Blob([octets], { type: mediaType }), { imageOrientation: 'from-image' });
}

type Dessin = { width: number; height: number } & CanvasImageSource;

/** Image tournée, agrandie ou réduite à ~2000 px de large, en niveaux de gris contrastés. */
function preparer(img: Dessin, angle: number): HTMLCanvasElement {
  const couche = angle % 180 !== 0;
  const [l, h] = couche ? [img.height, img.width] : [img.width, img.height];
  const echelle = Math.min(3, 2000 / l);
  const c = document.createElement('canvas');
  c.width = Math.round(l * echelle);
  c.height = Math.round(h * echelle);
  const ctx = c.getContext('2d')!;
  ctx.filter = 'grayscale(1) contrast(1.4)';
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.scale(echelle, echelle);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  return c;
}

const DATE_UTILE = /\b\d{1,2}[ /.-]\d{1,2}[ /.-](?:19|20)\d{2}\b|\b\d{1,2} (?:janv|fevr|févr|mars|avr|mai|juin|juil|aout|août|sept|oct|nov|dec|déc)/i;

/** Texte lu sur une image, en essayant les quatre sens ; null si rien de lisible. */
async function lireDessin(w: Travailleur, img: Dessin): Promise<string | null> {
  let meilleur: { texte: string; score: number } | null = null;
  for (const angle of [0, 270, 90, 180]) {
    const r = await w.recognize(preparer(img, angle), {}, { text: true, blocks: true });
    const mots = (r.data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
    const score = mots.filter((m) => m.confidence >= 70 && /^[A-Za-zÀ-ÿ']{3,}$/.test(m.text)).length;
    const texte = r.data.text;
    // Une bande MRZ (passeport, carte) ou beaucoup de mots lisibles : c'est le bon sens
    if (expirationMrz(texte) || score >= 25 || (score >= 10 && DATE_UTILE.test(texte))) return texte;
    if (!meilleur || score > meilleur.score) meilleur = { texte, score };
  }
  return meilleur && meilleur.score >= 3 ? meilleur.texte : null;
}

/** Texte lu sur la photo, ou null si rien de lisible. */
export async function lireImageSurAppareil(base64: string, mediaType: string): Promise<string | null> {
  const [w, img] = await Promise.all([moteur(), image(base64, mediaType)]);
  try {
    return await lireDessin(w, img);
  } finally {
    img.close();
  }
}

type PagePdf = { getViewport: (o: { scale: number }) => { width: number; height: number }; render: (o: object) => { promise: Promise<void> } };
type Pdfjs = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (o: { data: Uint8Array }) => { promise: Promise<{ numPages: number; getPage: (n: number) => Promise<PagePdf> }> };
};
// Chargé à la demande depuis public/ocr, hors du paquet de l'application
const importer = new Function('u', 'return import(u)') as (u: string) => Promise<Pdfjs>;

/** Pages lues au plus : un bail ou des conditions générales ont souvent le montant en fin de document. */
export const PAGES_MAX = 15;

/** PDF scanné (une image par page) : chaque page (15 au plus) est dessinée puis lue. */
export async function lirePdfSurAppareil(base64: string): Promise<string | null> {
  const pdfjs = await importer(adresse('/ocr/pdf.min.mjs'));
  pdfjs.GlobalWorkerOptions.workerSrc = adresse('/ocr/pdf.worker.min.mjs');
  const octets = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const [w, doc] = await Promise.all([moteur(), pdfjs.getDocument({ data: octets }).promise]);
  const textes: string[] = [];
  const total = Math.min(PAGES_MAX, doc.numPages);
  try {
    for (let n = 1; n <= total; n++) {
      if (total > 1) signalerProgression({ page: n, total });
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const vue = page.getViewport({ scale: Math.min(4, 2000 / base.width) });
      const c = document.createElement('canvas');
      c.width = Math.round(vue.width);
      c.height = Math.round(vue.height);
      await page.render({ canvasContext: c.getContext('2d')!, viewport: vue }).promise;
      const texte = await lireDessin(w, c);
      if (texte) textes.push(texte);
    }
  } finally {
    signalerProgression(null);
  }
  return textes.length ? textes.join('\n') : null;
}
