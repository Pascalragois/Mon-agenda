import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Share, Text, View } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Formulaire, Interrupteur, styles, Titre } from '@/components/ui';
import { formatDateHeure } from '@/lib/dates';
import { creerEquipe, rejoindreEquipe } from '@/lib/equipe';
import { useStore } from '@/lib/store';

const formatCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;

/** Équipe de l'espace Pro : partager rendez-vous, alertes et contrats avec des collègues. */
export default function Equipe() {
  const { equipe, profil, tout, installerEquipe, quitterEquipe, synchroniserEquipe } = useStore();
  const [nomEquipe, setNomEquipe] = useState(profil.entreprise);
  const [pseudo, setPseudo] = useState([profil.prenom, profil.nom].filter(Boolean).join(' ') || profil.pseudo);
  const [code, setCode] = useState('');
  const [partagerExistants, setPartagerExistants] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const nbPro = [...tout.rendezVous, ...tout.alertes, ...tout.contrats].filter((x) => x.espace === 'pro').length;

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

  if (!equipe) {
    return (
      <Formulaire>
        <Text style={[styles.carteSousTitre, { fontSize: 15 }]}>
          Partagez les rendez-vous clients, échéances et contrats de l&apos;espace Pro avec vos collègues : chacun les voit, peut les
          modifier et reçoit les rappels. L&apos;espace Perso n&apos;est jamais partagé.
        </Text>
        <Champ label="Votre nom (visible par vos collègues) *" value={pseudo} onChangeText={setPseudo} placeholder="Ex. Pascal R." />
        {nbPro > 0 && (
          <Interrupteur label={`Partager aussi mes ${nbPro} fiche(s) Pro existante(s)`} valeur={partagerExistants} onChange={setPartagerExistants} />
        )}

        <Titre>Créer une équipe</Titre>
        <Champ label="Nom de l'équipe" value={nomEquipe} onChangeText={setNomEquipe} placeholder="Ex. Agence Valence" />
        <Bouton
          label="Créer l'équipe"
          desactive={enCours || nomEquipe.trim().length < 2 || !pseudo.trim()}
          onPress={() => agir(async () => installerEquipe(await creerEquipe(nomEquipe.trim(), pseudo.trim()), partagerExistants))}
        />

        <Titre>Rejoindre une équipe</Titre>
        <Champ label="Code d'invitation reçu" value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="ABCD-2345" />
        <Bouton
          label="Rejoindre"
          variante="secondaire"
          desactive={enCours || code.replace(/[^A-Za-z0-9]/g, '').length < 8 || !pseudo.trim()}
          onPress={() => agir(async () => installerEquipe(await rejoindreEquipe(code.replace(/[^A-Za-z0-9]/g, ''), pseudo.trim()), partagerExistants))}
        />
        {message && <Text style={{ color: couleurs.danger }}>{message}</Text>}
      </Formulaire>
    );
  }

  const partagees = [...tout.rendezVous, ...tout.alertes, ...tout.contrats].filter((x) => x.partage).length;

  return (
    <Formulaire>
      <Carte accent="#0F766E">
        <View style={styles.ligne}>
          <Ionicons name="people" size={22} color="#0F766E" />
          <Text style={[styles.carteTitre, { fontSize: 18 }]}>{equipe.nom}</Text>
        </View>
        <Text style={styles.carteSousTitre}>
          {equipe.membres.length} membre(s) : {equipe.membres.join(', ')}
        </Text>
        <Text style={styles.carteSousTitre}>{partagees} fiche(s) partagée(s)</Text>
      </Carte>

      <Titre>Inviter un collègue</Titre>
      <Carte>
        <Text style={styles.carteSousTitre}>Code d&apos;invitation</Text>
        <Text selectable accessibilityLabel="Code d'invitation" style={{ fontSize: 28, fontWeight: '800', letterSpacing: 2, color: couleurs.texte }}>
          {formatCode(equipe.code)}
        </Text>
        <Bouton
          label="Envoyer le code"
          onPress={() =>
            Share.share({
              message: `Rejoins l'équipe « ${equipe.nom} » sur Mon Agenda : Profil › Mon équipe › Rejoindre, code ${formatCode(equipe.code)}`,
            }).catch(() => undefined)
          }
        />
        <Text style={[styles.carteSousTitre, { fontSize: 13 }]}>Ne transmettez ce code qu&apos;à vos collègues : il donne accès aux fiches partagées.</Text>
      </Carte>

      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {equipe.synchroniseLe ? `Synchronisé le ${formatDateHeure(equipe.synchroniseLe)}` : 'Pas encore synchronisé'}
      </Text>
      <Bouton label="Synchroniser maintenant" variante="secondaire" desactive={enCours} onPress={() => agir(synchroniserEquipe)} />
      <Bouton
        label="Quitter l'équipe"
        variante="danger"
        desactive={enCours}
        onPress={async () => {
          if (await confirmer("Quitter l'équipe ?", 'Les fiches de vos collègues seront retirées de ce téléphone. Les vôtres restent, sans être partagées.')) {
            await agir(quitterEquipe);
          }
        }}
      />
      {message && <Text style={{ color: couleurs.danger }}>{message}</Text>}
    </Formulaire>
  );
}
