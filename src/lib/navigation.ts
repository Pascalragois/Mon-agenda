import { router } from 'expo-router';

/** Revenir à l'écran précédent ; ouvert directement (lien partagé, notification) : retour à l'accueil. */
export function retour() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
