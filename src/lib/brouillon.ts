import { t } from './i18n';
import { reconnaitrePapier, reglePapier, rappelPapierMinutes } from './papiers';
import { ajouterMois, estControle, regleControle } from './controles';
import { depuisDateExtraite, joursAvant, nouvelId } from './dates';
import type { Alerte, Brouillon, Contrat, Espace, Extraction, RendezVous } from './types';

/**
 * Document qui n'a pas pu être lu (photo sans lecture automatique, PDF scanné, hors connexion) :
 * il est quand même joint à une alerte, que l'utilisateur complète (titre, date).
 */
export function extractionACompleter(nomFichier: string, raison: string, espace: Espace): Extraction {
  const nom = nomFichier.replace(/\.[a-z0-9]{2,4}$/i, '').trim();
  // « passeport pascal.jpeg », « permis.pdf » : le nom du fichier suffit à choisir la catégorie
  const papier = reconnaitrePapier(nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
  return {
    nature: 'rappel',
    categorie: papier?.categorie ?? 'DIV-AUT',
    // Les noms génériques des photos (IMG_1234, Photo) ne font pas un bon titre
    titre: /^(img|image|photo|scan|dsc|pxl)[\s_-]?\d*$/i.test(nom) ? '' : nom,
    resume: '',
    date: null,
    lieu: null,
    organisateurs: [],
    date_limite_reponse: null,
    contrat: null,
    points_a_verifier: [raison],
    fournisseur: null,
    moteur: 'aucun',
  };
}

/** Notes pré-remplies : résumé + explications + points à vérifier. */
export function notesDepuisExtraction(e: Extraction) {
  const parties = [e.resume];
  if (e.contrat?.explication_resiliation) parties.push(t('Résiliation : {explication}', { explication: e.contrat.explication_resiliation }));
  if (e.points_a_verifier.length) parties.push(t('À vérifier :') + '\n' + e.points_a_verifier.map((p) => `• ${p}`).join('\n'));
  return parties.filter(Boolean).join('\n\n');
}

function dansUnAn(d: Date) {
  const r = new Date(d);
  r.setFullYear(r.getFullYear() + 1);
  return r;
}

/** Contrat pré-rempli depuis un document analysé (ou vide). */
export function contratDepuisBrouillon(brouillon: Brouillon | null, espace: Espace, recevoirOffres = false): Contrat {
  const e = brouillon?.extraction;
  const c = e?.contrat;
  const debut = depuisDateExtraite(c?.date_debut) ?? new Date();
  let fin = depuisDateExtraite(c?.date_fin);
  const limite = depuisDateExtraite(c?.date_limite_resiliation);
  let preavis = c?.preavis_jours ?? null;
  if (preavis == null && fin && limite) preavis = Math.max(0, joursAvant(fin.toISOString()) - joursAvant(limite.toISOString()));
  if (!fin && limite) {
    fin = limite;
    preavis = 0;
  }
  return {
    id: nouvelId(),
    nom: e?.titre ?? '',
    partenaire: c?.partenaire ?? e?.fournisseur ?? '',
    reference: c?.reference ?? '',
    montant: c?.montant ?? null,
    periodicite: c?.periodicite ?? 'mensuel',
    dateDebut: debut.toISOString(),
    dateFin: (fin ?? (brouillon ? null : dansUnAn(new Date())))?.toISOString() ?? null,
    preavisJours: preavis ?? 30,
    reconductionTacite: c?.reconduction_tacite ?? true,
    notes: e ? notesDepuisExtraction(e) : '',
    categorie: e?.categorie ?? (espace === 'pro' ? 'FOU-LOC' : 'TEL-MOB'),
    documents: brouillon?.document ? [brouillon.document] : [],
    recevoirOffres,
    espace,
  };
}

/** Minutes entre l'échéance et le même jour du mois précédent, à 9 h. */
export function rappelUnMoisAvant(echeance: Date) {
  const r = ajouterMois(echeance, -1);
  r.setHours(9, 0, 0, 0);
  return Math.max(0, Math.round((echeance.getTime() - r.getTime()) / 60000));
}

function demainNeufHeures() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d;
}

/** Alerte (invitation, devoir, tâche) pré-remplie depuis un document analysé (ou vide). */
export function alerteDepuisBrouillon(brouillon: Brouillon | null, espace: Espace): Alerte {
  const e = brouillon?.extraction;
  const date = depuisDateExtraite(e?.date) ?? demainNeufHeures();
  const ctl = e && estControle(e.categorie) ? e.controle : null;
  const papier = reglePapier(e?.categorie);
  return {
    id: nouvelId(),
    titre: e?.titre ?? '',
    date: date.toISOString(),
    // Contrôle : prévenir 1 mois avant pour prendre rendez-vous ; autre document scanné : la veille ;
    // alerte saisie à la main : à l'heure indiquée
    // Papier d'identité, garantie : assez tôt pour faire la démarche (6 mois avant pour un passeport…)
    rappelMinutes: ctl ? rappelUnMoisAvant(date) : papier && e ? rappelPapierMinutes(papier, date) : e ? 1440 : 0,
    ...(e && estControle(e.categorie)
      ? {
          periodiciteMois: ctl?.periodicite_mois ?? regleControle(e.categorie)?.periodiciteMois ?? 12,
          equipement: ctl?.equipement ?? '',
          organisme: ctl?.organisme ?? e.fournisseur ?? '',
          dernierControle: depuisDateExtraite(ctl?.date_controle)?.toISOString() ?? null,
        }
      : {}),
    priorite: e && (estControle(e.categorie) || papier?.categorie.startsWith('ADM')) ? 'haute' : 'normale',
    notes: e && e.moteur !== 'aucun' ? notesDepuisExtraction(e) : '',
    terminee: false,
    categorie: e?.categorie ?? 'DIV-AUT',
    documents: brouillon?.document ? [brouillon.document] : [],
    espace,
    lieu: e?.lieu ?? '',
    organisateurs: e?.organisateurs ?? [],
    dateLimiteReponse: e?.date_limite_reponse ?? null,
    partagerParticipation: false,
  };
}

/** Rendez-vous pré-rempli depuis un document analysé. */
export function rendezVousDepuisBrouillon(brouillon: Brouillon | null, espace: Espace): RendezVous {
  const e = brouillon?.extraction;
  const dans1h = new Date();
  dans1h.setHours(dans1h.getHours() + 1, 0, 0, 0);
  return {
    id: nouvelId(),
    titre: e?.titre ?? '',
    date: (depuisDateExtraite(e?.date) ?? dans1h).toISOString(),
    dureeMinutes: 60,
    lieu: e?.lieu ?? '',
    contact: '',
    notes: e ? notesDepuisExtraction(e) : '',
    rappelMinutes: 30,
    categorie: e?.categorie ?? 'DIV-AUT',
    documents: brouillon?.document ? [brouillon.document] : [],
    espace,
  };
}

/** Fiche vide pré-réglée sur une catégorie (papier du dossier à ajouter) : les règles de la catégorie s'appliquent (rappel, périodicité). */
export function brouillonCategorie(categorie: string, titre: string): Brouillon {
  return {
    document: null,
    extraction: {
      nature: 'rappel',
      categorie,
      titre,
      resume: '',
      date: null,
      lieu: null,
      organisateurs: [],
      date_limite_reponse: null,
      contrat: null,
      points_a_verifier: [],
      fournisseur: null,
    },
  };
}
