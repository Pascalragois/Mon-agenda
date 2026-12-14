import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import {
  annuler,
  planifierAlerte,
  planifierContrat,
  planifierRendezVous,
} from './notifications';
import type { Alerte, Contrat, Donnees, RendezVous } from './types';

const CLE = 'mon-agenda/donnees/v1';
const VIDE: Donnees = { rendezVous: [], alertes: [], contrats: [] };

type Store = Donnees & {
  pret: boolean;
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
  // Copie synchrone des données, pour enchaîner les mises à jour sans attendre un rendu
  const ref = useRef(VIDE);

  useEffect(() => {
    AsyncStorage.getItem(CLE)
      .then((brut) => {
        if (brut) {
          ref.current = { ...VIDE, ...JSON.parse(brut) };
          setDonnees(ref.current);
        }
      })
      .catch((e) => console.warn('Lecture impossible', e))
      .finally(() => setPret(true));
  }, []);

  const sauver = useCallback(async (suivant: Donnees) => {
    ref.current = suivant;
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

  const valeur = useMemo<Store>(
    () => ({
      ...donnees,
      pret,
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
