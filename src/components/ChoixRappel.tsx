import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ChampDate } from '@/components/ChampDate';
import { couleurs } from '@/components/theme';
import { styles } from '@/components/ui';
import { formatDateHeure, joursAvant as joursAvantDate } from '@/lib/dates';
import { t, tx } from '@/lib/i18n';

/** libelle : texte français (marqué tx), traduit à l'affichage avec t(). */
export type PresetRappel = { libelle: string; calcul: (echeance: Date) => Date };

const neufHeures = (d: Date) => {
  d.setHours(9, 0, 0, 0);
  return d;
};
const moisAvant = (e: Date, n: number) => {
  const d = new Date(e);
  d.setMonth(d.getMonth() - n);
  return neufHeures(d);
};
const joursAvant = (e: Date, n: number) => neufHeures(new Date(e.getTime() - n * 86_400_000));
const minutesAvant = (e: Date, n: number) => new Date(e.getTime() - n * 60_000);

/** Contrat : rappel avant la date limite de résiliation, à 9 h. */
export const PRESETS_CONTRAT: PresetRappel[] = [
  { libelle: tx('1 semaine avant'), calcul: (e) => joursAvant(e, 7) },
  { libelle: tx('1 mois avant'), calcul: (e) => moisAvant(e, 1) },
  { libelle: tx('2 mois avant'), calcul: (e) => moisAvant(e, 2) },
  { libelle: tx('4 mois avant'), calcul: (e) => moisAvant(e, 4) },
];

/** Alerte : rappel avant l'échéance. */
export const PRESETS_ALERTE: PresetRappel[] = [
  { libelle: tx("À l'heure"), calcul: (e) => minutesAvant(e, 0) },
  { libelle: tx('1 h avant'), calcul: (e) => minutesAvant(e, 60) },
  { libelle: tx('La veille'), calcul: (e) => minutesAvant(e, 1440) },
  { libelle: tx('2 jours avant'), calcul: (e) => minutesAvant(e, 2880) },
  { libelle: tx('1 semaine avant'), calcul: (e) => minutesAvant(e, 10080) },
];

/** Contrôle périodique : le temps de prendre rendez-vous avec l'organisme ou le centre. */
export const PRESETS_CONTROLE: PresetRappel[] = [
  { libelle: tx('1 semaine avant'), calcul: (e) => joursAvant(e, 7) },
  { libelle: tx('2 semaines avant'), calcul: (e) => joursAvant(e, 14) },
  { libelle: tx('1 mois avant'), calcul: (e) => moisAvant(e, 1) },
  { libelle: tx('2 mois avant'), calcul: (e) => moisAvant(e, 2) },
];

/** Papier d'identité, garantie : le temps d'obtenir un rendez-vous ou de faire jouer la garantie. */
export const PRESETS_PAPIER: PresetRappel[] = [
  { libelle: tx('1 semaine avant'), calcul: (e) => joursAvant(e, 7) },
  { libelle: tx('1 mois avant'), calcul: (e) => moisAvant(e, 1) },
  { libelle: tx('3 mois avant'), calcul: (e) => moisAvant(e, 3) },
  { libelle: tx('6 mois avant'), calcul: (e) => moisAvant(e, 6) },
];

/** Rappel par défaut d'un contrat : 7 jours avant la date limite, à 9 h. */
export const rappelContratParDefaut = (limite: Date) => joursAvant(limite, 7);

/**
 * Date du rappel : choix rapides, ou n'importe quelle date (« Autre date »).
 * Ex. le contrat se résilie avant le 1er juillet, l'utilisateur veut être prévenu le 1er mars.
 */
export function ChoixRappel({
  echeance,
  valeur,
  onChange,
  presets,
  label = t('Me prévenir'),
  libelleEcheance = t("l'échéance"),
}: {
  echeance: Date;
  valeur: Date;
  onChange: (d: Date) => void;
  presets: PresetRappel[];
  label?: string;
  libelleEcheance?: string;
}) {
  const presetActif = presets.find((p) => Math.abs(p.calcul(echeance).getTime() - valeur.getTime()) < 60_000);
  const [autre, setAutre] = useState(!presetActif);
  const AUTRE = tx('Autre date');
  const options = [...presets.map((p) => p.libelle), AUTRE];
  const actif = autre ? AUTRE : presetActif?.libelle;

  return (
    <View style={styles.champ}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.choix}>
        {options.map((o) => {
          const choisi = o === actif;
          return (
            <Pressable
              key={o}
              accessibilityRole="radio"
              accessibilityState={{ selected: choisi }}
              onPress={() => {
                if (o === AUTRE) return setAutre(true);
                setAutre(false);
                onChange(presets.find((p) => p.libelle === o)!.calcul(echeance));
              }}
              style={[styles.pastille, choisi && styles.pastilleActive]}
            >
              <Text style={[styles.pastilleTexte, choisi && { color: '#fff', fontWeight: '600' }]}>{t(o)}</Text>
            </Pressable>
          );
        })}
      </View>
      {autre && <ChampDate label={t('Date du rappel')} valeur={valeur} onChange={onChange} />}
      <Text style={[styles.carteSousTitre, { marginTop: 6 }]}>{t('Notification le {date}', { date: formatDateHeure(valeur.toISOString()) })}</Text>
      {valeur > echeance && (
        <Text style={{ color: couleurs.danger, fontSize: 13 }}>{t('Attention : ce rappel est après {echeance}.', { echeance: libelleEcheance })}</Text>
      )}
      {joursAvantDate(valeur.toISOString()) < 0 && (
        <Text style={{ color: couleurs.attention, fontSize: 13 }}>{t('Cette date est passée : aucune notification ne sera envoyée.')}</Text>
      )}
    </View>
  );
}
