import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { PastilleCategorie } from '@/components/ChoixCategorie';
import { Carte, styles, Titre } from '@/components/ui';
import { elementsAgenda, type ElementAgenda } from '@/lib/agenda';
import { domaine } from '@/lib/nomenclature';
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

function LigneAgenda({ e, avecJour }: { e: ElementAgenda; avecJour?: boolean }) {
  const quand = avecJour ? (e.journeeEntiere ? formatDate(e.date) : formatDateHeure(e.date)) : e.journeeEntiere ? '' : formatHeure(e.date);
  return (
    <Carte accent={domaine(e.categorie).couleur} onPress={() => router.push(e.route)}>
      <View style={styles.ligne}>
        <Text style={[styles.carteTitre, { flex: 1 }]}>{e.titre}</Text>
        {e.nbDocuments > 0 && <Ionicons name="attach" size={18} color={couleurs.primaire} />}
      </View>
      <PastilleCategorie code={e.categorie} />
      {!!quand && <Text style={styles.carteSousTitre}>{quand}</Text>}
    </Carte>
  );
}

export default function Accueil() {
  const { rendezVous, alertes, contrats } = useStore();
  const maintenant = new Date();

  const finSemaine = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + 7).toISOString();
  const debutJour = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate()).toISOString();
  const aVenir = elementsAgenda(rendezVous, alertes, contrats).filter(
    (e) => !e.terminee && e.date >= debutJour && e.date < finSemaine,
  );
  const aujourdhui = aVenir.filter((e) => memeJour(new Date(e.date), maintenant));
  const semaine = aVenir.filter((e) => !memeJour(new Date(e.date), maintenant));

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
        <Compteur valeur={aujourdhui.length} libelle="Aujourd'hui" couleur={couleurs.rdv} />
        <Compteur valeur={alertesActives.length} libelle="Alertes actives" couleur={couleurs.alerte} />
        <Compteur valeur={contratsASurveiller.length} libelle="Contrats à revoir" couleur={couleurs.contrat} />
      </View>

      <Titre>{"Aujourd'hui"}</Titre>
      {aujourdhui.length === 0 && <Text style={styles.carteSousTitre}>{"Rien de prévu aujourd'hui."}</Text>}
      {aujourdhui.map((e) => (
        <LigneAgenda key={e.cle} e={e} />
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

      {semaine.length > 0 && (
        <>
          <Titre>Dans les 7 prochains jours</Titre>
          {semaine.map((e) => (
            <LigneAgenda key={e.cle} e={e} avecJour />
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
