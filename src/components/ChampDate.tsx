import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';

import { formatDate, formatHeure } from '@/lib/dates';
import { couleurs } from './theme';
import { styles } from './ui';

type Props = {
  label: string;
  valeur: Date;
  onChange: (d: Date) => void;
  /** Afficher aussi l'heure (par défaut : oui) */
  avecHeure?: boolean;
};

const pad = (n: number) => String(n).padStart(2, '0');

function versTexte(d: Date, avecHeure: boolean) {
  const j = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return avecHeure ? `${j} ${pad(d.getHours())}:${pad(d.getMinutes())}` : j;
}

function depuisTexte(t: string): Date | null {
  const m = t.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 9, m[5] ? +m[5] : 0);
  return isNaN(d.getTime()) ? null : d;
}

/** Sélecteur date (+ heure) : natif sur iOS/Android, saisie texte sur le web. */
export function ChampDate({ label, valeur, onChange, avecHeure = true }: Props) {
  if (Platform.OS === 'web') return <ChampDateWeb {...{ label, valeur, onChange, avecHeure }} />;

  const fusionner = (d: Date, mode: 'date' | 'time') => {
    const r = new Date(valeur);
    if (mode === 'date') r.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
    else r.setHours(d.getHours(), d.getMinutes(), 0, 0);
    onChange(r);
  };

  if (Platform.OS === 'ios') {
    return (
      <View style={[styles.champ, styles.ligne]}>
        <Text style={[styles.label, { flex: 1, marginBottom: 0 }]}>{label}</Text>
        <DateTimePicker
          value={valeur}
          mode="date"
          display="compact"
          locale="fr-FR"
          onValueChange={(_, d) => fusionner(d, 'date')}
        />
        {avecHeure && (
          <DateTimePicker
            value={valeur}
            mode="time"
            display="compact"
            locale="fr-FR"
            onValueChange={(_, d) => fusionner(d, 'time')}
          />
        )}
      </View>
    );
  }

  const ouvrir = (mode: 'date' | 'time') =>
    DateTimePickerAndroid.open({
      value: valeur,
      mode,
      is24Hour: true,
      onValueChange: (_, d) => fusionner(d, mode),
    });

  return (
    <View style={styles.champ}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.ligne}>
        <Pressable onPress={() => ouvrir('date')} style={styles.pastille}>
          <Text style={{ fontSize: 16, color: couleurs.texte }}>{formatDate(valeur.toISOString())}</Text>
        </Pressable>
        {avecHeure && (
          <Pressable onPress={() => ouvrir('time')} style={styles.pastille}>
            <Text style={{ fontSize: 16, color: couleurs.texte }}>{formatHeure(valeur.toISOString())}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function ChampDateWeb({ label, valeur, onChange, avecHeure = true }: Props) {
  const [texte, setTexte] = useState(versTexte(valeur, avecHeure));
  const valide = depuisTexte(texte) !== null;
  return (
    <View style={styles.champ}>
      <Text style={styles.label}>
        {label} ({avecHeure ? 'AAAA-MM-JJ HH:MM' : 'AAAA-MM-JJ'})
      </Text>
      <TextInput
        value={texte}
        onChangeText={(t) => {
          setTexte(t);
          const d = depuisTexte(t);
          if (d) onChange(d);
        }}
        style={[styles.input, !valide && { color: couleurs.danger }]}
      />
    </View>
  );
}
