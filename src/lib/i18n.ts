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

/** Remplace {nom} par la valeur donnée. */
function remplir(texte: string, valeurs?: Record<string, string | number>) {
  if (!valeurs) return texte;
  return texte.replace(/\{(\w+)\}/g, (m, k: string) => (k in valeurs ? String(valeurs[k]) : m));
}

/** Traduit un texte écrit en français dans la langue choisie. */
export function t(francais: string, valeurs?: Record<string, string | number>, l: Langue = courante): string {
  const dico = DICOS[l];
  return remplir((dico && dico[francais]) || francais, valeurs);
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
