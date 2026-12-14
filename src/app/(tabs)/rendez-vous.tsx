import { router } from 'expo-router';
import { useState } from 'react';
import { SectionList, Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { BoutonAjout, Carte, Choix, styles, Titre, Vide } from '@/components/ui';
import { formatDate, formatHeure } from '@/lib/dates';
import { useStore } from '@/lib/store';
import type { RendezVous } from '@/lib/types';

type Filtre = 'avenir' | 'passes';

export default function ListeRendezVous() {
  const { rendezVous } = useStore();
  const [filtre, setFiltre] = useState<Filtre>('avenir');
  const maintenant = new Date();
  const debutJour = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());

  const filtres = rendezVous
    .filter((r) => (filtre === 'avenir' ? new Date(r.date) >= debutJour : new Date(r.date) < debutJour))
    .sort((a, b) => (filtre === 'avenir' ? 1 : -1) * a.date.localeCompare(b.date));

  // Regroupement par jour
  const sections: { title: string; data: RendezVous[] }[] = [];
  for (const r of filtres) {
    const titre = formatDate(r.date);
    const derniere = sections[sections.length - 1];
    if (derniere?.title === titre) derniere.data.push(r);
    else sections.push({ title: titre, data: [r] });
  }

  return (
    <View style={styles.ecran}>
      <SectionList
        sections={sections}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.liste}
        ListHeaderComponent={
          <Choix<Filtre>
            label="Afficher"
            valeur={filtre}
            onChange={setFiltre}
            options={[
              { valeur: 'avenir', libelle: 'À venir' },
              { valeur: 'passes', libelle: 'Passés' },
            ]}
          />
        }
        renderSectionHeader={({ section }) => <Titre>{section.title}</Titre>}
        renderItem={({ item }) => (
          <Carte accent={couleurs.rdv} onPress={() => router.push(`/rendez-vous/${item.id}`)}>
            <Text style={styles.carteTitre}>
              {formatHeure(item.date)} · {item.titre}
            </Text>
            {!!item.lieu && <Text style={styles.carteSousTitre}>📍 {item.lieu}</Text>}
            {!!item.contact && <Text style={styles.carteSousTitre}>👤 {item.contact}</Text>}
          </Carte>
        )}
        ListEmptyComponent={
          <Vide
            icone="calendar-outline"
            texte={filtre === 'avenir' ? 'Aucun rendez-vous à venir.\nAppuyez sur + pour en ajouter.' : 'Aucun rendez-vous passé.'}
          />
        }
      />
      <BoutonAjout label="Nouveau rendez-vous" onPress={() => router.push('/rendez-vous/nouveau')} />
    </View>
  );
}
