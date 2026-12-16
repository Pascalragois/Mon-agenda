import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { consulter, effacerFichier, lireFichier, ecrireFichier, modifier } from './stockage';

/**
 * Transfert d'e-mails vers Reminder : chaque utilisateur a une adresse <jeton>@<domaine>.
 * Le service de réception (Postmark, Mailgun, SendGrid, Cloudflare Email Workers…) appelle
 * POST /api/courriel avec le secret ; les e-mails sont gardés au plus 30 jours, jusqu'à ce que l'appli les relève.
 *
 * Inactif tant que COURRIEL_DOMAINE et COURRIEL_SECRET ne sont pas définis.
 */
export const domaineCourriel = () => process.env.COURRIEL_DOMAINE?.trim().toLowerCase() || null;
export const courrielActif = () => !!domaineCourriel() && !!process.env.COURRIEL_SECRET;

const REGISTRE = 'courriels-adresses';
const DOSSIER = 'courriels';
const DUREE_MS = 30 * 86_400_000;
const MAX_MESSAGES = 20;
export const TAILLE_MAX_PIECE = 10_000_000; // octets (base64 : ~13,4 Mo)
export const FORMAT_JETON = /^[a-z0-9]{20}$/;

const hacher = (jeton: string) => createHash('sha256').update(jeton).digest('hex');

export type PieceJointe = { nom: string; mimeType: string; base64: string };
export type Courriel = { id: string; recuLe: string; de: string; objet: string; texte: string; piece: PieceJointe | null; autresPieces: number };

/** Nouvelle adresse : seules les adresses créées reçoivent des e-mails (pas de stockage pour une adresse inventée). */
export async function creerAdresse() {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  const octets = randomBytes(20);
  const jeton = Array.from(octets, (o) => alphabet[o % alphabet.length]).join('');
  await modifier<string[], null>(REGISTRE, [], (liste) => ({ valeur: [...liste, hacher(jeton)], resultat: null }));
  return jeton;
}

export function secretValide(fourni: string | null) {
  const attendu = process.env.COURRIEL_SECRET;
  if (!attendu || !fourni) return false;
  const a = Buffer.from(attendu);
  const b = Buffer.from(fourni);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Trouve le jeton dans les destinataires (« <jeton>@domaine », « Reminder <jeton@domaine> »). */
export function jetonDesDestinataires(destinataires: string, domaine: string) {
  const echappe = domaine.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = destinataires.toLowerCase().match(new RegExp(`([a-z0-9]{20})@${echappe}`));
  return m?.[1] ?? null;
}

const lireBoite = async (h: string) => JSON.parse((await lireFichier(DOSSIER, h)) ?? '[]') as Courriel[];

export async function deposerCourriel(jeton: string, c: Omit<Courriel, 'id' | 'recuLe'>) {
  const h = hacher(jeton);
  const connues = await consulter<string[]>(REGISTRE, []);
  if (!connues.includes(h)) return false;
  const limite = Date.now() - DUREE_MS;
  const boite = (await lireBoite(h)).filter((x) => new Date(x.recuLe).getTime() >= limite);
  boite.push({ ...c, id: randomBytes(8).toString('hex'), recuLe: new Date().toISOString() });
  await ecrireFichier(DOSSIER, h, JSON.stringify(boite.slice(-MAX_MESSAGES)));
  return true;
}

/** L'appli relève sa boîte : les e-mails sont rendus une seule fois puis effacés du serveur. */
export async function releverCourriels(jeton: string) {
  const h = hacher(jeton);
  const boite = await lireBoite(h);
  if (boite.length) await effacerFichier(DOSSIER, h);
  return boite;
}

/** Corps reçu du service de réception, quel que soit son format JSON (Postmark, SendGrid, Mailgun en JSON, générique). */
export function normaliserCourriel(corps: Record<string, unknown>) {
  const s = (...cles: string[]) => {
    for (const k of cles) {
      const v = corps[k];
      if (typeof v === 'string' && v.trim()) return v;
      if (Array.isArray(v)) return v.map((x) => (typeof x === 'string' ? x : (x as { Email?: string; address?: string })?.Email ?? (x as { address?: string })?.address ?? '')).join(', ');
    }
    return '';
  };
  const brutes = (corps.attachments ?? corps.Attachments ?? []) as Record<string, unknown>[];
  const pieces: PieceJointe[] = (Array.isArray(brutes) ? brutes : [])
    .map((p) => ({
      nom: String(p.filename ?? p.Name ?? p.name ?? 'document'),
      mimeType: String(p.contentType ?? p.ContentType ?? p.type ?? 'application/octet-stream').split(';')[0].trim().toLowerCase(),
      base64: String(p.content ?? p.Content ?? p.base64 ?? ''),
    }))
    .filter((p) => p.base64 && /^[A-Za-z0-9+/=\s]+$/.test(p.base64) && p.base64.length <= (TAILLE_MAX_PIECE * 4) / 3 + 4)
    .filter((p) => p.mimeType === 'application/pdf' || p.mimeType.startsWith('image/'))
    // Les PDF passent avant les images (logo de signature)
    .sort((a, b) => Number(b.mimeType === 'application/pdf') - Number(a.mimeType === 'application/pdf'));
  return {
    destinataires: s('to', 'To', 'recipient', 'OriginalRecipient', 'envelope_to'),
    courriel: {
      de: s('from', 'From', 'sender').slice(0, 200),
      objet: s('subject', 'Subject').slice(0, 300),
      texte: s('text', 'TextBody', 'stripped-text', 'body-plain', 'plain').slice(0, 20_000),
      piece: pieces[0] ? { ...pieces[0], base64: pieces[0].base64.replace(/\s/g, '') } : null,
      autresPieces: Math.max(0, pieces.length - 1),
    },
  };
}
