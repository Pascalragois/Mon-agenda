import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { dateLimiteResiliation } from './contrats';
import { formatDate, formatHeure } from './dates';
import type { Alerte, Contrat, RendezVous } from './types';

const SUPPORTE = Platform.OS !== 'web';
const CANAL = 'rappels';

export async function initialiserNotifications() {
  if (!SUPPORTE) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CANAL, {
      name: 'Rappels',
      importance: AndroidImportance.HIGH,
    });
  }
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    await Notifications.requestPermissionsAsync();
  }
}

async function planifier(titre: string, corps: string, quand: Date): Promise<string | null> {
  if (!SUPPORTE || quand.getTime() <= Date.now()) return null;
  try {
    return await Notifications.scheduleNotificationAsync({
      content: { title: titre, body: corps, sound: true },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: quand,
        channelId: Platform.OS === 'android' ? CANAL : undefined,
      },
    });
  } catch (e) {
    console.warn('Notification non planifiée', e);
    return null;
  }
}

export async function annuler(id?: string | null) {
  if (!SUPPORTE || !id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // déjà déclenchée ou inexistante
  }
}

export function planifierRendezVous(rdv: RendezVous) {
  if (rdv.rappelMinutes == null) return Promise.resolve(null);
  const quand = new Date(new Date(rdv.date).getTime() - rdv.rappelMinutes * 60 * 1000);
  const lieu = rdv.lieu ? ` — ${rdv.lieu}` : '';
  return planifier(`${rdv.espace === 'pro' ? '💼 ' : ''}📅 ${rdv.titre}`, `Rendez-vous à ${formatHeure(rdv.date)}${lieu}`, quand);
}

export function planifierAlerte(a: Alerte) {
  if (a.terminee) return Promise.resolve(null);
  const avant = a.rappelMinutes ?? 0;
  const quand = new Date(new Date(a.date).getTime() - avant * 60 * 1000);
  const corps = avant > 0 ? `Échéance : ${formatDate(a.date)} à ${formatHeure(a.date)}` : a.notes.split('\n')[0] || 'Alerte';
  return planifier(`${a.espace === 'pro' ? '💼 ' : ''}🔔 ${a.titre}`, corps, quand);
}

/** Rappel 7 jours avant la date limite de résiliation, à 9h. */
export function planifierContrat(c: Contrat) {
  const limite = dateLimiteResiliation(c);
  if (!limite) return Promise.resolve(null);
  const quand = new Date(limite.getTime() - 7 * 24 * 60 * 60 * 1000);
  quand.setHours(9, 0, 0, 0);
  return planifier(
    `${c.espace === 'pro' ? '💼 ' : ''}📄 Contrat « ${c.nom} »`,
    `Date limite de résiliation le ${formatDate(limite.toISOString())}`,
    quand,
  );
}
