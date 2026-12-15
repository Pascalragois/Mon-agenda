import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Text } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { ChoixDomainesOffres } from '@/components/ChoixDomainesOffres';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Choix, Formulaire, styles, Titre } from '@/components/ui';
import { consentementAJour, domainesAcceptes, profilComplet } from '@/lib/consentement';
import { formatDate } from '@/lib/dates';
import { changerDomainesOffres } from '@/lib/offres';
import { HEURES_RESUME, libelleHeure, RESUME_PAR_DEFAUT } from '@/lib/resume';
import { useStore } from '@/lib/store';
import type { TypeCompte } from '@/lib/types';

export default function Profil() {
  const { profil, tout, espaces, equipe, famille, sauvegarde, enregistrerProfil, enregistrerContrat, enregistrerAlerte } = useStore();
  const contrats = tout.contrats;
  const [typeCompte, setTypeCompte] = useState<TypeCompte>(profil.typeCompte ?? 'particulier');
  const [prenom, setPrenom] = useState(profil.prenom);
  const [nom, setNom] = useState(profil.nom);
  const [email, setEmail] = useState(profil.email);
  const [telephone, setTelephone] = useState(profil.telephone);
  const [codePostal, setCodePostal] = useState(profil.codePostal);
  const [pseudo, setPseudo] = useState(profil.pseudo);
  const [entreprise, setEntreprise] = useState(profil.entreprise);
  const [emailPro, setEmailPro] = useState(profil.emailPro);
  const [telephonePro, setTelephonePro] = useState(profil.telephonePro);
  const [message, setMessage] = useState<string | null>(null);

  const emailOk = (e: string) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  const emailValide = emailOk(email) && emailOk(emailPro);
  const cpValide = !codePostal || /^\d{5}$/.test(codePostal);
  const avecPro = typeCompte !== 'particulier';
  const entrepriseSeule = typeCompte === 'entreprise';

  const enregistrer = async () => {
    await enregistrerProfil({
      ...profil,
      typeCompte,
      prenom: prenom.trim(),
      nom: nom.trim(),
      email: email.trim(),
      telephone: telephone.trim(),
      codePostal: codePostal.trim(),
      pseudo: pseudo.trim(),
      entreprise: entreprise.trim(),
      emailPro: emailPro.trim(),
      telephonePro: telephonePro.trim(),
    });
    setMessage('Profil enregistré.');
  };

  const changerDomaines = async (domaines: string[]) => {
    setMessage(null);
    const retrait = domaines.length < domainesAcceptes(profil).length;
    if (retrait && !(await confirmer('Ne plus recevoir ces offres ?', 'Les données de vos contrats et contrôles concernés seront supprimées chez nos partenaires.'))) return;
    try {
      await changerDomainesOffres({ profil, contrats, alertes: tout.alertes, enregistrerProfil, enregistrerContrat, enregistrerAlerte }, domaines);
      setMessage(domaines.length ? 'Préférences d’offres enregistrées.' : 'Accord retiré, vos données ont été supprimées.');
    } catch {
      setMessage('Serveur injoignable : réessayez plus tard.');
    }
  };

  const resume = profil.resumeMatin ?? RESUME_PAR_DEFAUT;
  const acceptes = domainesAcceptes(profil);
  const actifs = contrats.filter((c) => c.recevoirOffres).length;
  const controlesActifs = tout.alertes.filter((a) => a.recevoirOffres && !a.terminee).length;
  const accordAncien = !!profil.consentementOffres && !consentementAJour(profil);

  return (
    <Formulaire>
      <Titre>Mon compte</Titre>
      <Choix<TypeCompte>
        label="Je suis"
        valeur={typeCompte}
        onChange={setTypeCompte}
        options={[
          { valeur: 'particulier', libelle: 'Un particulier' },
          { valeur: 'entreprise', libelle: 'Une entreprise' },
          { valeur: 'les_deux', libelle: 'Les deux' },
        ]}
      />

      <Titre>{entrepriseSeule ? 'Mon entreprise' : 'Mes coordonnées'}</Titre>
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        Elles restent sur votre téléphone. Elles ne sont transmises que pour les offres que vous acceptez.
      </Text>
      {entrepriseSeule && <Champ label="Entreprise" value={entreprise} onChangeText={setEntreprise} autoComplete="organization" />}
      <Champ label="Prénom" value={prenom} onChangeText={setPrenom} autoComplete="given-name" />
      <Champ label="Nom" value={nom} onChangeText={setNom} autoComplete="family-name" />
      <Champ label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Champ label="Téléphone" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" />
      <Champ label="Code postal" value={codePostal} onChangeText={setCodePostal} keyboardType="number-pad" maxLength={5} />
      {avecPro && !entrepriseSeule && (
        <>
          <Titre>Coordonnées professionnelles</Titre>
          <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
            Utilisées pour les contrats de l&apos;espace Pro (sinon vos coordonnées personnelles).
          </Text>
          <Champ label="Entreprise" value={entreprise} onChangeText={setEntreprise} autoComplete="organization" />
          <Champ label="E-mail pro" value={emailPro} onChangeText={setEmailPro} keyboardType="email-address" autoCapitalize="none" />
          <Champ label="Téléphone pro" value={telephonePro} onChangeText={setTelephonePro} keyboardType="phone-pad" />
        </>
      )}
      {!entrepriseSeule && (
        <>
          <Titre>Événements</Titre>
          <Champ label="Pseudo visible par les autres invités" value={pseudo} onChangeText={setPseudo} placeholder="Ex. Pascal R." />
        </>
      )}
      {(!emailValide || !cpValide) && <Text style={{ color: couleurs.danger }}>E-mail ou code postal invalide.</Text>}
      <Bouton label="Enregistrer" onPress={enregistrer} desactive={!emailValide || !cpValide} />

      {espaces.includes('perso') && (
        <>
          <Titre>Famille</Titre>
          <Bouton
            label={famille ? `Ma famille : ${famille.nom} (${famille.membres.length})` : 'Partager avec ma famille'}
            variante="secondaire"
            onPress={() => router.push('/famille')}
          />
        </>
      )}

      {espaces.includes('pro') && (
        <>
          <Titre>Équipe Pro</Titre>
          <Bouton
            label={equipe ? `Mon équipe : ${equipe.nom} (${equipe.membres.length})` : 'Partager avec des collègues'}
            variante="secondaire"
            onPress={() => router.push('/equipe')}
          />
        </>
      )}

      <Titre>Sauvegarde</Titre>
      <Carte accent={!sauvegarde ? couleurs.attention : sauvegarde.conflit || sauvegarde.erreur ? couleurs.danger : couleurs.succes} onPress={() => router.push('/sauvegarde')}>
        <Text style={styles.carteTitre}>
          {!sauvegarde
            ? 'Sauvegarde désactivée'
            : sauvegarde.conflit
              ? 'Action requise : sauvegarde faite depuis un autre appareil'
              : sauvegarde.erreur
                ? 'Sauvegarde en attente'
                : sauvegarde.derniereLe
                  ? `Sauvegardé le ${formatDate(sauvegarde.derniereLe)}`
                  : 'Sauvegarde activée'}
        </Text>
        <Text style={styles.carteSousTitre}>
          {sauvegarde
            ? 'Chiffrée, automatique après chaque changement. Toucher pour voir votre clé ou exporter un fichier.'
            : 'Si vous perdez ou changez de téléphone, vos données seraient perdues. Toucher pour activer la sauvegarde chiffrée.'}
        </Text>
      </Carte>

      <Titre>Résumé du matin</Titre>
      <Carte>
        <Text style={styles.carteSousTitre}>
          Chaque matin, une notification avec vos rendez-vous, alertes et contrats du jour (les jours sans rien, pas de
          notification).
        </Text>
        <Choix<number>
          label="Heure"
          valeur={resume.actif ? resume.heure : -1}
          onChange={(h) => void enregistrerProfil({ ...profil, resumeMatin: h < 0 ? { ...resume, actif: false } : { actif: true, heure: h } })}
          options={[...HEURES_RESUME.map((h) => ({ valeur: h, libelle: libelleHeure(h) })), { valeur: -1, libelle: 'Désactivé' }]}
        />
        {Platform.OS === 'web' && (
          <Text style={styles.carteSousTitre}>Les notifications arrivent sur l’application installée (iPhone, iPad, Android).</Text>
        )}
      </Carte>

      <Titre>Confidentialité</Titre>
      <Bouton label="Vos données : ce qui est gardé, partagé, effacer" variante="secondaire" onPress={() => router.push('/donnees')} />

      <Titre>Rangement</Titre>
      <Bouton label="Mes catégories (créer, renommer, supprimer)" variante="secondaire" onPress={() => router.push('/categories')} />

      <Titre>Offres commerciales</Titre>
      <Carte>
        <Text style={styles.carteSousTitre}>
          Choisissez les domaines pour lesquels vous acceptez de recevoir des offres de nos partenaires.
          {acceptes.length ? ` Accord donné le ${formatDate(profil.consentementOffres!.date)} · ${actifs} contrat(s) et ${controlesActifs} contrôle(s) concerné(s).` : ''}
        </Text>
        {accordAncien && (
          <Text style={[styles.carteSousTitre, { color: couleurs.attention, marginTop: 6 }]}>
            Le texte de l&apos;accord a changé (offres pour les contrôles obligatoires) : cochez à nouveau vos domaines pour continuer à recevoir des offres.
          </Text>
        )}
        {profilComplet(profil) ? (
          <ChoixDomainesOffres espaces={espaces} valeur={acceptes} onChange={changerDomaines} />
        ) : (
          <Text style={[styles.carteSousTitre, { color: couleurs.attention, marginTop: 6 }]}>
            Renseignez prénom, e-mail et code postal puis enregistrez pour pouvoir recevoir des offres.
          </Text>
        )}
        {acceptes.length > 0 && (
          <>
            <Bouton label="Voir les offres" variante="secondaire" onPress={() => router.push('/offres')} />
            <Bouton label="Retirer mon accord et supprimer mes données" variante="danger" onPress={() => changerDomaines([])} />
          </>
        )}
      </Carte>
      {message && <Text style={{ color: couleurs.texteDoux, paddingHorizontal: 4 }}>{message}</Text>}
    </Formulaire>
  );
}
