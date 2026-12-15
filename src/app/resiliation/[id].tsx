import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Choix, Formulaire, styles, Titre } from '@/components/ui';
import { dateLimiteResiliation } from '@/lib/contrats';
import { formatDate } from '@/lib/dates';
import { html, imprimer, pageA4, partagerPdf } from '@/lib/impression';
import { coordonneesDuProfil, JOURS_SUIVI_RESILIATION, lienEmail, MOTIFS, motifSuggere, texteLettre, type Motif } from '@/lib/resiliation';
import { retour } from '@/lib/navigation';
import { useStore } from '@/lib/store';

/** Lettre de résiliation prête à envoyer, à partir d'un contrat. */
export default function Resiliation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tout, profil, enregistrerProfil, enregistrerContrat } = useStore();
  const contrat = tout.contrats.find((c) => c.id === id);
  const depart = coordonneesDuProfil(profil);
  const [motif, setMotif] = useState<Motif>(() => (contrat ? motifSuggere(contrat) : 'libre'));
  const [prenom, setPrenom] = useState(depart.prenom);
  const [nom, setNom] = useState(depart.nom);
  const [adresse, setAdresse] = useState(depart.adresse);
  const [codePostal, setCodePostal] = useState(depart.codePostal);
  const [ville, setVille] = useState(depart.ville);
  const [reference, setReference] = useState(contrat?.reference ?? '');
  const [texteModifie, setTexteModifie] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (!contrat) {
    return (
      <Formulaire>
        <Text style={styles.carteSousTitre}>Contrat introuvable.</Text>
      </Formulaire>
    );
  }

  const moi = { prenom: prenom.trim(), nom: nom.trim(), adresse: adresse.trim(), codePostal: codePostal.trim(), ville: ville.trim(), entreprise: profil.entreprise };
  const avecRef = { ...contrat, reference: reference.trim() };
  const propose = texteLettre(avecRef, motif, moi);
  const texte = texteModifie ?? propose;
  const conseil = MOTIFS.find((m) => m.valeur === motif)!.conseil;
  const limite = dateLimiteResiliation(contrat);
  const incomplet = !moi.prenom || !moi.nom || !moi.adresse || !moi.ville;

  /** Les coordonnées et le n° de contrat saisis ici servent aussi les fois suivantes. */
  const memoriser = async () => {
    const p = { ...profil, prenom: moi.prenom, nom: moi.nom, adresse: moi.adresse, codePostal: moi.codePostal, ville: moi.ville };
    if (JSON.stringify(coordonneesDuProfil(p)) !== JSON.stringify(depart)) await enregistrerProfil(p);
    if (avecRef.reference !== contrat.reference) await enregistrerContrat(avecRef);
  };

  const agir = async (fn: () => Promise<unknown>, ok?: string) => {
    setMessage(null);
    try {
      await memoriser();
      await fn();
      if (ok) setMessage(ok);
    } catch (e) {
      setMessage((e as Error).message || 'Action impossible.');
    }
  };

  const page = pageA4(`Résiliation ${contrat.nom}`, `<div class="lettre">${html(texte)}</div>`);

  const envoyee = async () => {
    await memoriser();
    await enregistrerContrat({ ...avecRef, resiliationEnvoyeeLe: new Date().toISOString() });
    retour();
  };

  const annulerEnvoi = async () => {
    if (!(await confirmer('Annuler l’envoi ?', 'Le contrat redevient actif et le rappel de date limite est rétabli.', 'Annuler l’envoi'))) return;
    await enregistrerContrat({ ...contrat, resiliationEnvoyeeLe: null });
  };

  return (
    <Formulaire>
      <Stack.Screen options={{ title: 'Lettre de résiliation' }} />
      <Carte accent={contrat.resiliationEnvoyeeLe ? couleurs.succes : couleurs.attention}>
        <Text style={styles.carteTitre}>
          {contrat.nom}
          {contrat.partenaire ? ` · ${contrat.partenaire}` : ''}
        </Text>
        <Text style={styles.carteSousTitre}>
          {contrat.resiliationEnvoyeeLe
            ? `Lettre envoyée le ${formatDate(contrat.resiliationEnvoyeeLe)}. Je vous rappellerai de vérifier la confirmation ${JOURS_SUIVI_RESILIATION} jours après.`
            : limite
              ? `À envoyer avant le ${formatDate(limite.toISOString())}.`
              : 'Pas de date limite enregistrée pour ce contrat.'}
        </Text>
      </Carte>

      <Choix<Motif> label="Type de résiliation" valeur={motif} onChange={(m) => (setMotif(m), setTexteModifie(null))} options={MOTIFS.map((m) => ({ valeur: m.valeur, libelle: m.libelle }))} />
      <Carte accent={couleurs.primaire}>
        <Text style={styles.carteSousTitre}>{conseil}</Text>
      </Carte>

      <Titre>Vos coordonnées</Titre>
      <Champ label="Prénom" value={prenom} onChangeText={setPrenom} autoComplete="given-name" />
      <Champ label="Nom" value={nom} onChangeText={setNom} autoComplete="family-name" />
      <Champ label="Adresse" value={adresse} onChangeText={setAdresse} autoComplete="street-address" placeholder="N° et rue" />
      <View style={[styles.ligne, { gap: 8 }]}>
        <View style={{ width: 130 }}>
          <Champ label="Code postal" value={codePostal} onChangeText={setCodePostal} keyboardType="number-pad" maxLength={5} autoComplete="postal-code" />
        </View>
        <View style={{ flex: 1 }}>
          <Champ label="Ville" value={ville} onChangeText={setVille} />
        </View>
      </View>
      <Champ label="N° de contrat, de client ou de ligne" value={reference} onChangeText={setReference} placeholder="Sur vos factures ou votre espace client" />

      <Titre>La lettre</Titre>
      {incomplet && (
        <Text style={[styles.carteSousTitre, { color: couleurs.attention, paddingHorizontal: 4 }]}>
          Complétez vos nom et adresse : ils sont obligatoires sur une lettre de résiliation.
        </Text>
      )}
      <View style={styles.champ}>
        <TextInput
          accessibilityLabel="Texte de la lettre"
          multiline
          value={texte}
          onChangeText={setTexteModifie}
          style={[styles.input, { minHeight: 380, textAlignVertical: 'top', lineHeight: 21 }]}
        />
      </View>
      {texteModifie !== null && <Bouton label="Revenir au texte proposé" variante="secondaire" onPress={() => setTexteModifie(null)} />}

      <Bouton label="Envoyer par e-mail" onPress={() => agir(() => Linking.openURL(lienEmail(avecRef, texte)))} />
      <Bouton label="Imprimer" variante="secondaire" onPress={() => agir(() => imprimer(page))} />
      <Bouton label="Enregistrer en PDF / partager" variante="secondaire" onPress={() => agir(() => partagerPdf(page, `Résiliation ${contrat.nom}`))} />
      <Bouton
        label="Copier le texte"
        variante="secondaire"
        onPress={() => agir(() => Clipboard.setStringAsync(texte), 'Texte copié : collez-le dans un formulaire en ligne ou un recommandé électronique.')}
      />
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        Pour une preuve d&apos;envoi, utilisez une lettre recommandée avec accusé de réception (au bureau de poste ou en ligne sur laposte.fr).
        Beaucoup de contrats se résilient aussi directement depuis l&apos;espace client, en quelques clics.
      </Text>
      {message && <Text style={{ color: couleurs.texteDoux, paddingHorizontal: 4 }}>{message}</Text>}

      <Titre>Après l&apos;envoi</Titre>
      {contrat.resiliationEnvoyeeLe ? (
        <Bouton label="Annuler : je n'ai finalement pas résilié" variante="secondaire" onPress={annulerEnvoi} />
      ) : (
        <Bouton label="J'ai envoyé ma résiliation" onPress={envoyee} />
      )}
    </Formulaire>
  );
}
