import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/lib/i18n';
import { couleurs, espace } from './theme';

export function Carte({
  children,
  onPress,
  accent,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  accent?: string;
}) {
  const style = [styles.carte, accent ? { borderLeftWidth: 4, borderLeftColor: accent } : null];
  // Carte non cliquable : simple View (un Pressable désactivé rendrait ses boutons « désactivés » pour les lecteurs d'écran)
  if (!onPress) return <View style={style}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.carte,
        accent ? { borderLeftWidth: 4, borderLeftColor: accent } : null,
        pressed && { opacity: 0.7 },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function Titre({ children }: { children: React.ReactNode }) {
  return <Text style={styles.titreSection}>{children}</Text>;
}

export function Vide({ icone, texte }: { icone: keyof typeof Ionicons.glyphMap; texte: string }) {
  return (
    <View style={styles.vide}>
      <Ionicons name={icone} size={48} color={couleurs.texteDoux} />
      <Text style={styles.videTexte}>{texte}</Text>
    </View>
  );
}

export function BoutonAjout({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.fab, pressed && { opacity: 0.8 }]}
    >
      <Ionicons name="add" size={30} color="#fff" />
    </Pressable>
  );
}

export function BoutonScanner({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Scanner un document')}
      onPress={onPress}
      style={({ pressed }) => [styles.fab, styles.fabSecondaire, pressed && { opacity: 0.8 }]}
    >
      <Ionicons name="scan-outline" size={24} color={couleurs.primaire} />
    </Pressable>
  );
}

export function FiltreDomaines({
  domaines,
  valeur,
  onChange,
}: {
  domaines: { code: string; libelle: string; couleur: string }[];
  valeur: string | null;
  onChange: (v: string | null) => void;
}) {
  if (domaines.length < 2) return null;
  const options = [{ code: null as string | null, libelle: t('Tout'), couleur: couleurs.primaire }, ...domaines];
  return (
    <View style={styles.choix}>
      {options.map((d) => {
        const actif = d.code === valeur;
        return (
          <Pressable key={d.code ?? 'tout'} onPress={() => onChange(d.code)} style={[styles.pastille, { backgroundColor: actif ? d.couleur : couleurs.carte }]}>
            <Text style={[styles.pastilleTexte, actif && { color: '#fff' }]}>{d.libelle}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Bouton({
  label,
  onPress,
  variante = 'primaire',
  desactive,
}: {
  label: string;
  onPress: () => void;
  variante?: 'primaire' | 'danger' | 'secondaire';
  desactive?: boolean;
}) {
  const fond =
    variante === 'primaire' ? couleurs.primaire : variante === 'danger' ? '#FEE2E2' : couleurs.bordure;
  const texte = variante === 'primaire' ? '#fff' : variante === 'danger' ? couleurs.danger : couleurs.texte;
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive}
      style={({ pressed }) => [
        styles.bouton,
        { backgroundColor: fond, opacity: desactive ? 0.5 : pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={[styles.boutonTexte, { color: texte }]}>{label}</Text>
    </Pressable>
  );
}

export function Champ({ label, ...props }: { label: string } & TextInputProps) {
  return (
    <View style={styles.champ}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={couleurs.texteDoux}
        accessibilityLabel={label.replace(/\s*\*$/, '')}
        {...props}
        style={[styles.input, props.multiline && { minHeight: 90, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

export function Choix<T extends string | number | null>({
  label,
  options,
  valeur,
  onChange,
}: {
  label: string;
  options: { valeur: T; libelle: string }[];
  valeur: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.champ}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.choix}>
        {options.map((o) => {
          const actif = o.valeur === valeur;
          return (
            <Pressable
              key={String(o.valeur)}
              onPress={() => onChange(o.valeur)}
              style={[styles.pastille, actif && styles.pastilleActive]}
            >
              <Text style={[styles.pastilleTexte, actif && { color: '#fff' }]}>{o.libelle}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Interrupteur({
  label,
  valeur,
  onChange,
}: {
  label: string;
  valeur: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: valeur }}
      onPress={() => onChange(!valeur)}
      style={[styles.champ, styles.ligne]}
    >
      <Text style={[styles.label, { marginBottom: 0, flex: 1 }]}>{label}</Text>
      <Switch value={valeur} onValueChange={onChange} />
    </Pressable>
  );
}

export function Formulaire({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: couleurs.fond }}>
      <ScrollView contentContainerStyle={{ padding: espace.l, gap: espace.s, width: '100%', maxWidth: 760, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Badge({ texte, couleur }: { texte: string; couleur: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: couleur + '22' }]}>
      <Text style={[styles.badgeTexte, { color: couleur }]}>{texte}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: couleurs.fond },
  // Sur tablette et ordinateur, le contenu reste centré avec une largeur confortable
  liste: { padding: espace.l, gap: espace.m, paddingBottom: 100, width: '100%', maxWidth: 760, alignSelf: 'center' },
  carte: {
    backgroundColor: couleurs.carte,
    borderRadius: 12,
    padding: espace.l,
    gap: espace.xs,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  carteTitre: { fontSize: 16, fontWeight: '600', color: couleurs.texte },
  carteSousTitre: { fontSize: 14, color: couleurs.texteDoux },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espace.s },
  titreSection: {
    fontSize: 13,
    fontWeight: '700',
    color: couleurs.texteDoux,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: espace.m,
  },
  vide: { alignItems: 'center', justifyContent: 'center', padding: 48, gap: espace.m },
  videTexte: { color: couleurs.texteDoux, fontSize: 15, textAlign: 'center' },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: couleurs.primaire,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  fabSecondaire: {
    bottom: 94,
    width: 50,
    height: 50,
    right: 24,
    borderRadius: 25,
    backgroundColor: couleurs.carte,
    borderWidth: 1,
    borderColor: couleurs.primaireClair,
  },
  bouton: { borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: espace.s },
  boutonTexte: { fontSize: 16, fontWeight: '600' },
  champ: {
    backgroundColor: couleurs.carte,
    borderRadius: 10,
    padding: espace.m,
  },
  label: { fontSize: 13, fontWeight: '600', color: couleurs.texteDoux, marginBottom: espace.xs },
  input: { fontSize: 16, color: couleurs.texte, paddingVertical: 4 },
  choix: { flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginTop: espace.xs },
  pastille: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: couleurs.fond,
  },
  pastilleActive: { backgroundColor: couleurs.primaire },
  pastilleTexte: { fontSize: 14, color: couleurs.texte },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeTexte: { fontSize: 12, fontWeight: '600' },
});
