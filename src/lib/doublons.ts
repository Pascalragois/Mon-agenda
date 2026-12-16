/**
 * Doublons : avant d'enregistrer une nouvelle fiche, on cherche celles qui parlent de la même chose
 * (le même passeport lu deux fois, le même contrat Free…), pour proposer de les mettre à jour.
 */
import { estControle } from './controles';
import { reglePapier } from './papiers';
import type { Alerte, Contrat, DocumentJoint, RendezVous } from './types';

const norm = (s: string | null | undefined) =>
  (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const jour = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

type Rangee = { espace?: string; societeId?: string };
type Distincte = { id: string; pasDoublonAvec?: string[] };
/** L'utilisateur a dit « ce ne sont pas des doublons ». */
const distinctes = (a: Distincte, b: Distincte) => !!a.pasDoublonAvec?.includes(b.id) || !!b.pasDoublonAvec?.includes(a.id);
const memeRangement = (a: Rangee, b: Rangee) => (a.espace ?? 'perso') === (b.espace ?? 'perso') && (a.espace !== 'pro' || (a.societeId ?? null) === (b.societeId ?? null));

/** Alertes en cours qui semblent être la même : même pièce d'identité, ou même titre / même jour dans la même catégorie. */
export function alertesSemblables(a: Alerte, alertes: Alerte[]): Alerte[] {
  // Contrôles périodiques : déjà remplacés d'après l'équipement contrôlé
  if (estControle(a.categorie)) return [];
  const piece = !!reglePapier(a.categorie)?.categorie.startsWith('ADM');
  const titre = norm(a.titre);
  return alertes.filter((x) => {
    if (x.id === a.id || x.terminee || !memeRangement(x, a) || distinctes(a, x)) return false;
    const memeTitre = !!titre && norm(x.titre) === titre;
    const memeJour = jour(x.date) === jour(a.date);
    // Une seule pièce de chaque type par personne ; partagée en famille ou en équipe, il y en a une par membre
    if (x.categorie === a.categorie) return (piece && !a.partage && !x.partage) || memeTitre || memeJour;
    return memeTitre && memeJour;
  });
}

/** Contrats en cours chez le même fournisseur pour le même service, ou au même nom. */
export function contratsSemblables(c: Contrat, contrats: Contrat[]): Contrat[] {
  const partenaire = norm(c.partenaire);
  const nom = norm(c.nom);
  return contrats.filter(
    (x) =>
      x.id !== c.id &&
      !x.resiliationEnvoyeeLe &&
      !distinctes(c, x) &&
      memeRangement(x, c) &&
      x.categorie === c.categorie &&
      ((!!partenaire && norm(x.partenaire) === partenaire) || (!!nom && norm(x.nom) === nom)),
  );
}

/** Rendez-vous au même titre le même jour. */
export function rendezVousSemblables(r: RendezVous, rendezVous: RendezVous[]): RendezVous[] {
  const titre = norm(r.titre);
  return rendezVous.filter((x) => x.id !== r.id && memeRangement(x, r) && !!titre && norm(x.titre) === titre && jour(x.date) === jour(r.date));
}

/** Même fichier : même identifiant, même contenu, ou (fichiers plus anciens, sans empreinte) même nom et même type. */
const memeDocument = (a: DocumentJoint, b: DocumentJoint) =>
  a.id === b.id || (a.empreinte && b.empreinte ? a.empreinte === b.empreinte : a.type === b.type && a.type !== 'texte' && a.nom === b.nom);

/** Documents réunis, sans le même fichier en double : la copie la plus récente est gardée (l'ancienne a pu être perdue). */
const documents = (a?: DocumentJoint[], b?: DocumentJoint[]) => {
  const tous = [...(a ?? []), ...(b ?? [])];
  return tous.filter((d, i) => !tous.some((x, j) => j > i && memeDocument(x, d)));
};

/** Fichiers mis de côté par une fusion (copies d'un fichier déjà joint) : à effacer de l'appareil. */
export function documentsEcartes(avant: { documents?: DocumentJoint[] }[], apres: { documents?: DocumentJoint[] }): DocumentJoint[] {
  const gardes = new Set((apres.documents ?? []).map((d) => d.id));
  return avant.flatMap((f) => f.documents ?? []).filter((d) => !gardes.has(d.id));
}

/**
 * La fiche existante, mise à jour avec ce qui vient d'être lu ou saisi : elle garde son identifiant
 * (partage, équipe, historique) et réunit les documents des deux.
 */
export function fusionner<T extends { id: string; documents?: DocumentJoint[]; notes?: string }>(existante: T, nouvelle: T): T {
  return {
    ...existante,
    ...nouvelle,
    id: existante.id,
    notes: nouvelle.notes?.trim() ? nouvelle.notes : (existante.notes ?? ''),
    documents: documents(existante.documents, nouvelle.documents),
  };
}

/** Groupes de fiches déjà enregistrées qui semblent en double (chaque fiche dans un seul groupe). */
export function groupesDoublons<T extends { id: string }>(fiches: T[], semblables: (f: T, toutes: T[]) => T[]): T[][] {
  const vues = new Set<string>();
  const groupes: T[][] = [];
  for (const f of fiches) {
    if (vues.has(f.id)) continue;
    const autres = semblables(f, fiches).filter((x) => !vues.has(x.id));
    if (!autres.length) continue;
    const groupe = [f, ...autres];
    groupe.forEach((x) => vues.add(x.id));
    groupes.push(groupe);
  }
  return groupes;
}

/** Garde une fiche du groupe, avec les documents de toutes. */
export function reunir<T extends { id: string; documents?: DocumentJoint[] }>(garde: T, autres: T[]): T {
  return { ...garde, documents: autres.reduce((docs, x) => documents(docs, x.documents), garde.documents) };
}

/** Marque les fiches d'un groupe comme distinctes les unes des autres. */
export function declarerDistinctes<T extends Distincte>(groupe: T[]): T[] {
  return groupe.map((f) => ({ ...f, pasDoublonAvec: [...new Set([...(f.pasDoublonAvec ?? []), ...groupe.filter((x) => x.id !== f.id).map((x) => x.id)])] }));
}
