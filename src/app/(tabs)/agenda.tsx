import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, SectionList, Text, View } from 'react-native';

import { PastilleCategorie } from '@/components/ChoixCategorie';
import { couleurs } from '@/components/theme';
import { BoutonAjout, BoutonScanner, Carte, Choix, FiltreDomaines, styles, Titre, Vide } from '@/components/ui';
import { elementsAgenda, type ElementAgenda } from '@/lib/agenda';
import { formatDate, formatHeure, memeJour } from '@/lib/dates';
import { domaine, tousLesDomaines } from '@/lib/nomenclature';
import { exporterIcs } from '@/components/ExportAgenda';
import { evenementsAgenda } from '@/lib/ics';
import { useStore } from '@/lib/store';

type Filtre = 'avenir' | 'passes';

const ICONE_TYPE = { rdv: 'calendar-outline', alerte: 'notifications-outline', contrat: 'document-text-outline' } as const;

function titreJour(iso: string) {
  const d = new Date(iso);
  const demain = new Date();
  demain.setDate(demain.getDate() + 1);
  if (memeJour(d, new Date())) return `Aujourd'hui · ${formatDate(iso)}`;
  if (memeJour(d, demain)) return `Demain · ${formatDate(iso)}`;
  return formatDate(iso);
}

export default function Agenda() {
  const { rendezVous, alertes, contrats, equipe, famille, espaceActif } = useStore();
  const groupe = espaceActif === 'pro' ? equipe : famille;
  const [filtre, setFiltre] = useState<Filtre>('avenir');
  const [filtreDomaine, setFiltreDomaine] = useState<string | null>(null);

  const maintenant = new Date();
  const debutJour = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate()).toISOString();
  const tous = elementsAgenda(rendezVous, alertes, contrats);
  const domainesPresents = tousLesDomaines().filter((d) => tous.some((e) => domaine(e.categorie).code === d.code));

  const filtres = tous
    .filter((e) => (filtre === 'avenir' ? e.date >= debutJour : e.date < debutJour))
    .filter((e) => !filtreDomaine || domaine(e.categorie).code === filtreDomaine);
  if (filtre === 'passes') filtres.reverse();

  const sections: { title: string; data: ElementAgenda[] }[] = [];
  for (const e of filtres) {
    const titre = titreJour(e.date);
    const derniere = sections[sections.length - 1];
    if (derniere?.title === titre) derniere.data.push(e);
    else sections.push({ title: titre, data: [e] });
  }

  return (
    <View style={styles.ecran}>
      <SectionList
        sections={sections}
        keyExtractor={(e) => e.cle}
        contentContainerStyle={styles.liste}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            <Choix<Filtre>
              label="Afficher"
              valeur={filtre}
              onChange={setFiltre}
              options={[
                { valeur: 'avenir', libelle: 'À venir' },
                { valeur: 'passes', libelle: 'Passés' },
              ]}
            />
            <FiltreDomaines domaines={domainesPresents} valeur={filtreDomaine} onChange={setFiltreDomaine} />
            {tous.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Exporter vers Outlook ou Google Agenda"
                onPress={() => void exporterIcs(evenementsAgenda({ rendezVous, alertes, contrats }), 'mon-agenda.ics')}
                style={[styles.ligne, { alignSelf: 'flex-start', paddingHorizontal: 4 }]}
              >
                <Ionicons name="download-outline" size={16} color={couleurs.primaire} />
                <Text style={{ color: couleurs.primaire, fontWeight: '600' }}>Exporter vers Outlook / Google Agenda (.ics)</Text>
              </Pressable>
            )}
          </View>
        }
        renderSectionHeader={({ section }) => <Titre>{section.title}</Titre>}
        renderItem={({ item }) => (
          <Carte accent={domaine(item.categorie).couleur} onPress={() => router.push(item.route)}>
            <View style={styles.ligne}>
              <Ionicons name={ICONE_TYPE[item.type]} size={18} color={couleurs.texteDoux} />
              <Text
                style={[styles.carteTitre, { flex: 1 }, item.terminee && { textDecorationLine: 'line-through', color: couleurs.texteDoux }]}
                numberOfLines={2}
              >
                {item.journeeEntiere ? '' : `${formatHeure(item.date)} · `}
                {item.titre}
              </Text>
              {item.nbDocuments > 0 && (
                <View style={[styles.ligne, { gap: 2 }]} accessibilityLabel={`${item.nbDocuments} document(s)`}>
                  <Ionicons name="attach" size={18} color={couleurs.primaire} />
                  {item.nbDocuments > 1 && <Text style={{ color: couleurs.primaire, fontSize: 12 }}>{item.nbDocuments}</Text>}
                </View>
              )}
            </View>
            <PastilleCategorie code={item.categorie} />
            {!!item.detail && <Text style={styles.carteSousTitre}>{item.detail}</Text>}
            {item.partage && (
              <View style={[styles.ligne, { gap: 4 }]} accessibilityLabel={espaceActif === 'pro' ? "Partagé avec l'équipe" : 'Partagé avec la famille'}>
                <Ionicons name="people-outline" size={14} color="#0F766E" />
                <Text style={{ color: '#0F766E', fontSize: 12 }}>
                  {[
                    item.auteur && item.auteur !== groupe?.pseudo ? `Partagé par ${item.auteur}` : `Partagé avec ${espaceActif === 'pro' ? "l'équipe" : 'la famille'}`,
                    item.pour && `pour ${item.pour === groupe?.pseudo ? 'moi' : item.pour}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            )}
          </Carte>
        )}
        ListEmptyComponent={
          <Vide
            icone="calendar-outline"
            texte={filtre === 'avenir' ? 'Rien de prévu.\nScannez un document ou appuyez sur + pour ajouter.' : 'Rien dans le passé.'}
          />
        }
      />
      <BoutonScanner onPress={() => router.push('/capture')} />
      <BoutonAjout label="Ajouter" onPress={() => router.push('/nouveau')} />
    </View>
  );
}
