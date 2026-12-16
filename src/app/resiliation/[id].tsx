import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Choix, Formulaire, styles, Titre } from '@/components/ui';
import { dateLimiteResiliation } from '@/lib/contrats';
import { formatDate } from '@/lib/dates';
import { langue, t } from '@/lib/i18n';
import { html, imprimer, pageA4, partagerPdf } from '@/lib/impression';
import { coordonneesDuProfil, JOURS_SUIVI_RESILIATION, lienEmail, MOTIFS, motifSuggere, texteLettre, type Motif } from '@/lib/resiliation';
import { retour } from '@/lib/navigation';
import { useStore } from '@/lib/store';

/** Lettre de résiliation prête à envoyer, à partir d'un contrat. */
export default function Resiliation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tout, profil, enregistrerProfil, enregistrerContrat, espaces } = useStore();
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
        <Text style={styles.carteSousTitre}>{t('Contrat introuvable.')}</Text>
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
      setMessage((e as Error).message || t('Action impossible.'));
    }
  };

  const page = pageA4(t('Résiliation {nom}', { nom: contrat.nom }), `<div class="lettre">${html(texte)}</div>`);

  const envoyee = async () => {
    await memoriser();
    await enregistrerContrat({ ...avecRef, resiliationEnvoyeeLe: new Date().toISOString() });
    retour();
  };

  const annulerEnvoi = async () => {
    if (!(await confirmer(t('Annuler l’envoi ?'), t('Le contrat redevient actif et le rappel de date limite est rétabli.'), t('Annuler l’envoi')))) return;
    await enregistrerContrat({ ...contrat, resiliationEnvoyeeLe: null });
  };

  return (
    <Formulaire>
      <Stack.Screen options={{ title: t('Lettre de résiliation') }} />
      <Carte accent={contrat.resiliationEnvoyeeLe ? couleurs.succes : couleurs.attention}>
        <Text style={styles.carteTitre}>
          {contrat.nom}
          {contrat.partenaire ? ` · ${contrat.partenaire}` : ''}
        </Text>
        <Text style={styles.carteSousTitre}>
          {contrat.resiliationEnvoyeeLe
            ? t('Lettre envoyée le {date}. Je vous rappellerai de vérifier la confirmation {jours} jours après.', { date: formatDate(contrat.resiliationEnvoyeeLe), jours: JOURS_SUIVI_RESILIATION })
            : limite
              ? t('À envoyer avant le {date}.', { date: formatDate(limite.toISOString()) })
              : t('Pas de date limite enregistrée pour ce contrat.')}
        </Text>
      </Carte>

      <Choix<Motif> label={t('Type de résiliation')} valeur={motif} onChange={(m) => (setMotif(m), setTexteModifie(null))} options={MOTIFS.filter((m) => (m.valeur !== 'pro' && m.valeur !== 'bailcommercial') || espaces.includes('pro') || motif === m.valeur).map((m) => ({ valeur: m.valeur, libelle: t(m.libelle) }))} />
      <Carte accent={couleurs.primaire}>
        <Text style={styles.carteSousTitre}>{t(conseil)}</Text>
      </Carte>

      <Titre>{t('Vos coordonnées')}</Titre>
      <Champ label={t('Prénom')} value={prenom} onChangeText={setPrenom} autoComplete="given-name" />
      <Champ label={t('Nom')} value={nom} onChangeText={setNom} autoComplete="family-name" />
      <Champ label={t('Adresse')} value={adresse} onChangeText={setAdresse} autoComplete="street-address" placeholder={t('N° et rue')} />
      <View style={[styles.ligne, { gap: 8 }]}>
        <View style={{ width: 130 }}>
          <Champ label={t('Code postal')} value={codePostal} onChangeText={setCodePostal} keyboardType="number-pad" maxLength={5} autoComplete="postal-code" />
        </View>
        <View style={{ flex: 1 }}>
          <Champ label={t('Ville')} value={ville} onChangeText={setVille} />
        </View>
      </View>
      <Champ label={t('N° de contrat, de client ou de ligne')} value={reference} onChangeText={setReference} placeholder={t('Sur vos factures ou votre espace client')} />

      <Titre>{t('La lettre')}</Titre>
      {langue() !== 'fr' && (
        <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>{t("La lettre est rédigée en français car elle s'adresse à une entreprise française.")}</Text>
      )}
      {incomplet && (
        <Text style={[styles.carteSousTitre, { color: couleurs.attention, paddingHorizontal: 4 }]}>
          {t('Complétez vos nom et adresse : ils sont obligatoires sur une lettre de résiliation.')}
        </Text>
      )}
      <View style={styles.champ}>
        <TextInput
          accessibilityLabel={t('Texte de la lettre')}
          multiline
          value={texte}
          onChangeText={setTexteModifie}
          style={[styles.input, { minHeight: 380, textAlignVertical: 'top', lineHeight: 21 }]}
        />
      </View>
      {texteModifie !== null && <Bouton label={t('Revenir au texte proposé')} variante="secondaire" onPress={() => setTexteModifie(null)} />}

      <Bouton label={t('Envoyer par e-mail')} onPress={() => agir(() => Linking.openURL(lienEmail(avecRef, texte)))} />
      <Bouton label={t('Imprimer')} variante="secondaire" onPress={() => agir(() => imprimer(page))} />
      <Bouton label={t('Enregistrer en PDF / partager')} variante="secondaire" onPress={() => agir(() => partagerPdf(page, t('Résiliation {nom}', { nom: contrat.nom })))} />
      <Bouton
        label={t('Copier le texte')}
        variante="secondaire"
        onPress={() => agir(() => Clipboard.setStringAsync(texte), t('Texte copié : collez-le dans un formulaire en ligne ou un recommandé électronique.'))}
      />
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {t("Pour une preuve d'envoi, utilisez une lettre recommandée avec accusé de réception (au bureau de poste ou en ligne sur laposte.fr). Beaucoup de contrats se résilient aussi directement depuis l'espace client, en quelques clics.")}
      </Text>
      {message && <Text style={{ color: couleurs.texteDoux, paddingHorizontal: 4 }}>{message}</Text>}

      <Titre>{t("Après l'envoi")}</Titre>
      {contrat.resiliationEnvoyeeLe ? (
        <Bouton label={t("Annuler : je n'ai finalement pas résilié")} variante="secondaire" onPress={annulerEnvoi} />
      ) : (
        <Bouton label={t("J'ai envoyé ma résiliation")} onPress={envoyee} />
      )}
    </Formulaire>
  );
}
