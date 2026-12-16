import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { decider, type DonneesNotification } from '@/lib/actionsNotification';
import { estControle } from '@/lib/controles';
import { t } from '@/lib/i18n';
import { definirBoutons, reporter } from '@/lib/notifications';
import { useStore } from '@/lib/store';

/**
 * Réponse à une notification : la toucher ouvre la fiche ; « C'est fait » / « Contrôle effectué » la clôt,
 * « Dans 1 semaine » la rappelle plus tard, « Préparer la lettre » ouvre la lettre de résiliation.
 */
export function EcouteNotifications() {
  const store = useStore();
  const ref = useRef(store);
  const traitees = useRef(new Set<string>());
  useEffect(() => {
    ref.current = store;
  });
  const langue = store.profil.langue;

  useEffect(() => {
    void definirBoutons();
  }, [langue]);

  useEffect(() => {
    if (Platform.OS === 'web' || !store.pret) return;
    const traiter = async (r: Notifications.NotificationResponse) => {
      const cle = `${r.notification.request.identifier}|${r.actionIdentifier}|${r.notification.date}`;
      if (traitees.current.has(cle)) return;
      traitees.current.add(cle);
      const { tout, enregistrerAlerte, effectuerControle, setAnnonce } = ref.current;
      const data = (r.notification.request.content.data ?? {}) as DonneesNotification;
      const alerte = data.type === 'alerte' ? tout.alertes.find((a) => a.id === data.id) : undefined;
      const contrat = data.type === 'contrat' ? tout.contrats.find((c) => c.id === data.id) : undefined;
      const fiche = alerte ? { terminee: alerte.terminee, controle: estControle(alerte.categorie) } : contrat ? {} : undefined;
      const d = decider(r.actionIdentifier, data, fiche);
      void Notifications.dismissNotificationAsync(r.notification.request.identifier).catch(() => undefined);
      if (d.action === 'ouvrir') router.push(d.route as never);
      else if (d.action === 'reporter') {
        await reporter(r.notification.request.content, d.jours);
        setAnnonce(t('Je vous le rappelle dans 1 semaine.'));
      } else if (d.action === 'controle') {
        await effectuerControle(d.id, new Date());
        setAnnonce(t('Contrôle noté comme effectué : le suivant est planifié.'));
      } else if (d.action === 'terminer' && alerte) {
        await enregistrerAlerte({ ...alerte, terminee: true });
        setAnnonce(t('C’est noté : « {titre} » est fait.', { titre: alerte.titre }));
      }
      Notifications.clearLastNotificationResponse();
    };
    // Appli lancée depuis une notification
    const derniere = Notifications.getLastNotificationResponse();
    if (derniere) void traiter(derniere);
    const abonnement = Notifications.addNotificationResponseReceivedListener((r) => void traiter(r));
    return () => abonnement.remove();
  }, [store.pret]);

  return null;
}
