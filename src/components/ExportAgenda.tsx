import Ionicons from '@expo/vector-icons/Ionicons';
import { Linking, Pressable, Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { styles } from '@/components/ui';
import { partagerFichierTexte } from '@/lib/fichier';
import { t } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import { calendrierIcs, lienGoogle, lienOutlook, type EvenementIcs } from '@/lib/ics';

const nomFichier = (titre: string) =>
  `${titre.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'evenement'}.ics`;

export const exporterIcs = (evenements: EvenementIcs[], nom: string) =>
  partagerFichierTexte(calendrierIcs(evenements), nom, { mime: 'text/calendar', uti: 'com.apple.ical.ics', titre: t('Ajouter au calendrier') });

function Pastille({ libelle, icone, onPress }: { libelle: string; icone: keyof typeof Ionicons.glyphMap; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={libelle} onPress={onPress} style={[styles.pastille, styles.ligne, { gap: 6 }]}>
      <Ionicons name={icone} size={16} color={couleurs.texte} />
      <Text style={styles.pastilleTexte}>{libelle}</Text>
    </Pressable>
  );
}

/** « Ajouter à… » Google Agenda, Outlook, ou fichier .ics (Calendrier Apple, Outlook de bureau, Thunderbird…). */
export function ExportAgenda({ evenement }: { evenement: EvenementIcs | null }) {
  const { espaces } = useStore();
  if (!evenement) return null;
  const ouvrir = (url: string) => void Linking.openURL(url);
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{t('Ajouter à un autre agenda')}</Text>
      <View style={styles.choix}>
        <Pastille libelle={t('Google Agenda')} icone="logo-google" onPress={() => ouvrir(lienGoogle(evenement))} />
        <Pastille libelle="Outlook" icone="mail-outline" onPress={() => ouvrir(lienOutlook(evenement))} />
        {espaces.includes('pro') && <Pastille libelle={t('Outlook pro (365)')} icone="business-outline" onPress={() => ouvrir(lienOutlook(evenement, true))} />}
        <Pastille libelle={t('Fichier .ics')} icone="download-outline" onPress={() => void exporterIcs([evenement], nomFichier(evenement.titre))} />
      </View>
    </View>
  );
}
