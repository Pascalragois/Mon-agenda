import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { styles } from '@/components/ui';
import { t } from '@/lib/i18n';
import { domainesAvecOffres, type Espace } from '@/lib/nomenclature';

/** Domaines de la nomenclature pour lesquels l'utilisateur accepte des offres (Assurances, Télécom…). */
export function ChoixDomainesOffres({
  espaces,
  valeur,
  onChange,
}: {
  espaces: Espace[];
  valeur: string[];
  onChange: (domaines: string[]) => void;
}) {
  return (
    <View style={styles.choix} accessibilityRole="list">
      {domainesAvecOffres(espaces).map((d) => {
        const actif = valeur.includes(d.code);
        return (
          <Pressable
            key={d.code}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: actif }}
            accessibilityLabel={t('Offres {domaine}', { domaine: t(d.libelle) })}
            onPress={() => onChange(actif ? valeur.filter((x) => x !== d.code) : [...valeur, d.code])}
            style={[
              styles.pastille,
              { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: actif ? d.couleur : couleurs.bordure },
              actif && { backgroundColor: d.couleur },
            ]}
          >
            <Ionicons name={(actif ? 'checkmark' : d.icone) as keyof typeof Ionicons.glyphMap} size={16} color={actif ? '#fff' : d.couleur} />
            <Text style={[styles.pastilleTexte, actif && { color: '#fff', fontWeight: '600' }]}>{t(d.libelle)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
