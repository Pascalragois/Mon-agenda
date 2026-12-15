import '@/lib/compat';

import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { couleurs } from '@/components/theme';
import { initialiserNotifications } from '@/lib/notifications';
import { StoreProvider } from '@/lib/store';

export default function RootLayout() {
  useEffect(() => {
    initialiserNotifications().catch((e) => console.warn(e));
  }, []);

  return (
    <StoreProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: couleurs.primaire,
          headerTitleStyle: { color: couleurs.texte },
          contentStyle: { backgroundColor: couleurs.fond },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="rendez-vous/[id]" options={{ title: 'Rendez-vous', presentation: 'modal' }} />
        <Stack.Screen name="alerte/[id]" options={{ title: 'Alerte', presentation: 'modal' }} />
        <Stack.Screen name="contrat/[id]" options={{ title: 'Contrat', presentation: 'modal' }} />
        <Stack.Screen name="categories" options={{ title: 'Mes catégories' }} />
        <Stack.Screen name="nouveau" options={{ title: 'Ajouter', presentation: 'modal' }} />
        <Stack.Screen name="capture" options={{ title: 'Ajouter un document', presentation: 'modal' }} />
        <Stack.Screen name="resultat" options={{ title: 'Document lu', presentation: 'modal' }} />
        <Stack.Screen name="offres" options={{ title: 'Offres pour vous' }} />
        <Stack.Screen name="equipe" options={{ title: 'Mon équipe Pro' }} />
        <Stack.Screen name="famille" options={{ title: 'Famille' }} />
        <Stack.Screen name="donnees" options={{ title: 'Vos données' }} />
        <Stack.Screen name="echeancier" options={{ title: 'Échéances par service' }} />
        <Stack.Screen name="resiliation/[id]" options={{ title: 'Lettre de résiliation' }} />
        <Stack.Screen name="sauvegarde" options={{ title: 'Sauvegarde' }} />
        <Stack.Screen name="abonnements" options={{ title: 'Mes abonnements' }} />
        <Stack.Screen name="partage" options={{ title: 'Ajouter à Mon Agenda', presentation: 'modal' }} />
        <Stack.Screen name="bienvenue" options={{ headerShown: false, gestureEnabled: false }} />
      </Stack>
    </StoreProvider>
  );
}
