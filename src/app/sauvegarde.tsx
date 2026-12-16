import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Share, Text, View } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Formulaire, styles, Titre } from '@/components/ui';
import { cleValide, formaterCle, nettoyerCle } from '@/lib/chiffrement';
import { formatDateHeure } from '@/lib/dates';
import { locale, t } from '@/lib/i18n';
import { retour } from '@/lib/navigation';
import { useStore } from '@/lib/store';

const taille = (octets: number | null) =>
  octets === null
    ? ''
    : octets < 1024 * 1024
      ? t('{n} Ko', { n: Math.max(1, Math.round(octets / 1024)) })
      : t('{n} Mo', { n: (octets / 1024 / 1024).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) });

const quand = formatDateHeure;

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
    confirmer(
      t('Remplacer les données de cet appareil ?'),
      t('Les {n} élément(s) présents sur cet appareil seront remplacés par la sauvegarde.', { n: nbFiches }),
      t('Remplacer'),
    );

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
      return apresRestauration(t('Vos données ont été restaurées. La sauvegarde continue automatiquement sur cet appareil.'));
    });

  const restaurerFichier = () =>
    agir(async () => {
      if (!(await remplacerAppareil())) return;
      if (!(await restaurerDepuisFichier(saisie))) return;
      return apresRestauration(t('Vos données ont été restaurées depuis le fichier.'));
    });

  const recupererVersionEnLigne = () =>
    agir(async () => {
      if (!sauvegarde) return;
      if (!(await confirmer(t('Récupérer la version de l’autre appareil ?'), t('Les modifications faites sur cet appareil depuis la dernière sauvegarde seront perdues.'), t('Récupérer')))) return;
      await restaurerSauvegarde(sauvegarde.cle);
      return t('Vous avez récupéré la dernière version.');
    });

  const garderCetAppareil = () =>
    agir(async () => {
      if (!(await confirmer(t('Garder cet appareil ?'), t('La version faite depuis l’autre appareil sera remplacée par celle-ci.'), t('Remplacer')))) return;
      await sauvegarderMaintenant(true);
    });

  const copierCle = () =>
    agir(async () => {
      await Clipboard.setStringAsync(sauvegarde!.cle);
      return t('Clé copiée. Collez-la dans un endroit sûr (gestionnaire de mots de passe, note protégée…).');
    });

  const envoyerCle = () =>
    agir(async () => {
      await Share.share({ message: t('Ma clé de sauvegarde Mon Agenda (à garder secrète) : {cle}', { cle: sauvegarde!.cle }) });
    });

  const desactiver = () =>
    agir(async () => {
      if (!(await confirmer(t('Désactiver la sauvegarde ?'), t('La copie en ligne sera effacée. Les données de cet appareil ne sont pas touchées.'), t('Désactiver')))) return;
      await desactiverSauvegarde();
      setVoirCle(false);
      return t('Sauvegarde désactivée et copie en ligne effacée.');
    });

  const etat = sauvegarde;
  const blocRestauration = (
    <>
      <Titre>{depuisAccueil ? t('Récupérer mes données') : t('Récupérer des données sur cet appareil')}</Titre>
      <Carte>
        <Text style={styles.carteSousTitre}>
          {t('Saisissez la clé de sauvegarde notée sur votre ancien appareil (32 caractères). Vos rendez-vous, alertes, contrats et documents seront récupérés.')}
        </Text>
      </Carte>
      <Champ
        label={t('Clé de sauvegarde')}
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
          {t('Cette clé contient une faute de frappe : vérifiez chaque caractère.')}
        </Text>
      )}
      <Bouton label={t('Restaurer depuis la sauvegarde en ligne')} onPress={restaurerEnLigne} desactive={!saisieOk || occupe} />
      <Bouton label={t('Restaurer depuis un fichier de sauvegarde')} variante="secondaire" onPress={restaurerFichier} desactive={!saisieOk || occupe} />
    </>
  );

  return (
    <Formulaire>
      {depuisAccueil && blocRestauration}

      {!depuisAccueil && !etat && (
        <>
          <Titre>{t('Protéger mes données')}</Titre>
          <Carte>
            <View style={[styles.ligne, { gap: 10, alignItems: 'flex-start' }]}>
              <Ionicons name="shield-checkmark-outline" size={28} color={couleurs.succes} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.carteTitre}>{t('Ne perdez rien si vous changez ou perdez votre téléphone')}</Text>
                <Text style={styles.carteSousTitre}>
                  {t('Vos rendez-vous, alertes, contrats et documents sont sauvegardés automatiquement après chaque changement.')}
                </Text>
                <Text style={styles.carteSousTitre}>
                  {t("Ils sont chiffrés sur votre appareil avant d'être envoyés : seule votre clé de sauvegarde permet de les relire. Ni nous ni personne d'autre ne peut y accéder.")}
                </Text>
              </View>
            </View>
          </Carte>
          <Bouton label={t('Activer la sauvegarde')} onPress={activer} desactive={occupe} />
        </>
      )}

      {!depuisAccueil && etat && (
        <>
          <Titre>{t('Sauvegarde automatique')}</Titre>
          <Carte accent={etat.conflit ? couleurs.attention : etat.erreur ? couleurs.danger : couleurs.succes}>
            {sauvegardeEnCours ? (
              <View style={[styles.ligne, { gap: 8 }]}>
                <ActivityIndicator color={couleurs.primaire} />
                <Text style={styles.carteTitre}>{t('Sauvegarde en cours…')}</Text>
              </View>
            ) : etat.conflit ? (
              <Text style={[styles.carteTitre, { color: couleurs.attention }]}>
                {etat.conflit.majLe
                  ? t('Une sauvegarde plus récente a été faite depuis un autre appareil ({date}).', { date: quand(etat.conflit.majLe) })
                  : t('Une sauvegarde plus récente a été faite depuis un autre appareil.')}
              </Text>
            ) : etat.derniereLe ? (
              <Text style={styles.carteTitre}>{t('Dernière sauvegarde : {date}', { date: quand(etat.derniereLe) })}</Text>
            ) : (
              <Text style={styles.carteTitre}>{t('Pas encore de sauvegarde')}</Text>
            )}
            {!etat.conflit && etat.derniereLe && (
              <Text style={styles.carteSousTitre}>
                {t('{n} document(s)', { n: etat.documents })}
                {etat.taille ? ` · ${taille(etat.taille)}` : ''} · {t('chiffrée')}
                {etat.enAttente && !sauvegardeEnCours ? ' · ' + t('modifications récentes en attente') : ''}
              </Text>
            )}
            {etat.erreur && <Text style={[styles.carteSousTitre, { color: couleurs.danger }]}>{etat.erreur}</Text>}
            {etat.documentsNonInclus > 0 && (
              <Text style={[styles.carteSousTitre, { color: couleurs.attention }]}>
                {t('{n} document(s) non inclus : trop volumineux, ou plus disponibles sur cet appareil.', { n: etat.documentsNonInclus })}
              </Text>
            )}
            {etat.durable === false && (
              <Text style={[styles.carteSousTitre, { color: couleurs.attention }]}>
                {t('Ce serveur garde la sauvegarde en mémoire seulement : elle serait perdue à son redémarrage. Exportez aussi un fichier.')}
              </Text>
            )}
          </Carte>
          {etat.conflit ? (
            <>
              <Bouton label={t('Récupérer la version de l’autre appareil')} onPress={recupererVersionEnLigne} desactive={occupe} />
              <Bouton label={t('Garder les données de cet appareil')} variante="secondaire" onPress={garderCetAppareil} desactive={occupe} />
            </>
          ) : (
            <Bouton label={t('Sauvegarder maintenant')} variante="secondaire" onPress={() => agir(() => sauvegarderMaintenant())} desactive={occupe || sauvegardeEnCours} />
          )}

          <Titre>{t('Ma clé de sauvegarde')}</Titre>
          <Carte>
            <Text style={styles.carteSousTitre}>
              {t("C'est le seul moyen de récupérer vos données sur un autre appareil. Notez-la en lieu sûr et ne la donnez à personne : nous ne pouvons pas la retrouver pour vous.")}
            </Text>
            {voirCle ? (
              <Text
                selectable
                accessibilityLabel={t('Clé de sauvegarde : {cle}', { cle: etat.cle.split('').join(' ') })}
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
              <Bouton label={t('Copier la clé')} variante="secondaire" onPress={copierCle} desactive={occupe} />
              {Platform.OS !== 'web' && <Bouton label={t('Envoyer la clé (notes, e-mail…)')} variante="secondaire" onPress={envoyerCle} desactive={occupe} />}
              <Bouton label={t('Masquer la clé')} variante="secondaire" onPress={() => setVoirCle(false)} />
            </>
          ) : (
            <Bouton label={t('Afficher ma clé')} variante="secondaire" onPress={() => setVoirCle(true)} />
          )}

          <Titre>{t('Fichier de sauvegarde')}</Titre>
          <Carte>
            <Text style={styles.carteSousTitre}>
              {t('Une copie chiffrée à garder où vous voulez (Fichiers, iCloud, Google Drive, clé USB…). Elle se relit avec la même clé.')}
            </Text>
          </Carte>
          <Bouton label={t('Exporter un fichier de sauvegarde')} variante="secondaire" onPress={() => agir(exporterSauvegarde)} desactive={occupe} />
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
          <Titre>{t('Arrêter')}</Titre>
          <Bouton label={t('Désactiver la sauvegarde et effacer la copie en ligne')} variante="danger" onPress={desactiver} desactive={occupe} />
        </>
      )}
      {depuisAccueil && <Bouton label={t('Retour')} variante="secondaire" onPress={() => retour()} />}
    </Formulaire>
  );
}
