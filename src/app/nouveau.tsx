import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { Carte, Formulaire, styles } from '@/components/ui';

const CHOIX: { icone: keyof typeof Ionicons.glyphMap; titre: string; detail: string; route: Href }[] = [
  { icone: 'scan-outline', titre: 'Scanner un document', detail: 'Photo, PDF ou texte copié : tout est pré-rempli', route: '/capture' },
  { icone: 'notifications-outline', titre: 'Alerte, devoir ou tâche', detail: 'Une échéance et un rappel', route: '/alerte/nouveau' },
  { icone: 'calendar-outline', titre: 'Rendez-vous', detail: 'Date, heure, lieu, contact', route: '/rendez-vous/nouveau' },
  { icone: 'document-text-outline', titre: 'Contrat', detail: 'Échéance et date limite de résiliation', route: '/contrat/nouveau' },
];

export default function Nouveau() {
  return (
    <Formulaire>
      {CHOIX.map((c) => (
        <Carte key={c.titre} onPress={() => router.replace(c.route)}>
          <View style={styles.ligne}>
            <Ionicons name={c.icone} size={28} color={couleurs.primaire} />
            <View style={{ flex: 1 }}>
              <Text style={styles.carteTitre}>{c.titre}</Text>
              <Text style={styles.carteSousTitre}>{c.detail}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={couleurs.texteDoux} />
          </View>
        </Carte>
      ))}
    </Formulaire>
  );
}
