/**
 * Téléphone et tablette : la lecture sur l'appareil demandera la reconnaissance de texte du système
 * (Apple Vision, Google ML Kit), disponible seulement dans la version installable, pas dans Expo Go.
 */
export const lectureSurAppareilDisponible = () => false;

export async function lireImageSurAppareil(_base64: string, _mediaType: string): Promise<string | null> {
  return null;
}

export async function lirePdfSurAppareil(_base64: string): Promise<string | null> {
  return null;
}
