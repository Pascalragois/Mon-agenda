import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { dateLimiteResiliation, dateRappelContrat } from './contrats';
import { estControle } from './controles';
import { formatDate, formatHeure } from './dates';
import { t } from './i18n';
import { JOURS_SUIVI_RESILIATION } from './resiliation';
import { notificationPoint, pointDuMois, prochainPoint } from './pointDuMois';
import { JOURS_RESUMES, notificationResume, resumeJour, type ReglageResume } from './resume';
import { ACTIONS, CATEGORIES, type DonneesNotification } from './actionsNotification';
import type { Alerte, Contrat, Espace, RendezVous } from './types';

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
      name: t('Rappels'),
      importance: AndroidImportance.HIGH,
    });
  }
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    await Notifications.requestPermissionsAsync();
  }
}

/** Boutons des notifications, dans la langue choisie (appelé au démarrage et à chaque changement de langue). */
export async function definirBoutons() {
  if (!SUPPORTE) return;
  const fait = { identifier: ACTIONS.fait, buttonTitle: t('C’est fait'), options: { opensAppToForeground: true } };
  const semaine = { identifier: ACTIONS.semaine, buttonTitle: t('Dans 1 semaine'), options: { opensAppToForeground: true } };
  try {
    await Notifications.setNotificationCategoryAsync(CATEGORIES.alerte, [fait, semaine]);
    await Notifications.setNotificationCategoryAsync(CATEGORIES.controle, [{ ...fait, buttonTitle: t('Contrôle effectué') }, semaine]);
    await Notifications.setNotificationCategoryAsync(CATEGORIES.contrat, [
      { identifier: ACTIONS.lettre, buttonTitle: t('Préparer la lettre'), options: { opensAppToForeground: true } },
      { ...semaine, buttonTitle: t('Plus tard') },
    ]);
  } catch (e) {
    console.warn('Boutons de notification non définis', e);
  }
}

type Lien = DonneesNotification & { boutons?: (typeof CATEGORIES)[keyof typeof CATEGORIES] };

async function planifier(titre: string, corps: string, quand: Date, lien: Lien = {}, identifier?: string): Promise<string | null> {
  if (!SUPPORTE || quand.getTime() <= Date.now()) return null;
  const { boutons, ...data } = lien;
  try {
    return await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title: titre, body: corps, sound: true, data, categoryIdentifier: boutons },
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

/** Annule une notification, ou plusieurs (identifiants séparés par des virgules : rappel + relances). */
export async function annuler(id?: string | null) {
  if (!SUPPORTE || !id) return;
  for (const x of id.split(',')) {
    try {
      await Notifications.cancelScheduledNotificationAsync(x);
    } catch {
      // déjà déclenchée ou inexistante
    }
  }
}

/** Notification « Dans 1 semaine » : identifiant fixe par fiche, annulé dès que la fiche change. */
export const idReport = (ficheId: string) => `report-${ficheId}`;

export async function reporter(contenu: Notifications.NotificationContent, jours: number) {
  const data = (contenu.data ?? {}) as DonneesNotification;
  const quand = new Date(Date.now() + jours * 86_400_000);
  quand.setHours(9, 0, 0, 0);
  return planifier(contenu.title ?? '', contenu.body ?? '', quand, { ...data, boutons: (contenu.categoryIdentifier || undefined) as Lien['boutons'] }, data.id ? idReport(data.id) : undefined);
}

/** Plusieurs notifications pour une même fiche : identifiants regroupés (null si aucune). */
async function plusieurs(envois: Promise<string | null>[]) {
  const ids = (await Promise.all(envois)).filter((x): x is string => !!x);
  return ids.length ? ids.join(',') : null;
}

/** Jours après l'échéance d'un contrôle obligatoire : relance du responsable, puis escalade. */
export const RELANCES_CONTROLE = [1, 7] as const;
export const JOURS_ESCALADE = 7;

const apres = (iso: string, jours: number) => {
  const d = new Date(new Date(iso).getTime() + jours * 86_400_000);
  d.setHours(9, 0, 0, 0);
  return d;
};

export function planifierRendezVous(rdv: RendezVous) {
  if (rdv.rappelMinutes == null) return Promise.resolve(null);
  const quand = new Date(new Date(rdv.date).getTime() - rdv.rappelMinutes * 60 * 1000);
  const heure = formatHeure(rdv.date);
  const corps = rdv.lieu ? t('Rendez-vous à {heure} — {lieu}', { heure, lieu: rdv.lieu }) : t('Rendez-vous à {heure}', { heure });
  return planifier(`${rdv.espace === 'pro' ? '💼 ' : ''}📅 ${rdv.titre}`, corps, quand, { type: 'rdv', id: rdv.id });
}

/**
 * normal : le rappel, puis pour un contrôle obligatoire des relances s'il n'est pas fait (lendemain, une semaine après).
 * escalade : seulement l'alerte « en retard depuis 7 jours » (direction, responsable conformité).
 */
export function planifierAlerte(a: Alerte, mode: 'normal' | 'escalade' = 'normal') {
  if (a.terminee) return Promise.resolve(null);
  const qui = [a.service, a.responsable && t('suivi par {nom}', { nom: a.responsable })].filter(Boolean).join(', ');
  if (mode === 'escalade') {
    if (!estControle(a.categorie)) return Promise.resolve(null);
    const date = formatDate(a.date);
    return planifier(
      t('⚠️ Contrôle en retard : {titre}', { titre: a.titre }),
      qui
        ? t('Pas fait depuis {n} jours ({qui}). Échéance : {date}.', { n: JOURS_ESCALADE, qui, date })
        : t('Pas fait depuis {n} jours. Échéance : {date}.', { n: JOURS_ESCALADE, date }),
      apres(a.date, JOURS_ESCALADE),
      { type: 'alerte', id: a.id },
    );
  }
  const avant = a.rappelMinutes ?? 0;
  const quand = new Date(new Date(a.date).getTime() - avant * 60 * 1000);
  const corps = avant > 0 ? t('Échéance : {date} à {heure}', { date: formatDate(a.date), heure: formatHeure(a.date) }) : a.notes.split('\n')[0] || t('Alerte');
  const ctl = estControle(a.categorie);
  const lien: Lien = { type: 'alerte', id: a.id, boutons: ctl ? CATEGORIES.controle : CATEGORIES.alerte };
  const rappel = planifier(`${a.espace === 'pro' ? '💼 ' : ''}🔔 ${a.titre}`, corps, quand, lien);
  if (!ctl) return rappel;
  return plusieurs([
    rappel,
    ...RELANCES_CONTROLE.map((j) =>
      planifier(
        j === 1
          ? t('⚠️ Contrôle en retard : {titre}', { titre: a.titre })
          : t('⚠️ Toujours en retard ({n} jours) : {titre}', { n: j, titre: a.titre }),
        t("L'échéance était le {date}. Une fois fait, touchez « Contrôle effectué ».", { date: formatDate(a.date) }),
        apres(a.date, j),
        lien,
      ),
    ),
  ]);
}

/** Rappel à la date choisie (par défaut 7 jours avant la date limite de résiliation, à 9 h). */
export function planifierContrat(c: Contrat) {
  // Lettre envoyée : on rappelle seulement de vérifier la confirmation de l'opérateur
  if (c.resiliationEnvoyeeLe) {
    const suivi = new Date(new Date(c.resiliationEnvoyeeLe).getTime() + JOURS_SUIVI_RESILIATION * 86_400_000);
    suivi.setHours(9, 0, 0, 0);
    return planifier(
      t('📄 Résiliation « {nom} »', { nom: c.nom }),
      c.partenaire
        ? t('Avez-vous reçu la confirmation de {fournisseur} ?', { fournisseur: c.partenaire })
        : t('Avez-vous reçu la confirmation de votre fournisseur ?'),
      suivi,
      { type: 'contrat', id: c.id },
    );
  }
  const limite = dateLimiteResiliation(c);
  const quand = dateRappelContrat(c);
  if (!limite || !quand) return Promise.resolve(null);
  return planifier(
    `${c.espace === 'pro' ? '💼 ' : ''}${t('📄 Contrat « {nom} »', { nom: c.nom })}`,
    t('Date limite de résiliation le {date}', { date: formatDate(limite.toISOString()) }),
    quand,
    { type: 'contrat', id: c.id, boutons: CATEGORIES.contrat },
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
      const id = await planifier(contenu.titre, contenu.corps, quand, { type: 'resume' });
      if (id) ids.push(id);
    }
  }
  await AsyncStorage.setItem(CLE_RESUMES, JSON.stringify(ids));
}

const ID_POINT = 'point-du-mois';

/** Point du mois : le 1er à 10 h, les échéances des 3 mois suivants, le dossier et les économies. Replanifié à chaque changement. */
export async function planifierPointDuMois(
  fiches: { rendezVous: RendezVous[]; alertes: Alerte[]; contrats: Contrat[] },
  espace: Espace,
  sansObjet: string[],
  actif: boolean,
) {
  if (!SUPPORTE) return;
  await annuler(ID_POINT);
  if (!actif) return;
  const quand = prochainPoint();
  const contenu = notificationPoint(pointDuMois(fiches, espace, sansObjet, quand));
  await planifier(contenu.titre, contenu.corps, quand, { type: 'point' }, ID_POINT);
}

/** Nouvelle avancée d'une action confiée (étape cochée, PV joint…) : notification immédiate. */
export async function notifierMaintenant(titre: string, corps: string) {
  if (!SUPPORTE) return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title: titre, body: corps, sound: true },
      trigger: Platform.OS === 'android' ? { channelId: CANAL } : null,
    });
  } catch (e) {
    console.warn('Notification non envoyée', e);
  }
}

/** Action confiée : rappel « relancer ? » la veille de la date limite à 9 h (ou le jour même si trop tard). */
export function planifierRappelMission(a: Alerte, pour: string, dateLimite: string) {
  const limite = new Date(dateLimite);
  const veille = new Date(limite.getFullYear(), limite.getMonth(), limite.getDate() - 1, 9);
  const quand = veille.getTime() > Date.now() ? veille : limite;
  return planifier(
    t('Action confiée à {pour}', { pour }),
    t('« {titre} » n’est pas encore terminée (avant le {date}). Ouvrez la fiche pour relancer.', { titre: a.titre, date: formatDate(dateLimite) }),
    quand,
    { type: 'mission', id: a.id },
  );
}
