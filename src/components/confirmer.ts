import { Alert, Platform } from 'react-native';

import { t } from '@/lib/i18n';

/** Demande de confirmation compatible iOS / Android / web. */
export function confirmer(titre: string, message: string, action?: string): Promise<boolean> {
  const libelle = action ?? t('Supprimer');
  if (Platform.OS === 'web') {
    return Promise.resolve(globalThis.confirm?.(`${titre}\n\n${message}`) ?? true);
  }
  return new Promise((resolve) =>
    Alert.alert(titre, message, [
      { text: t('Annuler'), style: 'cancel', onPress: () => resolve(false) },
      { text: libelle, style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}
