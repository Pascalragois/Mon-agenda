import { gcm } from '@noble/ciphers/aes.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { getRandomValues } from 'expo-crypto';

import { t } from './i18n';

/**
 * Chiffrement des sauvegardes, entièrement sur l'appareil.
 *
 * La clé de sauvegarde (32 caractères, ex. « 7KQ2-M9XD-… ») contient 18 octets aléatoires (144 bits)
 * et 2 octets de contrôle qui détectent les fautes de frappe. On en dérive (HKDF-SHA256) :
 *  - un identifiant, seul élément connu du serveur, pour ranger la sauvegarde ;
 *  - une clé AES-256-GCM qui ne quitte jamais l'appareil.
 * Sans la clé de l'utilisateur, ni le serveur ni personne ne peut relire la sauvegarde.
 */

/* UTF-8 : TextEncoder/TextDecoder quand ils existent, sinon conversion maison (moteurs mobiles anciens). */
function versUtf8(texte: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(texte);
  const octets = new Uint8Array(texte.length * 3);
  let n = 0;
  for (const caractere of texte) {
    const c = caractere.codePointAt(0)!;
    if (c < 0x80) octets[n++] = c;
    else if (c < 0x800) {
      octets[n++] = 0xc0 | (c >> 6);
      octets[n++] = 0x80 | (c & 63);
    } else if (c < 0x10000) {
      octets[n++] = 0xe0 | (c >> 12);
      octets[n++] = 0x80 | ((c >> 6) & 63);
      octets[n++] = 0x80 | (c & 63);
    } else {
      octets[n++] = 0xf0 | (c >> 18);
      octets[n++] = 0x80 | ((c >> 12) & 63);
      octets[n++] = 0x80 | ((c >> 6) & 63);
      octets[n++] = 0x80 | (c & 63);
    }
  }
  return octets.slice(0, n);
}

function depuisUtf8(octets: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(octets);
  const morceaux: string[] = [];
  let points: number[] = [];
  for (let i = 0; i < octets.length; ) {
    const o = octets[i];
    const longueur = o < 0x80 ? 1 : o < 0xe0 ? 2 : o < 0xf0 ? 3 : 4;
    let c = longueur === 1 ? o : o & (0xff >> (longueur + 1));
    for (let k = 1; k < longueur; k++) c = (c << 6) | (octets[i + k] & 63);
    i += longueur;
    points.push(c);
    if (points.length === 0x4000) {
      morceaux.push(String.fromCodePoint(...points));
      points = [];
    }
  }
  morceaux.push(String.fromCodePoint(...points));
  return morceaux.join('');
}

// Base32 de Crockford : pas de I, L, O, U (confusions avec 1, 0, V)
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const OCTETS_ALEATOIRES = 18;
const OCTETS_CONTROLE = 2;
const SEL = versUtf8('mon-agenda/sauvegarde/v1');
const ENTETE = versUtf8('MA1');

function aleatoire(n: number) {
  const octets = new Uint8Array(n);
  getRandomValues(octets);
  return octets;
}

function versBase32(octets: Uint8Array) {
  let bits = 0;
  let valeur = 0;
  let texte = '';
  for (const o of octets) {
    valeur = (valeur << 8) | o;
    bits += 8;
    while (bits >= 5) {
      texte += ALPHABET[(valeur >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) texte += ALPHABET[(valeur << (5 - bits)) & 31];
  return texte;
}

function depuisBase32(texte: string): Uint8Array | null {
  const octets: number[] = [];
  let bits = 0;
  let valeur = 0;
  for (const c of texte) {
    const v = ALPHABET.indexOf(c);
    if (v === -1) return null;
    valeur = ((valeur << 5) | v) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      octets.push((valeur >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Uint8Array.from(octets);
}

const controle = (aleat: Uint8Array) => sha256(aleat).slice(0, OCTETS_CONTROLE);

/** Nouvelle clé de sauvegarde, lisible : 8 groupes de 4 caractères. */
export function genererCle() {
  const aleat = aleatoire(OCTETS_ALEATOIRES);
  const tout = new Uint8Array(OCTETS_ALEATOIRES + OCTETS_CONTROLE);
  tout.set(aleat);
  tout.set(controle(aleat), OCTETS_ALEATOIRES);
  return formaterCle(versBase32(tout));
}

/** Tolère espaces, tirets, minuscules et confusions courantes (O→0, I/L→1). */
export function nettoyerCle(saisie: string) {
  return saisie.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
}

export function formaterCle(cle: string) {
  return nettoyerCle(cle).replace(/(.{4})(?=.)/g, '$1-');
}

/** Octets aléatoires de la clé, ou null si la clé est incomplète ou mal recopiée. */
function decoderCle(saisie: string): Uint8Array | null {
  const propre = nettoyerCle(saisie);
  if (propre.length !== 32) return null;
  const octets = depuisBase32(propre);
  if (!octets || octets.length !== OCTETS_ALEATOIRES + OCTETS_CONTROLE) return null;
  const aleat = octets.slice(0, OCTETS_ALEATOIRES);
  const attendu = controle(aleat);
  return attendu[0] === octets[OCTETS_ALEATOIRES] && attendu[1] === octets[OCTETS_ALEATOIRES + 1] ? aleat : null;
}

export function cleValide(saisie: string) {
  return decoderCle(saisie) !== null;
}

const enHexa = (o: Uint8Array) => Array.from(o, (x) => x.toString(16).padStart(2, '0')).join('');

export type CleDerivee = { id: string; secret: Uint8Array };

export function deriverCle(saisie: string): CleDerivee {
  const aleat = decoderCle(saisie);
  if (!aleat) throw new Error(t('Clé de sauvegarde incorrecte : vérifiez les 32 caractères.'));
  const info = (t: string) => versUtf8(t);
  return {
    id: enHexa(hkdf(sha256, aleat, SEL, info('identifiant'), 32)),
    secret: hkdf(sha256, aleat, SEL, info('chiffrement'), 32),
  };
}

/* ---------- base64 sans dépendance (les gros fichiers sont traités par morceaux) ---------- */

export function versBase64(octets: Uint8Array) {
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) {
    binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  }
  return btoa(binaire);
}

export function depuisBase64(texte: string) {
  const binaire = atob(texte);
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
}

/** Chiffre un objet : « MA1 » + nonce (12 octets) + texte chiffré et authentifié, en base64. */
export function chiffrer(cle: CleDerivee, valeur: unknown): string {
  const nonce = aleatoire(12);
  const clair = versUtf8(JSON.stringify(valeur));
  const chiffre = gcm(cle.secret, nonce, ENTETE).encrypt(clair);
  const tout = new Uint8Array(ENTETE.length + nonce.length + chiffre.length);
  tout.set(ENTETE);
  tout.set(nonce, ENTETE.length);
  tout.set(chiffre, ENTETE.length + nonce.length);
  return versBase64(tout);
}

export function dechiffrer<T>(cle: CleDerivee, base64: string): T {
  const tout = depuisBase64(base64);
  const entete = tout.subarray(0, ENTETE.length);
  if (entete.some((o, i) => o !== ENTETE[i])) throw new Error(t('Ce fichier n’est pas une sauvegarde Mon Agenda.'));
  const nonce = tout.subarray(ENTETE.length, ENTETE.length + 12);
  try {
    const clair = gcm(cle.secret, nonce, ENTETE).decrypt(tout.subarray(ENTETE.length + 12));
    return JSON.parse(depuisUtf8(clair)) as T;
  } catch {
    throw new Error(t('Impossible de déchiffrer : cette sauvegarde a été faite avec une autre clé.'));
  }
}
