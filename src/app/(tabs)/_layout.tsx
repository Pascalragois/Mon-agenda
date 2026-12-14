import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';

import { couleurs } from '@/components/theme';

type Icone = keyof typeof Ionicons.glyphMap;

function icone(nom: Icone) {
  return function IconeOnglet({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={nom} color={color as string} size={size} />;
  };
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: couleurs.primaire,
        headerTitleStyle: { color: couleurs.texte },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Accueil', tabBarIcon: icone('home-outline') }} />
      <Tabs.Screen name="rendez-vous" options={{ title: 'Rendez-vous', tabBarIcon: icone('calendar-outline') }} />
      <Tabs.Screen name="alertes" options={{ title: 'Alertes', tabBarIcon: icone('notifications-outline') }} />
      <Tabs.Screen name="contrats" options={{ title: 'Contrats', tabBarIcon: icone('document-text-outline') }} />
      <Tabs.Screen name="profil" options={{ title: 'Profil', tabBarIcon: icone('person-circle-outline') }} />
    </Tabs>
  );
}
