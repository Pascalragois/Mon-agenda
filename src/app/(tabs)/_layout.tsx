import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';

import { BoutonSociete } from '@/components/LogoSociete';
import { MenuEspace } from '@/components/MenuEspace';
import { SelecteurEspace } from '@/components/SelecteurEspace';
import { couleurs } from '@/components/theme';
import { t } from '@/lib/i18n';
import { ESPACES } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';

type Icone = keyof typeof Ionicons.glyphMap;

function icone(nom: Icone) {
  return function IconeOnglet({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={nom} color={color as string} size={size} />;
  };
}

export default function TabsLayout() {
  const { espaceActif, pret, profil } = useStore();
  if (!pret) return null;
  // Compte pas encore créé : choix particulier / entreprise / les deux
  if (!profil.typeCompte) return <Redirect href="/bienvenue" />;
  const teinte = ESPACES[espaceActif].couleur;
  return (
    <>
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: teinte,
        headerTitleStyle: { color: couleurs.texte },
        headerStyle: { backgroundColor: espaceActif === 'pro' ? '#ECFDF5' : '#FFFFFF' },
        headerRight: () => <SelecteurEspace />,
        // Espace Pro : la société sur laquelle on travaille, toujours visible (logo + nom)
        ...(espaceActif === 'pro' ? { headerTitle: () => <BoutonSociete />, headerTitleAlign: 'left' as const } : {}),
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('Accueil'), ...(espaceActif === 'pro' ? {} : { headerTitle: '' }), tabBarIcon: icone('home-outline') }} />
      <Tabs.Screen name="agenda" options={{ title: t('Agenda'), tabBarIcon: icone('calendar-outline') }} />
      <Tabs.Screen name="alertes" options={{ title: t('Alertes'), tabBarIcon: icone('notifications-outline') }} />
      <Tabs.Screen name="contrats" options={{ title: t('Contrats'), tabBarIcon: icone('document-text-outline') }} />
      <Tabs.Screen name="profil" options={{ title: t('Profil'), tabBarIcon: icone('person-circle-outline') }} />
    </Tabs>
    <MenuEspace />
    </>
  );
}
