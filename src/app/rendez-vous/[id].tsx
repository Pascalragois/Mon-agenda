import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useState } from 'react';

import { ChampDate } from '@/components/ChampDate';
import { confirmer } from '@/components/confirmer';
import { Bouton, Champ, Choix, Formulaire } from '@/components/ui';
import { nouvelId } from '@/lib/dates';
import { useStore } from '@/lib/store';

function dateParDefaut() {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return d;
}

export default function FormulaireRendezVous() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { rendezVous, enregistrerRendezVous, supprimerRendezVous } = useStore();
  const existant = rendezVous.find((r) => r.id === id);

  const [titre, setTitre] = useState(existant?.titre ?? '');
  const [date, setDate] = useState(existant ? new Date(existant.date) : dateParDefaut());
  const [duree, setDuree] = useState(existant?.dureeMinutes ?? 60);
  const [lieu, setLieu] = useState(existant?.lieu ?? '');
  const [contact, setContact] = useState(existant?.contact ?? '');
  const [notes, setNotes] = useState(existant?.notes ?? '');
  const [rappel, setRappel] = useState<number | null>(existant ? existant.rappelMinutes : 30);

  const enregistrer = async () => {
    await enregistrerRendezVous({
      id: existant?.id ?? nouvelId(),
      titre: titre.trim(),
      date: date.toISOString(),
      dureeMinutes: duree,
      lieu: lieu.trim(),
      contact: contact.trim(),
      notes: notes.trim(),
      rappelMinutes: rappel,
      notificationId: existant?.notificationId,
    });
    router.back();
  };

  const supprimer = async () => {
    if (!existant) return;
    if (await confirmer('Supprimer ce rendez-vous ?', existant.titre)) {
      await supprimerRendezVous(existant.id);
      router.back();
    }
  };

  return (
    <Formulaire>
      <Stack.Screen options={{ title: existant ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous' }} />
      <Champ label="Titre *" value={titre} onChangeText={setTitre} placeholder="Ex. Visite client Dupont" autoFocus={!existant} />
      <ChampDate label="Date et heure" valeur={date} onChange={setDate} />
      <Choix<number>
        label="Durée"
        valeur={duree}
        onChange={setDuree}
        options={[
          { valeur: 30, libelle: '30 min' },
          { valeur: 60, libelle: '1 h' },
          { valeur: 90, libelle: '1 h 30' },
          { valeur: 120, libelle: '2 h' },
          { valeur: 240, libelle: '½ journée' },
        ]}
      />
      <Champ label="Lieu" value={lieu} onChangeText={setLieu} placeholder="Adresse ou visio" />
      <Champ label="Contact" value={contact} onChangeText={setContact} placeholder="Nom, téléphone…" />
      <Choix<number | null>
        label="Rappel"
        valeur={rappel}
        onChange={setRappel}
        options={[
          { valeur: null, libelle: 'Aucun' },
          { valeur: 15, libelle: '15 min avant' },
          { valeur: 30, libelle: '30 min avant' },
          { valeur: 60, libelle: '1 h avant' },
          { valeur: 1440, libelle: 'La veille' },
        ]}
      />
      <Champ label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Ordre du jour, documents à apporter…" />
      <Bouton label="Enregistrer" onPress={enregistrer} desactive={!titre.trim()} />
      {existant && <Bouton label="Supprimer" variante="danger" onPress={supprimer} />}
    </Formulaire>
  );
}
