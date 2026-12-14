import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { couleurs } from '@/components/theme';
import { Interrupteur, styles } from '@/components/ui';
import type { Espace } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';

/** Option « Partager avec l'équipe » des fiches Pro. */
export function PartageEquipe({
  espace,
  valeur,
  onChange,
  auteur,
}: {
  espace: Espace;
  valeur: boolean;
  onChange: (v: boolean) => void;
  auteur?: string;
}) {
  const { equipe } = useStore();
  if (espace !== 'pro') return null;
  if (!equipe) {
    return (
      <Pressable onPress={() => router.push('/equipe')} style={[styles.ligne, { paddingHorizontal: 4 }]}>
        <Ionicons name="people-outline" size={18} color={couleurs.primaire} />
        <Text style={{ color: couleurs.primaire, flex: 1 }}>Partager avec vos collègues : créer ou rejoindre une équipe</Text>
      </Pressable>
    );
  }
  return (
    <>
      <Interrupteur label={`Partager avec l'équipe « ${equipe.nom} »`} valeur={valeur} onChange={onChange} />
      {!!auteur && auteur !== equipe.pseudo && (
        <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>Partagée par {auteur}</Text>
      )}
      {valeur && (
        <Text style={[styles.carteSousTitre, { paddingHorizontal: 4, fontSize: 13 }]}>
          {equipe.membres.length > 1 ? `${equipe.membres.join(', ')} voient` : 'Vos collègues verront'} cette fiche, peuvent la modifier et
          reçoivent le rappel. Les photos et PDF joints restent sur votre téléphone.
        </Text>
      )}
    </>
  );
}
