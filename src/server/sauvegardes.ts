import { createHash } from 'node:crypto';

import { ecrireFichier, effacerFichier, lireFichier, stockageDurable } from './stockage';

/**
 * Sauvegardes chiffrées de bout en bout.
 * Le serveur ne reçoit qu'un identifiant dérivé de la clé de l'utilisateur et un contenu chiffré :
 * il ne peut ni lire les données ni retrouver la clé. Le fichier est rangé sous l'empreinte de
 * l'identifiant, pour qu'une fuite du disque ne permette même pas d'écraser une sauvegarde.
 */
const DOSSIER = 'sauvegardes';
/** Taille maximale d'une sauvegarde (contenu chiffré, en base64). */
export const TAILLE_MAX = 20 * 1024 * 1024;

type Stockee = { version: number; majLe: string; contenu: string };

const empreinte = (id: string) => createHash('sha256').update(`mon-agenda/sauvegarde/${id}`).digest('hex');

// Une opération à la fois : deux appareils qui enregistrent en même temps ne s'écrasent pas
let file: Promise<unknown> = Promise.resolve();
function enSerie<T>(fn: () => Promise<T>): Promise<T> {
  const suite = file.then(fn);
  file = suite.catch(() => undefined);
  return suite;
}

async function lireStockee(id: string): Promise<Stockee | null> {
  const brut = await lireFichier(DOSSIER, empreinte(id));
  return brut ? (JSON.parse(brut) as Stockee) : null;
}

export function lireSauvegarde(id: string) {
  return enSerie(() => lireStockee(id));
}

export type ResultatEcriture =
  | { ok: true; version: number; majLe: string; durable: boolean }
  | { ok: false; conflit: { version: number; majLe: string } };

/**
 * Enregistre une nouvelle version. `versionAttendue` est la version sur laquelle l'appareil s'est basé :
 * si un autre appareil a enregistré entre-temps, on refuse (sauf `forcer`) pour ne rien perdre.
 */
export function ecrireSauvegarde(id: string, contenu: string, versionAttendue: number | null, forcer: boolean) {
  return enSerie(async (): Promise<ResultatEcriture> => {
    const actuelle = await lireStockee(id);
    if (actuelle && !forcer && actuelle.version !== versionAttendue) {
      return { ok: false, conflit: { version: actuelle.version, majLe: actuelle.majLe } };
    }
    const nouvelle: Stockee = { version: (actuelle?.version ?? 0) + 1, majLe: new Date().toISOString(), contenu };
    await ecrireFichier(DOSSIER, empreinte(id), JSON.stringify(nouvelle));
    return { ok: true, version: nouvelle.version, majLe: nouvelle.majLe, durable: stockageDurable() };
  });
}

export function effacerSauvegarde(id: string) {
  return enSerie(() => effacerFichier(DOSSIER, empreinte(id)));
}
