import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';

import { DoublonsExistants } from '@/components/Doublons';
import { LienExport } from '@/components/LienExport';
import { SocieteSiGroupe } from '@/components/LogoSociete';
import { couleurs } from '@/components/theme';
import { PastilleCategorie } from '@/components/ChoixCategorie';
import { Badge, BoutonAjout, BoutonScanner, Carte, Choix, FiltreDomaines, styles, Vide } from '@/components/ui';
import { domaine, tousLesDomaines } from '@/lib/nomenclature';
import { formatDateHeure, libelleEcheance } from '@/lib/dates';
import { libellePeriodicite } from '@/lib/controles';
import { t } from '@/lib/i18n';
import { COULEURS_STATUT_MISSION, LIBELLES_STATUT_MISSION, progression } from '@/lib/missions';
import { useStore } from '@/lib/store';
import type { Priorite } from '@/lib/types';

const COULEUR_PRIORITE: Record<Priorite, string> = {
  basse: '#64748B',
  normale: couleurs.alerte,
  haute: couleurs.danger,
};

type Filtre = 'actives' | 'terminees';

export default function ListeAlertes() {
  const { alertes, basculerAlerte, espaceActif } = useStore();
  const nbControles = alertes.filter((a) => !a.terminee && a.periodiciteMois).length;
  const [filtre, setFiltre] = useState<Filtre>('actives');
  const [filtreDomaine, setFiltreDomaine] = useState<string | null>(null);
  const domainesPresents = tousLesDomaines().filter((d) => alertes.some((a) => domaine(a.categorie).code === d.code));
  const maintenant = new Date();

  const liste = alertes
    .filter((a) => (filtre === 'actives' ? !a.terminee : a.terminee))
    .filter((a) => !filtreDomaine || domaine(a.categorie).code === filtreDomaine)
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <View style={styles.ecran}>
      <FlatList
        data={liste}
        keyExtractor={(a) => a.id}
        contentContainerStyle={styles.liste}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
          <Choix<Filtre>
            label={t('Afficher')}
            valeur={filtre}
            onChange={setFiltre}
            options={[
              { valeur: 'actives', libelle: t('Actives') },
              { valeur: 'terminees', libelle: t('Terminées') },
            ]}
          />
          <FiltreDomaines domaines={domainesPresents} valeur={filtreDomaine} onChange={setFiltreDomaine} />
          <LienExport types={['alertes']} />
          <DoublonsExistants />
          {espaceActif === 'pro' && nbControles > 0 && (
            <Pressable onPress={() => router.push('/echeancier')} style={[styles.carte, styles.ligne]}>
              <Ionicons name="checkmark-done-circle-outline" size={20} color="#B91C1C" />
              <Text style={[styles.carteTitre, { flex: 1 }]}>{t('{n} contrôle(s) obligatoire(s) par service', { n: nbControles })}</Text>
              <Ionicons name="chevron-forward" size={18} color={couleurs.texteDoux} />
            </Pressable>
          )}
          </View>
        }
        renderItem={({ item }) => {
          const enRetard = !item.terminee && new Date(item.date) < maintenant;
          return (
            <Carte accent={COULEUR_PRIORITE[item.priorite]} onPress={() => router.push(`/alerte/${item.id}`)}>
              <View style={styles.ligne}>
                <Pressable
                  hitSlop={10}
                  accessibilityLabel={item.terminee ? t('Marquer comme active') : item.periodiciteMois ? t('Contrôle effectué') : t('Marquer comme terminée')}
                  onPress={() => basculerAlerte(item.id)}
                >
                  <Ionicons
                    name={item.terminee ? 'checkmark-circle' : 'ellipse-outline'}
                    size={26}
                    color={item.terminee ? couleurs.succes : couleurs.texteDoux}
                  />
                </Pressable>
                <View style={{ flex: 1, gap: 2 }}>
                  <SocieteSiGroupe societeId={item.societeId} />
                  <PastilleCategorie code={item.categorie} />
                  <Text
                    style={[
                      styles.carteTitre,
                      item.terminee && { textDecorationLine: 'line-through', color: couleurs.texteDoux },
                    ]}
                  >
                    {item.titre}
                  </Text>
                  <Text style={[styles.carteSousTitre, enRetard && { color: couleurs.danger }]}>
                    {formatDateHeure(item.date)} · {libelleEcheance(item.date)}
                  </Text>
                  {item.periodiciteMois ? (
                    <Text style={styles.carteSousTitre}>
                      {[item.equipement, libellePeriodicite(item.periodiciteMois)].filter(Boolean).join(' · ')}
                    </Text>
                  ) : null}
                  {item.mission && item.mission.etat.statut !== 'retiree' && !item.mission.validee && (
                    <View style={[styles.ligne, { gap: 4 }]}>
                      <Ionicons name="person-outline" size={14} color={COULEURS_STATUT_MISSION[item.mission.etat.statut]} />
                      <Text style={[styles.carteSousTitre, { color: COULEURS_STATUT_MISSION[item.mission.etat.statut], fontWeight: '600' }]}>
                        {t('Confiée à {pour} · {statut} · {faites}/{total}', {
                          pour: item.mission.etat.pour,
                          statut: t(LIBELLES_STATUT_MISSION[item.mission.etat.statut]).toLowerCase(),
                          ...progression(item.mission.etat),
                        })}
                      </Text>
                    </View>
                  )}
                </View>
                {item.priorite === 'haute' && <Badge texte={t('Urgent')} couleur={couleurs.danger} />}
              </View>
            </Carte>
          );
        }}
        ListEmptyComponent={
          <Vide
            icone="notifications-outline"
            texte={filtre === 'actives' ? t('Aucune alerte active.\nAppuyez sur + pour en créer une.') : t('Aucune alerte terminée.')}
          />
        }
      />
      <BoutonScanner onPress={() => router.push('/capture')} />
      <BoutonAjout label={t('Nouvelle alerte')} onPress={() => router.push('/alerte/nouveau')} />
    </View>
  );
}
