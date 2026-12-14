import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { PastilleCategorie } from '@/components/ChoixCategorie';
import { ZoneCapture } from '@/components/ZoneCapture';
import { couleurs } from '@/components/theme';
import { Carte, styles } from '@/components/ui';
import { elementsAgenda, type ElementAgenda } from '@/lib/agenda';
import { domainesAcceptes, libellesDomaines } from '@/lib/consentement';
import { formatDate, formatDateHeure } from '@/lib/dates';
import { domaine, ESPACES } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';

function LigneAgenda({ e }: { e: ElementAgenda }) {
  return (
    <Carte accent={domaine(e.categorie).couleur} onPress={() => router.push(e.route)}>
      <View style={styles.ligne}>
        <Text style={[styles.carteTitre, { flex: 1 }]} numberOfLines={1}>
          {e.titre}
        </Text>
        {e.nbDocuments > 0 && <Ionicons name="attach" size={18} color={couleurs.primaire} />}
        {e.partage && <Ionicons name="people-outline" size={16} color="#0F766E" accessibilityLabel="Partagé avec l'équipe" />}
      </View>
      <View style={[styles.ligne, { justifyContent: 'space-between' }]}>
        <PastilleCategorie code={e.categorie} />
        <Text style={styles.carteSousTitre}>{e.journeeEntiere ? formatDate(e.date) : formatDateHeure(e.date)}</Text>
      </View>
    </Carte>
  );
}

/** Accueil épuré : coller / scanner / photos, puis les 3 prochaines échéances. */
export default function Accueil() {
  const { rendezVous, alertes, contrats, espaceActif, espaces, profil, annonce, setAnnonce } = useStore();
  const maintenant = new Date();
  const debutJour = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate()).toISOString();
  const aVenir = elementsAgenda(rendezVous, alertes, contrats)
    .filter((x) => !x.terminee && x.date >= debutJour)
    .slice(0, 3);
  const enRetard = alertes.filter((a) => !a.terminee && new Date(a.date) < maintenant).length;
  const offres = domainesAcceptes(profil);

  useEffect(() => {
    if (!annonce) return;
    const t = setTimeout(() => setAnnonce(null), 6000);
    return () => clearTimeout(t);
  }, [annonce, setAnnonce]);

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={[styles.liste, { paddingTop: 40, gap: 16 }]} keyboardShouldPersistTaps="handled">
      <Text style={{ fontSize: 34, fontWeight: '800', color: ESPACES[espaceActif].couleur, textAlign: 'center', letterSpacing: -0.5 }}>
        Mon Agenda{espaces.length > 1 && espaceActif === 'pro' ? ' Pro' : ''}
      </Text>
      <ZoneCapture />

      {annonce && (
        <Carte accent={couleurs.succes}>
          <View style={styles.ligne}>
            <Ionicons name="checkmark-circle" size={20} color={couleurs.succes} />
            <Text style={[styles.carteTitre, { flex: 1 }]}>{annonce}</Text>
          </View>
        </Carte>
      )}

      {enRetard > 0 && (
        <Pressable onPress={() => router.push('/alertes')}>
          <Text style={{ color: couleurs.danger, textAlign: 'center' }}>
            {enRetard} alerte{enRetard > 1 ? 's' : ''} en retard
          </Text>
        </Pressable>
      )}

      {aVenir.length > 0 && (
        <View style={{ gap: 8, marginTop: 8 }}>
          <View style={[styles.ligne, { justifyContent: 'space-between', paddingHorizontal: 4 }]}>
            <Text style={styles.titreSection}>À venir</Text>
            <Pressable onPress={() => router.push('/agenda')} hitSlop={10}>
              <Text style={{ color: ESPACES[espaceActif].couleur, fontWeight: '600' }}>Tout voir</Text>
            </Pressable>
          </View>
          {aVenir.map((x) => (
            <LigneAgenda key={x.cle} e={x} />
          ))}
        </View>
      )}

      {offres.length > 0 && (
        <Pressable onPress={() => router.push('/offres')} style={[styles.ligne, { justifyContent: 'center', marginTop: 4 }]}>
          <Ionicons name="pricetags-outline" size={16} color={couleurs.texteDoux} />
          <Text style={styles.carteSousTitre}>Offres : {libellesDomaines(offres)}</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}
