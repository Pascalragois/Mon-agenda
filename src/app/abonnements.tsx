import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ScrollView, Share, Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { Bouton, Carte, styles, Titre, Vide } from '@/components/ui';
import { delaiEnJours, HORIZON_DECISION_JOURS, resumeBudget } from '@/lib/budget';
import { coutAnnuel, formatMontant } from '@/lib/contrats';
import { formatDate } from '@/lib/dates';
import { t } from '@/lib/i18n';
import { useStore } from '@/lib/store';

/** Ce que coûtent les abonnements et contrats en cours, par mois et par an, et ceux à décider bientôt. */
export default function Abonnements() {
  const { contrats, espaceActif } = useStore();
  const r = resumeBudget(contrats);
  const max = r.parDomaine[0]?.annuel ?? 0;

  if (r.enCours.length === 0) {
    return (
      <View style={styles.ecran}>
        <Vide icone="wallet-outline" texte={t('Aucun abonnement en cours.\nAjoutez vos contrats pour voir ce qu’ils vous coûtent.')} />
      </View>
    );
  }

  const partager = () =>
    Share.share({
      message: [
        t('Mes abonnements ({espace}) : {mensuel} par mois, {annuel} par an.', {
          espace: espaceActif === 'pro' ? 'Pro' : t('Perso'),
          mensuel: formatMontant(r.mensuel),
          annuel: formatMontant(r.annuel),
        }),
        ...r.parDomaine.map((g) => t('- {domaine} : {montant} / mois', { domaine: t(g.domaine.libelle), montant: formatMontant(g.annuel / 12) })),
      ].join('\n'),
    });

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={styles.liste}>
      <Carte>
        <Text style={styles.carteSousTitre}>{t('Vos abonnements et contrats en cours')}</Text>
        <Text accessibilityLabel={t('Total par mois')} style={{ fontSize: 34, fontWeight: '800', color: couleurs.texte }}>
          {formatMontant(r.mensuel)}
          <Text style={{ fontSize: 16, fontWeight: '500', color: couleurs.texteDoux }}> {t('/ mois')}</Text>
        </Text>
        <Text accessibilityLabel={t('Total par an')} style={styles.carteSousTitre}>
          {r.enCours.length > 1
            ? t('soit {annuel} par an · {n} contrats', { annuel: formatMontant(r.annuel), n: r.enCours.length })
            : t('soit {annuel} par an · {n} contrat', { annuel: formatMontant(r.annuel), n: r.enCours.length })}
        </Text>
        {r.sansMontant.length > 0 && (
          <Text style={[styles.carteSousTitre, { color: '#B45309' }]}>
            {r.sansMontant.length > 1
              ? t('{n} contrats sans montant : le total est sous-estimé.', { n: r.sansMontant.length })
              : t('{n} contrat sans montant : le total est sous-estimé.', { n: r.sansMontant.length })}
          </Text>
        )}
      </Carte>

      {r.aDecider.length > 0 && (
        <>
          <Titre>{t('À décider bientôt')}</Titre>
          <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
            {t('Sans action de votre part, ces contrats repartent pour une période. Économie possible : {montant} par an.', {
              montant: formatMontant(r.aDecider.reduce((s, d) => s + d.coutEngage, 0)),
            })}
          </Text>
          {r.aDecider.map((d) => (
            <Carte key={d.contrat.id} accent="#D97706" onPress={() => router.push(`/contrat/${d.contrat.id}`)}>
              <Text style={styles.carteTitre}>{d.contrat.nom}</Text>
              <Text style={styles.carteSousTitre}>
                {t('Résilier avant le {date} ({delai})', { date: formatDate(d.limite.toISOString()), delai: delaiEnJours(d.jours) })}
                {d.coutEngage > 0 ? ' · ' + t('{montant} / an', { montant: formatMontant(d.coutEngage) }) : ''}
              </Text>
              <Bouton
                label={t('Préparer la lettre de résiliation')}
                variante="secondaire"
                onPress={() => router.push(`/resiliation/${d.contrat.id}`)}
              />
            </Carte>
          ))}
        </>
      )}

      <Titre>{t('Par domaine')}</Titre>
      <Carte>
        {r.parDomaine.map((g) => (
          <View key={g.domaine.code} style={{ gap: 4, paddingVertical: 4 }}>
            <View style={styles.ligne}>
              <Ionicons name={g.domaine.icone as keyof typeof Ionicons.glyphMap} size={16} color={g.domaine.couleur} />
              <Text style={[styles.carteSousTitre, { flex: 1, color: couleurs.texte }]}>{t(g.domaine.libelle)}</Text>
              <Text style={[styles.carteSousTitre, { color: couleurs.texte, fontWeight: '600' }]}>
                {t('{montant} / mois', { montant: formatMontant(g.annuel / 12) })}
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

      <Titre>{t('Les plus chers')}</Titre>
      {r.plusChers.map((c) => (
        <Carte key={c.id} onPress={() => router.push(`/contrat/${c.id}`)}>
          <View style={styles.ligne}>
            <Text style={[styles.carteTitre, { flex: 1 }]}>{c.nom}</Text>
            <Text style={styles.carteTitre}>{t('{montant} / an', { montant: formatMontant(coutAnnuel(c)) })}</Text>
          </View>
          {!!c.partenaire && <Text style={styles.carteSousTitre}>{c.partenaire}</Text>}
        </Carte>
      ))}

      {r.sansMontant.length > 0 && (
        <>
          <Titre>{t('Montant à compléter')}</Titre>
          {r.sansMontant.map((c) => (
            <Carte key={c.id} onPress={() => router.push(`/contrat/${c.id}`)}>
              <Text style={styles.carteTitre}>{c.nom}</Text>
              <Text style={styles.carteSousTitre}>{t('Touchez pour indiquer le montant.')}</Text>
            </Carte>
          ))}
        </>
      )}

      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {t('Contrats résiliés, expirés ou payés une seule fois non comptés. « À décider » : date limite de résiliation dans les {n} prochains jours.', { n: HORIZON_DECISION_JOURS })}
      </Text>
      <Bouton label={t('Partager ce résumé')} variante="secondaire" onPress={partager} />
    </ScrollView>
  );
}
