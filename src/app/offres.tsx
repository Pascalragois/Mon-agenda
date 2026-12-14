import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { Badge, Bouton, Carte, styles, Titre, Vide } from '@/components/ui';
import { chargerOffresDomaine, type Offre } from '@/lib/api';
import { domainesAcceptes } from '@/lib/consentement';
import { dateLimiteResiliation, formatMontant } from '@/lib/contrats';
import { formatDate } from '@/lib/dates';
import { categorie as infoCategorie, domaine, domainesAvecOffres } from '@/lib/nomenclature';
import { estControle } from '@/lib/controles';
import { useStore } from '@/lib/store';

/** Offres partenaires, rangées par domaine de la nomenclature, pour les seuls domaines acceptés. */
export default function Offres() {
  const { profil, espaces, tout } = useStore();
  const acceptes = domainesAcceptes(profil);
  const domaines = domainesAvecOffres(espaces).filter((d) => acceptes.includes(d.code));
  const [offres, setOffres] = useState<Record<string, Offre[]>>({});
  const [erreur, setErreur] = useState(false);
  const cle = acceptes.join(',');

  useEffect(() => {
    let annule = false;
    Promise.all(cle.split(',').filter(Boolean).map(async (d) => [d, await chargerOffresDomaine(d)] as const))
      .then((r) => !annule && setOffres(Object.fromEntries(r)))
      .catch(() => !annule && setErreur(true));
    return () => {
      annule = true;
    };
  }, [cle]);

  if (!domaines.length) {
    return (
      <View style={styles.ecran}>
        <Vide icone="pricetags-outline" texte={'Vous ne recevez aucune offre.\nChoisissez des domaines dans votre profil.'} />
        <View style={{ paddingHorizontal: 16 }}>
          <Bouton label="Choisir mes domaines" onPress={() => router.push('/profil')} />
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={styles.liste}>
      {erreur && <Text style={{ color: couleurs.danger }}>Offres indisponibles : serveur injoignable.</Text>}
      {domaines.map((d) => {
        const mesContrats = tout.contrats.filter((c) => domaine(c.categorie).code === d.code);
        const mesControles = tout.alertes.filter((a) => !a.terminee && estControle(a.categorie) && domaine(a.categorie).code === d.code);
        const liste = offres[d.code] ?? [];
        return (
          <View key={d.code} style={{ gap: 8 }}>
            <View style={[styles.ligne, { marginTop: 8 }]}>
              <Ionicons name={d.icone as keyof typeof Ionicons.glyphMap} size={18} color={d.couleur} />
              <Titre>{d.libelle}</Titre>
            </View>
            {mesContrats.map((c) => {
              const limite = dateLimiteResiliation(c);
              return (
                <Text key={c.id} style={[styles.carteSousTitre, { paddingHorizontal: 4 }]} onPress={() => router.push(`/contrat/${c.id}`)}>
                  Votre contrat : {c.nom}
                  {limite ? ` · à résilier avant le ${formatDate(limite.toISOString())}` : ''}
                </Text>
              );
            })}
            {mesControles.map((a) => (
              <Text key={a.id} style={[styles.carteSousTitre, { paddingHorizontal: 4 }]} onPress={() => router.push(`/alerte/${a.id}`)}>
                Votre contrôle : {a.titre} · avant le {formatDate(a.date)}
                {a.organisme ? ` (actuellement ${a.organisme})` : ''}
              </Text>
            ))}
            {liste.length === 0 && <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>Pas d&apos;offre pour le moment.</Text>}
            {liste.map((o) => (
              <Carte key={o.id} accent={d.couleur} onPress={o.lien ? () => Linking.openURL(o.lien!) : undefined}>
                <View style={styles.ligne}>
                  <Text style={[styles.carteTitre, { flex: 1 }]}>{o.titre}</Text>
                  {o.demo && <Badge texte="Démo" couleur={couleurs.texteDoux} />}
                </View>
                <Text style={styles.carteSousTitre}>
                  {infoCategorie(o.categorie).libelle} · {o.partenaire}
                  {o.prixMensuel != null ? ` · ${formatMontant(o.prixMensuel)}/mois` : ''}
                </Text>
                <Text style={styles.carteSousTitre}>{o.argument}</Text>
              </Carte>
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}
