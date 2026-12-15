import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { couleurs } from '@/components/theme';
import { Choix, Interrupteur, styles } from '@/components/ui';
import type { Espace } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';

/** Option « Partager avec l'équipe » (fiches Pro) ou « avec la famille » (fiches Perso). */
export function PartageEquipe({
  espace,
  valeur,
  onChange,
  auteur,
  service,
  onService,
  responsable,
  onResponsable,
}: {
  espace: Espace;
  valeur: boolean;
  onChange: (v: boolean) => void;
  auteur?: string;
  service: string;
  onService: (s: string) => void;
  responsable: string;
  onResponsable: (r: string) => void;
}) {
  const { equipe, famille } = useStore();
  if (espace !== 'pro') {
    if (!famille) {
      return (
        <Pressable onPress={() => router.push('/famille')} style={[styles.ligne, { paddingHorizontal: 4 }]}>
          <Ionicons name="home-outline" size={18} color={couleurs.primaire} />
          <Text style={{ color: couleurs.primaire, flex: 1 }}>Partager avec votre famille : créer ou rejoindre l&apos;espace Famille</Text>
        </Pressable>
      );
    }
    return (
      <>
        <Interrupteur label={`Partager avec la famille « ${famille.nom} »`} valeur={valeur} onChange={onChange} />
        {!!auteur && auteur !== famille.pseudo && <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>Partagée par {auteur}</Text>}
        {valeur && (
          <>
            <Choix<string>
              label="Pour qui ? (reçoit le rappel)"
              valeur={responsable}
              onChange={onResponsable}
              options={[{ valeur: '', libelle: 'Toute la famille' }, ...famille.membres.map((m) => ({ valeur: m, libelle: m === famille.pseudo ? `${m} (moi)` : m }))]}
            />
            <Text style={[styles.carteSousTitre, { paddingHorizontal: 4, fontSize: 13 }]}>
              {famille.membres.length > 1 ? `${famille.membres.join(', ')} voient` : 'Les membres de la famille verront'} cette fiche et
              peuvent la modifier. Les photos et PDF joints restent sur votre téléphone.
            </Text>
          </>
        )}
      </>
    );
  }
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
        <>
          <Choix<string>
            label="Service"
            valeur={service}
            onChange={onService}
            options={[...equipe.services.map((x) => ({ valeur: x, libelle: x })), { valeur: '', libelle: 'Aucun' }]}
          />
          <Choix<string>
            label="Suivi par (reçoit le rappel)"
            valeur={responsable}
            onChange={onResponsable}
            options={[...equipe.membres.map((m) => ({ valeur: m, libelle: m === equipe.pseudo ? `${m} (moi)` : m })), { valeur: '', libelle: 'Personne' }]}
          />
        </>
      )}
      {valeur && (
        <Text style={[styles.carteSousTitre, { paddingHorizontal: 4, fontSize: 13 }]}>
          {equipe.membres.length > 1 ? `${equipe.membres.join(', ')} voient` : 'Vos collègues verront'} cette fiche et peuvent la modifier.
          Le rappel est envoyé à la personne qui la suit et aux collègues qui suivent ce service. Les photos et PDF joints restent sur votre téléphone.
        </Text>
      )}
    </>
  );
}
