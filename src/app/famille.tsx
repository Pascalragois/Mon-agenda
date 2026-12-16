import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Share, Text, View } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Formulaire, styles, Titre } from '@/components/ui';
import { formatDateHeure } from '@/lib/dates';
import { t } from '@/lib/i18n';
import { creerEquipe, rejoindreEquipe } from '@/lib/equipe';
import { useStore } from '@/lib/store';

const formatCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
const COULEUR = '#9333EA';

/**
 * Espace Famille : partager des fiches Perso avec ses proches (rendez-vous des enfants, cantine, papiers, factures du foyer).
 * Rien n'est partagé sans le choisir fiche par fiche ; chaque fiche peut être « pour » un membre, qui reçoit le rappel.
 */
export default function Famille() {
  const { famille, profil, tout, installerFamille, quitterFamille, synchroniserEquipe, espaces } = useStore();
  const [nom, setNom] = useState(profil.nom ? t('Famille {nom}', { nom: profil.nom }) : '');
  const [pseudo, setPseudo] = useState(profil.prenom || profil.pseudo);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const agir = async (action: () => Promise<void>) => {
    setEnCours(true);
    setMessage(null);
    try {
      await action();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t('Action impossible.'));
    } finally {
      setEnCours(false);
    }
  };

  if (!famille) {
    return (
      <Formulaire>
        <Text style={[styles.carteSousTitre, { fontSize: 15 }]}>
          {t('Partagez avec votre conjoint, vos enfants ou vos parents les rendez-vous, devoirs, papiers à renouveler et factures du foyer. Chacun voit les fiches partagées, peut les modifier, et le rappel arrive à la personne concernée.')}
        </Text>
        <Carte>
          <Text style={styles.carteSousTitre}>🔒 {t("Rien n'est partagé automatiquement : vous choisissez fiche par fiche (« Partager avec la famille »).")}</Text>
          {espaces.includes('pro') && <Text style={styles.carteSousTitre}>💼 {t("Votre espace Pro n'est jamais visible par la famille.")}</Text>}
        </Carte>
        <Champ label={t('Votre prénom (visible par la famille) *')} value={pseudo} onChangeText={setPseudo} placeholder={t('Ex. Marie')} />

        <Titre>{t('Créer l\'espace Famille')}</Titre>
        <Champ label={t('Nom de la famille')} value={nom} onChangeText={setNom} placeholder={t('Ex. Famille Durand')} />
        <Bouton
          label={t('Créer ma famille')}
          desactive={enCours || nom.trim().length < 2 || !pseudo.trim()}
          onPress={() => agir(async () => installerFamille(await creerEquipe(nom.trim(), pseudo.trim()), false))}
        />

        <Titre>{t('Rejoindre ma famille')}</Titre>
        <Champ label={t('Code reçu d\'un proche')} value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="ABCD-2345" />
        <Bouton
          label={t('Rejoindre')}
          variante="secondaire"
          desactive={enCours || code.replace(/[^A-Za-z0-9]/g, '').length < 8 || !pseudo.trim()}
          onPress={() => agir(async () => installerFamille(await rejoindreEquipe(code.replace(/[^A-Za-z0-9]/g, ''), pseudo.trim()), false))}
        />
        {message && <Text style={{ color: couleurs.danger }}>{message}</Text>}
      </Formulaire>
    );
  }

  const fichesPerso = [...tout.rendezVous, ...tout.alertes, ...tout.contrats].filter((x) => x.espace !== 'pro');
  const partagees = fichesPerso.filter((x) => x.partage);
  const pourMoi = partagees.filter((x) => x.responsable === famille.pseudo).length;

  return (
    <Formulaire>
      <Carte accent={COULEUR}>
        <View style={styles.ligne}>
          <Ionicons name="home" size={22} color={COULEUR} />
          <Text style={[styles.carteTitre, { fontSize: 18 }]}>{famille.nom}</Text>
        </View>
        {famille.membres.map((m) => (
          <Text key={m} style={styles.carteSousTitre}>
            {m}
            {m === famille.pseudo ? ' ' + t('(moi)') : ''} ·{' '}
            {m === famille.pseudo
              ? t('{n} fiche(s) pour moi', { n: partagees.filter((x) => x.responsable === m).length })
              : t('{n} fiche(s) pour {nom}', { n: partagees.filter((x) => x.responsable === m).length, nom: m })}
          </Text>
        ))}
        <Text style={styles.carteSousTitre}>
          {t('{n} fiche(s) partagée(s), dont {moi} pour moi', { n: partagees.length, moi: pourMoi })}
        </Text>
      </Carte>
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {t('Pour partager une fiche : ouvrez-la, activez « Partager avec la famille » et choisissez pour qui. Sans choix, toute la famille reçoit le rappel.')}
      </Text>

      <Titre>{t('Inviter un proche')}</Titre>
      <Carte>
        <Text style={styles.carteSousTitre}>{t('Code de la famille')}</Text>
        <Text selectable accessibilityLabel={t('Code de la famille')} style={{ fontSize: 28, fontWeight: '800', letterSpacing: 2, color: couleurs.texte }}>
          {formatCode(famille.code)}
        </Text>
        <Bouton
          label={t('Envoyer le code')}
          onPress={() =>
            Share.share({
              message: t('Rejoins « {nom} » sur Mon Agenda : Profil › Famille › Rejoindre, code {code}', { nom: famille.nom, code: formatCode(famille.code) }),
            }).catch(() => undefined)
          }
        />
        <Text style={[styles.carteSousTitre, { fontSize: 13 }]}>{t("Ne transmettez ce code qu'à vos proches : il donne accès aux fiches partagées.")}</Text>
      </Carte>

      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {famille.synchroniseLe ? t('Synchronisé le {date}', { date: formatDateHeure(famille.synchroniseLe) }) : t('Pas encore synchronisé')}
      </Text>
      <Bouton label={t('Synchroniser maintenant')} variante="secondaire" desactive={enCours} onPress={() => agir(synchroniserEquipe)} />
      <Bouton
        label={t('Quitter la famille')}
        variante="danger"
        desactive={enCours}
        onPress={async () => {
          if (await confirmer(t('Quitter la famille ?'), t('Les fiches de vos proches seront retirées de ce téléphone. Les vôtres restent, sans être partagées.'), t('Quitter'))) {
            await agir(quitterFamille);
          }
        }}
      />
      {message && <Text style={{ color: couleurs.danger }}>{message}</Text>}
    </Formulaire>
  );
}
