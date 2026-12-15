import { Alert, Platform } from 'react-native';

/** Demande de confirmation compatible iOS / Android / web. */
export function confirmer(titre: string, message: string, action = 'Supprimer'): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(globalThis.confirm?.(`${titre}\n\n${message}`) ?? true);
  }
  return new Promise((resolve) =>
    Alert.alert(titre, message, [
      { text: 'Annuler', style: 'cancel', onPress: () => resolve(false) },
      { text: action, style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}
