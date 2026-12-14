import { z } from 'zod';

import { CODES_CATEGORIES } from '@/lib/nomenclature';
import { consulter, modifier } from './stockage';

/** Version du texte de consentement : à changer à chaque modification du texte affiché dans l'app. */
export const VERSION_CONSENTEMENT = '2026-12-v4';

export const SchemaLead = z
  .object({
  contratId: z.string().min(1).max(64),
  appareilId: z.string().min(8).max(64),
  espace: z.enum(['perso', 'pro']).default('perso'),
  contact: z.object({
    prenom: z.string().min(1).max(80),
    nom: z.string().max(80),
    email: z.string().email().max(200),
    telephone: z.string().max(30),
    codePostal: z.string().regex(/^\d{5}$/),
    entreprise: z.string().max(120).default(''),
  }),
  type: z.enum(['contrat', 'controle']).default('contrat'),
  contrat: z
    .object({
      categorie: z.enum(CODES_CATEGORIES),
      partenaire: z.string().max(120),
      montant: z.number().nullable(),
      periodicite: z.enum(['mensuel', 'trimestriel', 'annuel', 'unique']),
      dateFin: z.string().nullable(),
      dateLimiteResiliation: z.string().nullable(),
    })
    .nullable()
    .default(null),
  /** Contrôle obligatoire (contrôle technique, extincteurs, VGP…) : l'organisme actuel peut être remplacé. */
  controle: z
    .object({
      categorie: z.enum(CODES_CATEGORIES).refine((c) => c.startsWith('CTL-'), 'Catégorie de contrôle attendue'),
      organisme: z.string().max(120),
      equipement: z.string().max(120), // jamais d'immatriculation (retirée par l'app)
      prochaineDate: z.string(),
      periodiciteMois: z.number().int().min(1).max(120).nullable(),
    })
    .nullable()
    .default(null),
  consentement: z.object({
    version: z.literal(VERSION_CONSENTEMENT),
    texte: z.string().min(20),
    date: z.string(),
    domaines: z.array(z.string().regex(/^[A-Z]{3}$/)).min(1).max(20),
  }),
  })
  // Un contrat ou un contrôle, selon le type
  .refine((l) => (l.type === 'contrat' ? !!l.contrat && !l.controle : !!l.controle && !l.contrat), {
    message: 'Fiche du lead incohérente',
    path: ['type'],
  })
  // Le consentement doit couvrir le domaine de la fiche (accord spécifique par domaine)
  .refine((l) => l.consentement.domaines.includes(categorieLead(l).split('-')[0]), {
    message: "Pas d'accord pour ce domaine",
    path: ['consentement', 'domaines'],
  });

/** Catégorie et date utile (résiliation ou prochain contrôle) d'un lead, quel que soit son type. */
export function categorieLead(l: { contrat: { categorie: string } | null; controle: { categorie: string } | null }) {
  return l.controle?.categorie ?? l.contrat?.categorie ?? 'DIV-AUT';
}
export function dateLead(l: Pick<Lead, 'contrat' | 'controle'>) {
  return l.controle?.prochaineDate ?? l.contrat?.dateLimiteResiliation ?? l.contrat?.dateFin ?? null;
}

export type Lead = z.infer<typeof SchemaLead> & { id: string; creeLe: string; majLe: string };

const NOM = 'leads';

export function enregistrerLead(entree: z.infer<typeof SchemaLead>) {
  const id = `${entree.appareilId}:${entree.contratId}`;
  const maintenant = new Date().toISOString();
  return modifier<Lead[], Lead>(NOM, [], (leads) => {
    const existant = leads.find((l) => l.id === id);
    const lead: Lead = { ...entree, id, creeLe: existant?.creeLe ?? maintenant, majLe: maintenant };
    return { valeur: [...leads.filter((l) => l.id !== id), lead], resultat: lead };
  });
}

/** Retrait du consentement : suppression effective des données (RGPD art. 7 et 17). */
export function supprimerLeads(appareilId: string, contratId?: string) {
  return modifier<Lead[], number>(NOM, [], (leads) => {
    const garder = leads.filter(
      (l) => !(l.appareilId === appareilId && (contratId === undefined || l.contratId === contratId)),
    );
    return { valeur: garder, resultat: leads.length - garder.length };
  });
}

export function listerLeads() {
  return consulter<Lead[]>(NOM, []);
}
