import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Share, Text, View } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Formulaire, styles, Titre } from '@/components/ui';
import { cleValide, formaterCle, nettoyerCle } from '@/lib/chiffrement';
import { formatDate, formatHeure } from '@/lib/dates';
import { retour } from '@/lib/navigation';
import { useStore } from '@/lib/store';

const taille = (octets: number | null) =>
  octets === null ? '' : octets < 1024 * 1024 ? `${Math.max(1, Math.round(octets / 1024))} Ko` : `${(octets / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;

const quand = (iso: string) => `${formatDate(iso)} à ${formatHeure(iso)}`;

/** Sauvegarde du compte : activation, clé, état, export, et restauration sur un nouvel appareil. */
export default function Sauvegarde() {
  const { restaurer } = useLocalSearchParams<{ restaurer?: string }>();
  const {
    sauvegarde,
    sauvegardeEnCours,
    tout,
    profil,
    activerSauvegarde,
    sauvegarderMaintenant,
    restaurerSauvegarde,
    restaurerDepuisFichier,
    exporterSauvegarde,
    desactiverSauvegarde,
  } = useStore();
  const [voirCle, setVoirCle] = useState(false);
  const [saisie, setSaisie] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ texte: string; erreur?: boolean } | null>(null);

  const nbFiches = tout.rendezVous.length + tout.alertes.length + tout.contrats.length;
  const depuisAccueil = restaurer === '1';
  const saisieComplete = nettoyerCle(saisie).length === 32;
  const saisieOk = cleValide(saisie);

  const agir = async (fn: () => Promise<string | void>) => {
    setOccupe(true);
    setMessage(null);
    try {
      const texte = await fn();
      if (texte) setMessage({ texte });
    } catch (e) {
      setMessage({ texte: (e as Error).message, erreur: true });
    } finally {
      setOccupe(false);
    }
  };

  const activer = () =>
    agir(async () => {
      await activerSauvegarde();
      setVoirCle(true);
    });

  const remplacerAppareil = async () =>
    nbFiches === 0 ||
    confirmer('Remplacer les données de cet appareil ?', `Les ${nbFiches} élément(s) présents sur cet appareil seront remplacés par la sauvegarde.`, 'Remplacer');

  const apresRestauration = (texte: string) => {
    if (depuisAccueil || !profil.typeCompte) {
      router.replace('/');
      return;
    }
    setSaisie('');
    return texte;
  };

  const restaurerEnLigne = () =>
    agir(async () => {
      if (!(await remplacerAppareil())) return;
      await restaurerSauvegarde(saisie);
      return apresRestauration('Vos données ont été restaurées. La sauvegarde continue automatiquement sur cet appareil.');
    });

  const restaurerFichier = () =>
    agir(async () => {
      if (!(await remplacerAppareil())) return;
      if (!(await restaurerDepuisFichier(saisie))) return;
      return apresRestauration('Vos données ont été restaurées depuis le fichier.');
    });

  const recupererVersionEnLigne = () =>
    agir(async () => {
      if (!sauvegarde) return;
      if (!(await confirmer('Récupérer la version de l’autre appareil ?', 'Les modifications faites sur cet appareil depuis la dernière sauvegarde seront perdues.', 'Récupérer'))) return;
      await restaurerSauvegarde(sauvegarde.cle);
      return 'Vous avez récupéré la dernière version.';
    });

  const garderCetAppareil = () =>
    agir(async () => {
      if (!(await confirmer('Garder cet appareil ?', 'La version faite depuis l’autre appareil sera remplacée par celle-ci.', 'Remplacer'))) return;
      await sauvegarderMaintenant(true);
    });

  const copierCle = () =>
    agir(async () => {
      await Clipboard.setStringAsync(sauvegarde!.cle);
      return 'Clé copiée. Collez-la dans un endroit sûr (gestionnaire de mots de passe, note protégée…).';
    });

  const envoyerCle = () =>
    agir(async () => {
      await Share.share({ message: `Ma clé de sauvegarde Mon Agenda (à garder secrète) : ${sauvegarde!.cle}` });
    });

  const desactiver = () =>
    agir(async () => {
      if (!(await confirmer('Désactiver la sauvegarde ?', 'La copie en ligne sera effacée. Les données de cet appareil ne sont pas touchées.', 'Désactiver'))) return;
      await desactiverSauvegarde();
      setVoirCle(false);
      return 'Sauvegarde désactivée et copie en ligne effacée.';
    });

  const etat = sauvegarde;
  const blocRestauration = (
    <>
      <Titre>{depuisAccueil ? 'Récupérer mes données' : 'Récupérer des données sur cet appareil'}</Titre>
      <Carte>
        <Text style={styles.carteSousTitre}>
          Saisissez la clé de sauvegarde notée sur votre ancien appareil (32 caractères). Vos rendez-vous, alertes, contrats et documents
          seront récupérés.
        </Text>
      </Carte>
      <Champ
        label="Clé de sauvegarde"
        value={saisie}
        onChangeText={setSaisie}
        placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        onBlur={() => saisieOk && setSaisie(formaterCle(saisie))}
      />
      {saisieComplete && !saisieOk && (
        <Text style={[styles.carteSousTitre, { color: couleurs.danger, paddingHorizontal: 4 }]}>
          Cette clé contient une faute de frappe : vérifiez chaque caractère.
        </Text>
      )}
      <Bouton label="Restaurer depuis la sauvegarde en ligne" onPress={restaurerEnLigne} desactive={!saisieOk || occupe} />
      <Bouton label="Restaurer depuis un fichier de sauvegarde" variante="secondaire" onPress={restaurerFichier} desactive={!saisieOk || occupe} />
    </>
  );

  return (
    <Formulaire>
      {depuisAccueil && blocRestauration}

      {!depuisAccueil && !etat && (
        <>
          <Titre>Protéger mes données</Titre>
          <Carte>
            <View style={[styles.ligne, { gap: 10, alignItems: 'flex-start' }]}>
              <Ionicons name="shield-checkmark-outline" size={28} color={couleurs.succes} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.carteTitre}>Ne perdez rien si vous changez ou perdez votre téléphone</Text>
                <Text style={styles.carteSousTitre}>
                  Vos rendez-vous, alertes, contrats et documents sont sauvegardés automatiquement après chaque changement.
                </Text>
                <Text style={styles.carteSousTitre}>
                  Ils sont chiffrés sur votre appareil avant d&apos;être envoyés : seule votre clé de sauvegarde permet de les relire.
                  Ni nous ni personne d&apos;autre ne peut y accéder.
                </Text>
              </View>
            </View>
          </Carte>
          <Bouton label="Activer la sauvegarde" onPress={activer} desactive={occupe} />
        </>
      )}

      {!depuisAccueil && etat && (
        <>
          <Titre>Sauvegarde automatique</Titre>
          <Carte accent={etat.conflit ? couleurs.attention : etat.erreur ? couleurs.danger : couleurs.succes}>
            {sauvegardeEnCours ? (
              <View style={[styles.ligne, { gap: 8 }]}>
                <ActivityIndicator color={couleurs.primaire} />
                <Text style={styles.carteTitre}>Sauvegarde en cours…</Text>
              </View>
            ) : etat.conflit ? (
              <Text style={[styles.carteTitre, { color: couleurs.attention }]}>
                Une sauvegarde plus récente a été faite depuis un autre appareil{etat.conflit.majLe ? ` (${quand(etat.conflit.majLe)})` : ''}.
              </Text>
            ) : etat.derniereLe ? (
              <Text style={styles.carteTitre}>Dernière sauvegarde : {quand(etat.derniereLe)}</Text>
            ) : (
              <Text style={styles.carteTitre}>Pas encore de sauvegarde</Text>
            )}
            {!etat.conflit && etat.derniereLe && (
              <Text style={styles.carteSousTitre}>
                {etat.documents} document(s){etat.taille ? ` · ${taille(etat.taille)}` : ''} · chiffrée
                {etat.enAttente && !sauvegardeEnCours ? ' · modifications récentes en attente' : ''}
              </Text>
            )}
            {etat.erreur && <Text style={[styles.carteSousTitre, { color: couleurs.danger }]}>{etat.erreur}</Text>}
            {etat.documentsNonInclus > 0 && (
              <Text style={[styles.carteSousTitre, { color: couleurs.attention }]}>
                {etat.documentsNonInclus} document(s) non inclus : trop volumineux, ou plus disponibles sur cet appareil.
              </Text>
            )}
            {etat.durable === false && (
              <Text style={[styles.carteSousTitre, { color: couleurs.attention }]}>
                Ce serveur garde la sauvegarde en mémoire seulement : elle serait perdue à son redémarrage. Exportez aussi un fichier.
              </Text>
            )}
          </Carte>
          {etat.conflit ? (
            <>
              <Bouton label="Récupérer la version de l’autre appareil" onPress={recupererVersionEnLigne} desactive={occupe} />
              <Bouton label="Garder les données de cet appareil" variante="secondaire" onPress={garderCetAppareil} desactive={occupe} />
            </>
          ) : (
            <Bouton label="Sauvegarder maintenant" variante="secondaire" onPress={() => agir(() => sauvegarderMaintenant())} desactive={occupe || sauvegardeEnCours} />
          )}

          <Titre>Ma clé de sauvegarde</Titre>
          <Carte>
            <Text style={styles.carteSousTitre}>
              C&apos;est le seul moyen de récupérer vos données sur un autre appareil. Notez-la en lieu sûr et ne la donnez à personne :
              nous ne pouvons pas la retrouver pour vous.
            </Text>
            {voirCle ? (
              <Text
                selectable
                accessibilityLabel={`Clé de sauvegarde : ${etat.cle.split('').join(' ')}`}
                style={{
                  fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
                  fontSize: 20,
                  fontWeight: '700',
                  color: couleurs.texte,
                  textAlign: 'center',
                  letterSpacing: 1,
                  paddingVertical: 12,
                }}
              >
                {etat.cle}
              </Text>
            ) : null}
          </Carte>
          {voirCle ? (
            <>
              <Bouton label="Copier la clé" variante="secondaire" onPress={copierCle} desactive={occupe} />
              {Platform.OS !== 'web' && <Bouton label="Envoyer la clé (notes, e-mail…)" variante="secondaire" onPress={envoyerCle} desactive={occupe} />}
              <Bouton label="Masquer la clé" variante="secondaire" onPress={() => setVoirCle(false)} />
            </>
          ) : (
            <Bouton label="Afficher ma clé" variante="secondaire" onPress={() => setVoirCle(true)} />
          )}

          <Titre>Fichier de sauvegarde</Titre>
          <Carte>
            <Text style={styles.carteSousTitre}>
              Une copie chiffrée à garder où vous voulez (Fichiers, iCloud, Google Drive, clé USB…). Elle se relit avec la même clé.
            </Text>
          </Carte>
          <Bouton label="Exporter un fichier de sauvegarde" variante="secondaire" onPress={() => agir(exporterSauvegarde)} desactive={occupe} />
        </>
      )}

      {message && (
        <Text accessibilityLiveRegion="polite" style={{ color: message.erreur ? couleurs.danger : couleurs.texteDoux, paddingHorizontal: 4 }}>
          {message.texte}
        </Text>
      )}

      {!depuisAccueil && blocRestauration}

      {!depuisAccueil && etat && (
        <>
          <Titre>Arrêter</Titre>
          <Bouton label="Désactiver la sauvegarde et effacer la copie en ligne" variante="danger" onPress={desactiver} desactive={occupe} />
        </>
      )}
      {depuisAccueil && <Bouton label="Retour" variante="secondaire" onPress={() => retour()} />}
    </Formulaire>
  );
}
