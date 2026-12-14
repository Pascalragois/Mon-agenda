import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';

import { consulter, modifier } from './stockage';

/**
 * Équipes de l'espace Pro : des collègues partagent rendez-vous, alertes et contrats Pro.
 * - Création : un code d'invitation (8 caractères) à transmettre aux collègues.
 * - Chaque membre reçoit un jeton secret (seul son empreinte SHA-256 est stockée).
 * - Synchronisation : le dernier modifié l'emporte (majLe), les suppressions sont conservées (supprime: true).
 */
export type TypeElement = 'rdv' | 'alerte' | 'contrat';

export type ElementPartage = {
  type: TypeElement;
  id: string;
  donnees: Record<string, unknown> | null;
  auteur: string;
  majLe: string; // horloge de l'appareil qui a modifié
  recuLe: string; // horloge du serveur : curseur de synchronisation
  supprime: boolean;
};

type Membre = { id: string; pseudo: string; jetonHache: string; rejointLe: string; services?: string[] };

type Equipe = {
  id: string;
  nom: string;
  code: string;
  creeLe: string;
  membres: Membre[];
  elements: ElementPartage[];
  /** Services de l'entreprise (Achats, RH…) auxquels on rattache les fiches. */
  services?: string[];
};

export type EquipePublique = {
  id: string;
  nom: string;
  code: string;
  membres: string[];
  services: string[];
  /** Services suivis par chaque membre (pseudo → services). */
  affectations: Record<string, string[]>;
};

export const SERVICES_PAR_DEFAUT = ['Direction', 'Achats', 'Comptabilité', 'RH', 'Informatique', 'Services généraux'];

const NOM = 'equipes';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const hacher = (jeton: string) => createHash('sha256').update(jeton).digest('hex');
const publique = (e: Equipe): EquipePublique => ({
  id: e.id,
  nom: e.nom,
  code: e.code,
  membres: e.membres.map((m) => m.pseudo),
  services: e.services ?? SERVICES_PAR_DEFAUT,
  affectations: Object.fromEntries(e.membres.map((m) => [m.pseudo, m.services ?? []])),
});
const nouveauCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

// Horloge serveur strictement croissante (deux envois dans la même milliseconde restent ordonnés)
let dernier = 0;
function horodatage() {
  dernier = Math.max(Date.now(), dernier + 1);
  return new Date(dernier).toISOString();
}

function nouveauMembre(pseudo: string) {
  const jeton = randomBytes(32).toString('hex');
  const membre: Membre = { id: randomUUID(), pseudo, jetonHache: hacher(jeton), rejointLe: new Date().toISOString() };
  return { membre, jeton };
}

export function creerEquipe(nom: string, pseudo: string) {
  return modifier<Equipe[], { equipe: EquipePublique; jeton: string }>(NOM, [], (equipes) => {
    const codes = new Set(equipes.map((e) => e.code));
    let code = nouveauCode();
    while (codes.has(code)) code = nouveauCode();
    const { membre, jeton } = nouveauMembre(pseudo);
    const equipe: Equipe = {
      id: randomUUID(),
      nom,
      code,
      creeLe: new Date().toISOString(),
      membres: [membre],
      elements: [],
      services: [...SERVICES_PAR_DEFAUT],
    };
    return { valeur: [...equipes, equipe], resultat: { equipe: publique(equipe), jeton } };
  });
}

export function rejoindreEquipe(code: string, pseudo: string) {
  return modifier<Equipe[], { equipe: EquipePublique; jeton: string } | null>(NOM, [], (equipes) => {
    const equipe = equipes.find((e) => e.code === code.toUpperCase().replace(/\s/g, ''));
    if (!equipe) return { valeur: equipes, resultat: null };
    const { membre, jeton } = nouveauMembre(pseudo);
    equipe.membres.push(membre);
    return { valeur: equipes, resultat: { equipe: publique(equipe), jeton } };
  });
}

const trouver = (equipes: Equipe[], jeton: string) => {
  const h = hacher(jeton);
  for (const e of equipes) {
    const m = e.membres.find((x) => x.jetonHache === h);
    if (m) return { equipe: e, membre: m };
  }
  return null;
};

export type Envoi = Pick<ElementPartage, 'type' | 'id' | 'donnees' | 'majLe' | 'supprime'>;

/** Applique les envois du membre puis renvoie ce qui a changé depuis son curseur. */
export function synchroniser(jeton: string, depuis: string | null, envois: Envoi[]) {
  return modifier<Equipe[], { equipe: EquipePublique; elements: ElementPartage[]; curseur: string } | null>(NOM, [], (equipes) => {
    const trouve = trouver(equipes, jeton);
    if (!trouve) return { valeur: equipes, resultat: null };
    const { equipe, membre } = trouve;
    for (const envoi of envois) {
      const i = equipe.elements.findIndex((x) => x.type === envoi.type && x.id === envoi.id);
      const actuel = i >= 0 ? equipe.elements[i] : null;
      if (actuel && actuel.majLe > envoi.majLe) continue; // une version plus récente existe déjà
      const element: ElementPartage = {
        ...envoi,
        donnees: envoi.supprime ? null : envoi.donnees,
        auteur: membre.pseudo,
        recuLe: horodatage(),
      };
      if (i >= 0) equipe.elements[i] = element;
      else equipe.elements.push(element);
    }
    const elements = equipe.elements.filter((x) => !depuis || x.recuLe > depuis);
    const curseur = equipe.elements.reduce((m, x) => (x.recuLe > m ? x.recuLe : m), depuis ?? '');
    return { valeur: equipes, resultat: { equipe: publique(equipe), elements, curseur } };
  });
}

/** Liste des services de l'entreprise et/ou services suivis par le membre. */
export function modifierServices(jeton: string, changement: { services?: string[]; mesServices?: string[] }) {
  return modifier<Equipe[], EquipePublique | null>(NOM, [], (equipes) => {
    const trouve = trouver(equipes, jeton);
    if (!trouve) return { valeur: equipes, resultat: null };
    const { equipe, membre } = trouve;
    if (changement.services) {
      equipe.services = [...new Set(changement.services)];
      // Un service supprimé n'est plus suivi par personne
      for (const m of equipe.membres) m.services = (m.services ?? []).filter((s) => equipe.services!.includes(s));
    }
    if (changement.mesServices) {
      const connus = equipe.services ?? SERVICES_PAR_DEFAUT;
      membre.services = [...new Set(changement.mesServices)].filter((s) => connus.includes(s));
    }
    return { valeur: equipes, resultat: publique(equipe) };
  });
}

/** Le membre quitte l'équipe ; une équipe vide est supprimée avec ses données. */
export function quitterEquipe(jeton: string) {
  return modifier<Equipe[], boolean>(NOM, [], (equipes) => {
    const trouve = trouver(equipes, jeton);
    if (!trouve) return { valeur: equipes, resultat: false };
    trouve.equipe.membres = trouve.equipe.membres.filter((m) => m.id !== trouve.membre.id);
    return { valeur: equipes.filter((e) => e.membres.length > 0), resultat: true };
  });
}

export function listerEquipes() {
  return consulter<Equipe[]>(NOM, []);
}
