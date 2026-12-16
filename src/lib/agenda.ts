import { dateLimiteResiliation, dateRappelContrat } from './contrats';
import { t } from './i18n';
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
  partage?: boolean;
  auteur?: string;
  /** Membre qui suit la fiche (équipe) ou pour qui elle est (famille). */
  pour?: string;
  /** Société (espace Pro). */
  societeId?: string;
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
      partage: r.partage,
      auteur: r.auteur,
      pour: r.responsable,
      societeId: r.societeId,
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
      partage: a.partage,
      auteur: a.auteur,
      pour: a.responsable,
      societeId: a.societeId,
    })),
    ...contrats.flatMap((c) => {
      const limite = dateLimiteResiliation(c);
      if (!limite) return [];
      const rappel = dateRappelContrat(c);
      return [
        // Le jour choisi pour s'en occuper (ex. 1er mars pour une résiliation au 1er juillet)
        ...(rappel && c.dateRappel
          ? [
              {
                cle: `cr-${c.id}`,
                type: 'contrat' as const,
                titre: t('Rappel : résilier « {nom} »', { nom: c.nom }),
                date: rappel.toISOString(),
                journeeEntiere: false,
                categorie: c.categorie,
                detail: c.partenaire,
                nbDocuments: c.documents?.length ?? 0,
                terminee: false,
                route: `/contrat/${c.id}` as const,
                partage: c.partage,
                auteur: c.auteur,
                pour: c.responsable,
      societeId: c.societeId,
              },
            ]
          : []),
        {
          cle: `c-${c.id}`,
          type: 'contrat' as const,
          titre: t('Résilier avant : {nom}', { nom: c.nom }),
          date: limite.toISOString(),
          journeeEntiere: true,
          categorie: c.categorie,
          detail: c.partenaire,
          nbDocuments: c.documents?.length ?? 0,
          terminee: false,
          route: `/contrat/${c.id}` as const,
          partage: c.partage,
          auteur: c.auteur,
          pour: c.responsable,
      societeId: c.societeId,
        },
      ];
    }),
  ];
  return elements.sort((a, b) => a.date.localeCompare(b.date));
}
