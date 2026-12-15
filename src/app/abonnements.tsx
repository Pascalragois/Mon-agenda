import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ScrollView, Share, Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { Bouton, Carte, styles, Titre, Vide } from '@/components/ui';
import { delaiEnJours, HORIZON_DECISION_JOURS, resumeBudget } from '@/lib/budget';
import { coutAnnuel, formatMontant } from '@/lib/contrats';
import { formatDate } from '@/lib/dates';
import { useStore } from '@/lib/store';

/** Ce que coûtent les abonnements et contrats en cours, par mois et par an, et ceux à décider bientôt. */
export default function Abonnements() {
  const { contrats, espaceActif } = useStore();
  const r = resumeBudget(contrats);
  const max = r.parDomaine[0]?.annuel ?? 0;

  if (r.enCours.length === 0) {
    return (
      <View style={styles.ecran}>
        <Vide icone="wallet-outline" texte={'Aucun abonnement en cours.\nAjoutez vos contrats pour voir ce qu’ils vous coûtent.'} />
      </View>
    );
  }

  const partager = () =>
    Share.share({
      message: [
        `Mes abonnements (${espaceActif === 'pro' ? 'Pro' : 'Perso'}) : ${formatMontant(r.mensuel)} par mois, ${formatMontant(r.annuel)} par an.`,
        ...r.parDomaine.map((g) => `- ${g.domaine.libelle} : ${formatMontant(g.annuel / 12)} / mois`),
      ].join('\n'),
    });

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={styles.liste}>
      <Carte>
        <Text style={styles.carteSousTitre}>Vos abonnements et contrats en cours</Text>
        <Text accessibilityLabel="Total par mois" style={{ fontSize: 34, fontWeight: '800', color: couleurs.texte }}>
          {formatMontant(r.mensuel)}
          <Text style={{ fontSize: 16, fontWeight: '500', color: couleurs.texteDoux }}> / mois</Text>
        </Text>
        <Text accessibilityLabel="Total par an" style={styles.carteSousTitre}>
          soit {formatMontant(r.annuel)} par an · {r.enCours.length} contrat{r.enCours.length > 1 ? 's' : ''}
        </Text>
        {r.sansMontant.length > 0 && (
          <Text style={[styles.carteSousTitre, { color: '#B45309' }]}>
            {r.sansMontant.length} contrat{r.sansMontant.length > 1 ? 's' : ''} sans montant : le total est
            sous-estimé.
          </Text>
        )}
      </Carte>

      {r.aDecider.length > 0 && (
        <>
          <Titre>À décider bientôt</Titre>
          <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
            Sans action de votre part, ces contrats repartent pour une période. Économie possible :{' '}
            {formatMontant(r.aDecider.reduce((s, d) => s + d.coutEngage, 0))} par an.
          </Text>
          {r.aDecider.map((d) => (
            <Carte key={d.contrat.id} accent="#D97706" onPress={() => router.push(`/contrat/${d.contrat.id}`)}>
              <Text style={styles.carteTitre}>{d.contrat.nom}</Text>
              <Text style={styles.carteSousTitre}>
                Résilier avant le {formatDate(d.limite.toISOString())} ({delaiEnJours(d.jours)})
                {d.coutEngage > 0 ? ` · ${formatMontant(d.coutEngage)} / an` : ''}
              </Text>
              <Bouton
                label="Préparer la lettre de résiliation"
                variante="secondaire"
                onPress={() => router.push(`/resiliation/${d.contrat.id}`)}
              />
            </Carte>
          ))}
        </>
      )}

      <Titre>Par domaine</Titre>
      <Carte>
        {r.parDomaine.map((g) => (
          <View key={g.domaine.code} style={{ gap: 4, paddingVertical: 4 }}>
            <View style={styles.ligne}>
              <Ionicons name={g.domaine.icone as keyof typeof Ionicons.glyphMap} size={16} color={g.domaine.couleur} />
              <Text style={[styles.carteSousTitre, { flex: 1, color: couleurs.texte }]}>{g.domaine.libelle}</Text>
              <Text style={[styles.carteSousTitre, { color: couleurs.texte, fontWeight: '600' }]}>
                {formatMontant(g.annuel / 12)} / mois
              </Text>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: couleurs.bordure }}>
              <View
                style={{
                  height: 8,
                  borderRadius: 4,
                  width: `${Math.max(3, Math.round((g.annuel / max) * 100))}%`,
                  backgroundColor: g.domaine.couleur,
                }}
              />
            </View>
          </View>
        ))}
      </Carte>

      <Titre>Les plus chers</Titre>
      {r.plusChers.map((c) => (
        <Carte key={c.id} onPress={() => router.push(`/contrat/${c.id}`)}>
          <View style={styles.ligne}>
            <Text style={[styles.carteTitre, { flex: 1 }]}>{c.nom}</Text>
            <Text style={styles.carteTitre}>{formatMontant(coutAnnuel(c))} / an</Text>
          </View>
          {!!c.partenaire && <Text style={styles.carteSousTitre}>{c.partenaire}</Text>}
        </Carte>
      ))}

      {r.sansMontant.length > 0 && (
        <>
          <Titre>Montant à compléter</Titre>
          {r.sansMontant.map((c) => (
            <Carte key={c.id} onPress={() => router.push(`/contrat/${c.id}`)}>
              <Text style={styles.carteTitre}>{c.nom}</Text>
              <Text style={styles.carteSousTitre}>Touchez pour indiquer le montant.</Text>
            </Carte>
          ))}
        </>
      )}

      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        Contrats résiliés, expirés ou payés une seule fois non comptés. « À décider » : date limite de
        résiliation dans les {HORIZON_DECISION_JOURS} prochains jours.
      </Text>
      <Bouton label="Partager ce résumé" variante="secondaire" onPress={partager} />
    </ScrollView>
  );
}
