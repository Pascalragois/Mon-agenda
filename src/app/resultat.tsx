import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { PastilleCategorie } from '@/components/ChoixCategorie';
import { BandeauEspace } from '@/components/SelecteurEspace';
import { couleurs } from '@/components/theme';
import { Badge, Bouton, Carte, styles } from '@/components/ui';
import { alerteDepuisBrouillon, contratDepuisBrouillon, rendezVousDepuisBrouillon } from '@/lib/brouillon';
import { offresAcceptees } from '@/lib/consentement';
import { dateLimiteResiliation, formatMontant } from '@/lib/contrats';
import { ajouterJours, formatDate, formatDateHeure, libelleEcheance } from '@/lib/dates';
import { categorie as infoCategorie, domaine } from '@/lib/nomenclature';
import { synchroniserLead } from '@/lib/offres';
import { useStore } from '@/lib/store';

type Icone = keyof typeof Ionicons.glyphMap;

function Ligne({ icone, texte, fort, couleur }: { icone: Icone; texte: string; fort?: boolean; couleur?: string }) {
  return (
    <View style={[styles.ligne, { alignItems: 'flex-start', paddingVertical: 4 }]}>
      <Ionicons name={icone} size={20} color={couleur ?? couleurs.texteDoux} style={{ marginTop: 1 }} />
      <Text style={{ flex: 1, fontSize: fort ? 17 : 15, fontWeight: fort ? '700' : '400', color: couleur ?? couleurs.texte }}>{texte}</Text>
    </View>
  );
}

const SUFFIXE = { mensuel: ' / mois', trimestriel: ' / trimestre', annuel: ' / an', unique: '' } as const;

/** Ce que le lecteur a compris du document, et l'alerte qui sera créée : un geste pour enregistrer. */
export default function Resultat() {
  const { brouillon, setBrouillon, setAnnonce, espaceActif, espaces, profil, enregistrerContrat, enregistrerAlerte, enregistrerRendezVous } = useStore();
  const versFormulaire = useRef(false);
  const [enCours, setEnCours] = useState(false);

  // Fermé sans « Modifier » : le brouillon ne doit pas pré-remplir une prochaine fiche
  useEffect(
    () => () => {
      if (!versFormulaire.current) setBrouillon(null);
    },
    [setBrouillon],
  );

  if (!brouillon) return <Redirect href="/" />;
  const e = brouillon.extraction;
  const nomDomaine = domaine(e.categorie).libelle;

  let lignes: { icone: Icone; texte: string; fort?: boolean; couleur?: string }[] = [];
  let enregistrer: () => Promise<void>;
  let cible: '/contrat/nouveau' | '/alerte/nouveau' | '/rendez-vous/nouveau';

  if (e.nature === 'contrat') {
    const c = contratDepuisBrouillon(brouillon, espaceActif, true);
    c.recevoirOffres = infoCategorie(c.categorie).comparable && offresAcceptees(profil, c.categorie);
    const limite = dateLimiteResiliation(c);
    cible = '/contrat/nouveau';
    if (c.partenaire) lignes.push({ icone: 'business-outline', texte: c.partenaire });
    if (c.montant != null) lignes.push({ icone: 'wallet-outline', texte: formatMontant(c.montant) + SUFFIXE[c.periodicite] });
    if (c.dateFin) lignes.push({ icone: 'calendar-outline', texte: `Échéance : ${formatDate(c.dateFin)}${e.contrat?.reconduction_tacite ? ' (reconduction tacite)' : ''}` });
    if (limite) {
      lignes.push({ icone: 'alarm-outline', texte: `À résilier avant le ${formatDate(limite.toISOString())} (${libelleEcheance(limite.toISOString())})`, fort: true, couleur: couleurs.attention });
      lignes.push({ icone: 'notifications-outline', texte: `Je vous préviens le ${formatDate(ajouterJours(limite.toISOString(), -7).toISOString())}, 7 jours avant` });
    } else {
      lignes.push({ icone: 'checkmark-circle-outline', texte: 'Pas de date limite trouvée : résiliable à tout moment, ou échéance à compléter (Modifier).', couleur: couleurs.succes });
    }
    if (c.recevoirOffres) lignes.push({ icone: 'pricetags-outline', texte: `Offres « ${nomDomaine} » activées : des partenaires pourront vous proposer mieux.`, couleur: couleurs.succes });
    enregistrer = async () => {
      await enregistrerContrat(c);
      await synchroniserLead(c, undefined, profil);
    };
  } else if (e.nature === 'rendez_vous') {
    const r = rendezVousDepuisBrouillon(brouillon, espaceActif);
    cible = '/rendez-vous/nouveau';
    lignes = [
      { icone: 'calendar-outline', texte: formatDateHeure(r.date), fort: true },
      ...(r.lieu ? [{ icone: 'location-outline' as Icone, texte: r.lieu }] : []),
      { icone: 'notifications-outline', texte: 'Rappel 30 minutes avant' },
    ];
    enregistrer = () => enregistrerRendezVous(r);
  } else {
    const a = alerteDepuisBrouillon(brouillon, espaceActif);
    cible = '/alerte/nouveau';
    const avecHeure = /T\d{2}:\d{2}/.test(e.date ?? '');
    lignes = [
      {
        icone: 'calendar-outline',
        texte: `${e.nature === 'rappel' ? 'À faire pour le ' : ''}${avecHeure ? formatDateHeure(a.date) : formatDate(a.date)}`,
        fort: true,
      },
      ...(a.lieu ? [{ icone: 'location-outline' as Icone, texte: a.lieu }] : []),
      ...(a.dateLimiteReponse ? [{ icone: 'mail-outline' as Icone, texte: `Répondre avant le ${formatDate(a.dateLimiteReponse)}` }] : []),
      { icone: 'notifications-outline', texte: 'Rappel la veille' },
    ];
    enregistrer = () => enregistrerAlerte(a);
  }

  const valider = async () => {
    setEnCours(true);
    await enregistrer();
    setBrouillon(null);
    setAnnonce(`« ${e.titre} » est dans votre agenda.`);
    router.back();
  };

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={styles.liste}>
      {espaces.length > 1 && <BandeauEspace espace={espaceActif} />}
      <View style={[styles.ligne, { flexWrap: 'wrap' }]}>
        {e.fournisseur ? (
          <Badge texte={`Document ${e.fournisseur} reconnu`} couleur={couleurs.succes} />
        ) : (
          <Badge texte="Document lu" couleur={couleurs.primaire} />
        )}
        {e.moteur === 'local' && <Badge texte="Lecture rapide" couleur={couleurs.texteDoux} />}
      </View>
      <Carte accent={domaine(e.categorie).couleur}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: couleurs.texte }}>{e.titre}</Text>
        <PastilleCategorie code={e.categorie} />
        <View style={{ marginTop: 8 }}>
          {lignes.map((l, i) => (
            <Ligne key={i} {...l} />
          ))}
        </View>
      </Carte>
      {e.points_a_verifier.length > 0 && (
        <Carte accent={couleurs.attention}>
          <Text style={styles.carteTitre}>À vérifier</Text>
          {e.points_a_verifier.map((p, i) => (
            <Text key={i} style={styles.carteSousTitre}>
              • {p}
            </Text>
          ))}
        </Carte>
      )}
      <Bouton label={enCours ? 'Enregistrement…' : 'Enregistrer et me prévenir'} onPress={valider} desactive={enCours} />
      <Bouton
        label="Modifier avant d'enregistrer"
        variante="secondaire"
        onPress={() => {
          versFormulaire.current = true;
          router.replace(cible);
        }}
      />
    </ScrollView>
  );
}
