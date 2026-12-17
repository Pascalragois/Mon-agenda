import { useSyncExternalStore } from 'react';

/** Avancement de la lecture d'un PDF scanné sur l'appareil (page en cours / nombre de pages). */
export type Progression = { page: number; total: number } | null;

let valeur: Progression = null;
const abonnes = new Set<() => void>();

export function signalerProgression(p: Progression) {
  valeur = p;
  abonnes.forEach((f) => f());
}

export function useProgressionLecture(): Progression {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    () => valeur,
    () => null,
  );
}
