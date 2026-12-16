import { router } from 'expo-router';
import { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { enjeuContrat } from '@/lib/enjeu';

import { DoublonsExistants } from '@/components/Doublons';
import { LienExport } from '@/components/LienExport';
import { SocieteSiGroupe } from '@/components/LogoSociete';
import { couleurs } from '@/components/theme';
import { PastilleCategorie } from '@/components/ChoixCategorie';
import { Badge, BoutonAjout, BoutonScanner, Carte, FiltreDomaines, styles, Vide } from '@/components/ui';
import { domaine, tousLesDomaines } from '@/lib/nomenclature';
import {
  COULEURS_STATUT,
  formatMontant,
  LIBELLES_STATUT,
  statutContrat,
} from '@/lib/contrats';
import { resumeBudget } from '@/lib/budget';
import { formatDate } from '@/lib/dates';
import { t, tx } from '@/lib/i18n';
import { useStore } from '@/lib/store';

const ORDRE = { a_surveiller: 0, actif: 1, sans_fin: 2, resilie: 3, expire: 4 } as const;
const SUFFIXE = { mensuel: tx('/mois'), trimestriel: tx('/trim.'), annuel: tx('/an'), unique: '' } as const;

export default function ListeContrats() {
  const { contrats, espaceActif } = useStore();
  const [recherche, setRecherche] = useState('');
  const [filtreDomaine, setFiltreDomaine] = useState<string | null>(null);
  const domainesPresents = tousLesDomaines().filter((d) => contrats.some((c) => domaine(c.categorie).code === d.code));

  const q = recherche.trim().toLowerCase();
  const liste = contrats
    .filter((c) => !filtreDomaine || domaine(c.categorie).code === filtreDomaine)
    .filter((c) => !q || [c.nom, c.partenaire, c.reference].some((s) => s.toLowerCase().includes(q)))
    .map((c) => ({ c, statut: statutContrat(c) }))
    .sort((a, b) => ORDRE[a.statut] - ORDRE[b.statut] || (a.c.dateFin ?? '9').localeCompare(b.c.dateFin ?? '9'));

  const budget = resumeBudget(contrats);

  return (
    <View style={styles.ecran}>
      <FlatList
        data={liste}
        keyExtractor={({ c }) => c.id}
        contentContainerStyle={styles.liste}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
          <View style={styles.champ}>
            <TextInput
              placeholder={t('Rechercher un contrat, un partenaire…')}
              placeholderTextColor={couleurs.texteDoux}
              value={recherche}
              onChangeText={setRecherche}
              style={styles.input}
            />
          </View>
          <FiltreDomaines domaines={domainesPresents} valeur={filtreDomaine} onChange={setFiltreDomaine} />
          <LienExport types={['contrats']} />
          <DoublonsExistants />
          {espaceActif === 'pro' && (
            <Pressable onPress={() => router.push('/echeancier')} style={[styles.carte, styles.ligne]}>
              <Ionicons name="business-outline" size={20} color="#0F766E" />
              <Text style={[styles.carteTitre, { flex: 1 }]}>{t('Échéances par service')}</Text>
              <Ionicons name="chevron-forward" size={18} color={couleurs.texteDoux} />
            </Pressable>
          )}
          {budget.enCours.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Mes abonnements')}
              onPress={() => router.push('/abonnements')}
              style={[styles.carte, styles.ligne]}
            >
              <Ionicons name="wallet-outline" size={20} color={couleurs.primaire} />
              <View style={{ flex: 1 }}>
                <Text style={styles.carteTitre}>
                  {t('{mensuel} / mois · {annuel} / an', { mensuel: formatMontant(budget.mensuel), annuel: formatMontant(budget.annuel) })}
                </Text>
                <Text style={styles.carteSousTitre}>
                  {budget.aDecider.length > 0
                    ? budget.aDecider.length > 1
                      ? t('{n} contrats à décider bientôt', { n: budget.aDecider.length })
                      : t('{n} contrat à décider bientôt', { n: budget.aDecider.length })
                    : t('Mes abonnements en détail')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={couleurs.texteDoux} />
            </Pressable>
          )}
          </View>
        }
        renderItem={({ item: { c, statut } }) => (
          <Carte accent={COULEURS_STATUT[statut]} onPress={() => router.push(`/contrat/${c.id}`)}>
            <View style={styles.ligne}>
              <Text style={[styles.carteTitre, { flex: 1 }]}>{c.nom}</Text>
              <Badge texte={t(LIBELLES_STATUT[statut])} couleur={COULEURS_STATUT[statut]} />
            </View>
            <SocieteSiGroupe societeId={c.societeId} />
            <PastilleCategorie code={c.categorie} />
            {!!c.partenaire && <Text style={styles.carteSousTitre}>{c.partenaire}</Text>}
            {!!(c.service || c.responsable) && (
              <Text style={[styles.carteSousTitre, { color: '#0F766E' }]}>
                {[c.service, c.responsable && t('suivi par {nom}', { nom: c.responsable })].filter(Boolean).join(' · ')}
              </Text>
            )}
            <Text style={styles.carteSousTitre}>
              {c.montant != null ? `${formatMontant(c.montant)}${t(SUFFIXE[c.periodicite])} · ` : ''}
              {c.dateFin ? t('fin le {date}', { date: formatDate(c.dateFin) }) : t('sans date de fin')}
            </Text>
            {statut === 'a_surveiller' && enjeuContrat(c)?.montant != null && (
              <Text style={[styles.carteSousTitre, { color: couleurs.attention, fontWeight: '600' }]}>{enjeuContrat(c)!.texte}</Text>
            )}
          </Carte>
        )}
        ListEmptyComponent={
          <Vide
            icone="document-text-outline"
            texte={q ? t('Aucun contrat ne correspond.') : t('Aucun contrat.\nAppuyez sur + pour en ajouter un.')}
          />
        }
      />
      <BoutonScanner onPress={() => router.push('/capture')} />
      <BoutonAjout label={t('Nouveau contrat')} onPress={() => router.push('/contrat/nouveau')} />
    </View>
  );
}
