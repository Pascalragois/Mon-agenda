import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Share, Text, View } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Formulaire, styles, Titre } from '@/components/ui';
import { formatDateHeure } from '@/lib/dates';
import { creerEquipe, rejoindreEquipe } from '@/lib/equipe';
import { useStore } from '@/lib/store';

const formatCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
const COULEUR = '#9333EA';

/**
 * Espace Famille : partager des fiches Perso avec ses proches (rendez-vous des enfants, cantine, papiers, factures du foyer).
 * Rien n'est partagé sans le choisir fiche par fiche ; chaque fiche peut être « pour » un membre, qui reçoit le rappel.
 */
export default function Famille() {
  const { famille, profil, tout, installerFamille, quitterFamille, synchroniserEquipe } = useStore();
  const [nom, setNom] = useState(profil.nom ? `Famille ${profil.nom}` : '');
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
      setMessage(e instanceof Error ? e.message : 'Action impossible.');
    } finally {
      setEnCours(false);
    }
  };

  if (!famille) {
    return (
      <Formulaire>
        <Text style={[styles.carteSousTitre, { fontSize: 15 }]}>
          Partagez avec votre conjoint, vos enfants ou vos parents les rendez-vous, devoirs, papiers à renouveler et factures du foyer.
          Chacun voit les fiches partagées, peut les modifier, et le rappel arrive à la personne concernée.
        </Text>
        <Carte>
          <Text style={styles.carteSousTitre}>🔒 Rien n&apos;est partagé automatiquement : vous choisissez fiche par fiche (« Partager avec la famille »).</Text>
          <Text style={styles.carteSousTitre}>💼 Votre espace Pro n&apos;est jamais visible par la famille.</Text>
        </Carte>
        <Champ label="Votre prénom (visible par la famille) *" value={pseudo} onChangeText={setPseudo} placeholder="Ex. Marie" />

        <Titre>Créer l&apos;espace Famille</Titre>
        <Champ label="Nom de la famille" value={nom} onChangeText={setNom} placeholder="Ex. Famille Durand" />
        <Bouton
          label="Créer ma famille"
          desactive={enCours || nom.trim().length < 2 || !pseudo.trim()}
          onPress={() => agir(async () => installerFamille(await creerEquipe(nom.trim(), pseudo.trim()), false))}
        />

        <Titre>Rejoindre ma famille</Titre>
        <Champ label="Code reçu d'un proche" value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="ABCD-2345" />
        <Bouton
          label="Rejoindre"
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
            {m === famille.pseudo ? ' (moi)' : ''} · {partagees.filter((x) => x.responsable === m).length} fiche(s) pour {m === famille.pseudo ? 'moi' : m}
          </Text>
        ))}
        <Text style={styles.carteSousTitre}>
          {partagees.length} fiche(s) partagée(s), dont {pourMoi} pour moi
        </Text>
      </Carte>
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        Pour partager une fiche : ouvrez-la, activez « Partager avec la famille » et choisissez pour qui. Sans choix, toute la famille
        reçoit le rappel.
      </Text>

      <Titre>Inviter un proche</Titre>
      <Carte>
        <Text style={styles.carteSousTitre}>Code de la famille</Text>
        <Text selectable accessibilityLabel="Code de la famille" style={{ fontSize: 28, fontWeight: '800', letterSpacing: 2, color: couleurs.texte }}>
          {formatCode(famille.code)}
        </Text>
        <Bouton
          label="Envoyer le code"
          onPress={() =>
            Share.share({
              message: `Rejoins « ${famille.nom} » sur Mon Agenda : Profil › Famille › Rejoindre, code ${formatCode(famille.code)}`,
            }).catch(() => undefined)
          }
        />
        <Text style={[styles.carteSousTitre, { fontSize: 13 }]}>Ne transmettez ce code qu&apos;à vos proches : il donne accès aux fiches partagées.</Text>
      </Carte>

      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {famille.synchroniseLe ? `Synchronisé le ${formatDateHeure(famille.synchroniseLe)}` : 'Pas encore synchronisé'}
      </Text>
      <Bouton label="Synchroniser maintenant" variante="secondaire" desactive={enCours} onPress={() => agir(synchroniserEquipe)} />
      <Bouton
        label="Quitter la famille"
        variante="danger"
        desactive={enCours}
        onPress={async () => {
          if (await confirmer('Quitter la famille ?', 'Les fiches de vos proches seront retirées de ce téléphone. Les vôtres restent, sans être partagées.', 'Quitter')) {
            await agir(quitterFamille);
          }
        }}
      />
      {message && <Text style={{ color: couleurs.danger }}>{message}</Text>}
    </Formulaire>
  );
}
