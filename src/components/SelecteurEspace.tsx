import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';

import { t } from '@/lib/i18n';
import { ESPACES, type Espace } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';

/** Bascule Perso / Pro, affichée dans l'en-tête de chaque onglet. */
export function SelecteurEspace() {
  const { espaceActif, changerEspace, espaces } = useStore();
  // Compte particulier ou entreprise : un seul espace, pas de bascule
  if (espaces.length < 2) return null;
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', backgroundColor: '#E2E8F0', borderRadius: 18, padding: 3, marginRight: 12 }}
    >
      {(Object.keys(ESPACES) as Espace[]).map((e) => {
        const actif = e === espaceActif;
        const { libelle, couleur, icone } = ESPACES[e];
        return (
          <Pressable
            key={e}
            accessibilityRole="tab"
            accessibilityState={{ selected: actif }}
            accessibilityLabel={t('Espace {nom}', { nom: t(libelle) })}
            onPress={() => changerEspace(e)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 15,
              backgroundColor: actif ? couleur : 'transparent',
            }}
          >
            <Ionicons name={icone as keyof typeof Ionicons.glyphMap} size={14} color={actif ? '#fff' : '#475569'} />
            <Text style={{ fontSize: 14, fontWeight: '700', color: actif ? '#fff' : '#475569' }}>{t(libelle)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Rappel discret de l'espace dans lequel on enregistre (formulaires, scan). */
export function BandeauEspace({ espace }: { espace: Espace }) {
  const { espaces } = useStore();
  const { libelle, couleur, icone } = ESPACES[espace];
  if (espaces.length < 2) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: couleur + '1A' }}>
      <Ionicons name={icone as keyof typeof Ionicons.glyphMap} size={14} color={couleur} />
      <Text style={{ color: couleur, fontWeight: '700', fontSize: 13 }}>{t('Espace {nom}', { nom: t(libelle) })}</Text>
    </View>
  );
}
