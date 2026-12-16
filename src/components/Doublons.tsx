import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { Carte, styles } from '@/components/ui';
import { formatDate } from '@/lib/dates';
import { t } from '@/lib/i18n';

/** « Déjà dans vos rappels » : la fiche qu'on s'apprête à créer existe déjà. */
export function AvertissementDoublons({ doublons }: { doublons: { titre: string; date: string | null }[] }) {
  if (!doublons.length) return null;
  return (
    <Carte accent={couleurs.attention}>
      <View style={styles.ligne}>
        <Ionicons name="copy-outline" size={20} color={couleurs.attention} />
        <Text style={[styles.carteTitre, { flex: 1 }]}>{t('Déjà dans vos rappels')}</Text>
      </View>
      <Text style={styles.carteSousTitre}>
        {doublons.length > 1 ? t('{nombre} fiches semblables existent déjà :', { nombre: String(doublons.length) }) : t('Une fiche semblable existe déjà :')}
      </Text>
      {doublons.map((d, i) => (
        <Text key={i} style={[styles.carteSousTitre, { color: couleurs.texte }]}>
          • {d.titre}
          {d.date ? ` · ${formatDate(d.date)}` : ''}
        </Text>
      ))}
      <Text style={styles.carteSousTitre}>{t('Mettez-la à jour plutôt que de créer un doublon : les documents sont réunis sur une seule fiche.')}</Text>
    </Carte>
  );
}
