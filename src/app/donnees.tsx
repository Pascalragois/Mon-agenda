import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Formulaire, styles, Titre } from '@/components/ui';
import { libellesDomaines } from '@/lib/consentement';
import { texteAdresse } from '@/lib/courriels';
import { formatDate } from '@/lib/dates';
import { t } from '@/lib/i18n';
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
    partagerFichierTexte(exportLisible({ ...store, ...tout }), `reminder-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`, {
      mime: 'application/json',
      uti: 'public.json',
      titre: t('Mes données'),
    }).catch(() => setMessage(t('Export impossible.')));

  const retirerOffres = async () => {
    if (!(await confirmer(t('Retirer toutes vos offres ?'), t('Vos contrats et contrôles seront supprimés chez nos partenaires.'), t('Retirer')))) return;
    try {
      await changerDomainesOffres({ profil, contrats: tout.contrats, alertes: tout.alertes, enregistrerProfil, enregistrerContrat, enregistrerAlerte }, []);
      setMessage(t('Accord retiré : vos données ont été supprimées chez nos partenaires.'));
    } catch {
      setMessage(t('Serveur injoignable : réessayez plus tard.'));
    }
  };

  const effacer = async () => {
    if (!(await confirmer(
        t('Tout effacer ?'),
        t('Vos rendez-vous, alertes, contrats et documents seront effacés de ce téléphone, ainsi que vos données en ligne (sauvegarde, offres, équipe, famille). C’est définitif.'),
        t('Tout effacer'),
      ))) return;
    setEnCours(true);
    setMessage(null);
    try {
      let problemes = await toutEffacer();
      if (problemes.length) {
        const quandMeme = await confirmer(
          t('Pas de connexion'),
          t('Impossible d’effacer en ligne : {liste}. Effacer quand même ce téléphone ? Ces données resteraient sur le serveur.', { liste: problemes.join(', ') }),
          t('Effacer ce téléphone'),
        );
        if (!quandMeme) {
          setMessage(t('Rien n’a été effacé. Réessayez avec une connexion.'));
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
      <Titre>{t('Sur ce téléphone')}</Titre>
      <Carte>
        <Text accessibilityLabel={t('Inventaire')} style={[styles.carteTitre, { fontSize: 15 }]}>
          {t('{rdv} rendez-vous · {alertes} alerte(s) · {contrats} contrat(s) · {documents} photo(s) ou PDF', {
            rdv: inv.rendezVous,
            alertes: inv.alertes,
            contrats: inv.contrats,
            documents: inv.documents,
          })}
        </Text>
        <Text style={styles.carteSousTitre}>
          {t('Tout est enregistré sur ce téléphone. Les rappels sont programmés par le téléphone lui-même, sans passer par un serveur. Seul ce qui est listé ci-dessous en sort, et seulement si vous l’avez activé.')}
        </Text>
      </Carte>

      <Titre>{t('Ce qui sort du téléphone')}</Titre>
      <Ligne icone="scan-outline" titre={t('Lecture des documents')} etat={t('À chaque lecture')}>
        {t('Une photo, un PDF ou un long texte que vous faites lire est envoyé à notre serveur et, si la lecture intelligente est activée, au service Claude (Anthropic) pour en extraire les dates. Reminder ne le conserve pas (un document partagé depuis une autre app vers la version web y attend au plus 10 minutes, puis il est effacé). Les phrases courtes (« Forfait mobile Free jusqu’au 15 mars ») sont lues sur le téléphone.')}
      </Ligne>
      <Ligne icone="cloud-upload-outline" titre={t('Sauvegarde')} etat={sauvegarde ? t('Activée') : t('Désactivée')} couleur={sauvegarde ? ACTIF : undefined}>
        {sauvegarde
          ? t('Chiffrée sur le téléphone avec votre clé : illisible pour nous.') +
            (sauvegarde.derniereLe ? ' ' + t('Dernière le {date}.', { date: formatDate(sauvegarde.derniereLe) }) : '')
          : t('Rien n’est envoyé.')}
      </Ligne>
      {store.profil.adresseCourriel && (
        <Ligne icone="mail-outline" titre={t('Adresse Reminder')} etat={t('Activée')} couleur={ACTIF}>
          {t('Les e-mails transférés à {adresse} attendent sur notre serveur (30 jours au plus) que l’application les relève, puis ils y sont effacés.', {
            adresse: texteAdresse(store.profil.adresseCourriel),
          })}
        </Ligne>
      )}
      {(equipe || inv.partageesEquipe > 0) && (
        <Ligne icone="people-outline" titre={t('Équipe Pro')} etat={t('{n} fiche(s)', { n: inv.partageesEquipe })} couleur={equipe ? ACTIF : undefined}>
          {equipe
            ? t('Les fiches partagées avec « {nom} » ({membres}) passent par notre serveur pour être transmises. Elles n’y sont pas chiffrées de bout en bout. Les photos et PDF restent sur votre téléphone.', {
                nom: equipe.nom,
                membres: equipe.membres.join(', '),
              })
            : t('Aucune équipe.')}
        </Ligne>
      )}
      <Ligne icone="home-outline" titre={t('Famille')} etat={famille ? t('{n} fiche(s)', { n: inv.partageesFamille }) : t('Aucune')} couleur={famille ? ACTIF : undefined}>
        {famille
          ? t('Les fiches que vous partagez avec « {nom} » ({membres}) passent par notre serveur, comme pour l’équipe. Les autres restent privées.', {
              nom: famille.nom,
              membres: famille.membres.join(', '),
            })
          : t('Rien n’est partagé.')}
      </Ligne>
      <Ligne icone="pricetags-outline" titre={t('Offres commerciales')} etat={inv.domainesOffres.length ? t('{n} fiche(s)', { n: inv.offres }) : t('Refusées')} couleur={inv.domainesOffres.length ? ACTIF : undefined}>
        {inv.domainesOffres.length
          ? t('Vous avez accepté des offres pour : {domaines}. Les contrats et contrôles concernés (fournisseur, prix, échéance) et vos coordonnées sont transmis à nos partenaires.', {
              domaines: libellesDomaines(inv.domainesOffres),
            })
          : t('Aucune donnée n’est transmise à des partenaires.')}
      </Ligne>
      <Ligne icone="person-outline" titre={t('Invitations')} etat={t('{n} événement(s)', { n: inv.participations })} couleur={inv.participations ? ACTIF : undefined}>
        {inv.participations
          ? t('Votre pseudo « {pseudo} » est visible des autres invités de ces événements qui partagent aussi leur participation.', { pseudo: profil.pseudo || '—' })
          : t('Votre participation n’est partagée pour aucun événement.')}
      </Ligne>

      {(store.espaces.includes('pro') || inv.missions > 0) && (
      <Ligne icone="person-add-outline" titre={t('Actions confiées')} etat={t('{n} lien(s)', { n: inv.missions })} couleur={inv.missions ? ACTIF : undefined}>
        {inv.missions
          ? t('Pour chaque action confiée, le titre, les étapes, la date limite, vos noms et le PV joint sont sur notre serveur. Seule la personne qui a le lien y accède. Retirer l’accès efface aussitôt les détails et le PV ; le reste est effacé 60 jours après la fin.')
          : t('Aucune action confiée à un tiers.')}
      </Ligne>
      )}

      <Titre>{t('Vos droits')}</Titre>
      <Bouton label={t('Télécharger mes données (fichier lisible)')} variante="secondaire" onPress={telecharger} />
      {inv.domainesOffres.length > 0 && <Bouton label={t('Retirer toutes mes offres')} variante="secondaire" onPress={retirerOffres} />}
      <Bouton label={t('Tout effacer')} variante="danger" desactive={enCours} onPress={effacer} />
      {message && <Text style={{ color: couleurs.texteDoux, paddingHorizontal: 4 }}>{message}</Text>}
    </Formulaire>
  );
}
