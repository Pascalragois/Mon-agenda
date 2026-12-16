import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { partagesEnAttente } from '@/lib/partageEntrant';

/**
 * Android : « Partager › Mon Agenda » ouvre l'application sans adresse précise.
 * Au démarrage et au retour dans l'app, s'il y a quelque chose de reçu, on ouvre l'écran de lecture.
 */
export function RecepteurPartage() {
  const chemin = usePathname();
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const verifier = () => {
      if (chemin !== '/partage' && chemin !== '/expo-sharing' && partagesEnAttente()) router.push('/partage');
    };
    verifier();
    const abonnement = AppState.addEventListener('change', (etat) => etat === 'active' && verifier());
    return () => abonnement.remove();
  }, [chemin]);
  return null;
}
