import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useState } from 'react';
import { Text } from 'react-native';

import { ChampDate } from '@/components/ChampDate';
import { confirmer } from '@/components/confirmer';
import { Bouton, Carte, Champ, Choix, Formulaire, Interrupteur, styles } from '@/components/ui';
import { dateLimiteResiliation } from '@/lib/contrats';
import { formatDate, libelleEcheance, nouvelId } from '@/lib/dates';
import { useStore } from '@/lib/store';
import type { Contrat, Periodicite } from '@/lib/types';

function dansUnAn(d: Date) {
  const r = new Date(d);
  r.setFullYear(r.getFullYear() + 1);
  return r;
}

export default function FormulaireContrat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { contrats, enregistrerContrat, supprimerContrat } = useStore();
  const existant = contrats.find((c) => c.id === id);

  const [nom, setNom] = useState(existant?.nom ?? '');
  const [partenaire, setPartenaire] = useState(existant?.partenaire ?? '');
  const [reference, setReference] = useState(existant?.reference ?? '');
  const [montant, setMontant] = useState(existant?.montant != null ? String(existant.montant).replace('.', ',') : '');
  const [periodicite, setPeriodicite] = useState<Periodicite>(existant?.periodicite ?? 'mensuel');
  const [dateDebut, setDateDebut] = useState(existant ? new Date(existant.dateDebut) : new Date());
  const [aUneFin, setAUneFin] = useState(existant ? existant.dateFin != null : true);
  const [dateFin, setDateFin] = useState(
    existant?.dateFin ? new Date(existant.dateFin) : dansUnAn(new Date()),
  );
  const [preavis, setPreavis] = useState(existant?.preavisJours ?? 30);
  const [tacite, setTacite] = useState(existant?.reconductionTacite ?? true);
  const [notes, setNotes] = useState(existant?.notes ?? '');

  const montantNum = montant.trim() ? Number(montant.replace(/\s/g, '').replace(',', '.')) : null;
  const montantValide = montantNum === null || !isNaN(montantNum);

  const brouillon: Contrat = {
    id: existant?.id ?? nouvelId(),
    nom: nom.trim(),
    partenaire: partenaire.trim(),
    reference: reference.trim(),
    montant: montantNum,
    periodicite,
    dateDebut: dateDebut.toISOString(),
    dateFin: aUneFin ? dateFin.toISOString() : null,
    preavisJours: preavis,
    reconductionTacite: tacite,
    notes: notes.trim(),
    notificationId: existant?.notificationId,
  };
  const limite = dateLimiteResiliation(brouillon)?.toISOString();

  const enregistrer = async () => {
    await enregistrerContrat(brouillon);
    router.back();
  };

  const supprimer = async () => {
    if (!existant) return;
    if (await confirmer('Supprimer ce contrat ?', existant.nom)) {
      await supprimerContrat(existant.id);
      router.back();
    }
  };

  return (
    <Formulaire>
      <Stack.Screen options={{ title: existant ? 'Modifier le contrat' : 'Nouveau contrat' }} />
      <Champ label="Nom du contrat *" value={nom} onChangeText={setNom} placeholder="Ex. Assurance flotte véhicules" autoFocus={!existant} />
      <Champ label="Fournisseur / client" value={partenaire} onChangeText={setPartenaire} />
      <Champ label="Référence" value={reference} onChangeText={setReference} placeholder="N° de contrat" />
      <Champ
        label="Montant (€)"
        value={montant}
        onChangeText={setMontant}
        keyboardType="decimal-pad"
        placeholder="0,00"
      />
      <Choix<Periodicite>
        label="Périodicité"
        valeur={periodicite}
        onChange={setPeriodicite}
        options={[
          { valeur: 'mensuel', libelle: 'Mensuel' },
          { valeur: 'trimestriel', libelle: 'Trimestriel' },
          { valeur: 'annuel', libelle: 'Annuel' },
          { valeur: 'unique', libelle: 'Paiement unique' },
        ]}
      />
      <ChampDate label="Date de début" valeur={dateDebut} onChange={setDateDebut} avecHeure={false} />
      <Interrupteur label="Date de fin / échéance" valeur={aUneFin} onChange={setAUneFin} />
      {aUneFin && (
        <>
          <ChampDate label="Date de fin" valeur={dateFin} onChange={setDateFin} avecHeure={false} />
          <Choix<number>
            label="Préavis de résiliation"
            valeur={preavis}
            onChange={setPreavis}
            options={[
              { valeur: 0, libelle: 'Aucun' },
              { valeur: 30, libelle: '1 mois' },
              { valeur: 60, libelle: '2 mois' },
              { valeur: 90, libelle: '3 mois' },
            ]}
          />
          <Interrupteur label="Reconduction tacite" valeur={tacite} onChange={setTacite} />
          {limite && (
            <Carte>
              <Text style={styles.carteSousTitre}>
                Date limite pour résilier : {formatDate(limite)} ({libelleEcheance(limite)}).
                {'\n'}Un rappel sera envoyé 7 jours avant.
              </Text>
            </Carte>
          )}
        </>
      )}
      <Champ label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Conditions, contacts, garanties…" />
      <Bouton label="Enregistrer" onPress={enregistrer} desactive={!nom.trim() || !montantValide} />
      {existant && <Bouton label="Supprimer" variante="danger" onPress={supprimer} />}
    </Formulaire>
  );
}
