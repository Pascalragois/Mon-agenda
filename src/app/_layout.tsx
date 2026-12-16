import '@/lib/compat';

import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useSyncExternalStore } from 'react';

import { EcouteNotifications } from '@/components/EcouteNotifications';
import { RecepteurCourriels } from '@/components/RecepteurCourriels';
import { RecepteurPartage } from '@/components/RecepteurPartage';
import { couleurs } from '@/components/theme';
import { initialiserNotifications } from '@/lib/notifications';
import { definirLangue, langue, t } from '@/lib/i18n';
import { StoreProvider, useStore } from '@/lib/store';

export default function RootLayout() {
  useEffect(() => {
    initialiserNotifications().catch((e) => console.warn(e));
  }, []);

  return (
    <StoreProvider>
      <Navigation />
    </StoreProvider>
  );
}

const sansAbonnement = () => () => undefined;

/** Changer de langue redessine toute la navigation (titres compris). */
function Navigation() {
  const { profil } = useStore();
  // Web : la page préparée par le serveur est en français ; la langue choisie s'applique après le chargement
  const monte = useSyncExternalStore(sansAbonnement, () => true, () => false);
  definirLangue(monte ? profil.langue : 'fr');
  const l = langue();
  return (
    <>
      <StatusBar style="dark" />
      <RecepteurPartage />
      <EcouteNotifications />
      <RecepteurCourriels />
      <Stack
        key={l}
        screenOptions={{
          headerTintColor: couleurs.primaire,
          headerTitleStyle: { color: couleurs.texte },
          contentStyle: { backgroundColor: couleurs.fond },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="rendez-vous/[id]" options={{ title: t('Rendez-vous'), presentation: 'modal' }} />
        <Stack.Screen name="alerte/[id]" options={{ title: t('Alerte'), presentation: 'modal' }} />
        <Stack.Screen name="contrat/[id]" options={{ title: t('Contrat'), presentation: 'modal' }} />
        <Stack.Screen name="categories" options={{ title: t('Mes catégories') }} />
        <Stack.Screen name="nouveau" options={{ title: t('Ajouter'), presentation: 'modal' }} />
        <Stack.Screen name="capture" options={{ title: t('Ajouter un document'), presentation: 'modal' }} />
        <Stack.Screen name="resultat" options={{ title: t('Document lu'), presentation: 'modal' }} />
        <Stack.Screen name="offres" options={{ title: t('Offres pour vous') }} />
        <Stack.Screen name="equipe" options={{ title: t('Mon équipe Pro') }} />
        <Stack.Screen name="famille" options={{ title: t('Famille') }} />
        <Stack.Screen name="donnees" options={{ title: t('Vos données') }} />
        <Stack.Screen name="echeancier" options={{ title: t('Échéances par service') }} />
        <Stack.Screen name="exporter" options={{ title: t('Exporter (Excel, PDF)') }} />
        <Stack.Screen name="version-pro" options={{ title: t('Version Pro') }} />
        <Stack.Screen name="resiliation/[id]" options={{ title: t('Lettre de résiliation') }} />
        <Stack.Screen name="sauvegarde" options={{ title: t('Sauvegarde') }} />
        <Stack.Screen name="abonnements" options={{ title: t('Mes abonnements') }} />
        <Stack.Screen name="dossier" options={{ title: t('Mon dossier') }} />
        <Stack.Screen name="point" options={{ title: t('Point du mois') }} />
        <Stack.Screen name="expo-sharing" options={{ headerShown: false }} />
        <Stack.Screen name="partage" options={{ title: t('Ajouter à Reminder'), presentation: 'modal' }} />
        <Stack.Screen name="societes" options={{ title: t('Mes sociétés'), presentation: 'modal' }} />
        <Stack.Screen name="societe/[id]" options={{ title: t('Société'), presentation: 'modal' }} />
        <Stack.Screen name="confier/[id]" options={{ title: t('Confier à quelqu’un'), presentation: 'modal' }} />
        <Stack.Screen name="mission" options={{ title: t('Action confiée'), headerBackVisible: false }} />
        <Stack.Screen name="bienvenue" options={{ headerShown: false, gestureEnabled: false }} />
      </Stack>
    </>
  );
}
