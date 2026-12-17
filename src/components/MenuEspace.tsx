import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { t } from '@/lib/i18n';
import { ESPACES } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';
import type { Societe } from '@/lib/types';
import { LogoSociete } from './LogoSociete';
import { couleurs } from './theme';

/**
 * Menu « Où je travaille » : une société, tout le groupe ou l'espace Perso, en un toucher,
 * sans quitter l'écran. Ouvert depuis l'accueil et depuis l'en-tête.
 */
let ouvert = false;
const abonnes = new Set<() => void>();
const signaler = (v: boolean) => {
  ouvert = v;
  abonnes.forEach((f) => f());
};
export const ouvrirMenuEspace = () => signaler(true);
const fermer = () => signaler(false);
const useOuvert = () =>
  useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    () => ouvert,
    () => false,
  );

/** Y a-t-il quelque chose à choisir ? (plusieurs sociétés, ou Pro et Perso, ou Perso à ajouter) */
export function useMenuEspaceUtile() {
  const { espaces, societes, profil } = useStore();
  return espaces.includes('pro') && (societes.length > 1 || espaces.includes('perso') || profil.typeCompte === 'entreprise');
}

export function MenuEspace() {
  const visible = useOuvert();
  const { espaceActif, espaces, societes, societeActive, profil, changerSociete, changerEspace, enregistrerProfil } = useStore();
  if (!visible) return null;
  const choisir = async (action: () => Promise<void>) => {
    fermer();
    await action();
  };

  const ligne = (cle: string, actif: boolean, visuel: React.ReactNode, titre: string, sousTitre: string | null, onPress: () => void) => (
    <Pressable
      key={cle}
      accessibilityRole="button"
      accessibilityState={{ selected: actif }}
      accessibilityLabel={titre}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: actif ? '#F1F5F9' : pressed ? '#F8FAFC' : 'transparent',
      })}
    >
      {visuel}
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: couleurs.texte }}>{titre}</Text>
        {sousTitre && <Text style={{ fontSize: 13, color: couleurs.texteDoux }}>{sousTitre}</Text>}
      </View>
      {actif && <Ionicons name="checkmark-circle" size={22} color={couleurs.primaire} />}
    </Pressable>
  );
  const pastille = (icone: keyof typeof Ionicons.glyphMap, couleur: string) => (
    <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: couleur, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icone} size={20} color="#fff" />
    </View>
  );
  const societe = (s: Societe | null) =>
    ligne(
      s?.id ?? 'groupe',
      espaceActif === 'pro' && (s ? s.id === societeActive : societeActive === null),
      <LogoSociete societe={s} taille={36} />,
      s ? s.nom : t('Tout le groupe'),
      s ? null : t('Toutes les sociétés ensemble'),
      () => choisir(() => changerSociete(s?.id ?? null)),
    );

  return (
    <Modal transparent visible animationType="fade" onRequestClose={fermer}>
      <Pressable accessibilityLabel={t('Fermer')} onPress={fermer} style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.35)', alignItems: 'center', paddingTop: 70, paddingHorizontal: 16 }}>
        {/* Le contenu ne ferme pas le menu quand on le touche */}
        <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 420, maxHeight: '85%', backgroundColor: '#fff', borderRadius: 18, paddingVertical: 10, paddingHorizontal: 6 }}>
          <ScrollView>
            <Text style={{ fontSize: 13, fontWeight: '700', color: couleurs.texteDoux, paddingHorizontal: 12, paddingVertical: 6 }}>{t('Sociétés')}</Text>
            {societes.map(societe)}
            {societes.length > 1 && societe(null)}
            <View style={{ height: 1, backgroundColor: '#E2E8F0', marginVertical: 8, marginHorizontal: 12 }} />
            {espaces.includes('perso')
              ? ligne('perso', espaceActif === 'perso', pastille('home-outline', ESPACES.perso.couleur), t('Perso'), t('Mes papiers personnels'), () => choisir(() => changerEspace('perso')))
              : profil.typeCompte === 'entreprise' &&
                ligne('ajout-perso', false, pastille('add', ESPACES.perso.couleur), t('Ajouter mon espace Perso'), t('Mes papiers personnels, séparés des sociétés'), () =>
                  choisir(async () => {
                    await enregistrerProfil({ ...profil, typeCompte: 'les_deux' });
                    await changerEspace('perso');
                  }),
                )}
            {ligne('gerer', false, pastille('settings-outline', '#64748B'), t('Gérer les sociétés'), t('Ajouter, renommer, logo, équipe'), () => {
              fermer();
              router.push('/societes');
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
