import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { ChampDate } from '@/components/ChampDate';
import { EnvoiMission } from '@/components/EnvoiMission';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Formulaire, styles, Titre } from '@/components/ui';
import { t } from '@/lib/i18n';
import { etapesParDefaut, messageMission } from '@/lib/missions';
import { retour } from '@/lib/navigation';
import { useStore } from '@/lib/store';

/** Confier une alerte (contrôle, démarche…) à une personne extérieure, avec une liste d'étapes à cocher. */
export default function Confier() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tout, confierAlerte } = useStore();
  const a = tout.alertes.find((x) => x.id === id);
  const [pour, setPour] = useState(a?.mission?.etat.pour ?? '');
  const [contact, setContact] = useState(a?.mission?.contact ?? a?.telephoneOrganisme ?? '');
  const [dateLimite, setDateLimite] = useState(() => new Date(a?.date ?? Date.now()));
  // Organisme, équipement et lieu sont déjà transmis : seules les notes servent de précisions
  const [details, setDetails] = useState(a?.notes ?? '');
  const [etapes, setEtapes] = useState<string[]>(() => (a ? etapesParDefaut(a) : []));
  const [nouvelle, setNouvelle] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [lien, setLien] = useState<string | null>(null);

  if (!a) return <Redirect href="/" />;

  const creer = async () => {
    setEnCours(true);
    setErreur(null);
    try {
      setLien(
        await confierAlerte(a.id, {
          pour: pour.trim(),
          contact: contact.trim(),
          dateLimite: dateLimite.toISOString(),
          details: details.trim(),
          etapes: etapes.map((e) => e.trim()).filter(Boolean),
        }),
      );
    } catch (e) {
      setErreur(e instanceof Error ? e.message : t('Action impossible.'));
    } finally {
      setEnCours(false);
    }
  };

  if (lien) {
    const etat = tout.alertes.find((x) => x.id === a.id)?.mission?.etat;
    const message = messageMission({ pour: pour.trim(), de: etat?.de ?? '', titre: a.titre, dateLimite: dateLimite.toISOString(), lien });
    return (
      <Formulaire>
        <Carte accent={couleurs.succes}>
          <View style={styles.ligne}>
            <Ionicons name="checkmark-circle" size={22} color={couleurs.succes} />
            <Text style={[styles.carteTitre, { flex: 1 }]}>{t('Lien prêt pour {pour}', { pour: pour.trim() })}</Text>
          </View>
          <Text style={styles.carteSousTitre}>{t('Envoyez-le maintenant. Vous serez prévenu à chaque étape cochée, et vous suivez tout dans la fiche.')}</Text>
        </Carte>
        <Text selectable style={[styles.carteSousTitre, { paddingHorizontal: 4 }]} accessibilityLabel={t('Message envoyé')}>
          {message}
        </Text>
        <EnvoiMission message={message} contact={contact} sujet={a.titre} />
        <Bouton label={t('Terminé')} variante="secondaire" onPress={retour} />
      </Formulaire>
    );
  }

  return (
    <Formulaire>
      <Text style={[styles.carteSousTitre, { fontSize: 15, paddingHorizontal: 4 }]}>
        {t('La personne reçoit un lien : sans compte ni appli, elle voit cette action, coche les étapes, propose une date et joint le PV. Vous suivez tout ici.')}
      </Text>
      <Carte>
        <Text style={styles.carteTitre}>{a.titre}</Text>
        {!!a.organisme && <Text style={styles.carteSousTitre}>{a.organisme}</Text>}
      </Carte>
      <Champ label={t('Confier à (nom) *')} value={pour} onChangeText={setPour} placeholder={t('Ex. Paul, chef d’atelier')} autoFocus />
      <Champ
        label={t('Son téléphone ou e-mail (pour envoyer le lien)')}
        value={contact}
        onChangeText={setContact}
        placeholder="06 12 34 56 78"
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <ChampDate label={t('À faire avant le')} valeur={dateLimite} onChange={setDateLimite} />
      <Champ label={t('Précisions (visibles par la personne)')} value={details} onChangeText={setDetails} multiline />

      <Titre>{t('Étapes à cocher')}</Titre>
      {etapes.map((e, i) => (
        <View key={i} style={[styles.carte, styles.ligne, { paddingVertical: 6 }]}>
          <Text style={{ color: couleurs.texteDoux, width: 20 }}>{i + 1}.</Text>
          <TextInput
            value={e}
            onChangeText={(v) => setEtapes((l) => l.map((x, j) => (j === i ? v : x)))}
            accessibilityLabel={t('Étape {n}', { n: i + 1 })}
            style={{ flex: 1, fontSize: 16, color: couleurs.texte, paddingVertical: 6 }}
          />
          <Pressable hitSlop={10} accessibilityLabel={t('Retirer l’étape {n}', { n: i + 1 })} onPress={() => setEtapes((l) => l.filter((_, j) => j !== i))}>
            <Ionicons name="close-circle-outline" size={22} color={couleurs.texteDoux} />
          </Pressable>
        </View>
      ))}
      <View style={[styles.ligne, { gap: 8 }]}>
        <View style={{ flex: 1 }}>
          <Champ label={t('Nouvelle étape')} value={nouvelle} onChangeText={setNouvelle} placeholder={t('Ex. Remettre les clés du chariot')} />
        </View>
      </View>
      <Bouton
        label={t('Ajouter l’étape')}
        variante="secondaire"
        desactive={!nouvelle.trim() || etapes.length >= 15}
        onPress={() => {
          setEtapes((l) => [...l, nouvelle.trim()]);
          setNouvelle('');
        }}
      />
      {erreur && <Text style={{ color: couleurs.danger, paddingHorizontal: 4 }}>{erreur}</Text>}
      <Bouton
        label={a.mission ? t('Remplacer par un nouveau lien') : t('Créer le lien')}
        desactive={enCours || !pour.trim() || !etapes.some((e) => e.trim())}
        onPress={creer}
      />
      {a.mission && (
        <Text style={[styles.carteSousTitre, { paddingHorizontal: 4, fontSize: 13 }]}>
          {t('L’ancien lien ne fonctionnera plus.')}
        </Text>
      )}
    </Formulaire>
  );
}
