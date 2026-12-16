import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { consulter, ecrireFichier, effacerFichier, lireFichier, modifier } from './stockage';

/**
 * Actions confiées à un tiers (prestataire, collègue sans l'appli…) :
 * - le demandeur crée la mission et reçoit deux jetons secrets : le sien et celui du lien à envoyer ;
 * - le tiers ouvre le lien sans compte, coche les étapes, commente, propose une date, joint le PV ;
 * - le demandeur suit tout dans sa fiche (journal horodaté).
 * Seules les empreintes SHA-256 des jetons sont stockées. Les PV sont des fichiers à part.
 */
export type Role = 'demandeur' | 'tiers';
export type StatutMission = 'envoyee' | 'vue' | 'en_cours' | 'terminee' | 'retiree';
export type TypeEvenement = 'creee' | 'vue' | 'etape' | 'commentaire' | 'date' | 'pv' | 'terminee' | 'reouverte' | 'relance' | 'retiree';

export type Etape = { id: string; texte: string; faite: boolean; faiteLe?: string };
export type EvenementMission = { le: string; par: Role; type: TypeEvenement; texte?: string };
type PvMission = { nom: string; type: 'image' | 'pdf'; fichier: string; ajouteLe: string };

type Mission = {
  id: string;
  jetonDemandeurHache: string;
  jetonTiersHache: string;
  titre: string;
  details: string;
  lieu?: string;
  organisme?: string;
  equipement?: string;
  dateLimite: string;
  pour: string;
  de: string;
  societe?: string;
  etapes: Etape[];
  journal: EvenementMission[];
  statut: StatutMission;
  dateProposee?: string;
  pv?: PvMission;
  creeLe: string;
  majLe: string;
};

/** Ce que voient le demandeur et le tiers (sans empreintes ni noms de fichiers). */
export type MissionPublique = Omit<Mission, 'jetonDemandeurHache' | 'jetonTiersHache' | 'pv'> & {
  pv?: { nom: string; type: 'image' | 'pdf'; ajouteLe: string };
  role: Role;
};

export type NouvelleMission = Pick<Mission, 'titre' | 'details' | 'lieu' | 'organisme' | 'equipement' | 'dateLimite' | 'pour' | 'de' | 'societe'> & {
  etapes: string[];
};

export type ActionMission =
  | { action: 'etape'; etapeId: string; faite: boolean }
  | { action: 'commentaire'; texte: string }
  | { action: 'date'; date: string }
  | { action: 'terminer' }
  | { action: 'reouvrir' }
  | { action: 'relance' };

const NOM = 'missions';
const DOSSIER_PV = 'missions-pv';
/** Une mission terminée ou retirée est effacée 60 jours plus tard ; toute mission au bout d'un an. */
const CONSERVATION_FIN_MS = 60 * 86_400_000;
const CONSERVATION_MAX_MS = 365 * 86_400_000;
export const TAILLE_MAX_PV = 8_000_000; // en base64 (≈ 6 Mo)
const JOURNAL_MAX = 200;

const hacher = (jeton: string) => createHash('sha256').update(jeton).digest('hex');
const maintenant = () => new Date().toISOString();

function publique(m: Mission, role: Role): MissionPublique {
  const { jetonDemandeurHache, jetonTiersHache, pv, ...reste } = m;
  void jetonDemandeurHache;
  void jetonTiersHache;
  return { ...reste, pv: pv ? { nom: pv.nom, type: pv.type, ajouteLe: pv.ajouteLe } : undefined, role };
}

function trouver(missions: Mission[], jeton: string): { mission: Mission; role: Role } | null {
  const h = hacher(jeton);
  for (const mission of missions) {
    if (mission.jetonDemandeurHache === h) return { mission, role: 'demandeur' };
    if (mission.jetonTiersHache === h) return { mission, role: 'tiers' };
  }
  return null;
}

/** Retire les missions arrivées à échéance de conservation (et leurs PV). */
function purger(missions: Mission[]) {
  const t = Date.now();
  const gardees: Mission[] = [];
  const pvs: string[] = [];
  for (const m of missions) {
    const fini = m.statut === 'terminee' || m.statut === 'retiree';
    const expiree = t - Date.parse(m.creeLe) > CONSERVATION_MAX_MS || (fini && t - Date.parse(m.majLe) > CONSERVATION_FIN_MS);
    if (expiree) {
      if (m.pv) pvs.push(m.pv.fichier);
    } else gardees.push(m);
  }
  return { gardees, pvs };
}

function noter(m: Mission, par: Role, type: TypeEvenement, texte?: string) {
  m.journal = [...m.journal, { le: maintenant(), par, type, ...(texte ? { texte } : {}) }].slice(-JOURNAL_MAX);
  m.majLe = maintenant();
}

/** Statut déduit de l'avancement (sauf terminée / retirée, posés explicitement). */
function recalculer(m: Mission) {
  if (m.statut === 'terminee' || m.statut === 'retiree') return;
  const avance = m.etapes.some((e) => e.faite) || m.journal.some((e) => e.par === 'tiers' && e.type !== 'vue');
  m.statut = avance ? 'en_cours' : m.journal.some((e) => e.type === 'vue') ? 'vue' : 'envoyee';
}

export async function creerMission(n: NouvelleMission) {
  const jetonDemandeur = randomBytes(32).toString('base64url');
  const jetonTiers = randomBytes(32).toString('base64url');
  const creeLe = maintenant();
  const mission: Mission = {
    id: randomUUID(),
    jetonDemandeurHache: hacher(jetonDemandeur),
    jetonTiersHache: hacher(jetonTiers),
    titre: n.titre,
    details: n.details,
    lieu: n.lieu || undefined,
    organisme: n.organisme || undefined,
    equipement: n.equipement || undefined,
    dateLimite: n.dateLimite,
    pour: n.pour,
    de: n.de,
    societe: n.societe || undefined,
    etapes: n.etapes.map((texte) => ({ id: randomUUID(), texte, faite: false })),
    journal: [{ le: creeLe, par: 'demandeur', type: 'creee' }],
    statut: 'envoyee',
    creeLe,
    majLe: creeLe,
  };
  const pvs = await modifier<Mission[], string[]>(NOM, [], (missions) => {
    const { gardees, pvs } = purger(missions);
    return { valeur: [...gardees, mission], resultat: pvs };
  });
  for (const f of pvs) await effacerFichier(DOSSIER_PV, f);
  return { mission: publique(mission, 'demandeur'), jetonDemandeur, jetonTiers };
}

/** Lecture : la première ouverture par le tiers est notée « vue ». */
export async function lireMission(jeton: string) {
  const deja = trouver(await consulter<Mission[]>(NOM, []), jeton);
  if (!deja) return null;
  const premiereVue = deja.role === 'tiers' && deja.mission.statut !== 'retiree' && !deja.mission.journal.some((e) => e.type === 'vue');
  if (!premiereVue) return publique(deja.mission, deja.role);
  return modifier<Mission[], MissionPublique | null>(NOM, [], (missions) => {
    const r = trouver(missions, jeton);
    if (!r) return { valeur: missions, resultat: null };
    if (!r.mission.journal.some((e) => e.type === 'vue')) {
      noter(r.mission, 'tiers', 'vue');
      recalculer(r.mission);
    }
    return { valeur: missions, resultat: publique(r.mission, r.role) };
  });
}

export type ResultatAction = { ok: true; mission: MissionPublique } | { ok: false; code: 'inconnue' | 'retiree' | 'interdit' | 'invalide' };

export function agirMission(jeton: string, a: ActionMission) {
  return modifier<Mission[], ResultatAction>(NOM, [], (missions) => {
    const r = trouver(missions, jeton);
    if (!r) return { valeur: missions, resultat: { ok: false, code: 'inconnue' } };
    const { mission: m, role } = r;
    if (m.statut === 'retiree') return { valeur: missions, resultat: { ok: false, code: 'retiree' } };
    if (a.action === 'relance' && role !== 'demandeur') return { valeur: missions, resultat: { ok: false, code: 'interdit' } };
    if (m.statut === 'terminee' && a.action !== 'reouvrir' && a.action !== 'commentaire') {
      return { valeur: missions, resultat: { ok: false, code: 'invalide' } };
    }
    switch (a.action) {
      case 'etape': {
        const e = m.etapes.find((x) => x.id === a.etapeId);
        if (!e) return { valeur: missions, resultat: { ok: false, code: 'invalide' } };
        if (e.faite === a.faite) break;
        e.faite = a.faite;
        e.faiteLe = a.faite ? maintenant() : undefined;
        noter(m, role, 'etape', (a.faite ? '✓ ' : '✗ ') + e.texte);
        break;
      }
      case 'commentaire':
        noter(m, role, 'commentaire', a.texte);
        break;
      case 'date':
        m.dateProposee = a.date;
        noter(m, role, 'date', a.date);
        break;
      case 'terminer':
        m.statut = 'terminee';
        noter(m, role, 'terminee');
        break;
      case 'reouvrir':
        if (m.statut !== 'terminee') break;
        m.statut = 'en_cours';
        noter(m, role, 'reouverte');
        break;
      case 'relance':
        noter(m, role, 'relance');
        break;
    }
    recalculer(m);
    return { valeur: missions, resultat: { ok: true, mission: publique(m, role) } };
  });
}

/** Le PV (photo ou PDF) joint par le tiers ou le demandeur ; remplace le précédent. */
export async function joindrePv(jeton: string, pv: { nom: string; type: 'image' | 'pdf'; base64: string }) {
  const fichier = createHash('sha256').update(randomBytes(32)).digest('hex');
  const r = await modifier<Mission[], { resultat: ResultatAction; ancien?: string }>(NOM, [], (missions) => {
    const t = trouver(missions, jeton);
    if (!t) return { valeur: missions, resultat: { resultat: { ok: false, code: 'inconnue' } } };
    const m = t.mission;
    if (m.statut === 'retiree' || m.statut === 'terminee') return { valeur: missions, resultat: { resultat: { ok: false, code: 'invalide' } } };
    const ancien = m.pv?.fichier;
    m.pv = { nom: pv.nom, type: pv.type, fichier, ajouteLe: maintenant() };
    noter(m, t.role, 'pv', pv.nom);
    recalculer(m);
    return { valeur: missions, resultat: { resultat: { ok: true, mission: publique(m, t.role) }, ancien } };
  });
  if (r.resultat.ok) {
    await ecrireFichier(DOSSIER_PV, fichier, JSON.stringify({ base64: pv.base64 }));
    if (r.ancien) await effacerFichier(DOSSIER_PV, r.ancien);
  }
  return r.resultat;
}

export async function lirePv(jeton: string) {
  const r = trouver(await consulter<Mission[]>(NOM, []), jeton);
  if (!r?.mission.pv || r.mission.statut === 'retiree') return null;
  const contenu = await lireFichier(DOSSIER_PV, r.mission.pv.fichier);
  if (!contenu) return null;
  const { base64 } = JSON.parse(contenu) as { base64: string };
  return { nom: r.mission.pv.nom, type: r.mission.pv.type, base64 };
}

/**
 * Retirer l'accès (demandeur seulement) : le lien ne montre plus rien.
 * effacer : supprime aussi la mission et son PV du serveur (effacement du compte).
 */
export async function retirerMission(jeton: string, effacer: boolean) {
  const r = await modifier<Mission[], { ok: boolean; pv?: string }>(NOM, [], (missions) => {
    const t = trouver(missions, jeton);
    if (!t || t.role !== 'demandeur') return { valeur: missions, resultat: { ok: false } };
    const m = t.mission;
    if (effacer) return { valeur: missions.filter((x) => x !== m), resultat: { ok: true, pv: m.pv?.fichier } };
    const pv = m.pv?.fichier;
    m.statut = 'retiree';
    m.details = '';
    m.lieu = undefined;
    m.pv = undefined;
    noter(m, 'demandeur', 'retiree');
    return { valeur: missions, resultat: { ok: true, pv } };
  });
  if (r.pv) await effacerFichier(DOSSIER_PV, r.pv);
  return r.ok;
}
