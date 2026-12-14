import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Share, Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { Badge, Bouton, Carte, Choix, styles, Titre, Vide } from '@/components/ui';
import { COULEURS_STATUT, coutAnnuel, dateLimiteResiliation, formatMontant, LIBELLES_STATUT, statutContrat } from '@/lib/contrats';
import { formatDate, joursAvant, libelleEcheance } from '@/lib/dates';
import { categorie as infoCategorie } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';
import type { Contrat } from '@/lib/types';

type Filtre = 'tous' | 'mes_services' | 'moi';
const SANS_SERVICE = 'Sans service';

const limiteISO = (c: Contrat) => dateLimiteResiliation(c)?.toISOString() ?? null;

/** Registre des contrats de l'entreprise, rangés par service, avec les prochaines dates limites. */
export default function Echeancier() {
  const { tout, equipe } = useStore();
  const [filtre, setFiltre] = useState<Filtre>('tous');

  const contrats = tout.contrats
    .filter((c) => c.espace === 'pro' && statutContrat(c) !== 'expire')
    .filter((c) =>
      filtre === 'moi'
        ? c.responsable === equipe?.pseudo
        : filtre === 'mes_services'
          ? !!c.service && !!equipe?.mesServices.includes(c.service)
          : true,
    )
    .sort((a, b) => (limiteISO(a) ?? '9').localeCompare(limiteISO(b) ?? '9'));

  const services = [...(equipe?.services ?? []), SANS_SERVICE];
  const groupes = services
    .map((s) => ({ service: s, liste: contrats.filter((c) => (c.service && services.includes(c.service) ? c.service : SANS_SERVICE) === s) }))
    .filter((g) => g.liste.length > 0);
  const budget = contrats.reduce((t, c) => t + coutAnnuel(c), 0);
  const sous90 = contrats.filter((c) => {
    const l = limiteISO(c);
    return l && joursAvant(l) >= 0 && joursAvant(l) <= 90;
  }).length;

  const exporter = () => {
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lignes = [
      ['Service', 'Contrat', 'Catégorie', 'Fournisseur', 'Référence', 'Montant', 'Périodicité', 'Coût annuel', 'Échéance', 'Résilier avant', 'Suivi par'],
      ...contrats.map((c) => [
        c.service ?? '',
        c.nom,
        infoCategorie(c.categorie).libelle,
        c.partenaire,
        c.reference,
        c.montant ?? '',
        c.periodicite,
        coutAnnuel(c).toFixed(2),
        c.dateFin?.slice(0, 10) ?? '',
        limiteISO(c)?.slice(0, 10) ?? '',
        c.responsable ?? '',
      ]),
    ];
    Share.share({ title: 'Registre des contrats', message: lignes.map((l) => l.map(q).join(';')).join('\n') }).catch(() => undefined);
  };

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={styles.liste}>
      {equipe && (
        <Choix<Filtre>
          label="Afficher"
          valeur={filtre}
          onChange={setFiltre}
          options={[
            { valeur: 'tous', libelle: 'Toute l’entreprise' },
            { valeur: 'mes_services', libelle: 'Mes services' },
            { valeur: 'moi', libelle: 'Suivis par moi' },
          ]}
        />
      )}
      <Carte>
        <Text style={styles.carteTitre}>
          {contrats.length} contrat(s) · {formatMontant(budget)} / an
        </Text>
        <Text style={[styles.carteSousTitre, sous90 > 0 && { color: couleurs.attention }]}>
          {sous90} date(s) limite(s) de résiliation dans les 90 jours
        </Text>
      </Carte>
      {groupes.length === 0 && <Vide icone="business-outline" texte={'Aucun contrat Pro.\nScannez un contrat depuis l’accueil.'} />}
      {groupes.map((g) => (
        <View key={g.service} style={{ gap: 8 }}>
          <Titre>
            {g.service} · {g.liste.length} · {formatMontant(g.liste.reduce((t, c) => t + coutAnnuel(c), 0))} / an
          </Titre>
          {g.liste.map((c) => {
            const statut = statutContrat(c);
            const l = limiteISO(c);
            return (
              <Carte key={c.id} accent={COULEURS_STATUT[statut]} onPress={() => router.push(`/contrat/${c.id}`)}>
                <View style={styles.ligne}>
                  <Text style={[styles.carteTitre, { flex: 1 }]}>{c.nom}</Text>
                  <Badge texte={LIBELLES_STATUT[statut]} couleur={COULEURS_STATUT[statut]} />
                </View>
                <Text style={styles.carteSousTitre}>
                  {[c.partenaire, c.montant != null ? formatMontant(coutAnnuel(c)) + ' / an' : ''].filter(Boolean).join(' · ')}
                </Text>
                <Text style={[styles.carteSousTitre, { color: couleurs.texte }]}>
                  {l ? `Résilier avant le ${formatDate(l)} (${libelleEcheance(l)})` : 'Sans date limite'}
                </Text>
                <Text style={styles.carteSousTitre}>Suivi par {c.responsable ?? 'personne'}</Text>
              </Carte>
            );
          })}
        </View>
      ))}
      {contrats.length > 0 && <Bouton label="Exporter le registre (CSV)" variante="secondaire" onPress={exporter} />}
    </ScrollView>
  );
}
