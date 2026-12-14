import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { ChampDate } from '@/components/ChampDate';
import { ChoixCategorie } from '@/components/ChoixCategorie';
import { BandeauEspace } from '@/components/SelecteurEspace';
import { confirmer } from '@/components/confirmer';
import { Documents } from '@/components/Documents';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Choix, Formulaire, Interrupteur, styles } from '@/components/ui';
import { partagerParticipation } from '@/lib/api';
import { notesDepuisExtraction } from '@/lib/brouillon';
import { ajouterAuCalendrier, lienEtNotes } from '@/lib/calendrier';
import { depuisDateExtraite, formatDate, formatDateHeure, nouvelId } from '@/lib/dates';
import { supprimerFichier } from '@/lib/documents';
import { empreinteEvenement } from '@/lib/evenements';
import { categorie as infoCategorie, domaine } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';
import type { Alerte, DocumentJoint, Priorite } from '@/lib/types';

function dateParDefaut() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d;
}

/** Valeurs initiales : alerte existante, sinon document analysé, sinon vide. */
function initial(existant: Alerte | undefined, brouillon: ReturnType<typeof useStore>['brouillon']): Alerte {
  if (existant) return existant;
  const e = brouillon?.extraction;
  return {
    id: nouvelId(),
    titre: e?.titre ?? '',
    date: (depuisDateExtraite(e?.date) ?? dateParDefaut()).toISOString(),
    // Document scanné : prévenir la veille ; alerte saisie à la main : à l'heure indiquée
    rappelMinutes: e ? 1440 : 0,
    priorite: 'normale',
    notes: e ? notesDepuisExtraction(e) : '',
    terminee: false,
    categorie: e?.categorie ?? 'DIV-AUT',
    documents: brouillon ? [brouillon.document] : [],
    lieu: e?.lieu ?? '',
    organisateurs: e?.organisateurs ?? [],
    dateLimiteReponse: e?.date_limite_reponse ?? null,
    partagerParticipation: false,
  };
}

export default function FormulaireAlerte() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tout, espaceActif, profil, brouillon, setBrouillon, enregistrerAlerte, supprimerAlerte } = useStore();
  const existant = tout.alertes.find((a) => a.id === id);
  const espace = existant?.espace ?? espaceActif;
  const depart = initial(existant, id === 'nouveau' ? brouillon : null);
  const [idNouveau] = useState(() => depart.id); // identifiant stable d'une nouvelle fiche

  const [titre, setTitre] = useState(depart.titre);
  const [date, setDate] = useState(new Date(depart.date));
  const [priorite, setPriorite] = useState<Priorite>(depart.priorite);
  const [rappel, setRappel] = useState(depart.rappelMinutes ?? 0);
  const [notes, setNotes] = useState(depart.notes);
  const [terminee, setTerminee] = useState(depart.terminee);
  const [categorie, setCategorie] = useState(depart.categorie ?? 'DIV-AUT');
  const [documents, setDocuments] = useState<DocumentJoint[]>(depart.documents ?? []);
  const [lieu, setLieu] = useState(depart.lieu ?? '');
  const [organisateurs, setOrganisateurs] = useState((depart.organisateurs ?? []).join(', '));
  const [partager, setPartager] = useState(depart.partagerParticipation ?? false);
  const [autresInvites, setAutresInvites] = useState<{ pseudo: string }[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Le brouillon a été consommé par ce formulaire
  useEffect(() => () => setBrouillon(null), [setBrouillon]);

  const estEvenement = domaine(categorie).nature === 'evenement';

  const construire = (): Alerte => ({
    id: existant?.id ?? idNouveau,
    titre: titre.trim(),
    date: date.toISOString(),
    priorite,
    notes: notes.trim(),
    terminee,
    rappelMinutes: rappel,
    categorie,
    documents,
    lieu: lieu.trim(),
    organisateurs: organisateurs.split(',').map((s) => s.trim()).filter(Boolean),
    dateLimiteReponse: depart.dateLimiteReponse ?? null,
    partagerParticipation: estEvenement && partager,
    espace,
    notificationId: existant?.notificationId,
  });

  // Récupère les autres invités qui partagent aussi leur participation
  const synchroniserParticipation = async (alerte: Alerte, partage: boolean) => {
    const empreinte = await empreinteEvenement(alerte);
    if (!empreinte) {
      if (partage) setMessage('Indiquez les organisateurs (ex. les mariés) pour retrouver les autres invités.');
      return;
    }
    try {
      const autres = await partagerParticipation({
        empreinte,
        appareilId: profil.appareilId,
        pseudo: profil.pseudo || profil.prenom,
        partager: partage,
      });
      setAutresInvites(partage ? autres : null);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Serveur indisponible.');
    }
  };

  // À l'ouverture d'un événement déjà partagé : afficher les autres invités
  useEffect(() => {
    if (!existant?.partagerParticipation) return;
    let annule = false;
    empreinteEvenement(existant)
      .then((empreinte) =>
        empreinte
          ? partagerParticipation({ empreinte, appareilId: profil.appareilId, pseudo: profil.pseudo || profil.prenom, partager: true })
          : null,
      )
      .then((autres) => !annule && autres && setAutresInvites(autres))
      .catch(() => undefined);
    return () => {
      annule = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enregistrer = async () => {
    const alerte = construire();
    await enregistrerAlerte(alerte);
    if (estEvenement && (partager || existant?.partagerParticipation)) {
      await synchroniserParticipation(alerte, partager);
    }
    router.back();
  };

  const supprimer = async () => {
    if (!existant) return;
    if (await confirmer('Supprimer cette alerte ?', existant.titre)) {
      if (existant.partagerParticipation) await synchroniserParticipation(existant, false);
      existant.documents?.forEach(supprimerFichier);
      await supprimerAlerte(existant.id);
      router.back();
    }
  };

  const versCalendrier = async () => {
    const alerte = construire();
    await enregistrerAlerte(alerte); // la fiche doit exister pour que le lien du calendrier l'ouvre
    const { url, notes: notesAgenda } = lienEtNotes(`/alerte/${alerte.id}`, alerte.notes, alerte.documents);
    const ok = await ajouterAuCalendrier({
      titre: alerte.titre,
      debut: date,
      lieu: alerte.lieu || undefined,
      notes: notesAgenda,
      url,
      rappelMinutesAvant: rappel,
      espace,
    });
    setMessage(ok ? 'Ajouté au calendrier du téléphone.' : "Impossible d'accéder au calendrier.");
  };

  const pseudoManquant = !(profil.pseudo || profil.prenom);

  return (
    <Formulaire>
      <Stack.Screen options={{ title: existant ? "Modifier l'alerte" : estEvenement ? 'Nouvel événement' : 'Nouvelle alerte' }} />
      <BandeauEspace espace={espace} />
      {brouillon && !existant && (
        <Carte accent={couleurs.primaire}>
          <Text style={styles.carteSousTitre}>
            Pré-rempli à partir du document ({infoCategorie(categorie).libelle}). Vérifiez avant d&apos;enregistrer.
          </Text>
        </Carte>
      )}
      <Champ label="Titre *" value={titre} onChangeText={setTitre} placeholder="Ex. Mariage de Julie et Marc" autoFocus={!existant && !brouillon} />
      <ChoixCategorie valeur={categorie} onChange={setCategorie} />
      <ChampDate label={estEvenement ? "Date de l'événement" : 'Échéance (à faire / à rendre pour le)'} valeur={date} onChange={setDate} />
      <Choix<number>
        label="Me prévenir"
        valeur={rappel}
        onChange={setRappel}
        options={[
          { valeur: 0, libelle: "À l'heure" },
          { valeur: 60, libelle: '1 h avant' },
          { valeur: 1440, libelle: 'La veille' },
          { valeur: 2880, libelle: '2 jours avant' },
          { valeur: 10080, libelle: '1 semaine avant' },
        ]}
      />
      {rappel > 0 && (
        <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
          Notification le {formatDateHeure(new Date(date.getTime() - rappel * 60000).toISOString())}
        </Text>
      )}

      {estEvenement && (
        <>
          <Champ label="Lieu" value={lieu} onChangeText={setLieu} placeholder="Mairie, salle, adresse…" />
          <Champ
            label="Organisateurs (séparés par des virgules)"
            value={organisateurs}
            onChangeText={setOrganisateurs}
            placeholder="Ex. Julie Martin, Marc Durand"
          />
          {depart.dateLimiteReponse && (
            <Carte accent={couleurs.attention}>
              <Text style={styles.carteSousTitre}>Réponse attendue avant le {formatDate(depart.dateLimiteReponse)}</Text>
            </Carte>
          )}
          <Interrupteur label="Voir qui d'autre y va" valeur={partager} onChange={setPartager} />
          {partager && (
            <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
              {pseudoManquant
                ? 'Renseignez un pseudo dans votre profil pour apparaître aux autres invités.'
                : `Les autres invités qui ont activé cette option verront « ${profil.pseudo || profil.prenom} » et vous verrez les leurs. Ni le lieu ni les noms des organisateurs ne sont envoyés.`}
            </Text>
          )}
          {autresInvites && (
            <Carte accent="#DB2777">
              <View style={styles.ligne}>
                <Ionicons name="people-outline" size={20} color="#DB2777" />
                <Text style={styles.carteTitre}>
                  {autresInvites.length === 0
                    ? "Aucun autre invité sur l'app pour l'instant"
                    : `${autresInvites.length} autre(s) invité(s) sur l'app`}
                </Text>
              </View>
              {autresInvites.map((a, i) => (
                <Text key={i} style={styles.carteSousTitre}>
                  • {a.pseudo}
                </Text>
              ))}
            </Carte>
          )}
        </>
      )}

      <Choix<Priorite>
        label="Priorité"
        valeur={priorite}
        onChange={setPriorite}
        options={[
          { valeur: 'basse', libelle: 'Basse' },
          { valeur: 'normale', libelle: 'Normale' },
          { valeur: 'haute', libelle: 'Haute' },
        ]}
      />
      <Champ label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Documents documents={documents} onRetirer={(d) => setDocuments((l) => l.filter((x) => x.id !== d.id))} />
      {existant && <Interrupteur label="Terminée" valeur={terminee} onChange={setTerminee} />}
      {message && <Text style={{ color: couleurs.texteDoux, paddingHorizontal: 4 }}>{message}</Text>}
      <Bouton label="Enregistrer" onPress={enregistrer} desactive={!titre.trim()} />
      {Platform.OS !== 'web' && <Bouton label="Ajouter à l'agenda du téléphone (avec le document)" variante="secondaire" onPress={versCalendrier} />}
      {existant && <Bouton label="Supprimer" variante="danger" onPress={supprimer} />}
    </Formulaire>
  );
}
