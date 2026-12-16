import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { BarreProgression } from '@/components/BarreProgression';
import { PastilleCategorie } from '@/components/ChoixCategorie';
import { couleurs } from '@/components/theme';
import { Carte, styles, Titre } from '@/components/ui';
import { formatMontant } from '@/lib/contrats';
import { formatDate } from '@/lib/dates';
import { bilanVide } from '@/lib/enjeu';
import { t } from '@/lib/i18n';
import { domaine } from '@/lib/nomenclature';
import { pointDuMois } from '@/lib/pointDuMois';
import { useStore } from '@/lib/store';

/** Point du mois : ce qui arrive dans les 3 mois, le dossier, ce que Reminder a évité. */
export default function Point() {
  const { rendezVous, alertes, contrats, espaceActif, dossierSansObjet } = useStore();
  const p = pointDuMois({ rendezVous, alertes, contrats }, espaceActif, dossierSansObjet);
  return (
    <ScrollView style={styles.ecran} contentContainerStyle={[styles.liste, { gap: 12 }]}>
      <Text style={{ fontSize: 24, fontWeight: '800', color: couleurs.texte }}>{t('Votre point de {mois}', { mois: p.mois })}</Text>

      {p.enRetard > 0 && (
        <Carte accent={couleurs.danger} onPress={() => router.push('/alertes')}>
          <View style={styles.ligne}>
            <Ionicons name="alert-circle" size={20} color={couleurs.danger} />
            <Text style={[styles.carteTitre, { flex: 1, color: couleurs.danger }]}>
              {p.enRetard > 1 ? t('{n} alertes en retard', { n: p.enRetard }) : t('{n} alerte en retard', { n: p.enRetard })}
            </Text>
          </View>
        </Carte>
      )}

      <Titre>{t('Dans les 3 prochains mois')}</Titre>
      {p.echeances.length === 0 ? (
        <Carte>
          <Text style={styles.carteSousTitre}>{t('Rien à prévoir dans les 3 mois')}</Text>
        </Carte>
      ) : (
        p.echeances.map((e) => (
          <Carte key={e.cle} accent={domaine(e.categorie).couleur} onPress={() => router.push(e.route)}>
            <View style={styles.ligne}>
              <Text style={{ width: 86, fontWeight: '700', color: couleurs.texte }}>{formatDate(e.date)}</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.carteTitre}>{e.titre}</Text>
                <PastilleCategorie code={e.categorie} />
              </View>
            </View>
          </Carte>
        ))
      )}

      {p.dossier && (
        <>
          <Titre>{t('Mon dossier')}</Titre>
          <Carte accent={couleurs.primaire} onPress={() => router.push('/dossier')}>
            <Text style={styles.carteTitre}>{t('Mon dossier est complet à {pourcentage} %', { pourcentage: p.dossier.pourcentage })}</Text>
            <BarreProgression pourcentage={p.dossier.pourcentage} />
            {p.dossier.manquants[0] && <Text style={styles.carteSousTitre}>{t('Prochain : {papier}', { papier: t(p.dossier.manquants[0].libelle) })}</Text>}
          </Carte>
        </>
      )}

      {!bilanVide(p.bilan) && (
        <>
          <Titre>{t('Bilan de l’année')}</Titre>
          <Carte accent={couleurs.succes}>
            {p.bilan.economies > 0 && <Text style={styles.carteTitre}>{t('Cette année, Reminder vous a évité {montant}', { montant: formatMontant(p.bilan.economies) })}</Text>}
            {p.bilan.resiliations > 0 && <Text style={styles.carteSousTitre}>{t('Résiliations envoyées à temps : {n}', { n: p.bilan.resiliations })}</Text>}
            {p.bilan.controlesATemps > 0 && <Text style={styles.carteSousTitre}>{t('Contrôles faits à temps : {n}', { n: p.bilan.controlesATemps })}</Text>}
          </Carte>
        </>
      )}
    </ScrollView>
  );
}
