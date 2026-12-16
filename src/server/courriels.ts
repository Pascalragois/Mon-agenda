import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { consulter, effacerFichier, lireFichier, ecrireFichier, modifier } from './stockage';

/**
 * Transfert d'e-mails vers Reminder. Deux façons de donner une adresse à chaque utilisateur :
 * - COURRIEL_DOMAINE=recu.exemple.fr : <jeton>@recu.exemple.fr (un sous-domaine dont le MX pointe vers le service) ;
 * - COURRIEL_ADRESSE=abc123@inbound.postmarkapp.com : abc123+<jeton>@inbound.postmarkapp.com
 *   (sous-adresse « + » d'une boîte de réception : aucun nom de domaine à configurer).
 * Le service de réception (Postmark, Mailgun, SendGrid, Cloudflare Email Workers…) appelle
 * POST /api/courriel avec le secret ; les e-mails sont gardés au plus 30 jours, jusqu'à ce que l'appli les relève.
 *
 * Inactif tant que COURRIEL_SECRET et COURRIEL_DOMAINE (ou COURRIEL_ADRESSE) ne sont pas définis.
 */
export const domaineCourriel = () => process.env.COURRIEL_DOMAINE?.trim().toLowerCase() || null;
/** Boîte de base du mode sous-adresse : { local: 'abc123', domaine: 'inbound.postmarkapp.com' }. */
export function boiteCourriel() {
  const m = process.env.COURRIEL_ADRESSE?.trim().toLowerCase().match(/^([a-z0-9._-]+)@([a-z0-9.-]+\.[a-z]{2,})$/);
  return m ? { local: m[1], domaine: m[2] } : null;
}
export const courrielActif = () => (!!domaineCourriel() || !!boiteCourriel()) && !!process.env.COURRIEL_SECRET;

/** Adresse à donner à l'utilisateur pour ce jeton. */
export function adresseDe(jeton: string) {
  const domaine = domaineCourriel();
  if (domaine) return `${jeton}@${domaine}`;
  const boite = boiteCourriel();
  return boite ? `${boite.local}+${jeton}@${boite.domaine}` : null;
}
/** Domaine affiché (mode domaine ou domaine de la boîte de base). */
export const domaineAffiche = () => domaineCourriel() ?? boiteCourriel()?.domaine ?? null;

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

const echapper = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Trouve le jeton dans les destinataires (« <jeton>@domaine », « Reminder <boite+jeton@domaine> »)
 * ou dans la sous-adresse déjà extraite par le service (MailboxHash de Postmark).
 */
export function jetonDesDestinataires(destinataires: string, domaine: string | null, sousAdresse = '', boite = boiteCourriel()) {
  const d = destinataires.toLowerCase();
  if (domaine) {
    const m = d.match(new RegExp(`(?:^|[^a-z0-9.+_-])([a-z0-9]{20})@${echapper(domaine)}`));
    if (m) return m[1];
  }
  if (boite) {
    const m = d.match(new RegExp(`${echapper(boite.local)}\\+([a-z0-9]{20})@${echapper(boite.domaine)}`));
    if (m) return m[1];
    const h = sousAdresse.trim().toLowerCase();
    if (FORMAT_JETON.test(h)) return h;
  }
  return null;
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
    destinataires: [s('to', 'To'), s('recipient', 'OriginalRecipient', 'envelope_to')].filter(Boolean).join(', '),
    sousAdresse: s('MailboxHash'),
    courriel: {
      de: s('from', 'From', 'sender').slice(0, 200),
      objet: s('subject', 'Subject').slice(0, 300),
      texte: s('text', 'TextBody', 'stripped-text', 'body-plain', 'plain').slice(0, 20_000),
      piece: pieces[0] ? { ...pieces[0], base64: pieces[0].base64.replace(/\s/g, '') } : null,
      autresPieces: Math.max(0, pieces.length - 1),
    },
  };
}

/** Mailgun et SendGrid envoient un formulaire (multipart) : on le ramène au format JSON générique. */
type Valeur = string | { name?: string; type?: string; size: number; arrayBuffer(): Promise<ArrayBuffer> };
export async function corpsDuFormulaire(form: unknown): Promise<Record<string, unknown>> {
  const entrees = (form as { entries(): Iterable<[string, Valeur]> }).entries();
  const corps: Record<string, unknown> = {};
  const attachments: { filename: string; contentType: string; content: string }[] = [];
  for (const [cle, valeur] of entrees) {
    if (typeof valeur === 'string') {
      if (!(cle in corps)) corps[cle] = valeur;
    } else if (valeur.size <= TAILLE_MAX_PIECE) {
      attachments.push({ filename: valeur.name || 'document', contentType: valeur.type || 'application/octet-stream', content: Buffer.from(await valeur.arrayBuffer()).toString('base64') });
    }
  }
  corps.attachments = attachments;
  return corps;
}
