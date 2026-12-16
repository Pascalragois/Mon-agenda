import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';

import { elementsAgenda } from '@/lib/agenda';
import { formatDate, formatHeure } from '@/lib/dates';
import { locale, t } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import { Calendrier } from './Calendrier';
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

/** Format français : 16/12/2026 09:00 */
function versTexte(d: Date, avecHeure: boolean) {
  const j = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  return avecHeure ? `${j} ${pad(d.getHours())}:${pad(d.getMinutes())}` : j;
}

/** Accepte 16/12/2026, 16/12/2026 09:00, 16-12-2026 9h30 (et l'ancien format 2026-12-16 09:00). */
function depuisTexte(saisie: string, heureParDefaut: { h: number; m: number }): Date | null {
  const s = saisie.trim();
  const fr = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:\s+(?:à\s+)?(\d{1,2})\s*[:h]\s*(\d{2})?)?$/i);
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
  const [j, mo, a, h, mi] = fr ? [fr[1], fr[2], fr[3], fr[4], fr[5]] : iso ? [iso[3], iso[2], iso[1], iso[4], iso[5]] : [];
  if (!j) return null;
  const d = new Date(+a!, +mo! - 1, +j, h ? +h : heureParDefaut.h, h ? (mi ? +mi : 0) : heureParDefaut.m);
  return isNaN(d.getTime()) || d.getDate() !== +j || +(h ?? 0) > 23 ? null : d;
}

const dateLongue = (d: Date) => d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

const HEURES = ['08:00', '09:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'];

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
          locale={locale()}
          onValueChange={(_, d) => fusionner(d, 'date')}
        />
        {avecHeure && (
          <DateTimePicker
            value={valeur}
            mode="time"
            display="compact"
            locale={locale()}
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

/**
 * Web : saisie au format français (JJ/MM/AAAA HH:MM) et calendrier du mois,
 * qui montre ce qui est déjà prévu dans l'agenda de l'utilisateur.
 */
function ChampDateWeb({ label, valeur, onChange, avecHeure = true }: Props) {
  const { rendezVous, alertes, contrats } = useStore();
  const [texte, setTexte] = useState(versTexte(valeur, avecHeure));
  const [ouvert, setOuvert] = useState(false);
  const valide = depuisTexte(texte, { h: valeur.getHours(), m: valeur.getMinutes() }) !== null;

  const changer = (d: Date) => {
    setTexte(versTexte(d, avecHeure));
    onChange(d);
  };
  const heure = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    const d = new Date(valeur);
    d.setHours(h, m, 0, 0);
    changer(d);
  };

  return (
    <View style={styles.champ}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.ligne, { alignItems: 'center' }]}>
        <TextInput
          accessibilityLabel={label}
          value={texte}
          placeholder={avecHeure ? t('JJ/MM/AAAA HH:MM') : t('JJ/MM/AAAA')}
          placeholderTextColor={couleurs.texteDoux}
          onChangeText={(saisie) => {
            setTexte(saisie);
            const d = depuisTexte(saisie, { h: valeur.getHours(), m: valeur.getMinutes() });
            if (d) onChange(d);
          }}
          style={[styles.input, { flex: 1, minWidth: 0 }, !valide && { color: couleurs.danger }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ouvert ? t('Fermer le calendrier') : t('Ouvrir le calendrier')}
          onPress={() => setOuvert((o) => !o)}
          style={[styles.pastille, styles.ligne, ouvert && styles.pastilleActive, { gap: 6, flexShrink: 0 }]}
        >
          <Ionicons name="calendar-outline" size={18} color={ouvert ? '#fff' : couleurs.primaire} />
          <Text style={[styles.pastilleTexte, ouvert && { color: '#fff', fontWeight: '600' }]}>{t('Calendrier')}</Text>
        </Pressable>
      </View>
      <Text style={[styles.carteSousTitre, { marginTop: 4 }]}>
        {valide
          ? avecHeure
            ? t('{date} à {heure}', { date: dateLongue(valeur), heure: formatHeure(valeur.toISOString()) })
            : dateLongue(valeur)
          : t('Date non reconnue : écrivez-la sous la forme {exemple}, ou choisissez-la dans le calendrier.', {
              exemple: avecHeure ? '16/12/2026 09:00' : '16/12/2026',
            })}
      </Text>
      {ouvert && (
        <>
          <Calendrier valeur={valeur} onChange={changer} elements={elementsAgenda(rendezVous, alertes, contrats)} />
          {avecHeure && (
            <View style={[styles.choix, { marginTop: 6 }]}>
              {HEURES.map((h) => {
                const choisi = formatHeure(valeur.toISOString()) === h;
                return (
                  <Pressable
                    key={h}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: choisi }}
                    onPress={() => heure(h)}
                    style={[styles.pastille, choisi && styles.pastilleActive]}
                  >
                    <Text style={[styles.pastilleTexte, choisi && { color: '#fff', fontWeight: '600' }]}>{h}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      )}
    </View>
  );
}
