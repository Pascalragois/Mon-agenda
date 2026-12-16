import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { LogoSociete } from '@/components/LogoSociete';
import { couleurs } from '@/components/theme';
import { Bouton, styles, Titre } from '@/components/ui';
import { t } from '@/lib/i18n';
import { retour } from '@/lib/navigation';
import { espaceDe, useStore } from '@/lib/store';
import type { Societe } from '@/lib/types';

/** Choisir la société sur laquelle on travaille (ou tout le groupe) et gérer les sociétés. */
export default function Societes() {
  const { societes, societeActive, espaceActif, tout, changerSociete } = useStore();
  const nb = (id: string) => [...tout.rendezVous, ...tout.alertes, ...tout.contrats].filter((x) => espaceDe(x) === 'pro' && x.societeId === id).length;
  const choisir = async (id: string | null) => {
    await changerSociete(id);
    retour();
  };
  const ligne = (s: Societe | null) => {
    const actif = espaceActif === 'pro' && (s ? s.id === societeActive : societeActive === null);
    return (
      <Pressable
        key={s?.id ?? 'groupe'}
        accessibilityRole="button"
        accessibilityState={{ selected: actif }}
        accessibilityLabel={s ? s.nom : t('Tout le groupe')}
        onPress={() => choisir(s?.id ?? null)}
        style={({ pressed }) => [styles.carte, styles.ligne, { gap: 12, borderWidth: 2, borderColor: actif ? couleurs.primaire : 'transparent', opacity: pressed ? 0.7 : 1 }]}
      >
        <LogoSociete societe={s} taille={44} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.carteTitre, { fontSize: 17 }]}>{s ? s.nom : t('Tout le groupe')}</Text>
          <Text style={styles.carteSousTitre}>
            {s
              ? [t('{n} fiche(s)', { n: nb(s.id) }), s.equipe ? t('Équipe : {n} membre(s)', { n: s.equipe.membres.length }) : t('Pas encore d’équipe')].join(' · ')
              : t('Toutes les sociétés ensemble, avec le logo sur chaque fiche')}
          </Text>
        </View>
        {s && (
          <Pressable hitSlop={10} accessibilityLabel={t('Modifier {nom}', { nom: s.nom })} onPress={() => router.push(`/societe/${s.id}`)}>
            <Ionicons name="create-outline" size={22} color={couleurs.texteDoux} />
          </Pressable>
        )}
        {actif && <Ionicons name="checkmark-circle" size={24} color={couleurs.primaire} />}
      </Pressable>
    );
  };
  return (
    <ScrollView style={styles.ecran} contentContainerStyle={styles.liste}>
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {t('Choisissez la société sur laquelle vous travaillez. Son logo reste affiché en haut de l’écran.')}
      </Text>
      <Titre>{t('Mes sociétés')}</Titre>
      {societes.map(ligne)}
      {societes.length > 1 && (
        <>
          <Titre>{t('Vue d’ensemble')}</Titre>
          {ligne(null)}
        </>
      )}
      <Bouton label={t('Ajouter une société')} variante="secondaire" onPress={() => router.push('/societe/nouvelle')} />
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {t('Chaque société a sa propre équipe : les collègues d’une société ne voient pas les fiches des autres.')}
      </Text>
    </ScrollView>
  );
}
