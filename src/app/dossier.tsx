import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { BarreProgression } from '@/components/BarreProgression';
import { couleurs } from '@/components/theme';
import { Carte, styles } from '@/components/ui';
import { etatDossier, lienPapier } from '@/lib/dossier';
import { t } from '@/lib/i18n';
import { useStore } from '@/lib/store';

type Icone = keyof typeof Ionicons.glyphMap;

/** Les papiers essentiels : ce qui est déjà dans Reminder, ce qui manque, ce que l'on n'a pas. */
export default function Dossier() {
  const { alertes, contrats, espaceActif, dossierSansObjet, basculerSansObjet } = useStore();
  const etat = etatDossier(espaceActif, alertes, contrats, dossierSansObjet);
  if (!etat) return null;
  return (
    <ScrollView style={styles.ecran} contentContainerStyle={[styles.liste, { gap: 12 }]}>
      <Carte>
        <Text style={styles.carteTitre}>{t('Mon dossier est complet à {pourcentage} %', { pourcentage: etat.pourcentage })}</Text>
        <BarreProgression pourcentage={etat.pourcentage} />
        <Text style={styles.carteSousTitre}>
          {t('Les papiers dont l’échéance coûte cher si on l’oublie. Photographiez-les depuis l’accueil, ou touchez un papier pour le saisir.')}
        </Text>
      </Carte>
      {etat.papiers.map((p) => (
        <Carte key={p.id} accent={p.present ? couleurs.succes : p.sansObjet ? couleurs.bordure : couleurs.attention}>
          <View style={styles.ligne}>
            <Ionicons name={(p.present ? 'checkmark-circle' : p.icone) as Icone} size={22} color={p.present ? couleurs.succes : p.sansObjet ? couleurs.texteDoux : couleurs.attention} />
            <Pressable
              style={{ flex: 1 }}
              disabled={p.present || p.sansObjet}
              accessibilityRole="button"
              accessibilityLabel={t('Ajouter : {papier}', { papier: t(p.libelle) })}
              onPress={() => router.push(lienPapier(p))}
            >
              <Text style={[styles.carteTitre, p.sansObjet && { color: couleurs.texteDoux, textDecorationLine: 'line-through' }]}>{t(p.libelle)}</Text>
              <Text style={styles.carteSousTitre}>{p.present ? t('Dans Reminder') : p.sansObjet ? t('Je n’en ai pas') : t(p.aide)}</Text>
            </Pressable>
            {!p.present && (
              <Pressable
                hitSlop={8}
                accessibilityRole="button"
                onPress={() => basculerSansObjet(p.id)}
                style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: couleurs.bordure }}
              >
                <Text style={{ fontSize: 12, color: couleurs.texteDoux }}>{p.sansObjet ? t('Je l’ai') : t('Je n’en ai pas')}</Text>
              </Pressable>
            )}
          </View>
        </Carte>
      ))}
    </ScrollView>
  );
}
