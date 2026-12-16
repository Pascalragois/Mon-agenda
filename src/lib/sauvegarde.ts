import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { chiffrer, dechiffrer, depuisBase64, deriverCle, type CleDerivee } from './chiffrement';
import { COFFRE_DISPONIBLE, rangerAuCoffre, uriCoffre } from './coffre';
import { lireBase64 } from './documents';
import { partagerFichierTexte } from './fichier';
import { t } from './i18n';
import type { DocumentJoint, Donnees } from './types';

/**
 * Sauvegarde du compte : toutes les données et les documents joints, chiffrés sur l'appareil
 * (voir chiffrement.ts), envoyés au serveur ou exportés dans un fichier.
 */

const CLE_ETAT = 'mon-agenda/sauvegarde/v1';
const BASE = process.env.EXPO_PUBLIC_API_URL ?? '';
/** Au-delà, les documents les plus anciens ne sont pas inclus (la fiche reste sauvegardée). */
const BUDGET_DOCUMENTS = 12 * 1024 * 1024;

export type EtatSauvegarde = {
  cle: string;
  /** Version en ligne sur laquelle cet appareil est basé (null : jamais envoyée). */
  version: number | null;
  derniereLe: string | null;
  taille: number | null;
  documents: number;
  /** Documents qui n'ont pas pu être inclus (trop volumineux ou plus disponibles sur l'appareil). */
  documentsNonInclus: number;
  /** Des changements attendent d'être sauvegardés. */
  enAttente: boolean;
  erreur: string | null;
  /** Une version plus récente a été enregistrée depuis un autre appareil. */
  conflit: { majLe: string } | null;
  /** false : le serveur garde la sauvegarde en mémoire seulement (elle disparaîtra à son redémarrage). */
  durable: boolean | null;
};

export const nouvelEtat = (cle: string): EtatSauvegarde => ({
  cle,
  version: null,
  derniereLe: null,
  taille: null,
  documents: 0,
  documentsNonInclus: 0,
  enAttente: true,
  erreur: null,
  conflit: null,
  durable: null,
});

export async function chargerEtat(): Promise<EtatSauvegarde | null> {
  try {
    const brut = await AsyncStorage.getItem(CLE_ETAT);
    return brut ? { ...nouvelEtat(''), ...JSON.parse(brut) } : null;
  } catch {
    return null;
  }
}

export async function enregistrerEtat(etat: EtatSauvegarde | null) {
  if (etat) await AsyncStorage.setItem(CLE_ETAT, JSON.stringify(etat));
  else await AsyncStorage.removeItem(CLE_ETAT);
}

/* ---------- Contenu ---------- */

type Fichier = { base64: string; nom: string; type: DocumentJoint['type'] };
export type Contenu = { format: 'mon-agenda'; version: 1; creeLe: string; donnees: Donnees; fichiers: Record<string, Fichier> };

const fiches = (d: Donnees) => [...d.rendezVous, ...d.alertes, ...d.contrats];

/** Données + documents joints (les plus récents d'abord, dans la limite du budget). */
export async function construireContenu(d: Donnees) {
  // Logos des sociétés d'abord (petits, et affichés partout), puis les documents les plus récents
  const logos = (d.societes ?? []).flatMap((s) => (s.logo?.uri ? [s.logo] : []));
  const docs = [
    ...logos,
    ...fiches(d)
      .flatMap((f) => f.documents ?? [])
      .filter((doc) => doc.type !== 'texte' && doc.uri)
      .sort((a, b) => b.ajouteLe.localeCompare(a.ajouteLe)),
  ];
  const fichiers: Record<string, Fichier> = {};
  let total = 0;
  let nonInclus = 0;
  for (const doc of docs) {
    try {
      const base64 = await lireBase64(doc.uri!);
      if (!base64 || total + base64.length > BUDGET_DOCUMENTS) {
        nonInclus++;
        continue;
      }
      total += base64.length;
      fichiers[doc.id] = { base64, nom: doc.nom, type: doc.type };
    } catch {
      nonInclus++; // fichier effacé, ou lien du navigateur expiré
    }
  }
  // Les rappels sont propres à chaque appareil : ils seront recréés à la restauration
  const sansRappels = <T extends { notificationId?: string | null }>(l: T[]) => l.map((x) => ({ ...x, notificationId: null }));
  const donnees: Donnees = { ...d, rendezVous: sansRappels(d.rendezVous), alertes: sansRappels(d.alertes), contrats: sansRappels(d.contrats) };
  const contenu: Contenu = { format: 'mon-agenda', version: 1, creeLe: new Date().toISOString(), donnees, fichiers };
  return { contenu, documents: Object.keys(fichiers).length, nonInclus };
}

const TYPES_MIME: Record<string, string> = { pdf: 'application/pdf', image: 'image/jpeg' };

/** Recrée les documents sur cet appareil et rattache chaque fiche à sa copie locale. */
export function restaurerDocuments(c: Contenu): Donnees {
  const uris = new Map<string, string>();
  for (const [id, f] of Object.entries(c.fichiers)) {
    try {
      const octets = depuisBase64(f.base64);
      if (Platform.OS === 'web') {
        const blob = new Blob([octets], { type: TYPES_MIME[f.type] ?? 'application/octet-stream' });
        if (COFFRE_DISPONIBLE) {
          rangerAuCoffre(id, blob);
          uris.set(id, uriCoffre(id));
        } else uris.set(id, URL.createObjectURL(blob));
      } else {
        const dossier = new Directory(Paths.document, 'documents');
        dossier.create({ idempotent: true });
        const fichier = new File(dossier, `${id}.${f.type === 'pdf' ? 'pdf' : f.type === 'fichier' ? (/\.([a-z0-9]{1,5})$/i.exec(f.nom)?.[1] ?? 'bin') : 'jpg'}`);
        if (fichier.exists) fichier.delete();
        fichier.create();
        fichier.write(octets);
        uris.set(id, fichier.uri);
      }
    } catch (e) {
      console.warn('Document non restauré', e);
    }
  }
  const relier = <T extends { documents?: DocumentJoint[] }>(l: T[]) =>
    l.map((x) => ({
      ...x,
      documents: x.documents?.map((doc) => (doc.type === 'texte' ? doc : { ...doc, uri: uris.get(doc.id) ?? undefined })),
    }));
  const d = c.donnees;
  // PV des contrôles : même fichier que le document joint à la fiche du passage
  const alertes = relier(d.alertes).map((a) =>
    a.historique?.some((h) => h.pv)
      ? { ...a, historique: a.historique.map((h) => (h.pv ? { ...h, pv: { ...h.pv, uri: uris.get(h.pv.id) ?? undefined } } : h)) }
      : a,
  );
  const societes = (d.societes ?? []).map((s) => (s.logo ? { ...s, logo: { ...s.logo, uri: uris.get(s.logo.id) ?? undefined } } : s));
  return { ...d, societes, rendezVous: relier(d.rendezVous), alertes, contrats: relier(d.contrats) };
}

/* ---------- Serveur ---------- */

export class ErreurSauvegarde extends Error {
  constructor(
    message: string,
    public code?: string,
    public majLe?: string,
  ) {
    super(message);
  }
}

async function appel<T>(corps: object): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${BASE}/api/sauvegarde`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) });
  } catch {
    throw new ErreurSauvegarde(t('Pas de connexion : la sauvegarde se fera dès le retour du réseau.'), 'reseau');
  }
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErreurSauvegarde(json.erreur ? t(json.erreur) : t('Erreur {statut}', { statut: r.status }), json.code, json.majLe);
  return json as T;
}

export async function envoyer(cle: CleDerivee, contenu: Contenu, versionAttendue: number | null, forcer: boolean) {
  const chiffre = chiffrer(cle, contenu);
  const r = await appel<{ version: number; majLe: string; durable: boolean }>({ action: 'ecrire', id: cle.id, contenu: chiffre, versionAttendue, forcer });
  return { ...r, taille: Math.round((chiffre.length * 3) / 4) };
}

export async function telecharger(cle: CleDerivee) {
  const r = await appel<{ contenu: string; version: number; majLe: string; durable: boolean }>({ action: 'lire', id: cle.id });
  return { ...r, contenu: verifier(dechiffrer<Contenu>(cle, r.contenu)) };
}

export function effacerEnLigne(cle: CleDerivee) {
  return appel({ action: 'effacer', id: cle.id });
}

function verifier(c: Contenu): Contenu {
  if (c?.format !== 'mon-agenda' || !c.donnees) throw new ErreurSauvegarde(t('Sauvegarde illisible.'));
  return { ...c, fichiers: c.fichiers ?? {} };
}

/* ---------- Fichier de sauvegarde ---------- */

type FichierSauvegarde = { format: 'mon-agenda-sauvegarde'; version: 1; creeLe: string; contenu: string };

/** Écrit la sauvegarde chiffrée dans un fichier, puis propose de l'enregistrer (Fichiers, iCloud, Drive, e-mail…). */
export async function exporterFichier(cle: CleDerivee, contenu: Contenu) {
  const fichier: FichierSauvegarde = { format: 'mon-agenda-sauvegarde', version: 1, creeLe: contenu.creeLe, contenu: chiffrer(cle, contenu) };
  const texte = JSON.stringify(fichier);
  const nom = `reminder-sauvegarde-${contenu.creeLe.slice(0, 10)}.json`;
  await partagerFichierTexte(texte, nom, { mime: 'application/json', uti: 'public.json', titre: t('Enregistrer la sauvegarde') });
}

/** Demande un fichier de sauvegarde ; null si l'utilisateur annule. */
export async function choisirFichier(): Promise<string | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (r.canceled) return null;
  const uri = r.assets[0].uri;
  return Platform.OS === 'web' ? (await fetch(uri)).text() : new File(uri).text();
}

export function lireFichier(cle: CleDerivee, texte: string): Contenu {
  let f: FichierSauvegarde;
  try {
    f = JSON.parse(texte);
  } catch {
    throw new ErreurSauvegarde(t('Ce fichier n’est pas une sauvegarde Reminder.'));
  }
  if (f?.format !== 'mon-agenda-sauvegarde' || typeof f.contenu !== 'string') throw new ErreurSauvegarde(t('Ce fichier n’est pas une sauvegarde Reminder.'));
  return verifier(dechiffrer<Contenu>(cle, f.contenu));
}

export { deriverCle };
