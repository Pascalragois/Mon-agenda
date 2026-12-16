import { Redirect } from 'expo-router';

/** iPhone / iPad : l'extension de partage ouvre monagenda://expo-sharing ; on passe à l'écran de lecture. */
export default function OuvertureDepuisPartage() {
  return <Redirect href="/partage" />;
}
