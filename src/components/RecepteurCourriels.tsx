import { useEffect } from 'react';
import { AppState } from 'react-native';

import { releverCourriels } from '@/lib/courriels';
import { useStore } from '@/lib/store';

/** E-mails transférés à l'adresse Reminder : relevés au démarrage et à chaque retour dans l'app. */
export function RecepteurCourriels() {
  const { pret, profil } = useStore();
  const jeton = profil.adresseCourriel?.jeton;
  useEffect(() => {
    if (!pret || !jeton) return;
    const relever = () => void releverCourriels(jeton);
    relever();
    const abonnement = AppState.addEventListener('change', (etat) => etat === 'active' && relever());
    return () => abonnement.remove();
  }, [pret, jeton]);
  return null;
}
