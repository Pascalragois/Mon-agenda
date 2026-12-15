import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { dateLimiteResiliation, dateRappelContrat } from './contrats';
import { formatDate, formatHeure } from './dates';
import { JOURS_SUIVI_RESILIATION } from './resiliation';
import { JOURS_RESUMES, notificationResume, resumeJour, type ReglageResume } from './resume';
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

/** Rappel à la date choisie (par défaut 7 jours avant la date limite de résiliation, à 9 h). */
export function planifierContrat(c: Contrat) {
  // Lettre envoyée : on rappelle seulement de vérifier la confirmation de l'opérateur
  if (c.resiliationEnvoyeeLe) {
    const suivi = new Date(new Date(c.resiliationEnvoyeeLe).getTime() + JOURS_SUIVI_RESILIATION * 86_400_000);
    suivi.setHours(9, 0, 0, 0);
    return planifier(`📄 Résiliation « ${c.nom} »`, `Avez-vous reçu la confirmation de ${c.partenaire || 'votre fournisseur'} ?`, suivi);
  }
  const limite = dateLimiteResiliation(c);
  const quand = dateRappelContrat(c);
  if (!limite || !quand) return Promise.resolve(null);
  return planifier(
    `${c.espace === 'pro' ? '💼 ' : ''}📄 Contrat « ${c.nom} »`,
    `Date limite de résiliation le ${formatDate(limite.toISOString())}`,
    quand,
  );
}

const CLE_RESUMES = 'mon-agenda/resumes-matin/v1';

/**
 * Résumé du matin : une notification par jour pour les prochains jours, avec le contenu de chaque journée.
 * Replanifiés à chaque changement (le contenu dépend des fiches). Les jours sans rien ne sont pas notifiés.
 */
export async function planifierResumes(
  fiches: { rendezVous: RendezVous[]; alertes: Alerte[]; contrats: Contrat[] },
  reglage: ReglageResume,
) {
  if (!SUPPORTE) return;
  const anciens: string[] = JSON.parse((await AsyncStorage.getItem(CLE_RESUMES)) ?? '[]');
  for (const id of anciens) await annuler(id);
  const ids: string[] = [];
  if (reglage.actif) {
    const maintenant = new Date();
    for (let i = 0; i < JOURS_RESUMES; i++) {
      const quand = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + i, 0, reglage.heure);
      if (quand.getTime() <= maintenant.getTime()) continue;
      const contenu = notificationResume(resumeJour(fiches.rendezVous, fiches.alertes, fiches.contrats, quand));
      if (!contenu) continue;
      const id = await planifier(contenu.titre, contenu.corps, quand);
      if (id) ids.push(id);
    }
  }
  await AsyncStorage.setItem(CLE_RESUMES, JSON.stringify(ids));
}
