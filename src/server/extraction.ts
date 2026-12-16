import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

import { reconnaitreFournisseur } from '@/lib/fournisseurs';
import { completerExtraction } from '@/lib/lecteur';
import { codesDeLEspace, nomenclatureTexte, type Espace } from '@/lib/nomenclature';
import type { Extraction } from '@/lib/types';
import { tx } from '@/lib/i18n';

const dateOuNull = z
  .string()
  .nullable()
  .describe('Date au format AAAA-MM-JJ, ou AAAA-MM-JJTHH:MM si une heure est connue. null si inconnue.');

function schemaExtraction(codes: [string, ...string[]]) {
  return z.object({
  nature: z.enum(['invitation', 'contrat', 'rendez_vous', 'rappel']),
  categorie: z.enum(codes).describe('Code de la nomenclature le plus précis possible'),
  titre: z.string().describe('Titre court, ex. « Mariage de Julie et Marc » ou « Forfait mobile Free 100 Go »'),
  resume: z.string().describe('2 à 3 phrases utiles pour la personne : quoi, quand, où, ce qu’il faut faire'),
  date: dateOuNull.describe(
    "Invitation/rendez-vous : date (et heure) de l'événement. Contrat : date à laquelle il faut agir pour résilier. Rappel (devoir, tâche, démarche) : date limite / date de rendu.",
  ),
  lieu: z.string().nullable(),
  organisateurs: z.array(z.string()).describe('Hôtes ou organisateurs (ex. les mariés). Vide sinon.'),
  date_limite_reponse: dateOuNull.describe('Date limite de réponse (RSVP) pour une invitation'),
  contrat: z
    .object({
      partenaire: z.string().nullable().describe('Opérateur, assureur ou fournisseur'),
      reference: z.string().nullable().describe('Numéro de contrat / client / ligne'),
      montant: z.number().nullable().describe('Montant TTC en euros par période'),
      periodicite: z.enum(['mensuel', 'trimestriel', 'annuel', 'unique']).nullable(),
      date_debut: dateOuNull,
      date_fin: dateOuNull.describe("Fin de la période d'engagement ou date d'échéance / de reconduction"),
      preavis_jours: z.number().int().nullable().describe('Préavis de résiliation en jours'),
      reconduction_tacite: z.boolean().nullable(),
      date_limite_resiliation: dateOuNull.describe('Dernier jour pour résilier sans être reconduit / sans frais'),
      explication_resiliation: z
        .string()
        .describe('Comment la date limite a été déterminée, et comment résilier (courrier, espace client, loi Chatel/Hamon…)'),
    })
    .nullable()
    .describe('Renseigné uniquement si nature = contrat'),
  controle: z
    .object({
      organisme: z.string().nullable().describe('Organisme ou centre de contrôle (Apave, Bureau Veritas, Socotec, Dekra, Autosur…)'),
      equipement: z.string().nullable().describe('Véhicule (immatriculation AB-123-CD), appareil ou site contrôlé'),
      date_controle: dateOuNull.describe('Date à laquelle le contrôle a été effectué'),
      prochaine_date: dateOuNull.describe('Date limite du prochain contrôle (ou de la contre-visite)'),
      periodicite_mois: z.number().int().nullable().describe('Périodicité réglementaire en mois'),
      resultat: z.string().nullable().describe('Favorable, défavorable / contre-visite, observations à lever…'),
    })
    .nullable()
    .describe('Renseigné uniquement pour un contrôle périodique (catégorie CTL-*)'),
  points_a_verifier: z
    .array(z.string())
    .describe("Informations absentes, illisibles ou déduites que l'utilisateur doit vérifier"),
  });
}

// Le type partagé côté app doit rester compatible avec le schéma.
const _verif: z.infer<ReturnType<typeof schemaExtraction>> extends Extraction ? true : never = true;
void _verif;

export type CategoriePerso = { code: string; libelle: string; domaine: string };

const SYSTEM = `Tu lis des documents personnels envoyés par un particulier français (photo d'invitation, contrat, facture, courrier, texte copié) et tu en extrais les informations pour son agenda.

Règles :
- N'invente rien. Si une information n'est pas dans le document, mets null et ajoute-la dans points_a_verifier.
- Quand une année manque, choisis la prochaine occurrence après la date du jour fournie, et signale-le dans points_a_verifier.
- Pour un contrat avec reconduction tacite, date_limite_resiliation = date d'échéance moins le préavis. Si le document ne donne pas le préavis, appuie-toi sur le droit français applicable (loi Chatel, loi Hamon pour les assurances après un an, résiliation possible à tout moment pour les forfaits mobiles sans engagement…) en le disant dans explication_resiliation et dans points_a_verifier.
- Pour un contrat, identifie précisément le fournisseur (ex. « Free », « Orange », « AXA », « EDF ») dans contrat.partenaire, et la prochaine date d'échéance ou de renouvellement dans date_fin. Si l'échéance lue est déjà passée et que le contrat se reconduit, donne la prochaine.
- Pour un contrat, le champ date (au niveau principal) reprend date_limite_resiliation, ou à défaut date_fin.
- Un devoir, une consigne de travail, un formulaire à renvoyer ou une démarche à faire est un « rappel » : date = date limite (de rendu, d'envoi…), titre = ce qu'il faut faire (ex. « Rendre l'exposé d'histoire »), résumé = consignes utiles (matière, professeur, format attendu, pages…).
- Un procès-verbal ou rapport de contrôle périodique (contrôle technique d'une voiture, d'un utilitaire ou d'un camion, chronotachygraphe, vérification des extincteurs, VGP des appareils de levage, installations électriques, sécurité incendie, portes automatiques, entretien de chaudière) est un « rappel » de catégorie CTL-* : remplis controle ; date = prochaine_date. Si la date du prochain contrôle n'est pas écrite, calcule-la avec la périodicité réglementaire française (voiture / utilitaire : 2 ans ; poids lourd : 1 an ; chronotachygraphe : 2 ans ; extincteurs : 1 an ; VGP levage mobile : 6 mois ; électricité : 1 an) et signale-le dans points_a_verifier. Contrôle technique défavorable : contre-visite dans les 2 mois. Titre : type de contrôle + véhicule ou équipement (ex. « Contrôle technique AB-123-CD », « VGP chariot élévateur Linde »).
- Une pièce d'identité ou un titre (passeport, carte d'identité, permis de conduire, titre de séjour) est un « rappel » de la catégorie ADM-* correspondante : date = date d'EXPIRATION (jamais la date de délivrance ni de naissance), titre = type de pièce + prénom (ex. « Passeport de Pascal »). Si la date d'expiration est peu lisible, lis-la dans la bande MRZ au bas de la page (passeport : 2e ligne, après le pays, la date de naissance AAMMJJ, une clé et le sexe, vient l'expiration AAMMJJ). Ne recopie jamais le numéro du document ni la bande MRZ dans le résumé.
- Si des catégories personnelles de l'utilisateur sont fournies et correspondent mieux au document, utilise-les.
- Classe le document avec la nomenclature suivante (code DOMAINE-CATÉGORIE) :
${nomenclatureTexte()}`;

export type SourceDocument =
  | { type: 'image'; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'; base64: string }
  | { type: 'pdf'; base64: string }
  | { type: 'texte'; texte: string };

export class ExtractionImpossible extends Error {}

let client: Anthropic | null = null;

export async function extraire(
  source: SourceDocument,
  aujourdhui: string,
  categoriesPerso: CategoriePerso[] = [],
  espace: Espace = 'perso',
): Promise<Extraction> {
  client ??= new Anthropic();

  const contenu: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (source.type === 'image') {
    contenu.push({ type: 'image', source: { type: 'base64', media_type: source.mediaType, data: source.base64 } });
  } else if (source.type === 'pdf') {
    contenu.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: source.base64 } });
  } else {
    contenu.push({ type: 'text', text: `<document>\n${source.texte}\n</document>` });
  }
  const perso = categoriesPerso.length
    ? `\nCatégories personnelles de l'utilisateur : ${categoriesPerso.map((c) => `${c.code} (${c.domaine} › ${c.libelle})`).join(', ')}.`
    : '';
  const contexte = espace === 'pro' ? 'professionnel (travail, clients, entreprise)' : 'personnel (vie privée, famille, foyer)';
  contenu.push({
    type: 'text',
    text: `Date du jour : ${aujourdhui}. L'utilisateur range ce document dans son espace ${contexte} : choisis une catégorie de cet espace.${perso}\nExtrais les informations de ce document.`,
  });
  const base = codesDeLEspace(espace);
  const codes = [...base, ...categoriesPerso.map((c) => c.code).filter((c) => !base.includes(c))] as [string, ...string[]];

  const reponse = await client.beta.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: betaZodOutputFormat(schemaExtraction(codes)) },
    system: SYSTEM,
    messages: [{ role: 'user', content: contenu }],
  });

  if (reponse.stop_reason === 'refusal') {
    throw new ExtractionImpossible(tx("Le document n'a pas pu être analysé."));
  }
  if (reponse.stop_reason === 'max_tokens' || !reponse.parsed_output) {
    throw new ExtractionImpossible(tx("L'analyse n'a pas abouti. Réessayez avec une photo plus nette."));
  }
  const sortie = reponse.parsed_output;
  const fournisseur = reconnaitreFournisseur(sortie.contrat?.partenaire ?? sortie.titre)?.nom ?? null;
  // Règles connues : préavis par défaut, échéance suivante, où résilier
  return completerExtraction({ ...sortie, fournisseur, moteur: 'claude' }, aujourdhui);
}
