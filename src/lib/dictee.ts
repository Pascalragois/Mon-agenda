import { Platform } from 'react-native';

import { locale, t, tx } from './i18n';

/**
 * Dictée vocale dans le navigateur (Chrome, Edge, Safari 14.5+ : API Web Speech).
 * Dans l'application installée, on utilise le micro du clavier (iOS et Android dictent dans tout champ de texte).
 */
type Reconnaissance = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function constructeur(): (new () => Reconnaissance) | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Reconnaissance; webkitSpeechRecognition?: new () => Reconnaissance };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const dicteeNavigateur = () => constructeur() != null;

const MESSAGES: Record<string, string> = {
  'not-allowed': tx('Micro refusé : autorisez-le dans les réglages du navigateur.'),
  'service-not-allowed': tx('Micro refusé : autorisez-le dans les réglages du navigateur.'),
  'no-speech': tx('Je n’ai rien entendu. Réessayez en parlant près du micro.'),
  'audio-capture': tx('Aucun micro trouvé.'),
  network: tx('La dictée a besoin d’une connexion internet.'),
};

/** Écoute une phrase dans la langue choisie (fr-FR, en-GB, es-ES). Renvoie une fonction pour arrêter. */
export function ecouter(f: { partiel: (texte: string) => void; fin: (texte: string) => void; erreur: (message: string) => void }) {
  const C = constructeur();
  if (!C) {
    f.erreur(t('Dictée non disponible dans ce navigateur.'));
    return () => undefined;
  }
  const r = new C();
  r.lang = locale();
  r.interimResults = true;
  r.continuous = false;
  let texte = '';
  let erreur = false;
  r.onresult = (e) => {
    texte = Array.from(e.results, (x) => x[0]?.transcript ?? '').join(' ').trim();
    f.partiel(texte);
  };
  r.onerror = (e) => {
    if (e.error === 'aborted') return;
    erreur = true;
    f.erreur(t(MESSAGES[e.error] ?? 'La dictée a échoué. Réessayez.'));
  };
  r.onend = () => {
    if (!erreur) f.fin(texte);
  };
  r.start();
  return () => r.stop();
}
