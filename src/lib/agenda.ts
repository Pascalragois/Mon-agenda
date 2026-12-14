import { dateLimiteResiliation } from './contrats';
import type { Alerte, Contrat, RendezVous } from './types';

export type ElementAgenda = {
  cle: string;
  type: 'rdv' | 'alerte' | 'contrat';
  titre: string;
  date: string; // ISO
  journeeEntiere: boolean;
  categorie?: string;
  detail: string;
  nbDocuments: number;
  terminee: boolean;
  route: `/rendez-vous/${string}` | `/alerte/${string}` | `/contrat/${string}`;
};

/** Tout ce qui a une date : rendez-vous, alertes / devoirs / invitations, dates limites de résiliation. */
export function elementsAgenda(rendezVous: RendezVous[], alertes: Alerte[], contrats: Contrat[]): ElementAgenda[] {
  const elements: ElementAgenda[] = [
    ...rendezVous.map((r) => ({
      cle: `r-${r.id}`,
      type: 'rdv' as const,
      titre: r.titre,
      date: r.date,
      journeeEntiere: false,
      categorie: r.categorie,
      detail: [r.lieu && `📍 ${r.lieu}`, r.contact && `👤 ${r.contact}`].filter(Boolean).join('  '),
      nbDocuments: r.documents?.length ?? 0,
      terminee: false,
      route: `/rendez-vous/${r.id}` as const,
    })),
    ...alertes.map((a) => ({
      cle: `a-${a.id}`,
      type: 'alerte' as const,
      titre: a.titre,
      date: a.date,
      journeeEntiere: false,
      categorie: a.categorie,
      detail: a.lieu ? `📍 ${a.lieu}` : '',
      nbDocuments: a.documents?.length ?? 0,
      terminee: a.terminee,
      route: `/alerte/${a.id}` as const,
    })),
    ...contrats.flatMap((c) => {
      const limite = dateLimiteResiliation(c);
      if (!limite) return [];
      return [
        {
          cle: `c-${c.id}`,
          type: 'contrat' as const,
          titre: `Résilier avant : ${c.nom}`,
          date: limite.toISOString(),
          journeeEntiere: true,
          categorie: c.categorie,
          detail: c.partenaire,
          nbDocuments: c.documents?.length ?? 0,
          terminee: false,
          route: `/contrat/${c.id}` as const,
        },
      ];
    }),
  ];
  return elements.sort((a, b) => a.date.localeCompare(b.date));
}
