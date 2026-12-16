import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { ElementAgenda } from '@/lib/agenda';
import { formatHeure, memeJour } from '@/lib/dates';
import { locale, t } from '@/lib/i18n';
import { couleurs } from './theme';
import { styles } from './ui';

/** Initiales des jours, du lundi au dimanche, dans la langue choisie (L M M J V S D). */
const initialesJours = () =>
  Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'narrow' })); // 1er janvier 2024 : un lundi

/** Les 6 semaines affichées pour un mois, à partir du lundi. */
function semaines(annee: number, mois: number): Date[][] {
  const premier = new Date(annee, mois, 1);
  const decalage = (premier.getDay() + 6) % 7; // lundi = 0
  const debut = new Date(annee, mois, 1 - decalage);
  return Array.from({ length: 6 }, (_, s) =>
    Array.from({ length: 7 }, (_, j) => new Date(debut.getFullYear(), debut.getMonth(), debut.getDate() + s * 7 + j)),
  );
}

/**
 * Calendrier du mois, dans la langue choisie (semaine du lundi), avec l'agenda de l'utilisateur :
 * un point sous chaque jour déjà occupé, et la liste de ce qui est prévu le jour choisi.
 */
export function Calendrier({
  valeur,
  onChange,
  elements,
}: {
  valeur: Date;
  onChange: (d: Date) => void;
  elements: ElementAgenda[];
}) {
  const [mois, setMois] = useState({ annee: valeur.getFullYear(), mois: valeur.getMonth() });
  const aujourdhui = new Date();
  const titre = new Date(mois.annee, mois.mois, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
  const changerMois = (n: number) => {
    const d = new Date(mois.annee, mois.mois + n, 1);
    setMois({ annee: d.getFullYear(), mois: d.getMonth() });
  };
  const occupes = (jour: Date) => elements.filter((e) => !e.terminee && memeJour(new Date(e.date), jour));
  const choisir = (jour: Date) => {
    const r = new Date(valeur);
    r.setFullYear(jour.getFullYear(), jour.getMonth(), jour.getDate());
    onChange(r);
    if (jour.getMonth() !== mois.mois) setMois({ annee: jour.getFullYear(), mois: jour.getMonth() });
  };
  const ceJour = occupes(valeur).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <View style={{ gap: 6, marginTop: 8, width: '100%', maxWidth: 460 }}>
      <View style={styles.ligne}>
        <Pressable accessibilityLabel={t('Mois précédent')} onPress={() => changerMois(-1)} hitSlop={10} style={{ padding: 6 }}>
          <Ionicons name="chevron-back" size={20} color={couleurs.primaire} />
        </Pressable>
        <Text style={{ flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: couleurs.texte }}>
          {titre.charAt(0).toUpperCase() + titre.slice(1)}
        </Text>
        <Pressable accessibilityLabel={t('Mois suivant')} onPress={() => changerMois(1)} hitSlop={10} style={{ padding: 6 }}>
          <Ionicons name="chevron-forward" size={20} color={couleurs.primaire} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {initialesJours().map((j, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600', color: couleurs.texteDoux }}>
            {j}
          </Text>
        ))}
      </View>
      {semaines(mois.annee, mois.mois).map((semaine, s) => (
        <View key={s} style={{ flexDirection: 'row' }}>
          {semaine.map((jour) => {
            const choisi = memeJour(jour, valeur);
            const auj = memeJour(jour, aujourdhui);
            const horsMois = jour.getMonth() !== mois.mois;
            const nb = occupes(jour).length;
            return (
              <Pressable
                key={jour.toISOString()}
                accessibilityRole="button"
                accessibilityLabel={(() => {
                  const date = jour.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
                  return nb ? t('{date}, {n} élément(s) prévu(s)', { date, n: nb }) : date;
                })()}
                accessibilityState={{ selected: choisi }}
                onPress={() => choisir(jour)}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 3 }}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: choisi ? couleurs.primaire : 'transparent',
                    borderWidth: auj && !choisi ? 1.5 : 0,
                    borderColor: couleurs.primaire,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 15,
                      color: choisi ? '#fff' : horsMois ? '#CBD5E1' : couleurs.texte,
                      fontWeight: choisi || auj ? '700' : '400',
                    }}
                  >
                    {jour.getDate()}
                  </Text>
                </View>
                <View style={{ height: 6, flexDirection: 'row', gap: 2, marginTop: 1 }}>
                  {Array.from({ length: Math.min(nb, 3) }, (_, i) => (
                    <View key={i} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: couleurs.attention }} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={{ gap: 2, paddingTop: 4, borderTopWidth: 1, borderTopColor: couleurs.bordure }}>
        <Text style={[styles.carteSousTitre, { fontWeight: '600', color: couleurs.texte }]}>
          {t('Déjà prévu le {date} :', { date: valeur.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }) })}{' '}
          {ceJour.length === 0 ? t('rien') : ''}
        </Text>
        {ceJour.map((e) => (
          <Text key={e.cle} style={styles.carteSousTitre} numberOfLines={1}>
            • {e.journeeEntiere ? t('Journée') : formatHeure(e.date)} — {e.titre}
          </Text>
        ))}
      </View>
    </View>
  );
}
