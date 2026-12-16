import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { couleurs } from '@/components/theme';
import { styles } from '@/components/ui';
import { t } from '@/lib/i18n';
import type { TypeExport } from '@/lib/exportFiches';

/** Lien vers l'export Excel / PDF, avec les fiches de l'écran présélectionnées. */
export function LienExport({ types }: { types: TypeExport[] }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Exporter en Excel ou PDF')}
      onPress={() => router.push({ pathname: '/exporter', params: { types: types.join(',') } })}
      style={[styles.ligne, { alignSelf: 'flex-start', paddingHorizontal: 4 }]}
    >
      <Ionicons name="grid-outline" size={16} color={couleurs.primaire} />
      <Text style={{ color: couleurs.primaire, fontWeight: '600' }}>{t('Exporter en Excel ou PDF')}</Text>
    </Pressable>
  );
}
