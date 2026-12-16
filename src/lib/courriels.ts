import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { FichierRecu } from '@/components/ZoneCapture';
import { texteDuPartage } from './partage';
import type { PartageRecu } from './partageRecu';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? '';
const CLE = 'mon-agenda/courriels-recus/v1';

export type CourrielRecu = {
  id: string;
  recuLe: string;
  de: string;
  objet: string;
  texte: string;
  piece: { nom: string; mimeType: string; base64: string } | null;
  autresPieces: number;
};

/** Adresse affichée : complète si le serveur l'a donnée (mode sous-adresse), sinon <jeton>@<domaine>. */
export const texteAdresse = (a: { jeton: string; domaine: string; adresse?: string }) => a.adresse ?? `${a.jeton}@${a.domaine}`;

/** Le serveur propose-t-il des adresses de transfert ? (domaine configuré) */
export async function etatTransfert(): Promise<{ actif: boolean; domaine: string | null }> {
  try {
    const r = await fetch(BASE + '/api/courriel');
    return r.ok ? await r.json() : { actif: false, domaine: null };
  } catch {
    return { actif: false, domaine: null };
  }
}

export async function creerAdresse(): Promise<{ jeton: string; domaine: string; adresse?: string } | null> {
  try {
    const r = await fetch(BASE + '/api/courriel', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'creer' }) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

// E-mails relevés, en attente d'être lus (gardés sur l'appareil : le serveur les efface dès la relève)
let enAttente: CourrielRecu[] = [];
let charge = false;
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());
const ecrire = async (liste: CourrielRecu[]) => {
  enAttente = liste;
  prevenir();
  await AsyncStorage.setItem(CLE, JSON.stringify(liste));
};

async function charger() {
  if (charge) return;
  charge = true;
  const lus = JSON.parse((await AsyncStorage.getItem(CLE)) ?? '[]') as CourrielRecu[];
  enAttente = [...lus, ...enAttente.filter((x) => !lus.some((l) => l.id === x.id))];
  prevenir();
}

export async function releverCourriels(jeton: string) {
  await charger();
  try {
    const r = await fetch(BASE + '/api/courriel', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'relever', jeton }) });
    if (!r.ok) return 0;
    const { courriels } = (await r.json()) as { courriels: CourrielRecu[] };
    const nouveaux = courriels.filter((c) => !enAttente.some((x) => x.id === c.id));
    if (nouveaux.length) await ecrire([...enAttente, ...nouveaux]);
    return nouveaux.length;
  } catch {
    return 0;
  }
}

// Le dernier e-mail ouvert reste lisible (l'écran peut se monter deux fois)
let dernierOuvert: CourrielRecu | null = null;

export function courrielEnAttente(id: string) {
  return enAttente.find((x) => x.id === id) ?? (dernierOuvert?.id === id ? dernierOuvert : null);
}

export async function oublierCourriel(id: string) {
  dernierOuvert = enAttente.find((x) => x.id === id) ?? dernierOuvert;
  await charger();
  await ecrire(enAttente.filter((x) => x.id !== id));
}

const abonner = (f: () => void) => {
  abonnes.add(f);
  void charger();
  return () => abonnes.delete(f);
};
const vide: CourrielRecu[] = [];

export function useCourrielsRecus() {
  return useSyncExternalStore(abonner, () => enAttente, () => vide);
}

/** Un e-mail transféré devient un partage : objet et texte à lire, premier PDF (ou photo) joint. */
export function partageDepuisCourriel(c: CourrielRecu): PartageRecu {
  const fichier: FichierRecu | null = c.piece ? { uri: `data:${c.piece.mimeType};base64,${c.piece.base64}`, nom: c.piece.nom, mimeType: c.piece.mimeType } : null;
  return { texte: texteDuPartage({ title: c.objet, text: c.texte }), fichier, autresFichiers: c.autresPieces };
}
