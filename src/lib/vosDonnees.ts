import { domainesAcceptes } from './consentement';
import type { Donnees, DocumentJoint, PassageControle } from './types';

export type Inventaire = {
  rendezVous: number;
  alertes: number;
  contrats: number;
  documents: number;
  partageesEquipe: number;
  partageesFamille: number;
  offres: number;
  participations: number;
  domainesOffres: string[];
};

const docs = (d: Pick<Donnees, 'rendezVous' | 'alertes' | 'contrats'>): DocumentJoint[] =>
  [...d.rendezVous, ...d.alertes, ...d.contrats].flatMap((x) => x.documents ?? []);

export function inventaire(d: Donnees): Inventaire {
  const fiches = [...d.rendezVous, ...d.alertes, ...d.contrats];
  return {
    rendezVous: d.rendezVous.length,
    alertes: d.alertes.length,
    contrats: d.contrats.length,
    documents: docs(d).filter((x) => x.type !== 'texte').length,
    partageesEquipe: fiches.filter((x) => x.partage && x.espace === 'pro').length,
    partageesFamille: fiches.filter((x) => x.partage && x.espace !== 'pro').length,
    offres: [...d.contrats, ...d.alertes].filter((x) => x.recevoirOffres).length,
    participations: d.alertes.filter((x) => x.partagerParticipation).length,
    domainesOffres: domainesAcceptes(d.profil),
  };
}

/**
 * Copie lisible de toutes ses données (droit à la portabilité) : sans les secrets de l'appareil
 * (jetons d'équipe et de famille, identifiants de notification). Les photos et PDF ne sont pas inclus, seulement leur nom ; les textes collés le sont.
 */
export function exportLisible(d: Donnees, maintenant = new Date()) {
  const lisible = (doc: DocumentJoint) => ({ nom: doc.nom, type: doc.type, ajouteLe: doc.ajouteLe, ...(doc.texte ? { texte: doc.texte } : {}) });
  const sansAppareil = <T extends { notificationId?: string | null; documents?: DocumentJoint[]; historique?: PassageControle[] }>(x: T) => {
    const { notificationId: _n, ...reste } = x;
    void _n;
    return {
      ...reste,
      documents: (x.documents ?? []).map(lisible),
      ...(x.historique ? { historique: x.historique.map((h) => (h.pv ? { ...h, pv: lisible(h.pv) } : h)) } : {}),
    };
  };
  const groupe = (g: Donnees['equipe']) => (g ? { nom: g.nom, membres: g.membres, monNom: g.pseudo, services: g.services } : null);
  return JSON.stringify(
    {
      format: 'mon-agenda-export',
      version: 1,
      exporteLe: maintenant.toISOString(),
      profil: d.profil,
      rendezVous: d.rendezVous.map(sansAppareil),
      alertes: d.alertes.map(sansAppareil),
      contrats: d.contrats.map(sansAppareil),
      categoriesPerso: d.categoriesPerso,
      domainesPerso: d.domainesPerso,
      equipe: groupe(d.equipe),
      famille: groupe(d.famille),
    },
    null,
    2,
  );
}
