import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Share, Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { Badge, Bouton, Carte, Choix, styles, Titre, Vide } from '@/components/ui';
import { COULEURS_STATUT, coutAnnuel, dateLimiteResiliation, formatMontant, LIBELLES_STATUT, statutContrat } from '@/lib/contrats';
import { formatDate, joursAvant, libelleEcheance } from '@/lib/dates';
import { categorie as infoCategorie } from '@/lib/nomenclature';
import { bilan, COULEURS_ETAT, etatControle, LIBELLES_ETAT, libelleTaux, pageRegistre } from '@/lib/conformite';
import { partagerPdf } from '@/lib/impression';
import { useStore } from '@/lib/store';
import { estControle, libellePeriodicite } from '@/lib/controles';
import type { Alerte, Contrat } from '@/lib/types';

type Filtre = 'tous' | 'mes_services' | 'moi';
const SANS_SERVICE = 'Sans service';

const limiteISO = (c: Contrat) => dateLimiteResiliation(c)?.toISOString() ?? null;

/** Registre des contrats et des contrôles obligatoires de l'entreprise, rangés par service, avec les prochaines dates limites. */
export default function Echeancier() {
  const { tout, equipe, profil } = useStore();
  const [filtre, setFiltre] = useState<Filtre>('tous');

  const garder = (f: { responsable?: string; service?: string }) =>
    filtre === 'moi'
      ? f.responsable === equipe?.pseudo
      : filtre === 'mes_services'
        ? !!f.service && !!equipe?.mesServices.includes(f.service)
        : true;
  const contrats = tout.contrats
    .filter((c) => c.espace === 'pro' && statutContrat(c) !== 'expire')
    .filter(garder)
    .sort((a, b) => (limiteISO(a) ?? '9').localeCompare(limiteISO(b) ?? '9'));
  const controles = tout.alertes
    .filter((a) => a.espace === 'pro' && !a.terminee && estControle(a.categorie))
    .filter(garder)
    .sort((a, b) => a.date.localeCompare(b.date));

  const services = [...(equipe?.services ?? []), SANS_SERVICE];
  const serviceDe = (f: { service?: string }) => (f.service && services.includes(f.service) ? f.service : SANS_SERVICE);
  const groupes = services
    .map((s) => ({ service: s, liste: contrats.filter((c) => serviceDe(c) === s), controles: controles.filter((a) => serviceDe(a) === s) }))
    .filter((g) => g.liste.length + g.controles.length > 0)
    .map((g) => ({ ...g, bilan: bilan(g.controles) }));
  const global = bilan(controles);
  const libelleFiltre = filtre === 'moi' ? `Suivis par ${equipe?.pseudo ?? 'moi'}` : filtre === 'mes_services' ? 'Mes services' : 'Toute l’entreprise';
  const exporterPdf = () =>
    partagerPdf(
      pageRegistre({
        entreprise: profil.entreprise,
        filtre: libelleFiltre,
        groupes: groupes.map((g) => ({ service: g.service, contrats: g.liste, controles: g.controles, bilan: g.bilan })),
      }),
      'Registre des contrôles et contrats',
    ).catch(() => undefined);
  const budget = contrats.reduce((t, c) => t + coutAnnuel(c), 0);
  const sous90 = contrats.filter((c) => {
    const l = limiteISO(c);
    return l && joursAvant(l) >= 0 && joursAvant(l) <= 90;
  }).length;

  const exporter = () => {
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lignes = [
      ['Type', 'Service', 'Contrat / contrôle', 'Catégorie', 'Fournisseur / organisme', 'Référence / équipement', 'Montant', 'Périodicité', 'Coût annuel', 'Échéance', 'Résilier avant', 'Suivi par'],
      ...contrats.map((c) => [
        'Contrat',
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
      ...controles.map((a: Alerte) => [
        'Contrôle',
        a.service ?? '',
        a.titre,
        infoCategorie(a.categorie).libelle,
        a.organisme ?? '',
        a.equipement ?? '',
        '',
        libellePeriodicite(a.periodiciteMois),
        '',
        a.date.slice(0, 10),
        '',
        a.responsable ?? '',
      ]),
    ];
    Share.share({ title: 'Registre des contrats et contrôles', message: lignes.map((l) => l.map(q).join(';')).join('\n') }).catch(() => undefined);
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
      {controles.length > 0 && (
        <Carte accent={global.retard ? COULEURS_ETAT.retard : global.bientot ? COULEURS_ETAT.bientot : COULEURS_ETAT.ok}>
          <Text style={styles.carteSousTitre}>Conformité des contrôles obligatoires</Text>
          <Text accessibilityLabel="Taux de conformité" style={{ fontSize: 30, fontWeight: '800', color: couleurs.texte }}>
            {libelleTaux(global)}
          </Text>
          <View style={[styles.ligne, { flexWrap: 'wrap' }]}>
            {(['retard', 'bientot', 'ok'] as const).map((e) => (
              <Badge key={e} texte={`${global[e]} ${LIBELLES_ETAT[e].toLowerCase()}`} couleur={COULEURS_ETAT[e]} />
            ))}
          </View>
          {groupes
            .filter((g) => g.bilan.total > 0)
            .map((g) => (
              <View key={g.service} style={[styles.ligne, { justifyContent: 'space-between' }]}>
                <Text style={[styles.carteSousTitre, { color: couleurs.texte, flex: 1 }]}>{g.service}</Text>
                <Text style={[styles.carteSousTitre, { color: g.bilan.retard ? COULEURS_ETAT.retard : g.bilan.bientot ? COULEURS_ETAT.bientot : COULEURS_ETAT.ok, fontWeight: '600' }]}>
                  {libelleTaux(g.bilan)}
                  {g.bilan.retard ? ` · ${g.bilan.retard} en retard` : ''}
                </Text>
              </View>
            ))}
        </Carte>
      )}
      <Carte>
        <Text style={styles.carteTitre}>
          {contrats.length} contrat(s) · {formatMontant(budget)} / an
        </Text>
        <Text style={[styles.carteSousTitre, sous90 > 0 && { color: couleurs.attention }]}>
          {sous90} date(s) limite(s) de résiliation dans les 90 jours
        </Text>
      </Carte>
      {groupes.length === 0 && (
        <Vide icone="business-outline" texte={'Aucun contrat ni contrôle Pro.\nScannez un contrat ou un rapport de contrôle depuis l’accueil.'} />
      )}
      {groupes.map((g) => (
        <View key={g.service} style={{ gap: 8 }}>
          <Titre>
            {g.service} · {g.liste.length} contrat(s) · {formatMontant(g.liste.reduce((t, c) => t + coutAnnuel(c), 0))} / an
            {g.controles.length > 0 ? ` · ${g.controles.length} contrôle(s)` : ''}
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
          {g.controles.map((a) => {
            const etat = etatControle(a);
            const dernier = a.historique?.[a.historique.length - 1];
            return (
              <Carte key={a.id} accent={COULEURS_ETAT[etat]} onPress={() => router.push(`/alerte/${a.id}`)}>
                <View style={styles.ligne}>
                  <Text style={[styles.carteTitre, { flex: 1 }]}>{a.titre}</Text>
                  <Badge texte={etat === 'retard' ? `En retard (${-joursAvant(a.date)} j)` : LIBELLES_ETAT[etat]} couleur={COULEURS_ETAT[etat]} />
                </View>
                <Text style={styles.carteSousTitre}>
                  {[infoCategorie(a.categorie).libelle, a.organisme, libellePeriodicite(a.periodiciteMois)].filter(Boolean).join(' · ')}
                </Text>
                <Text style={[styles.carteSousTitre, { color: couleurs.texte }]}>
                  Prochain contrôle avant le {formatDate(a.date)} ({libelleEcheance(a.date)})
                </Text>
                {(dernier || a.dernierControle) && (
                  <Text style={styles.carteSousTitre}>
                    Dernier fait le {formatDate(dernier?.fait ?? a.dernierControle!)}
                    {dernier?.par ? ` par ${dernier.par}` : ''}
                  </Text>
                )}
                <Text style={styles.carteSousTitre}>Suivi par {a.responsable ?? 'personne'}</Text>
              </Carte>
            );
          })}
        </View>
      ))}
      {contrats.length + controles.length > 0 && (
        <>
          <Bouton label="Registre en PDF (impression, envoi)" onPress={exporterPdf} />
          <Bouton label="Exporter le registre (CSV, tableur)" variante="secondaire" onPress={exporter} />
        </>
      )}
    </ScrollView>
  );
}
