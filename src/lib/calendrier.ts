import * as Calendar from 'expo-calendar';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { t } from './i18n';
import type { DocumentJoint } from './types';

/**
 * Lien qui rouvre la fiche dans Reminder (avec ses documents) depuis l'événement du calendrier,
 * et notes complétées par la liste des documents joints.
 */
export function lienEtNotes(chemin: string, notes: string, documents: DocumentJoint[] = []) {
  const url = Linking.createURL(chemin);
  const docs = documents.length ? `\n\n${documents.length > 1 ? t('📎 Documents : {noms}', { noms: documents.map((d) => d.nom).join(', ') }) : t('📎 Document : {noms}', { noms: documents[0].nom })}` : '';
  return { url, notes: `${notes}${docs}\n\n${t('Ouvrir dans Reminder : {url}', { url })}`.trim() };
}

/** Ajoute un événement dans le calendrier du téléphone. Renvoie false si impossible. */
export async function ajouterAuCalendrier(e: {
  titre: string;
  debut: Date;
  fin?: Date;
  journeeEntiere?: boolean;
  lieu?: string;
  notes?: string;
  url?: string;
  rappelJoursAvant?: number;
  rappelMinutesAvant?: number;
  espace?: 'perso' | 'pro';
}): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const { status } = await Calendar.requestCalendarPermissions();
  if (status !== 'granted') return false;

  let calendrier: Calendar.ExpoCalendar | undefined;
  if (Platform.OS === 'ios') {
    calendrier = Calendar.getDefaultCalendarSync();
  } else {
    const liste = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
    const modifiables = liste.filter((c) => c.allowsModifications);
    calendrier = modifiables.find((c) => c.isPrimary) ?? modifiables[0];
  }
  if (!calendrier) return false;

  const fin = e.fin ?? new Date(e.debut.getTime() + (e.journeeEntiere ? 24 * 3600e3 : 3600e3));
  await calendrier.createEvent({
    title: e.espace === 'pro' ? `[Pro] ${e.titre}` : e.titre,
    startDate: e.debut,
    endDate: fin,
    allDay: e.journeeEntiere ?? false,
    location: e.lieu,
    notes: e.notes,
    url: e.url,
    alarms:
      e.rappelMinutesAvant != null
        ? [{ relativeOffset: -e.rappelMinutesAvant }]
        : e.rappelJoursAvant
          ? [{ relativeOffset: -e.rappelJoursAvant * 24 * 60 }]
          : undefined,
  });
  return true;
}
