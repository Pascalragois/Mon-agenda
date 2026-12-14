import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';

import { SelecteurEspace } from '@/components/SelecteurEspace';
import { couleurs } from '@/components/theme';
import { ESPACES } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';

type Icone = keyof typeof Ionicons.glyphMap;

function icone(nom: Icone) {
  return function IconeOnglet({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={nom} color={color as string} size={size} />;
  };
}

export default function TabsLayout() {
  const { espaceActif } = useStore();
  const teinte = ESPACES[espaceActif].couleur;
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: teinte,
        headerTitleStyle: { color: couleurs.texte },
        headerStyle: { backgroundColor: espaceActif === 'pro' ? '#ECFDF5' : '#FFFFFF' },
        headerRight: () => <SelecteurEspace />,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Accueil', tabBarIcon: icone('home-outline') }} />
      <Tabs.Screen name="agenda" options={{ title: 'Agenda', tabBarIcon: icone('calendar-outline') }} />
      <Tabs.Screen name="alertes" options={{ title: 'Alertes', tabBarIcon: icone('notifications-outline') }} />
      <Tabs.Screen name="contrats" options={{ title: 'Contrats', tabBarIcon: icone('document-text-outline') }} />
      <Tabs.Screen name="profil" options={{ title: 'Profil', tabBarIcon: icone('person-circle-outline') }} />
    </Tabs>
  );
}
