import * as Calendar from 'expo-calendar';
import { Platform } from 'react-native';

/** Ajoute un événement dans le calendrier du téléphone. Renvoie false si impossible. */
export async function ajouterAuCalendrier(e: {
  titre: string;
  debut: Date;
  fin?: Date;
  journeeEntiere?: boolean;
  lieu?: string;
  notes?: string;
  rappelJoursAvant?: number;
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
    title: e.titre,
    startDate: e.debut,
    endDate: fin,
    allDay: e.journeeEntiere ?? false,
    location: e.lieu,
    notes: e.notes,
    alarms: e.rappelJoursAvant ? [{ relativeOffset: -e.rappelJoursAvant * 24 * 60 }] : undefined,
  });
  return true;
}
