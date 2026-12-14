import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { Carte, styles, Titre } from '@/components/ui';
import {
  COULEURS_STATUT,
  coutAnnuel,
  dateLimiteResiliation,
  formatMontant,
  statutContrat,
} from '@/lib/contrats';
import { formatDate, formatDateHeure, formatHeure, libelleEcheance, memeJour } from '@/lib/dates';
import { useStore } from '@/lib/store';

function Compteur({ valeur, libelle, couleur }: { valeur: number | string; libelle: string; couleur: string }) {
  return (
    <View style={[styles.carte, { flex: 1, alignItems: 'center' }]}>
      <Text style={{ fontSize: 24, fontWeight: '700', color: couleur }}>{valeur}</Text>
      <Text style={[styles.carteSousTitre, { fontSize: 12, textAlign: 'center' }]}>{libelle}</Text>
    </View>
  );
}

export default function Accueil() {
  const { rendezVous, alertes, contrats } = useStore();
  const maintenant = new Date();

  const rdvAujourdhui = rendezVous
    .filter((r) => memeJour(new Date(r.date), maintenant))
    .sort((a, b) => a.date.localeCompare(b.date));

  const prochainsRdv = rendezVous
    .filter((r) => new Date(r.date) > maintenant && !memeJour(new Date(r.date), maintenant))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);

  const alertesActives = alertes
    .filter((a) => !a.terminee)
    .sort((a, b) => a.date.localeCompare(b.date));
  const enRetard = alertesActives.filter((a) => new Date(a.date) < maintenant);

  const contratsASurveiller = contrats
    .filter((c) => statutContrat(c) === 'a_surveiller')
    .sort((a, b) => (a.dateFin ?? '').localeCompare(b.dateFin ?? ''));

  const totalAnnuel = contrats
    .filter((c) => statutContrat(c) !== 'expire')
    .reduce((s, c) => s + coutAnnuel(c), 0);

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={styles.liste}>
      <Text style={{ fontSize: 22, fontWeight: '700', color: couleurs.texte }}>
        {maintenant.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
      </Text>

      <Carte accent={couleurs.primaire} onPress={() => router.push('/capture')}>
        <View style={styles.ligne}>
          <Ionicons name="scan-outline" size={28} color={couleurs.primaire} />
          <View style={{ flex: 1 }}>
            <Text style={styles.carteTitre}>Scanner une invitation ou un contrat</Text>
            <Text style={styles.carteSousTitre}>Photo, PDF ou texte copié : les dates sont ajoutées automatiquement</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={couleurs.texteDoux} />
        </View>
      </Carte>

      <View style={[styles.ligne, { alignItems: 'stretch' }]}>
        <Compteur valeur={rdvAujourdhui.length} libelle="RDV aujourd'hui" couleur={couleurs.rdv} />
        <Compteur valeur={alertesActives.length} libelle="Alertes actives" couleur={couleurs.alerte} />
        <Compteur valeur={contratsASurveiller.length} libelle="Contrats à revoir" couleur={couleurs.contrat} />
      </View>

      <Titre>{"Aujourd'hui"}</Titre>
      {rdvAujourdhui.length === 0 && <Text style={styles.carteSousTitre}>{"Aucun rendez-vous aujourd'hui."}</Text>}
      {rdvAujourdhui.map((r) => (
        <Carte key={r.id} accent={couleurs.rdv} onPress={() => router.push(`/rendez-vous/${r.id}`)}>
          <Text style={styles.carteTitre}>
            {formatHeure(r.date)} · {r.titre}
          </Text>
          {!!r.lieu && <Text style={styles.carteSousTitre}>📍 {r.lieu}</Text>}
        </Carte>
      ))}

      {enRetard.length > 0 && (
        <>
          <Titre>Alertes en retard</Titre>
          {enRetard.map((a) => (
            <Carte key={a.id} accent={couleurs.danger} onPress={() => router.push(`/alerte/${a.id}`)}>
              <Text style={styles.carteTitre}>{a.titre}</Text>
              <Text style={[styles.carteSousTitre, { color: couleurs.danger }]}>
                Échue {libelleEcheance(a.date)}
              </Text>
            </Carte>
          ))}
        </>
      )}

      {prochainsRdv.length > 0 && (
        <>
          <Titre>Prochains rendez-vous</Titre>
          {prochainsRdv.map((r) => (
            <Carte key={r.id} accent={couleurs.rdv} onPress={() => router.push(`/rendez-vous/${r.id}`)}>
              <Text style={styles.carteTitre}>{r.titre}</Text>
              <Text style={styles.carteSousTitre}>{formatDateHeure(r.date)}</Text>
            </Carte>
          ))}
        </>
      )}

      {contratsASurveiller.length > 0 && (
        <>
          <Titre>Contrats : échéance proche</Titre>
          {contratsASurveiller.map((c) => {
            const limite = dateLimiteResiliation(c)!.toISOString();
            return (
              <Carte
                key={c.id}
                accent={COULEURS_STATUT.a_surveiller}
                onPress={() => router.push(`/contrat/${c.id}`)}
              >
                <Text style={styles.carteTitre}>{c.nom}</Text>
                <Text style={styles.carteSousTitre}>
                  Résiliation avant le {formatDate(limite)} ({libelleEcheance(limite)})
                </Text>
              </Carte>
            );
          })}
        </>
      )}

      <Titre>Budget contrats</Titre>
      <Carte>
        <View style={styles.ligne}>
          <Ionicons name="wallet-outline" size={22} color={couleurs.contrat} />
          <Text style={styles.carteTitre}>{formatMontant(totalAnnuel)} / an</Text>
        </View>
        <Text style={styles.carteSousTitre}>soit {formatMontant(totalAnnuel / 12)} par mois</Text>
      </Carte>
    </ScrollView>
  );
}
