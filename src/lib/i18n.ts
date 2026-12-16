/**
 * Langues de l'application : français (langue d'origine), anglais, espagnol.
 *
 * Les textes sont écrits en français dans le code et passés à t() : t('Enregistrer').
 * Les dictionnaires src/i18n/en.ts et es.ts associent chaque texte français à sa traduction ;
 * un texte absent reste en français. Les valeurs variables s'écrivent entre accolades :
 * t('Appeler {nom}', { nom: 'Apave' }).
 *
 * La langue choisie est gardée dans le profil ; changer de langue redessine toute l'application.
 * Les règles (résiliation, contrôles obligatoires) restent celles du droit français.
 */
import en from '../i18n/en';
import es from '../i18n/es';

export type Langue = 'fr' | 'en' | 'es';

export const LANGUES: { code: Langue; libelle: string }[] = [
  { code: 'fr', libelle: 'Français' },
  { code: 'en', libelle: 'English' },
  { code: 'es', libelle: 'Español' },
];

const DICOS: Record<Langue, Record<string, string> | null> = { fr: null, en, es };
const LOCALES: Record<Langue, string> = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES' };

/** Langue du téléphone ou du navigateur, si elle est proposée ; sinon le français. */
export function langueDuSysteme(): Langue {
  // Page web préparée sur le serveur : français, la langue choisie s'applique une fois la page chargée
  if (typeof window === 'undefined' && typeof navigator !== 'undefined' && navigator.product !== 'ReactNative' && typeof process !== 'undefined' && !!process.versions?.node) return 'fr';
  let l = '';
  try {
    l = Intl.DateTimeFormat().resolvedOptions().locale ?? '';
  } catch {
    // Intl indisponible
  }
  const nav = (globalThis as { navigator?: { language?: string } }).navigator?.language;
  if (typeof nav === 'string' && nav) l = nav;
  const code = l.slice(0, 2).toLowerCase();
  return code === 'en' || code === 'es' ? code : 'fr';
}

let courante: Langue = langueDuSysteme();

export function langue(): Langue {
  return courante;
}

/** Code régional pour les dates et les montants : fr-FR, en-GB, es-ES. */
export function locale(): string {
  return LOCALES[courante];
}

export function estLangue(x: unknown): x is Langue {
  return x === 'fr' || x === 'en' || x === 'es';
}

export function definirLangue(l: Langue | null | undefined) {
  courante = estLangue(l) ? l : langueDuSysteme();
  const doc = (globalThis as { document?: { documentElement?: { lang: string } } }).document;
  if (doc?.documentElement) doc.documentElement.lang = courante;
}

/** Pluriel selon la langue : en français, 0 et 1 sont au singulier. */
export function estPluriel(n: number, l: Langue = courante): boolean {
  return l === 'fr' ? Math.abs(n) >= 2 : n !== 1;
}

const SANS_ACCENT: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };

/**
 * Remplace {nom} par la valeur donnée, et accorde les marques « (s) » / « (es) » avec le dernier
 * nombre placé avant elles : « {n} contrôle(s) effectué(s) » donne « 1 contrôle effectué », « 7 contrôles effectués ».
 * Sans nombre avant, la marque reste telle quelle.
 */
export function remplir(texte: string, valeurs?: Record<string, string | number>, l: Langue = courante) {
  if (!valeurs) return texte;
  let nombre: number | undefined;
  let sortie = '';
  let fin = 0;
  for (const m of texte.matchAll(/\{(\w+)\}|\((e?s)\)/g)) {
    sortie += texte.slice(fin, m.index);
    fin = m.index + m[0].length;
    if (m[1] !== undefined) {
      const v = valeurs[m[1]];
      if (v === undefined) sortie += m[0];
      else {
        sortie += String(v);
        if (typeof v === 'number') nombre = v;
      }
    } else if (nombre === undefined) sortie += m[0];
    else if (estPluriel(nombre, l)) {
      // espagnol : inspección → inspecciones (l'accent de la dernière syllabe tombe)
      if (m[2] === 'es') sortie = sortie.replace(/([áéíóú])([ns])$/, (_, a: string, c: string) => SANS_ACCENT[a] + c);
      sortie += m[2];
    }
  }
  return sortie + texte.slice(fin);
}

/** Traduit un texte écrit en français dans la langue choisie. */
export function t(francais: string, valeurs?: Record<string, string | number>, l: Langue = courante): string {
  const dico = DICOS[l];
  return remplir((dico && dico[francais]) || francais, valeurs, l);
}

/**
 * Marque un texte à traduire sans le traduire tout de suite (constantes définies au chargement) :
 * on l'affiche ensuite avec t(valeur). Sert aussi à retrouver tous les textes à traduire.
 */
export function tx<T extends string>(francais: T): T {
  return francais;
}

/** Montant en euros au format de la langue : 12,50 € / €12.50 / 12,50 €. */
export function formatEuros(montant: number, decimales = 2): string {
  return new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: decimales, maximumFractionDigits: decimales }).format(montant);
}
