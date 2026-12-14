import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useState } from 'react';

import { ChampDate } from '@/components/ChampDate';
import { confirmer } from '@/components/confirmer';
import { Bouton, Champ, Choix, Formulaire, Interrupteur } from '@/components/ui';
import { nouvelId } from '@/lib/dates';
import { useStore } from '@/lib/store';
import type { Priorite } from '@/lib/types';

function dateParDefaut() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d;
}

export default function FormulaireAlerte() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { alertes, enregistrerAlerte, supprimerAlerte } = useStore();
  const existant = alertes.find((a) => a.id === id);

  const [titre, setTitre] = useState(existant?.titre ?? '');
  const [date, setDate] = useState(existant ? new Date(existant.date) : dateParDefaut());
  const [priorite, setPriorite] = useState<Priorite>(existant?.priorite ?? 'normale');
  const [notes, setNotes] = useState(existant?.notes ?? '');
  const [terminee, setTerminee] = useState(existant?.terminee ?? false);

  const enregistrer = async () => {
    await enregistrerAlerte({
      id: existant?.id ?? nouvelId(),
      titre: titre.trim(),
      date: date.toISOString(),
      priorite,
      notes: notes.trim(),
      terminee,
      notificationId: existant?.notificationId,
    });
    router.back();
  };

  const supprimer = async () => {
    if (!existant) return;
    if (await confirmer('Supprimer cette alerte ?', existant.titre)) {
      await supprimerAlerte(existant.id);
      router.back();
    }
  };

  return (
    <Formulaire>
      <Stack.Screen options={{ title: existant ? "Modifier l'alerte" : 'Nouvelle alerte' }} />
      <Champ label="Titre *" value={titre} onChangeText={setTitre} placeholder="Ex. Relancer le devis Martin" autoFocus={!existant} />
      <ChampDate label="Me prévenir le" valeur={date} onChange={setDate} />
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
      {existant && <Interrupteur label="Terminée" valeur={terminee} onChange={setTerminee} />}
      <Bouton label="Enregistrer" onPress={enregistrer} desactive={!titre.trim()} />
      {existant && <Bouton label="Supprimer" variante="danger" onPress={supprimer} />}
    </Formulaire>
  );
}
