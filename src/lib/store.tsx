import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  concerne,
  modifierServicesServeur,
  quitterEquipeServeur,
  synchroniserEquipe as synchroniserEquipeServeur,
  versEnvoi,
  type ElementRecu,
  type Envoi,
  type Fiche,
} from './equipe';
import { controleEffectue } from './controles';
import { synchroniserLeadControle } from './offres';
import { nouvelId } from './dates';
import {
  agirMissionServeur,
  creerMissionServeur,
  lienMission,
  lireMissionServeur,
  nouveautesTiers,
  retirerMissionServeur,
  telechargerPv,
  texteEvenement,
  type ActionMission,
} from './missions';
import { annuler, idReport, notifierMaintenant, planifierAlerte, planifierContrat, planifierRappelMission, planifierPointDuMois, planifierRendezVous, planifierResumes } from './notifications';
import { RESUME_PAR_DEFAUT } from './resume';
import {
  chargerEtat,
  choisirFichier,
  construireContenu,
  deriverCle,
  effacerEnLigne,
  enregistrerEtat,
  envoyer,
  ErreurSauvegarde,
  exporterFichier,
  lireFichier,
  nouvelEtat,
  restaurerDocuments,
  telecharger,
  type Contenu,
  type EtatSauvegarde,
} from './sauvegarde';
import { oublierParticipations, retirerLeads } from './api';
import { genererCle } from './chiffrement';
import { supprimerFichier } from './documents';
import { definirLangue, t } from './i18n';
import { definirMasques, definirPersonnalisees, MASQUES_PAR_DEFAUT, espacesDuCompte, type Categorie, type Domaine, type Espace } from './nomenclature';
import type { Alerte, Brouillon, Contrat, DocumentJoint, Societe, Donnees, EquipeLocale, EtatMission, MissionLocale, Profil, RendezVous, TypeFiche } from './types';

const CLE = 'mon-agenda/donnees/v1';
const PROFIL_VIDE: Profil = {
  appareilId: '',
  typeCompte: null,
  prenom: '',
  nom: '',
  email: '',
  telephone: '',
  codePostal: '',
  pseudo: '',
  entreprise: '',
  emailPro: '',
  telephonePro: '',
  consentementOffres: null,
};
const VIDE: Donnees = {
  rendezVous: [],
  alertes: [],
  contrats: [],
  profil: PROFIL_VIDE,
  domainesPerso: [],
  categoriesPerso: [],
  espaceActif: 'perso',
  societes: [],
  societeActive: null,
  famille: null,
};

/** Couleurs proposées aux sociétés (initiales quand il n'y a pas de logo). */
export const COULEURS_SOCIETES = ['#0F766E', '#2563EB', '#B45309', '#7C3AED', '#BE123C', '#15803D', '#0369A1', '#A16207'];

/** Délai après une modification avant la sauvegarde automatique (les saisies rapprochées sont regroupées). */
const DELAI_SAUVEGARDE = 5_000;

/** Synchronisation automatique avec l'équipe pendant que l'app est ouverte. */
const INTERVALLE_SYNCHRO = 60_000;

/** Complète les données d'une ancienne version et génère l'identifiant anonyme de l'appareil. */
function normaliser(brut: Partial<Donnees>): Donnees {
  const profil = { ...PROFIL_VIDE, ...brut.profil };
  if (!profil.appareilId) profil.appareilId = randomUUID();
  const { equipe: ancienneEquipe, ...reste } = brut as Partial<Donnees> & { equipe?: EquipeLocale | null };
  const donnees: Donnees = { ...VIDE, ...reste, profil };
  donnees.espaceActif = espaceAutorise(donnees.espaceActif, profil);
  // Avant les sociétés : une seule équipe Pro, rattachée à la société du profil
  if (!brut.societes) {
    donnees.societes = [];
    if (ancienneEquipe || [...donnees.rendezVous, ...donnees.alertes, ...donnees.contrats].some((x) => espaceDe(x) === 'pro')) {
      donnees.societes.push(nouvelleSociete(profil.entreprise, 0, ancienneEquipe ?? null));
    }
  }
  donnees.societes = assurerSociete(donnees.societes, profil).map((s) => ({ ...s, equipe: s.equipe ? AVEC_SERVICES(s.equipe) : null }));
  if (brut.societeActive === undefined || (donnees.societeActive && !donnees.societes.some((s) => s.id === donnees.societeActive))) {
    donnees.societeActive = donnees.societes[0]?.id ?? null;
  }
  // Fiches Pro sans société : rangées dans la première
  const premiere = donnees.societes[0]?.id;
  const ranger = <T extends Fiche>(l: T[]) => l.map((x) => (espaceDe(x) === 'pro' && (!x.societeId || !donnees.societes.some((s) => s.id === x.societeId)) && premiere ? { ...x, societeId: premiere } : x));
  donnees.rendezVous = ranger(donnees.rendezVous);
  donnees.alertes = ranger(donnees.alertes);
  donnees.contrats = ranger(donnees.contrats);
  if (donnees.famille) donnees.famille = AVEC_SERVICES(donnees.famille);
  definirPersonnalisees(donnees.domainesPerso, donnees.categoriesPerso);
  definirMasques(donnees.masques);
  return donnees;
}

function nouvelleSociete(nom: string, rang: number, equipe: EquipeLocale | null = null): Societe {
  return { id: nouvelId(), nom: nom.trim() || t('Mon entreprise'), couleur: COULEURS_SOCIETES[rang % COULEURS_SOCIETES.length], logo: null, equipe };
}

/** Un compte avec l'espace Pro a toujours au moins une société. */
function assurerSociete(societes: Societe[], p: Profil): Societe[] {
  if (societes.length || !espacesDuCompte(p.typeCompte).includes('pro')) return societes;
  return [nouvelleSociete(p.entreprise, 0)];
}

/** Espace actif compatible avec le type de compte (une entreprise n'a que l'espace Pro). */
function espaceAutorise(e: Espace, p: Profil): Espace {
  const ouverts = espacesDuCompte(p.typeCompte);
  return ouverts.includes(e) ? e : ouverts[0];
}

/** Éléments de l'espace (les données d'avant les espaces sont rangées en Perso). */
export type Nouveaute = { route: string; misAJour?: boolean };

export const espaceDe = (x: { espace?: Espace }): Espace => x.espace ?? 'perso';

type Store = Donnees & {
  /** Toutes les données, sans filtre d'espace (formulaires, profil). Les champs rendezVous/alertes/contrats sont filtrés sur l'espace actif. */
  tout: Pick<Donnees, 'rendezVous' | 'alertes' | 'contrats'>;
  pret: boolean;
  /** Espaces ouverts par le type de compte. */
  espaces: Espace[];
  brouillon: Brouillon | null;
  setBrouillon: (b: Brouillon | null) => void;
  /** Message bref affiché sur l'accueil après un enregistrement (« ajouté à votre agenda »). */
  annonce: string | null;
  setAnnonce: (a: string | null) => void;
  /** Dernière fiche créée ou mise à jour (/alerte/…), montrée en haut de l'accueil. */
  nouveaute: Nouveaute | null;
  setNouveaute: (n: Nouveaute | null) => void;
  enregistrerProfil: (p: Profil) => Promise<void>;
  enregistrerNomenclature: (domaines: Domaine[], categories: Categorie[]) => Promise<void>;
  /** Masque ou réaffiche un domaine ou une catégorie. */
  basculerMasque: (code: string) => Promise<void>;
  dossierSansObjet: string[];
  basculerSansObjet: (id: string) => Promise<void>;
  changerEspace: (e: Espace) => Promise<void>;
  enregistrerRendezVous: (rdv: RendezVous) => Promise<void>;
  supprimerRendezVous: (id: string) => Promise<void>;
  enregistrerAlerte: (a: Alerte) => Promise<void>;
  supprimerAlerte: (id: string) => Promise<void>;
  basculerAlerte: (id: string) => Promise<void>;
  /** Contrôle périodique effectué : clôt la fiche et planifie le suivant (renvoie le suivant). */
  effectuerControle: (id: string, fait: Date, pv?: DocumentJoint) => Promise<Alerte | null>;
  /** Confier l'alerte à un tiers : renvoie le lien à lui envoyer. */
  confierAlerte: (id: string, o: { pour: string; contact?: string; dateLimite: string; details: string; etapes: string[] }) => Promise<string>;
  actualiserMissions: (seulement?: string) => Promise<void>;
  agirMission: (id: string, action: ActionMission) => Promise<void>;
  retirerMission: (id: string) => Promise<void>;
  validerMission: (id: string) => Promise<Alerte | null>;
  enregistrerContrat: (c: Contrat) => Promise<void>;
  supprimerContrat: (id: string) => Promise<void>;
  /** Société active (null en vue « Tout le groupe »). */
  societe: Societe | null;
  /** Équipe de la société active (null en vue « Tout le groupe » ou sans équipe). */
  equipe: EquipeLocale | null;
  /** Équipe / société d'une fiche Pro. */
  equipeDe: (societeId?: string) => EquipeLocale | null;
  societeDe: (societeId?: string) => Societe | null;
  ajouterSociete: (nom: string, logo?: DocumentJoint | null) => Promise<string>;
  modifierSociete: (id: string, changement: Partial<Pick<Societe, 'nom' | 'logo' | 'couleur'>>) => Promise<void>;
  supprimerSociete: (id: string) => Promise<boolean>;
  changerSociete: (id: string | null) => Promise<void>;
  /** Équipe Pro (de la société active) : installation après création / adhésion, départ, synchronisation manuelle. */
  installerEquipe: (e: EquipeLocale, partagerExistants: boolean) => Promise<void>;
  quitterEquipe: () => Promise<void>;
  /**
   * Efface tout : offres, participations, équipe, famille et sauvegarde en ligne, puis ce téléphone.
   * Sans connexion, rien n'est effacé sur le téléphone (sinon les copies en ligne ne pourraient plus l'être) : la liste
   * des échecs est renvoyée ; forcer efface quand même le téléphone.
   */
  toutEffacer: (forcer?: boolean) => Promise<string[]>;
  /** Famille : partage des fiches Perso avec ses proches (même serveur que l'équipe). */
  installerFamille: (f: EquipeLocale, partagerExistants: boolean) => Promise<void>;
  quitterFamille: () => Promise<void>;
  synchroniserEquipe: () => Promise<void>;
  changerServices: (c: { services?: string[]; mesServices?: string[] }) => Promise<void>;
  /** Direction : recevoir les alertes de retard des contrôles de tous les services. */
  changerRecevoirRetards: (oui: boolean) => Promise<void>;
  /** Sauvegarde du compte (null : pas activée sur cet appareil). */
  sauvegarde: EtatSauvegarde | null;
  sauvegardeEnCours: boolean;
  /** Active la sauvegarde et renvoie la clé à conserver. */
  activerSauvegarde: () => Promise<string>;
  /** `forcer` : remplace une version plus récente faite depuis un autre appareil. */
  sauvegarderMaintenant: (forcer?: boolean) => Promise<void>;
  /** Remplace les données de cet appareil par la sauvegarde en ligne de cette clé. */
  restaurerSauvegarde: (cle: string) => Promise<void>;
  /** Remplace les données de cet appareil par un fichier de sauvegarde ; false si l'utilisateur annule. */
  restaurerDepuisFichier: (cle: string) => Promise<boolean>;
  exporterSauvegarde: () => Promise<void>;
  /** Désactive la sauvegarde et efface la copie en ligne. */
  desactiverSauvegarde: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);

function remplacer<T extends { id: string }>(liste: T[], el: T) {
  const i = liste.findIndex((x) => x.id === el.id);
  if (i === -1) return [...liste, el];
  const copie = [...liste];
  copie[i] = el;
  return copie;
}

const LISTE = { rdv: 'rendezVous', alerte: 'alertes', contrat: 'contrats' } as const;

/**
 * Groupes de partage : l'équipe de chaque société (fiches Pro de cette société) et la famille (fiches Perso).
 * Clé : 'famille' ou 'soc:<id de la société>'.
 */
type CleGroupe = string;
type Groupes = Pick<Donnees, 'societes' | 'famille'>;
const FAMILLE: CleGroupe = 'famille';
const cleSociete = (id: string): CleGroupe => `soc:${id}`;
const societeDeCle = (cle: CleGroupe) => (cle.startsWith('soc:') ? cle.slice(4) : undefined);
const cleGroupe = (f: { espace?: Espace; societeId?: string }): CleGroupe => (espaceDe(f) === 'pro' ? cleSociete(f.societeId ?? '') : FAMILLE);
function lireGroupe(g: Groupes, cle: CleGroupe): EquipeLocale | null {
  if (cle === FAMILLE) return g.famille;
  return g.societes.find((s) => cleSociete(s.id) === cle)?.equipe ?? null;
}
function ecrireGroupe<D extends Groupes>(d: D, cle: CleGroupe, groupe: EquipeLocale | null): D {
  if (cle === FAMILLE) return { ...d, famille: groupe };
  return { ...d, societes: d.societes.map((s) => (cleSociete(s.id) === cle ? { ...s, equipe: groupe } : s)) };
}
/** Tous les groupes rejoints : famille et équipes des sociétés. */
function groupesDe(g: Groupes): [CleGroupe, EquipeLocale][] {
  const r: [CleGroupe, EquipeLocale][] = g.famille ? [[FAMILLE, g.famille]] : [];
  for (const s of g.societes) if (s.equipe) r.push([cleSociete(s.id), s.equipe]);
  return r;
}
const groupeDe = (g: Groupes, f: { espace?: Espace; societeId?: string }) => lireGroupe(g, cleGroupe(f));

/** Rappel planifié seulement si la fiche concerne ce membre de l'équipe ou de la famille. */
function planifier(type: TypeFiche, f: Fiche, g: Groupes) {
  const groupe = groupeDe(g, f);
  if (!concerne(f, groupe)) {
    // Direction : prévenue des contrôles obligatoires restés en retard dans tous les services
    if (type === 'alerte' && cleGroupe(f) !== FAMILLE && groupe?.recevoirRetards) return planifierAlerte(f as Alerte, 'escalade');
    return Promise.resolve(null);
  }
  if (type === 'rdv') return planifierRendezVous(f as RendezVous);
  if (type === 'alerte') return planifierAlerte(f as Alerte);
  return planifierContrat(f as Contrat);
}

/** Horodate une modification locale et la marque à envoyer si la fiche est partagée (équipe ou famille). */
function marquer<T extends Fiche>(f: T, g: Groupes): T {
  const groupe = groupeDe(g, f);
  const partage = !!groupe && !!f.partage;
  return {
    ...f,
    partage,
    majLe: new Date().toISOString(),
    aEnvoyer: partage,
    auteur: partage ? groupe!.pseudo : f.auteur,
  };
}

/** Intègre une fiche reçue d'un collègue (la plus récente l'emporte). */
async function fusionner<T extends Fiche>(type: TypeFiche, liste: T[], el: ElementRecu, cle: CleGroupe, g: Groupes): Promise<T[]> {
  const local = liste.find((x) => x.id === el.id);
  if (el.supprime) {
    if (!local) return liste;
    await annuler(local.notificationId);
    return liste.filter((x) => x.id !== el.id);
  }
  if (!el.donnees || (local?.majLe && local.majLe >= el.majLe)) return liste; // déjà à jour (ou notre propre envoi)
  const recus = (el.donnees.documents as Fiche['documents']) ?? [];
  const fichiersLocaux = (local?.documents ?? []).filter((d) => d.type !== 'texte');
  const recu = {
    ...(el.donnees as unknown as T),
    espace: cle === FAMILLE ? 'perso' : 'pro',
    // La société est celle de l'équipe sur cet appareil (les identifiants de société sont propres à chacun)
    societeId: societeDeCle(cle),
    partage: true,
    auteur: el.auteur,
    majLe: el.majLe,
    aEnvoyer: false,
    documents: [...recus, ...fichiersLocaux],
    // L'accord d'offres reste propre à chacun
    ...(type !== 'rdv' ? { recevoirOffres: (local as Contrat | Alerte | undefined)?.recevoirOffres ?? false } : {}),
  } as T;
  await annuler(local?.notificationId);
  const notificationId = await planifier(type, recu, g);
  return remplacer(liste, { ...recu, notificationId });
}

/** Recrée tous les rappels de cet appareil (après une restauration). */
async function planifierTout<T extends Fiche>(type: TypeFiche, liste: T[], g: Groupes): Promise<T[]> {
  const r: T[] = [];
  for (const x of liste) r.push({ ...x, notificationId: await planifier(type, x, g) });
  return r;
}

/** Replanifie les rappels des fiches partagées (après un changement des services suivis). */
async function replanifier<T extends Fiche>(type: TypeFiche, liste: T[], g: Groupes): Promise<T[]> {
  const r: T[] = [];
  for (const x of liste) {
    if (!x.partage) {
      r.push(x);
      continue;
    }
    await annuler(x.notificationId);
    r.push({ ...x, notificationId: await planifier(type, x, g) });
  }
  return r;
}

const AVEC_SERVICES = (e: EquipeLocale): EquipeLocale => ({
  ...e,
  services: e.services ?? [],
  affectations: e.affectations ?? {},
  mesServices: e.mesServices ?? [],
});

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [donnees, setDonnees] = useState<Donnees>(VIDE);
  const [pret, setPret] = useState(false);
  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);
  const [annonce, setAnnonce] = useState<string | null>(null);
  const [nouveaute, setNouveaute] = useState<Nouveaute | null>(null);
  // Copie synchrone des données, pour enchaîner les mises à jour sans attendre un rendu
  const ref = useRef(VIDE);
  const synchroEnCours = useRef(false);
  const synchroARefaire = useRef(false);
  const relancerSynchro = useRef<() => void>(() => undefined);
  const [sauvegarde, setSauvegarde] = useState<EtatSauvegarde | null>(null);
  const [sauvegardeEnCours, setSauvegardeEnCours] = useState(false);
  const etatSauvegarde = useRef<EtatSauvegarde | null>(null);
  const minuterieSauvegarde = useRef<ReturnType<typeof setTimeout> | null>(null);
  const envoiEnCours = useRef<Promise<void> | null>(null);
  const envoiARefaire = useRef(false);
  const relancerSauvegarde = useRef<() => void>(() => undefined);

  useEffect(() => {
    const lecture = AsyncStorage.getItem(CLE);
    chargerEtat().then((e) => {
      etatSauvegarde.current = e;
      setSauvegarde(e);
    });
    lecture
      .then((brut) => {
        ref.current = normaliser(brut ? JSON.parse(brut) : {});
        setDonnees(ref.current);
      })
      .catch((e) => {
        console.warn('Lecture impossible', e);
        ref.current = normaliser({});
        setDonnees(ref.current);
      })
      .finally(() => setPret(true));
  }, []);

  /** Met à jour l'état de la sauvegarde (null : désactivée), en mémoire et sur l'appareil. */
  const majSauvegarde = useCallback(async (changement: Partial<EtatSauvegarde> | null) => {
    const e = changement && etatSauvegarde.current ? { ...etatSauvegarde.current, ...changement } : null;
    etatSauvegarde.current = e;
    setSauvegarde(e);
    await enregistrerEtat(e);
  }, []);

  const sauver = useCallback(async (suivant: Donnees) => {
    ref.current = suivant;
    definirPersonnalisees(suivant.domainesPerso, suivant.categoriesPerso);
    definirMasques(suivant.masques);
    setDonnees(suivant);
    await AsyncStorage.setItem(CLE, JSON.stringify(suivant));
    if (etatSauvegarde.current) {
      if (!etatSauvegarde.current.enAttente) await majSauvegarde({ enAttente: true });
      if (minuterieSauvegarde.current) clearTimeout(minuterieSauvegarde.current);
      minuterieSauvegarde.current = setTimeout(() => relancerSauvegarde.current(), DELAI_SAUVEGARDE);
    }
  }, [majSauvegarde]);

  /** Envoie la sauvegarde chiffrée (une seule à la fois ; une modification pendant l'envoi en relance une). */
  const envoyerSauvegarde = useCallback(async (forcer = false): Promise<void> => {
    if (envoiEnCours.current) {
      envoiARefaire.current = true;
      return envoiEnCours.current;
    }
    const tache = (async () => {
      const etat = etatSauvegarde.current;
      if (!etat) return;
      if (minuterieSauvegarde.current) clearTimeout(minuterieSauvegarde.current);
      setSauvegardeEnCours(true);
      try {
        const cle = deriverCle(etat.cle);
        const { contenu, documents, nonInclus } = await construireContenu(ref.current);
        const r = await envoyer(cle, contenu, etat.version, forcer);
        if (etatSauvegarde.current?.cle !== etat.cle) return; // désactivée ou changée pendant l'envoi
        await majSauvegarde({
          version: r.version,
          derniereLe: r.majLe,
          taille: r.taille,
          documents,
          documentsNonInclus: nonInclus,
          enAttente: envoiARefaire.current,
          erreur: null,
          conflit: null,
          durable: r.durable,
        });
      } catch (e) {
        if (etatSauvegarde.current?.cle !== etat.cle) return;
        if (e instanceof ErreurSauvegarde && e.code === 'conflit') await majSauvegarde({ conflit: { majLe: e.majLe ?? '' }, erreur: null });
        else await majSauvegarde({ erreur: (e as Error).message });
      } finally {
        setSauvegardeEnCours(false);
      }
    })();
    envoiEnCours.current = tache;
    try {
      await tache;
    } finally {
      envoiEnCours.current = null;
      if (envoiARefaire.current) {
        envoiARefaire.current = false;
        setTimeout(() => relancerSauvegarde.current(), 0);
      }
    }
  }, [majSauvegarde]);

  useEffect(() => {
    // Pas d'envoi automatique tant qu'un conflit attend la décision de l'utilisateur
    relancerSauvegarde.current = () => {
      if (etatSauvegarde.current && !etatSauvegarde.current.conflit) void envoyerSauvegarde();
    };
  }, [envoyerSauvegarde]);

  /** Pour chaque groupe (équipe, famille) : envoie les fiches partagées modifiées et les suppressions, puis intègre celles des autres. */
  const synchroniserEquipe = useCallback(async () => {
    if (!groupesDe(ref.current).length) return;
    if (synchroEnCours.current) {
      synchroARefaire.current = true;
      return;
    }
    synchroEnCours.current = true;
    try {
      for (const [cle, groupe] of groupesDe(ref.current)) {
        try {
          await synchroniserGroupe(cle, groupe);
        } catch (e) {
          console.warn(`Synchronisation impossible (${cle})`, e);
        }
      }
    } finally {
      synchroEnCours.current = false;
      if (synchroARefaire.current) {
        synchroARefaire.current = false;
        setTimeout(() => relancerSynchro.current(), 0);
      }
    }

    async function synchroniserGroupe(cle: CleGroupe, groupe: EquipeLocale) {
      const d = ref.current;
      const aEnvoyer = <T extends Fiche>(x: T) => !!x.aEnvoyer && cleGroupe(x) === cle;
      const envois: Envoi[] = [
        ...d.rendezVous.filter(aEnvoyer).map((x) => versEnvoi('rdv', x)),
        ...d.alertes.filter(aEnvoyer).map((x) => versEnvoi('alerte', x)),
        ...d.contrats.filter(aEnvoyer).map((x) => versEnvoi('contrat', x)),
        ...groupe.suppressions.map((s) => ({ ...s, donnees: null, supprime: true })),
      ];
      const r = await synchroniserEquipeServeur(groupe.jeton, groupe.curseur, envois);

      // Les données ont pu changer pendant l'appel : repartir de l'état courant
      const apres = ref.current;
      if (lireGroupe(apres, cle)?.id !== groupe.id) return;
      const envoyes = new Map(envois.map((e) => [`${e.type}:${e.id}`, e.majLe]));
      const nettoyer = <T extends Fiche>(type: TypeFiche, liste: T[]) =>
        liste.map((x) => (x.aEnvoyer && cleGroupe(x) === cle && envoyes.get(`${type}:${x.id}`) === x.majLe ? { ...x, aEnvoyer: false } : x));
      let rendezVous = nettoyer('rdv', apres.rendezVous);
      let alertes = nettoyer('alerte', apres.alertes);
      let contrats = nettoyer('contrat', apres.contrats);
      for (const el of r.elements) {
        if (el.type === 'rdv') rendezVous = await fusionner('rdv', rendezVous, el, cle, apres);
        else if (el.type === 'alerte') alertes = await fusionner('alerte', alertes, el, cle, apres);
        else contrats = await fusionner('contrat', contrats, el, cle, apres);
      }
      const dernier = ref.current;
      const actuel = lireGroupe(dernier, cle);
      if (!actuel) return;
      await sauver(
        ecrireGroupe({ ...dernier, rendezVous, alertes, contrats }, cle, {
          ...actuel,
          nom: r.equipe.nom,
          membres: r.equipe.membres,
          services: r.equipe.services,
          affectations: r.equipe.affectations,
          curseur: r.curseur || actuel.curseur,
          synchroniseLe: new Date().toISOString(),
          suppressions: actuel.suppressions.filter((s) => !envois.some((e) => e.supprime && e.type === s.type && e.id === s.id)),
        }),
      );
    }
  }, [sauver]);

  useEffect(() => {
    relancerSynchro.current = () => void synchroniserEquipe();
  }, [synchroniserEquipe]);

  const lancerSynchro = useCallback(() => {
    if (groupesDe(ref.current).length) void synchroniserEquipe();
  }, [synchroniserEquipe]);

  // Au démarrage, au retour dans l'app et toutes les minutes
  useEffect(() => {
    if (!pret) return;
    lancerSynchro();
    const minuterie = setInterval(lancerSynchro, INTERVALLE_SYNCHRO);
    const abonnement = AppState.addEventListener('change', (etat) => etat === 'active' && lancerSynchro());
    return () => {
      clearInterval(minuterie);
      abonnement.remove();
    };
  }, [pret, lancerSynchro]);

  // Résumé du matin : replanifié (contenu de chaque journée) après chaque changement et au retour dans l'app
  const reglageResume = donnees.profil.resumeMatin ?? RESUME_PAR_DEFAUT;
  const { actif: resumeActif, heure: resumeHeure } = reglageResume;
  const pointActif = donnees.profil.pointDuMois ?? true;
  useEffect(() => {
    if (!pret) return;
    const replanifier = () => {
      const d = ref.current;
      void planifierResumes(d, { actif: resumeActif, heure: resumeHeure }).catch((e) => console.warn('Résumé non planifié', e));
      void planifierPointDuMois(d, d.espaceActif, d.dossierSansObjet ?? [], pointActif).catch((e) => console.warn('Point du mois non planifié', e));
    };
    const minuterie = setTimeout(replanifier, 2000);
    const abonnement = AppState.addEventListener('change', (etat) => etat === 'active' && replanifier());
    return () => {
      clearTimeout(minuterie);
      abonnement.remove();
    };
  }, [pret, donnees.rendezVous, donnees.alertes, donnees.contrats, resumeActif, resumeHeure, pointActif, donnees.dossierSansObjet, donnees.profil.langue]);

  // Sauvegarde : au démarrage s'il reste des changements, et dès que l'app passe en arrière-plan
  useEffect(() => {
    if (!pret) return;
    if (etatSauvegarde.current?.enAttente) relancerSauvegarde.current();
    const abonnement = AppState.addEventListener('change', (etat) => {
      if (etat !== 'active' && etatSauvegarde.current?.enAttente) relancerSauvegarde.current();
    });
    return () => abonnement.remove();
  }, [pret]);

  /** Remplace toutes les données de cet appareil par celles d'une sauvegarde. */
  const appliquerContenu = useCallback(
    async (contenu: Contenu) => {
      const d = ref.current;
      for (const f of [...d.rendezVous, ...d.alertes, ...d.contrats]) await annuler(f.notificationId);
      const restaurees = normaliser(restaurerDocuments(contenu));
      await sauver({
        ...restaurees,
        rendezVous: await planifierTout('rdv', restaurees.rendezVous, restaurees),
        alertes: await planifierTout('alerte', restaurees.alertes, restaurees),
        contrats: await planifierTout('contrat', restaurees.contrats, restaurees),
      });
      if (groupesDe(restaurees).length) lancerSynchro();
    },
    [sauver, lancerSynchro],
  );

  const activerSauvegarde = useCallback(async () => {
    const cle = genererCle();
    etatSauvegarde.current = nouvelEtat(cle);
    await majSauvegarde({});
    await envoyerSauvegarde();
    return cle;
  }, [envoyerSauvegarde, majSauvegarde]);

  const sauvegarderMaintenant = useCallback((forcer = false) => envoyerSauvegarde(forcer), [envoyerSauvegarde]);

  const restaurerSauvegarde = useCallback(
    async (saisie: string) => {
      const cle = deriverCle(saisie);
      const r = await telecharger(cle);
      etatSauvegarde.current = { ...nouvelEtat(saisie), version: r.version, derniereLe: r.majLe, durable: r.durable };
      await appliquerContenu(r.contenu);
      // Les données viennent d'être reprises de la sauvegarde : rien à renvoyer
      if (minuterieSauvegarde.current) clearTimeout(minuterieSauvegarde.current);
      await majSauvegarde({ enAttente: false, documents: Object.keys(r.contenu.fichiers).length });
    },
    [appliquerContenu, majSauvegarde],
  );

  const restaurerDepuisFichier = useCallback(
    async (saisie: string) => {
      const cle = deriverCle(saisie);
      const texte = await choisirFichier();
      if (texte === null) return false;
      const contenu = lireFichier(cle, texte);
      // La sauvegarde en ligne reprend avec cette clé ; si elle contient une version plus récente, l'utilisateur choisira
      etatSauvegarde.current = nouvelEtat(saisie);
      await appliquerContenu(contenu);
      await majSauvegarde({});
      return true;
    },
    [appliquerContenu, majSauvegarde],
  );

  const exporterSauvegarde = useCallback(async () => {
    const etat = etatSauvegarde.current;
    if (!etat) throw new Error(t('Activez d’abord la sauvegarde.'));
    const { contenu } = await construireContenu(ref.current);
    await exporterFichier(deriverCle(etat.cle), contenu);
  }, []);

  const desactiverSauvegarde = useCallback(async () => {
    const etat = etatSauvegarde.current;
    if (!etat) return;
    if (minuterieSauvegarde.current) clearTimeout(minuterieSauvegarde.current);
    await effacerEnLigne(deriverCle(etat.cle));
    await majSauvegarde(null);
  }, [majSauvegarde]);

  const enregistrerFiche = useCallback(
    async (type: TypeFiche, fiche: Fiche) => {
      const cle = LISTE[type];
      const liste = ref.current[cle] as Fiche[];
      const ancien = liste.find((x) => x.id === fiche.id);
      await annuler(ancien?.notificationId);
      await annuler(idReport(fiche.id));
      // Fiche Pro : société choisie, sinon la société active (ou la première en vue « Tout le groupe »)
      if (espaceDe(fiche) === 'pro' && !ref.current.societes.some((s) => s.id === fiche.societeId)) {
        fiche = { ...fiche, societeId: ref.current.societeActive ?? ref.current.societes[0]?.id };
      }
      const g = cleGroupe(fiche);
      let groupe = lireGroupe(ref.current, g);
      // Changement de société : la fiche quitte l'équipe de l'ancienne société
      if (ancien?.partage && cleGroupe(ancien) !== g) {
        const avant = lireGroupe(ref.current, cleGroupe(ancien));
        if (avant) ref.current = ecrireGroupe(ref.current, cleGroupe(ancien), { ...avant, suppressions: [...avant.suppressions, { type, id: fiche.id, majLe: new Date().toISOString() }] });
      }
      const marque = marquer(fiche, ref.current);
      const notificationId = await planifier(type, marque, ref.current);
      // Ne plus partager = retirer la fiche chez les autres membres
      if (groupe && ancien?.partage && !marque.partage && cleGroupe(ancien) === g) {
        groupe = { ...groupe, suppressions: [...groupe.suppressions, { type, id: fiche.id, majLe: marque.majLe! }] };
      }
      await sauver({ ...ecrireGroupe(ref.current, g, groupe), [cle]: remplacer(liste, { ...marque, notificationId }) });
      if (marque.partage || ancien?.partage) lancerSynchro();
    },
    [sauver, lancerSynchro],
  );

  const supprimerFiche = useCallback(
    async (type: TypeFiche, id: string) => {
      const cle = LISTE[type];
      const liste = ref.current[cle] as Fiche[];
      const fiche = liste.find((x) => x.id === id);
      await annuler(fiche?.notificationId);
      await annuler(idReport(id));
      const g = cleGroupe(fiche ?? {});
      let groupe = lireGroupe(ref.current, g);
      if (groupe && fiche?.partage) {
        groupe = { ...groupe, suppressions: [...groupe.suppressions, { type, id, majLe: new Date().toISOString() }] };
      }
      await sauver({ ...ecrireGroupe(ref.current, g, groupe), [cle]: liste.filter((x) => x.id !== id) });
      if (fiche?.partage) lancerSynchro();
    },
    [sauver, lancerSynchro],
  );

  // Fiche nouvelle : montrée en haut de l'accueil jusqu'à ce qu'on la ferme
  const enregistrerRendezVous = useCallback(
    async (r: RendezVous) => {
      const neuve = !ref.current.rendezVous.some((x) => x.id === r.id);
      await enregistrerFiche('rdv', r);
      if (neuve) setNouveaute({ route: `/rendez-vous/${r.id}` });
    },
    [enregistrerFiche],
  );
  const supprimerRendezVous = useCallback((id: string) => supprimerFiche('rdv', id), [supprimerFiche]);
  const enregistrerAlerte = useCallback(
    async (a: Alerte) => {
      const neuve = !ref.current.alertes.some((x) => x.id === a.id);
      await enregistrerFiche('alerte', a);
      if (neuve) setNouveaute({ route: `/alerte/${a.id}` });
    },
    [enregistrerFiche],
  );
  const supprimerAlerte = useCallback((id: string) => supprimerFiche('alerte', id), [supprimerFiche]);
  const enregistrerContrat = useCallback(
    async (c: Contrat) => {
      const neuve = !ref.current.contrats.some((x) => x.id === c.id);
      await enregistrerFiche('contrat', c);
      if (neuve) setNouveaute({ route: `/contrat/${c.id}` });
    },
    [enregistrerFiche],
  );
  const supprimerContrat = useCallback((id: string) => supprimerFiche('contrat', id), [supprimerFiche]);

  const effectuerControle = useCallback(
    async (id: string, fait: Date, pv?: DocumentJoint) => {
      const a = ref.current.alertes.find((x) => x.id === id);
      if (!a) return null;
      const d = ref.current;
      const par = groupeDe(d, a)?.pseudo || [d.profil.prenom, d.profil.nom].filter(Boolean).join(' ') || undefined;
      const { fait: termine, suivant } = controleEffectue(a, fait, nouvelId(), par, pv);
      await enregistrerAlerte(termine);
      if (suivant) await enregistrerAlerte(suivant);
      // Offres : le lead du contrôle fait est retiré, celui du suivant est envoyé
      if (a.recevoirOffres) {
        await synchroniserLeadControle(termine, a, ref.current.profil);
        if (suivant) await synchroniserLeadControle(suivant, undefined, ref.current.profil);
      }
      return suivant;
    },
    [enregistrerAlerte],
  );

  /* ---------- Actions confiées à un tiers ---------- */

  /** Range le nouvel état de la mission dans la fiche (et replanifie le rappel « relancer ? »). */
  const rangerMission = useCallback(
    async (id: string, etat: EtatMission, changement: Partial<MissionLocale> = {}) => {
      const a = ref.current.alertes.find((x) => x.id === id);
      if (!a?.mission) return;
      const m: MissionLocale = { ...a.mission, ...changement, etat };
      const actif = etat.statut !== 'terminee' && etat.statut !== 'retiree';
      if (m.rappelId && (!actif || etat.dateLimite !== a.mission.etat.dateLimite)) {
        await annuler(m.rappelId);
        m.rappelId = null;
      }
      if (actif && !m.rappelId && concerne(a, groupeDe(ref.current, a))) m.rappelId = await planifierRappelMission(a, etat.pour, etat.dateLimite);
      await enregistrerAlerte({ ...a, mission: m });
    },
    [enregistrerAlerte],
  );

  const confierAlerte = useCallback(
    async (id: string, o: { pour: string; contact?: string; dateLimite: string; details: string; etapes: string[] }) => {
      const d = ref.current;
      const a = d.alertes.find((x) => x.id === id);
      if (!a) throw new Error(t('Fiche introuvable.'));
      const societe = espaceDe(a) === 'pro' ? d.societes.find((s) => s.id === a.societeId)?.nom : undefined;
      const de = groupeDe(d, a)?.pseudo || [d.profil.prenom, d.profil.nom].filter(Boolean).join(' ') || d.profil.pseudo || t('Votre contact');
      const r = await creerMissionServeur({
        titre: a.titre,
        details: o.details,
        lieu: a.lieu || undefined,
        organisme: a.organisme || undefined,
        equipement: a.equipement || undefined,
        dateLimite: o.dateLimite,
        pour: o.pour,
        de: societe ? `${de} (${societe})` : de,
        societe,
        etapes: o.etapes,
      });
      if (a.mission) await retirerMissionServeur(a.mission.jetonDemandeur).catch(() => undefined);
      const mission: MissionLocale = {
        jetonDemandeur: r.jetonDemandeur,
        jetonTiers: r.jetonTiers,
        contact: o.contact || undefined,
        etat: r.mission,
        vuJusquA: r.mission.majLe,
        rappelId: await planifierRappelMission(a, o.pour, o.dateLimite),
      };
      await annuler(a.mission?.rappelId);
      await enregistrerAlerte({ ...a, mission });
      return lienMission(r.jetonTiers);
    },
    [enregistrerAlerte],
  );

  /** Relit les missions en cours ; signale les avancées du tiers (notification + bandeau). */
  const actualiserMissions = useCallback(
    async (seulement?: string) => {
      const enCours = ref.current.alertes.filter(
        (a) => a.mission && a.mission.etat.statut !== 'retiree' && !a.mission.validee && (!seulement || a.id === seulement),
      );
      for (const a of enCours) {
        const m = a.mission!;
        let etat: EtatMission;
        try {
          etat = await lireMissionServeur(m.jetonDemandeur);
        } catch {
          continue; // hors connexion : on réessaiera
        }
        if (etat.majLe === m.etat.majLe && m.vuJusquA >= etat.majLe) continue;
        const nouveautes = nouveautesTiers(etat, m.vuJusquA);
        // Une seule fiche peut être suivie par plusieurs collègues : seul celui qui est concerné est prévenu
        if (nouveautes.length && concerne(a, groupeDe(ref.current, a))) {
          const dernier = nouveautes[nouveautes.length - 1];
          const texte = texteEvenement(dernier, etat.pour, etat.de);
          await notifierMaintenant(a.titre, texte);
          setAnnonce(`${a.titre} : ${texte}`);
        }
        await rangerMission(a.id, etat, { vuJusquA: etat.majLe });
      }
    },
    [rangerMission],
  );

  const agirMission = useCallback(
    async (id: string, action: ActionMission) => {
      const m = ref.current.alertes.find((x) => x.id === id)?.mission;
      if (!m) return;
      const etat = await agirMissionServeur(m.jetonDemandeur, action);
      await rangerMission(id, etat, { vuJusquA: etat.majLe > m.vuJusquA && !nouveautesTiers(m.etat, m.vuJusquA).length ? etat.majLe : m.vuJusquA });
    },
    [rangerMission],
  );

  const retirerMission = useCallback(
    async (id: string) => {
      const a = ref.current.alertes.find((x) => x.id === id);
      if (!a?.mission) return;
      try {
        await retirerMissionServeur(a.mission.jetonDemandeur);
      } catch (e) {
        if ((e as { statut?: number }).statut !== 404) throw e;
      }
      await annuler(a.mission.rappelId);
      await enregistrerAlerte({ ...a, mission: null });
    },
    [enregistrerAlerte],
  );

  /** Le tiers a terminé : on récupère le PV et on clôt la fiche (contrôle : passage + suivant planifié). */
  const validerMission = useCallback(
    async (id: string) => {
      const a = ref.current.alertes.find((x) => x.id === id);
      if (!a?.mission) return null;
      const m = a.mission;
      const pv = m.etat.pv ? await telechargerPv(m.jetonDemandeur) : undefined;
      const fait = new Date([...m.etat.journal].reverse().find((e) => e.type === 'terminee')?.le ?? Date.now());
      await annuler(m.rappelId);
      await enregistrerAlerte({ ...a, mission: { ...m, validee: true, rappelId: null } });
      if (a.periodiciteMois) return effectuerControle(id, fait, pv);
      const maj = ref.current.alertes.find((x) => x.id === id)!;
      await enregistrerAlerte({ ...maj, terminee: true, documents: pv ? [...(maj.documents ?? []), pv] : maj.documents });
      return null;
    },
    [enregistrerAlerte, effectuerControle],
  );

  // Actions confiées : avancées du tiers relues au démarrage, au retour dans l'app et toutes les minutes
  const aDesMissions = donnees.alertes.some((a) => a.mission && !a.mission.validee && a.mission.etat.statut !== 'retiree');
  useEffect(() => {
    if (!pret || !aDesMissions) return;
    const lancer = () => void actualiserMissions().catch(() => undefined);
    lancer();
    const minuterie = setInterval(lancer, INTERVALLE_SYNCHRO);
    const abonnement = AppState.addEventListener('change', (etat) => etat === 'active' && lancer());
    return () => {
      clearInterval(minuterie);
      abonnement.remove();
    };
  }, [pret, aDesMissions, actualiserMissions]);

  const basculerAlerte = useCallback(
    async (id: string) => {
      const a = ref.current.alertes.find((x) => x.id === id);
      if (!a) return;
      // Contrôle périodique coché : le suivant est planifié automatiquement
      if (!a.terminee && a.periodiciteMois) await effectuerControle(id, new Date());
      else {
        const maj = { ...a, terminee: !a.terminee };
        await enregistrerAlerte(maj);
        if (a.recevoirOffres) await synchroniserLeadControle(maj, a, ref.current.profil);
      }
    },
    [enregistrerAlerte, effectuerControle],
  );

  const enregistrerProfil = useCallback(
    async (profil: Profil) => {
      const d = ref.current;
      let societes = assurerSociete(d.societes, profil);
      // Une seule société, encore au nom du profil : elle suit le nom de l'entreprise
      if (societes.length === 1 && profil.entreprise.trim() && societes[0].nom === (d.profil.entreprise.trim() || t('Mon entreprise'))) {
        societes = [{ ...societes[0], nom: profil.entreprise.trim() }];
      }
      let suivant: Donnees = {
        ...d,
        profil,
        societes,
        societeActive: d.societeActive ?? (d.societes.length ? null : (societes[0]?.id ?? null)),
        espaceActif: espaceAutorise(d.espaceActif, profil),
      };
      // Nouvelle langue : les rappels déjà planifiés sont réécrits dans cette langue
      if (profil.langue !== d.profil.langue) {
        definirLangue(profil.langue);
        const tous = [...d.rendezVous, ...d.alertes, ...d.contrats];
        for (const x of tous) await annuler(x.notificationId);
        suivant = {
          ...suivant,
          rendezVous: await planifierTout('rdv', d.rendezVous, d),
          alertes: await planifierTout('alerte', d.alertes, d),
          contrats: await planifierTout('contrat', d.contrats, d),
        };
      }
      await sauver(suivant);
    },
    [sauver],
  );

  const enregistrerNomenclature = useCallback(
    async (domainesPerso: Domaine[], categoriesPerso: Categorie[]) => {
      await sauver({ ...ref.current, domainesPerso, categoriesPerso });
    },
    [sauver],
  );

  const basculerMasque = useCallback(
    async (code: string) => {
      const actuels = ref.current.masques ?? MASQUES_PAR_DEFAUT;
      await sauver({ ...ref.current, masques: actuels.includes(code) ? actuels.filter((x) => x !== code) : [...actuels, code] });
    },
    [sauver],
  );

  const basculerSansObjet = useCallback(
    async (id: string) => {
      const actuels = ref.current.dossierSansObjet ?? [];
      await sauver({ ...ref.current, dossierSansObjet: actuels.includes(id) ? actuels.filter((x) => x !== id) : [...actuels, id] });
    },
    [sauver],
  );

  const changerEspace = useCallback(
    async (espaceActif: Espace) => {
      await sauver({ ...ref.current, espaceActif: espaceAutorise(espaceActif, ref.current.profil) });
    },
    [sauver],
  );

  const installerGroupe = useCallback(
    async (cle: CleGroupe, groupe: EquipeLocale, partagerExistants: boolean) => {
      const majLe = new Date().toISOString();
      const partager = <T extends Fiche>(liste: T[]) =>
        partagerExistants
          ? liste.map((x) => (cleGroupe(x) === cle ? { ...x, partage: true, aEnvoyer: true, majLe, auteur: groupe.pseudo } : x))
          : liste;
      const d = ref.current;
      await sauver({ ...ecrireGroupe(d, cle, groupe), rendezVous: partager(d.rendezVous), alertes: partager(d.alertes), contrats: partager(d.contrats) });
      await synchroniserEquipe();
    },
    [sauver, synchroniserEquipe],
  );
  /** Équipe de la société active (le choix d'une société est demandé en vue « Tout le groupe »). */
  const cleEquipeActive = () => (ref.current.societeActive ? cleSociete(ref.current.societeActive) : null);
  const installerEquipe = useCallback(
    async (e: EquipeLocale, p: boolean) => {
      const cle = cleEquipeActive();
      if (cle) await installerGroupe(cle, e, p);
    },
    [installerGroupe],
  );
  const installerFamille = useCallback((f: EquipeLocale, p: boolean) => installerGroupe(FAMILLE, f, p), [installerGroupe]);

  /** Services de l'entreprise et/ou services suivis sur cet appareil (rappels reçus). */
  const changerServices = useCallback(
    async (changement: { services?: string[]; mesServices?: string[] }) => {
      const cle = cleEquipeActive();
      const e = cle ? lireGroupe(ref.current, cle) : null;
      if (!cle || !e) return;
      const pub = await modifierServicesServeur(e.jeton, changement);
      const actuelle = lireGroupe(ref.current, cle) ?? e;
      const equipe: EquipeLocale = {
        ...actuelle,
        services: pub.services,
        affectations: pub.affectations,
        membres: pub.membres,
        mesServices: pub.affectations[e.pseudo] ?? [],
      };
      const d = ecrireGroupe(ref.current, cle, equipe);
      await sauver({
        ...d,
        rendezVous: await replanifier('rdv', d.rendezVous, d),
        alertes: await replanifier('alerte', d.alertes, d),
        contrats: await replanifier('contrat', d.contrats, d),
      });
    },
    [sauver],
  );

  const changerRecevoirRetards = useCallback(
    async (oui: boolean) => {
      const cle = cleEquipeActive();
      const e = cle ? lireGroupe(ref.current, cle) : null;
      if (!cle || !e) return;
      const d = ecrireGroupe(ref.current, cle, { ...e, recevoirRetards: oui });
      await sauver({ ...d, alertes: await replanifier('alerte', d.alertes, d) });
    },
    [sauver],
  );

  /** Quitter l'équipe ou la famille : les fiches des autres disparaissent de cet appareil, les siennes restent (non partagées). */
  const quitterGroupe = useCallback(
    async (cle: CleGroupe) => {
      const groupe = lireGroupe(ref.current, cle);
      if (!groupe) return;
      try {
        await quitterEquipeServeur(groupe.jeton);
      } catch (e) {
        if ((e as { statut?: number }).statut !== 401) throw e; // déjà retiré côté serveur : on continue
      }
      const garder = async <T extends Fiche>(liste: T[]) => {
        const resultat: T[] = [];
        for (const x of liste) {
          if (cleGroupe(x) !== cle) resultat.push(x);
          else if (x.partage && x.auteur && x.auteur !== groupe.pseudo) await annuler(x.notificationId);
          else resultat.push({ ...x, partage: false, aEnvoyer: false });
        }
        return resultat;
      };
      const d = ecrireGroupe(ref.current, cle, null);
      await sauver({
        ...d,
        rendezVous: await garder(d.rendezVous),
        alertes: await garder(d.alertes),
        contrats: await garder(d.contrats),
      });
    },
    [sauver],
  );
  const quitterEquipe = useCallback(async () => {
    const cle = cleEquipeActive();
    if (cle) await quitterGroupe(cle);
  }, [quitterGroupe]);
  const quitterFamille = useCallback(() => quitterGroupe(FAMILLE), [quitterGroupe]);

  /* ---------- Sociétés ---------- */

  /** Ajoute une société et la rend active ; renvoie son identifiant. */
  const ajouterSociete = useCallback(
    async (nom: string, logo?: DocumentJoint | null) => {
      const d = ref.current;
      const s = { ...nouvelleSociete(nom, d.societes.length), logo: logo ?? null };
      await sauver({ ...d, societes: [...d.societes, s], societeActive: s.id, espaceActif: espaceAutorise('pro', d.profil) });
      return s.id;
    },
    [sauver],
  );

  const modifierSociete = useCallback(
    async (id: string, changement: Partial<Pick<Societe, 'nom' | 'logo' | 'couleur'>>) => {
      const d = ref.current;
      const avant = d.societes.find((s) => s.id === id);
      if (avant?.logo && 'logo' in changement && changement.logo?.id !== avant.logo.id) supprimerFichier(avant.logo);
      await sauver({ ...d, societes: d.societes.map((s) => (s.id === id ? { ...s, ...changement } : s)) });
    },
    [sauver],
  );

  /** Retire une société sans fiche ni équipe (renvoie false sinon). La dernière société ne peut pas être retirée. */
  const supprimerSociete = useCallback(
    async (id: string) => {
      const d = ref.current;
      const s = d.societes.find((x) => x.id === id);
      const fiches = [...d.rendezVous, ...d.alertes, ...d.contrats].some((x) => espaceDe(x) === 'pro' && x.societeId === id);
      if (!s || s.equipe || fiches || d.societes.length < 2) return false;
      if (s.logo) supprimerFichier(s.logo);
      const societes = d.societes.filter((x) => x.id !== id);
      await sauver({ ...d, societes, societeActive: d.societeActive === id ? societes[0].id : d.societeActive });
      return true;
    },
    [sauver],
  );

  /** Société sur laquelle on travaille (null : « Tout le groupe »). Passe dans l'espace Pro. */
  const changerSociete = useCallback(
    async (id: string | null) => {
      const d = ref.current;
      if (id && !d.societes.some((s) => s.id === id)) return;
      await sauver({ ...d, societeActive: id, espaceActif: espaceAutorise('pro', d.profil) });
    },
    [sauver],
  );

  const toutEffacer = useCallback(
    async (forcer = false) => {
      const d = ref.current;
      const problemes: string[] = [];
      const essayer = async (libelle: string, action: () => Promise<unknown>) => {
        try {
          await action();
        } catch (e) {
          // 401 / 404 : déjà retiré côté serveur
          const statut = (e as { statut?: number }).statut;
          if (statut !== 401 && statut !== 404) problemes.push(libelle);
        }
      };
      await essayer(t('offres des partenaires'), () => retirerLeads(d.profil.appareilId));
      await essayer(t('participations aux événements'), () => oublierParticipations(d.profil.appareilId));
      for (const s of d.societes) if (s.equipe) await essayer(t('équipe Pro {nom}', { nom: s.nom }), () => quitterEquipeServeur(s.equipe!.jeton));
      if (d.famille) await essayer(t('famille'), () => quitterEquipeServeur(d.famille!.jeton));
      for (const a of d.alertes) if (a.mission) await essayer(t('actions confiées'), () => retirerMissionServeur(a.mission!.jetonDemandeur, true));
      const sauvegardeActive = etatSauvegarde.current;
      if (sauvegardeActive) await essayer(t('sauvegarde en ligne'), () => effacerEnLigne(deriverCle(sauvegardeActive.cle)));
      if (problemes.length && !forcer) return problemes;

      for (const f of [...d.rendezVous, ...d.alertes, ...d.contrats]) {
        await annuler(f.notificationId);
        f.documents?.forEach(supprimerFichier);
      }
      for (const s of d.societes) if (s.logo) supprimerFichier(s.logo);
      await planifierResumes({ rendezVous: [], alertes: [], contrats: [] }, { actif: false, heure: 0 }).catch(() => undefined);
      if (minuterieSauvegarde.current) clearTimeout(minuterieSauvegarde.current);
      await majSauvegarde(null);
      await AsyncStorage.removeItem(CLE);
      ref.current = normaliser({});
      definirPersonnalisees([], []);
      definirMasques(null);
      setDonnees(ref.current);
      return problemes;
    },
    [majSauvegarde],
  );

  /** Fiches de l'espace actif ; en Pro, de la société active (toutes en vue « Tout le groupe »). */
  const visible = useCallback(
    (x: Fiche) =>
      espaceDe(x) === donnees.espaceActif && (donnees.espaceActif !== 'pro' || !donnees.societeActive || x.societeId === donnees.societeActive),
    [donnees.espaceActif, donnees.societeActive],
  );

  const valeur = useMemo<Store>(
    () => ({
      ...donnees,
      rendezVous: donnees.rendezVous.filter(visible),
      alertes: donnees.alertes.filter(visible),
      contrats: donnees.contrats.filter(visible),
      societe: donnees.societes.find((s) => s.id === donnees.societeActive) ?? null,
      equipe: donnees.societes.find((s) => s.id === donnees.societeActive)?.equipe ?? null,
      equipeDe: (societeId?: string) => donnees.societes.find((s) => s.id === societeId)?.equipe ?? null,
      societeDe: (societeId?: string) => donnees.societes.find((s) => s.id === societeId) ?? null,
      ajouterSociete,
      modifierSociete,
      supprimerSociete,
      changerSociete,
      tout: { rendezVous: donnees.rendezVous, alertes: donnees.alertes, contrats: donnees.contrats },
      pret,
      espaces: espacesDuCompte(donnees.profil.typeCompte),
      brouillon,
      setBrouillon,
      annonce,
      setAnnonce,
      nouveaute,
      setNouveaute,
      enregistrerProfil,
      enregistrerNomenclature,
      basculerMasque,
      dossierSansObjet: donnees.dossierSansObjet ?? [],
      basculerSansObjet,
      changerEspace,
      enregistrerRendezVous,
      supprimerRendezVous,
      enregistrerAlerte,
      supprimerAlerte,
      basculerAlerte,
      effectuerControle,
      confierAlerte,
      actualiserMissions,
      agirMission,
      retirerMission,
      validerMission,
      enregistrerContrat,
      supprimerContrat,
      installerEquipe,
      quitterEquipe,
      installerFamille,
      quitterFamille,
      toutEffacer,
      synchroniserEquipe,
      changerServices,
      changerRecevoirRetards,
      sauvegarde,
      sauvegardeEnCours,
      activerSauvegarde,
      sauvegarderMaintenant,
      restaurerSauvegarde,
      restaurerDepuisFichier,
      exporterSauvegarde,
      desactiverSauvegarde,
    }),
    [
      donnees,
      visible,
      ajouterSociete,
      modifierSociete,
      supprimerSociete,
      changerSociete,
      pret,
      brouillon,
      annonce,
      nouveaute,
      enregistrerProfil,
      enregistrerNomenclature,
      basculerMasque,
      basculerSansObjet,
      changerEspace,
      enregistrerRendezVous,
      supprimerRendezVous,
      enregistrerAlerte,
      supprimerAlerte,
      basculerAlerte,
      effectuerControle,
      confierAlerte,
      actualiserMissions,
      agirMission,
      retirerMission,
      validerMission,
      enregistrerContrat,
      supprimerContrat,
      installerEquipe,
      quitterEquipe,
      installerFamille,
      quitterFamille,
      toutEffacer,
      synchroniserEquipe,
      changerServices,
      changerRecevoirRetards,
      sauvegarde,
      sauvegardeEnCours,
      activerSauvegarde,
      sauvegarderMaintenant,
      restaurerSauvegarde,
      restaurerDepuisFichier,
      exporterSauvegarde,
      desactiverSauvegarde,
    ],
  );

  return <Ctx.Provider value={valeur}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore doit être utilisé dans <StoreProvider>');
  return s;
}
