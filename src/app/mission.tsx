import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';

import { ChampDate } from '@/components/ChampDate';
import { confirmer } from '@/components/confirmer';
import { couleurs } from '@/components/theme';
import { Badge, Bouton, Carte, Champ, Formulaire, styles, Titre } from '@/components/ui';
import { formatDate, formatDateHeure, joursAvant, nouvelId } from '@/lib/dates';
import { t } from '@/lib/i18n';
import {
  agirMissionServeur,
  COULEURS_STATUT_MISSION,
  joindrePvServeur,
  LIBELLES_STATUT_MISSION,
  lireMissionServeur,
  progression,
  texteEvenement,
  type ActionMission,
} from '@/lib/missions';
import type { EtatMission } from '@/lib/types';

const sansAbonnement = () => () => undefined;

/** Jeton du lien : après « # » (jamais envoyé au serveur dans l'adresse), ou ?k= depuis l'appli. */
function lireJeton(k?: string) {
  if (Platform.OS === 'web' && typeof location !== 'undefined' && location.hash.length > 1) return location.hash.slice(1);
  return k ?? '';
}

/**
 * Page ouverte par la personne à qui l'on a confié une action : sans compte, sans appli.
 * Elle coche les étapes, commente, propose une date, joint le PV et indique quand c'est fait.
 */
export default function PageMission() {
  const { k } = useLocalSearchParams<{ k?: string }>();
  // Le jeton n'est lisible qu'une fois la page affichée dans le navigateur (après « # »)
  const monte = useSyncExternalStore(sansAbonnement, () => true, () => false);
  const jeton = monte ? lireJeton(k) : '';
  const [mission, setMission] = useState<EtatMission | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [commentaire, setCommentaire] = useState('');
  const [date, setDate] = useState<Date | null>(null);

  const charger = useCallback(async (j: string) => {
    if (!j) {
      setErreur(t('Ce lien n’est pas valide ou a expiré.'));
      return;
    }
    try {
      setMission(await lireMissionServeur(j));
      setErreur(null);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : t('Action impossible.'));
    }
  }, []);

  useEffect(() => {
    if (!monte) return;
    let annule = false;
    (jeton ? lireMissionServeur(jeton) : Promise.reject(new Error(t('Ce lien n’est pas valide ou a expiré.')))).then(
      (m) => {
        if (annule) return;
        setMission(m);
        setErreur(null);
      },
      (e) => !annule && setErreur(e instanceof Error ? e.message : t('Action impossible.')),
    );
    return () => {
      annule = true;
    };
  }, [monte, jeton]);

  const agir = async (action: () => Promise<EtatMission>, confirmation?: string) => {
    setEnCours(true);
    setMessage(null);
    try {
      setMission(await action());
      if (confirmation) setMessage(confirmation);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t('Action impossible.'));
      void charger(jeton);
    } finally {
      setEnCours(false);
    }
  };
  const envoyer = (a: ActionMission, confirmation?: string) => agir(() => agirMissionServeur(jeton, a), confirmation);

  const joindre = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    const f = r.canceled ? null : r.assets[0];
    if (!f) return;
    const type = f.mimeType === 'application/pdf' || /\.pdf$/i.test(f.name) ? 'pdf' : 'image';
    await agir(
      () => joindrePvServeur(jeton, { id: nouvelId(), nom: f.name, type, uri: f.uri, ajouteLe: new Date().toISOString() }),
      t('PV envoyé.'),
    );
  };

  if (erreur) {
    return (
      <Formulaire>
        <Carte accent={couleurs.danger}>
          <View style={styles.ligne}>
            <Ionicons name="alert-circle-outline" size={22} color={couleurs.danger} />
            <Text style={[styles.carteTitre, { flex: 1 }]}>{erreur}</Text>
          </View>
        </Carte>
      </Formulaire>
    );
  }
  if (!mission) {
    return (
      <View style={[styles.ecran, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={couleurs.primaire} />
      </View>
    );
  }

  const m = mission;
  const fini = m.statut === 'terminee';
  if (m.statut === 'retiree') {
    return (
      <Formulaire>
        <Carte accent={COULEURS_STATUT_MISSION.retiree}>
          <Text style={styles.carteTitre}>{m.titre}</Text>
          <Text style={styles.carteSousTitre}>{t('Cette demande a été retirée par la personne qui vous l’avait confiée.')}</Text>
        </Carte>
      </Formulaire>
    );
  }
  const { faites, total } = progression(m);
  const jours = joursAvant(m.dateLimite);

  return (
    <Formulaire>
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4, fontSize: 15 }]}>
        {t('Bonjour {pour}, {de} vous confie cette action :', { pour: m.pour, de: m.de })}
      </Text>
      <Carte accent={COULEURS_STATUT_MISSION[m.statut]}>
        <View style={[styles.ligne, { justifyContent: 'space-between' }]}>
          <Text style={[styles.carteTitre, { fontSize: 20, flex: 1 }]}>{m.titre}</Text>
          <Badge texte={t(LIBELLES_STATUT_MISSION[m.statut])} couleur={COULEURS_STATUT_MISSION[m.statut]} />
        </View>
        <Text style={[styles.carteSousTitre, { color: jours < 0 && !fini ? couleurs.danger : couleurs.texte, fontWeight: '600' }]}>
          {t('À faire avant le {date}', { date: formatDate(m.dateLimite) })}
          {!fini && (jours < 0 ? ' · ' + t('en retard de {n} j', { n: -jours }) : jours <= 7 ? ' · ' + t('dans {n} j', { n: jours }) : '')}
        </Text>
        {[m.organisme, m.equipement, m.lieu].filter(Boolean).map((x) => (
          <Text key={x} style={styles.carteSousTitre}>
            {x}
          </Text>
        ))}
        {!!m.details && <Text style={{ color: couleurs.texte, marginTop: 4 }}>{m.details}</Text>}
      </Carte>

      <Titre>{t('Étapes ({faites}/{total})', { faites, total })}</Titre>
      {m.etapes.map((x) => (
        <Pressable
          key={x.id}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: x.faite, disabled: fini || enCours }}
          accessibilityLabel={x.texte}
          disabled={fini || enCours}
          onPress={() => envoyer({ action: 'etape', etapeId: x.id, faite: !x.faite })}
          style={({ pressed }) => [styles.carte, styles.ligne, { gap: 12, opacity: pressed ? 0.7 : 1 }]}
        >
          <Ionicons name={x.faite ? 'checkmark-circle' : 'ellipse-outline'} size={28} color={x.faite ? couleurs.succes : couleurs.texteDoux} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.carteTitre, { fontWeight: '600', textDecorationLine: x.faite ? 'line-through' : 'none' }]}>{x.texte}</Text>
            {x.faiteLe && <Text style={styles.carteSousTitre}>{t('Fait le {date}', { date: formatDateHeure(x.faiteLe) })}</Text>}
          </View>
        </Pressable>
      ))}

      {!fini && (
        <>
          <Titre>{t('Le PV ou un justificatif')}</Titre>
          {m.pv && (
            <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
              {t('Envoyé : {nom} ({date})', { nom: m.pv.nom, date: formatDateHeure(m.pv.ajouteLe) })}
            </Text>
          )}
          <Bouton label={m.pv ? t('Remplacer le PV (photo ou PDF)') : t('Joindre le PV (photo ou PDF)')} variante="secondaire" desactive={enCours} onPress={joindre} />

          <Titre>{t('Une autre date ?')}</Titre>
          {date ? (
            <>
              <ChampDate label={t('Date proposée (rendez-vous, passage…)')} valeur={date} onChange={setDate} />
              <Bouton
                label={t('Proposer cette date')}
                variante="secondaire"
                desactive={enCours}
                onPress={() => envoyer({ action: 'date', date: date.toISOString() }, t('Date proposée.')).then(() => setDate(null))}
              />
            </>
          ) : (
            <Bouton label={t('Proposer une date')} variante="secondaire" onPress={() => setDate(new Date(m.dateProposee ?? m.dateLimite))} />
          )}
          {!!m.dateProposee && <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>{t('Date proposée : {date}', { date: formatDateHeure(m.dateProposee) })}</Text>}
        </>
      )}

      <Titre>{t('Message')}</Titre>
      <Champ label={t('Un mot pour {de}', { de: m.de })} value={commentaire} onChangeText={setCommentaire} multiline placeholder={t('Ex. RDV pris avec l’Apave pour mardi')} />
      <Bouton
        label={t('Envoyer le message')}
        variante="secondaire"
        desactive={enCours || !commentaire.trim()}
        onPress={() => envoyer({ action: 'commentaire', texte: commentaire.trim() }, t('Message envoyé.')).then(() => setCommentaire(''))}
      />

      {!fini ? (
        <Bouton
          label={t('C’est fait !')}
          desactive={enCours}
          onPress={async () => {
            const restant = total - faites;
            if (restant > 0 && !(await confirmer(t('Tout est fait ?'), t('{n} étape(s) ne sont pas cochées.', { n: restant })))) return;
            await envoyer({ action: 'terminer' }, t('Merci ! {de} est prévenu.', { de: m.de }));
          }}
        />
      ) : (
        <Carte accent={couleurs.succes}>
          <View style={styles.ligne}>
            <Ionicons name="checkmark-circle" size={22} color={couleurs.succes} />
            <Text style={[styles.carteTitre, { flex: 1 }]}>{t('Terminé, merci ! {de} a été prévenu.', { de: m.de })}</Text>
          </View>
        </Carte>
      )}
      {message && (
        <Text accessibilityLiveRegion="polite" style={{ color: couleurs.texteDoux, paddingHorizontal: 4 }}>
          {message}
        </Text>
      )}

      <Titre>{t('Suivi')}</Titre>
      {[...m.journal].reverse().map((x, i) => (
        <Text key={i} style={[styles.carteSousTitre, { paddingHorizontal: 4, fontSize: 13 }]}>
          {formatDateHeure(x.le)} · {texteEvenement(x, m.pour, m.de, 'tiers')}
        </Text>
      ))}
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4, fontSize: 12, marginTop: 8 }]}>
        {t('Mon Agenda · Ce lien ne donne accès qu’à cette action. Les informations sont effacées 60 jours après la fin.')}
      </Text>
    </Formulaire>
  );
}
