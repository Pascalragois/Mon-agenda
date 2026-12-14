import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import {
  annuler,
  planifierAlerte,
  planifierContrat,
  planifierRendezVous,
} from './notifications';
import { definirPersonnalisees, type Categorie, type Domaine, type Espace } from './nomenclature';
import type { Alerte, Brouillon, Contrat, Donnees, Profil, RendezVous } from './types';

const CLE = 'mon-agenda/donnees/v1';
const PROFIL_VIDE: Profil = {
  appareilId: '',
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
};

/** Complète les données d'une ancienne version et génère l'identifiant anonyme de l'appareil. */
function normaliser(brut: Partial<Donnees>): Donnees {
  const profil = { ...PROFIL_VIDE, ...brut.profil };
  if (!profil.appareilId) profil.appareilId = randomUUID();
  const donnees = { ...VIDE, ...brut, profil };
  definirPersonnalisees(donnees.domainesPerso, donnees.categoriesPerso);
  return donnees;
}

/** Éléments de l'espace (les données d'avant les espaces sont rangées en Perso). */
export const espaceDe = (x: { espace?: Espace }): Espace => x.espace ?? 'perso';

type Store = Donnees & {
  /** Toutes les données, sans filtre d'espace (formulaires, profil). Les champs rendezVous/alertes/contrats sont filtrés sur l'espace actif. */
  tout: Pick<Donnees, 'rendezVous' | 'alertes' | 'contrats'>;
  pret: boolean;
  brouillon: Brouillon | null;
  setBrouillon: (b: Brouillon | null) => void;
  enregistrerProfil: (p: Profil) => Promise<void>;
  enregistrerNomenclature: (domaines: Domaine[], categories: Categorie[]) => Promise<void>;
  changerEspace: (e: Espace) => Promise<void>;
  enregistrerRendezVous: (rdv: RendezVous) => Promise<void>;
  supprimerRendezVous: (id: string) => Promise<void>;
  enregistrerAlerte: (a: Alerte) => Promise<void>;
  supprimerAlerte: (id: string) => Promise<void>;
  basculerAlerte: (id: string) => Promise<void>;
  enregistrerContrat: (c: Contrat) => Promise<void>;
  supprimerContrat: (id: string) => Promise<void>;
};

const Ctx = createContext<Store | null>(null);

function remplacer<T extends { id: string }>(liste: T[], el: T) {
  const i = liste.findIndex((x) => x.id === el.id);
  if (i === -1) return [...liste, el];
  const copie = [...liste];
  copie[i] = el;
  return copie;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [donnees, setDonnees] = useState<Donnees>(VIDE);
  const [pret, setPret] = useState(false);
  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);
  // Copie synchrone des données, pour enchaîner les mises à jour sans attendre un rendu
  const ref = useRef(VIDE);

  useEffect(() => {
    AsyncStorage.getItem(CLE)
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

  const sauver = useCallback(async (suivant: Donnees) => {
    ref.current = suivant;
    definirPersonnalisees(suivant.domainesPerso, suivant.categoriesPerso);
    setDonnees(suivant);
    await AsyncStorage.setItem(CLE, JSON.stringify(suivant));
  }, []);

  const enregistrerRendezVous = useCallback(
    async (rdv: RendezVous) => {
      const ancien = ref.current.rendezVous.find((r) => r.id === rdv.id);
      await annuler(ancien?.notificationId);
      const notificationId = await planifierRendezVous(rdv);
      await sauver({
        ...ref.current,
        rendezVous: remplacer(ref.current.rendezVous, { ...rdv, notificationId }),
      });
    },
    [sauver],
  );

  const supprimerRendezVous = useCallback(
    async (id: string) => {
      await annuler(ref.current.rendezVous.find((r) => r.id === id)?.notificationId);
      await sauver({ ...ref.current, rendezVous: ref.current.rendezVous.filter((r) => r.id !== id) });
    },
    [sauver],
  );

  const enregistrerAlerte = useCallback(
    async (a: Alerte) => {
      const ancien = ref.current.alertes.find((x) => x.id === a.id);
      await annuler(ancien?.notificationId);
      const notificationId = await planifierAlerte(a);
      await sauver({ ...ref.current, alertes: remplacer(ref.current.alertes, { ...a, notificationId }) });
    },
    [sauver],
  );

  const supprimerAlerte = useCallback(
    async (id: string) => {
      await annuler(ref.current.alertes.find((a) => a.id === id)?.notificationId);
      await sauver({ ...ref.current, alertes: ref.current.alertes.filter((a) => a.id !== id) });
    },
    [sauver],
  );

  const basculerAlerte = useCallback(
    async (id: string) => {
      const a = ref.current.alertes.find((x) => x.id === id);
      if (a) await enregistrerAlerte({ ...a, terminee: !a.terminee });
    },
    [enregistrerAlerte],
  );

  const enregistrerContrat = useCallback(
    async (c: Contrat) => {
      const ancien = ref.current.contrats.find((x) => x.id === c.id);
      await annuler(ancien?.notificationId);
      const notificationId = await planifierContrat(c);
      await sauver({ ...ref.current, contrats: remplacer(ref.current.contrats, { ...c, notificationId }) });
    },
    [sauver],
  );

  const supprimerContrat = useCallback(
    async (id: string) => {
      await annuler(ref.current.contrats.find((c) => c.id === id)?.notificationId);
      await sauver({ ...ref.current, contrats: ref.current.contrats.filter((c) => c.id !== id) });
    },
    [sauver],
  );

  const enregistrerProfil = useCallback(
    async (profil: Profil) => {
      await sauver({ ...ref.current, profil });
    },
    [sauver],
  );

  const enregistrerNomenclature = useCallback(
    async (domainesPerso: Domaine[], categoriesPerso: Categorie[]) => {
      await sauver({ ...ref.current, domainesPerso, categoriesPerso });
    },
    [sauver],
  );

  const changerEspace = useCallback(
    async (espaceActif: Espace) => {
      await sauver({ ...ref.current, espaceActif });
    },
    [sauver],
  );

  const valeur = useMemo<Store>(
    () => ({
      ...donnees,
      rendezVous: donnees.rendezVous.filter((x) => espaceDe(x) === donnees.espaceActif),
      alertes: donnees.alertes.filter((x) => espaceDe(x) === donnees.espaceActif),
      contrats: donnees.contrats.filter((x) => espaceDe(x) === donnees.espaceActif),
      tout: { rendezVous: donnees.rendezVous, alertes: donnees.alertes, contrats: donnees.contrats },
      pret,
      brouillon,
      setBrouillon,
      enregistrerProfil,
      enregistrerNomenclature,
      changerEspace,
      enregistrerRendezVous,
      supprimerRendezVous,
      enregistrerAlerte,
      supprimerAlerte,
      basculerAlerte,
      enregistrerContrat,
      supprimerContrat,
    }),
    [
      donnees,
      pret,
      brouillon,
      setBrouillon,
      enregistrerProfil,
      enregistrerNomenclature,
      changerEspace,
      enregistrerRendezVous,
      supprimerRendezVous,
      enregistrerAlerte,
      supprimerAlerte,
      basculerAlerte,
      enregistrerContrat,
      supprimerContrat,
    ],
  );

  return <Ctx.Provider value={valeur}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore doit être utilisé dans <StoreProvider>');
  return s;
}
