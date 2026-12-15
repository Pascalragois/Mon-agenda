import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Formulaire, styles, Titre } from '@/components/ui';
import { libellesDomaines } from '@/lib/consentement';
import { formatDate } from '@/lib/dates';
import { partagerFichierTexte } from '@/lib/fichier';
import { changerDomainesOffres } from '@/lib/offres';
import { useStore } from '@/lib/store';
import { exportLisible, inventaire } from '@/lib/vosDonnees';

function Ligne({ icone, titre, etat, children, couleur = couleurs.texteDoux }: { icone: keyof typeof Ionicons.glyphMap; titre: string; etat: string; children: React.ReactNode; couleur?: string }) {
  return (
    <Carte>
      <View style={styles.ligne}>
        <Ionicons name={icone} size={20} color={couleur} />
        <Text style={[styles.carteTitre, { flex: 1 }]}>{titre}</Text>
        <Text style={[styles.carteSousTitre, { color: couleur, fontWeight: '600' }]}>{etat}</Text>
      </View>
      <Text style={styles.carteSousTitre}>{children}</Text>
    </Carte>
  );
}

/** Ce que l'app garde, ce qui sort du téléphone et vers qui ; télécharger ou tout effacer. */
export default function VosDonnees() {
  const store = useStore();
  const { profil, tout, equipe, famille, sauvegarde, toutEffacer, enregistrerProfil, enregistrerContrat, enregistrerAlerte } = store;
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const inv = inventaire({ ...store, ...tout });
  const ACTIF = couleurs.succes;

  const telecharger = () =>
    partagerFichierTexte(exportLisible({ ...store, ...tout }), `mon-agenda-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`, {
      mime: 'application/json',
      uti: 'public.json',
      titre: 'Mes données',
    }).catch(() => setMessage('Export impossible.'));

  const retirerOffres = async () => {
    if (!(await confirmer('Retirer toutes vos offres ?', 'Vos contrats et contrôles seront supprimés chez nos partenaires.', 'Retirer'))) return;
    try {
      await changerDomainesOffres({ profil, contrats: tout.contrats, alertes: tout.alertes, enregistrerProfil, enregistrerContrat, enregistrerAlerte }, []);
      setMessage('Accord retiré : vos données ont été supprimées chez nos partenaires.');
    } catch {
      setMessage('Serveur injoignable : réessayez plus tard.');
    }
  };

  const effacer = async () => {
    if (!(await confirmer('Tout effacer ?', 'Vos rendez-vous, alertes, contrats et documents seront effacés de ce téléphone, ainsi que vos données en ligne (sauvegarde, offres, équipe, famille). C’est définitif.', 'Tout effacer'))) return;
    setEnCours(true);
    setMessage(null);
    try {
      let problemes = await toutEffacer();
      if (problemes.length) {
        const quandMeme = await confirmer(
          'Pas de connexion',
          `Impossible d’effacer en ligne : ${problemes.join(', ')}. Effacer quand même ce téléphone ? Ces données resteraient sur le serveur.`,
          'Effacer ce téléphone',
        );
        if (!quandMeme) {
          setMessage('Rien n’a été effacé. Réessayez avec une connexion.');
          return;
        }
        problemes = await toutEffacer(true);
      }
      router.replace('/bienvenue');
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Formulaire>
      <Titre>Sur ce téléphone</Titre>
      <Carte>
        <Text accessibilityLabel="Inventaire" style={[styles.carteTitre, { fontSize: 15 }]}>
          {inv.rendezVous} rendez-vous · {inv.alertes} alerte(s) · {inv.contrats} contrat(s) · {inv.documents} photo(s) ou PDF
        </Text>
        <Text style={styles.carteSousTitre}>
          Tout est enregistré sur ce téléphone. Les rappels sont programmés par le téléphone lui-même, sans passer par un serveur.
          Seul ce qui est listé ci-dessous en sort, et seulement si vous l’avez activé.
        </Text>
      </Carte>

      <Titre>Ce qui sort du téléphone</Titre>
      <Ligne icone="scan-outline" titre="Lecture des documents" etat="À chaque lecture">
        Une photo, un PDF ou un long texte que vous faites lire est envoyé à notre serveur et, si la lecture intelligente est
        activée, au service Claude (Anthropic) pour en extraire les dates. Mon Agenda ne le conserve pas. Les phrases courtes
        (« Dentiste mardi 15h ») sont lues sur le téléphone.
      </Ligne>
      <Ligne icone="cloud-upload-outline" titre="Sauvegarde" etat={sauvegarde ? 'Activée' : 'Désactivée'} couleur={sauvegarde ? ACTIF : undefined}>
        {sauvegarde
          ? `Chiffrée sur le téléphone avec votre clé : illisible pour nous.${sauvegarde.derniereLe ? ` Dernière le ${formatDate(sauvegarde.derniereLe)}.` : ''}`
          : 'Rien n’est envoyé.'}
      </Ligne>
      {(equipe || inv.partageesEquipe > 0) && (
        <Ligne icone="people-outline" titre="Équipe Pro" etat={`${inv.partageesEquipe} fiche(s)`} couleur={equipe ? ACTIF : undefined}>
          {equipe
            ? `Les fiches partagées avec « ${equipe.nom} » (${equipe.membres.join(', ')}) passent par notre serveur pour être transmises. Elles n’y sont pas chiffrées de bout en bout. Les photos et PDF restent sur votre téléphone.`
            : 'Aucune équipe.'}
        </Ligne>
      )}
      <Ligne icone="home-outline" titre="Famille" etat={famille ? `${inv.partageesFamille} fiche(s)` : 'Aucune'} couleur={famille ? ACTIF : undefined}>
        {famille
          ? `Les fiches que vous partagez avec « ${famille.nom} » (${famille.membres.join(', ')}) passent par notre serveur, comme pour l’équipe. Les autres restent privées.`
          : 'Rien n’est partagé.'}
      </Ligne>
      <Ligne icone="pricetags-outline" titre="Offres commerciales" etat={inv.domainesOffres.length ? `${inv.offres} fiche(s)` : 'Refusées'} couleur={inv.domainesOffres.length ? ACTIF : undefined}>
        {inv.domainesOffres.length
          ? `Vous avez accepté des offres pour : ${libellesDomaines(inv.domainesOffres)}. Les contrats et contrôles concernés (fournisseur, prix, échéance) et vos coordonnées sont transmis à nos partenaires.`
          : 'Aucune donnée n’est transmise à des partenaires.'}
      </Ligne>
      <Ligne icone="person-outline" titre="Invitations" etat={`${inv.participations} événement(s)`} couleur={inv.participations ? ACTIF : undefined}>
        {inv.participations
          ? `Votre pseudo « ${profil.pseudo || '—'} » est visible des autres invités de ces événements qui partagent aussi leur participation.`
          : 'Votre participation n’est partagée pour aucun événement.'}
      </Ligne>

      <Titre>Vos droits</Titre>
      <Bouton label="Télécharger mes données (fichier lisible)" variante="secondaire" onPress={telecharger} />
      {inv.domainesOffres.length > 0 && <Bouton label="Retirer toutes mes offres" variante="secondaire" onPress={retirerOffres} />}
      <Bouton label="Tout effacer" variante="danger" desactive={enCours} onPress={effacer} />
      {message && <Text style={{ color: couleurs.texteDoux, paddingHorizontal: 4 }}>{message}</Text>}
    </Formulaire>
  );
}
