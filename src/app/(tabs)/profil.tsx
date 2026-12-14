import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Formulaire, styles, Titre } from '@/components/ui';
import { retirerLeads } from '@/lib/api';
import { TEXTE_CONSENTEMENT } from '@/lib/consentement';
import { formatDate } from '@/lib/dates';
import { useStore } from '@/lib/store';

export default function Profil() {
  const { profil, tout, enregistrerProfil, enregistrerContrat } = useStore();
  const contrats = tout.contrats;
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

  const enregistrer = async () => {
    await enregistrerProfil({ ...profil, prenom: prenom.trim(), nom: nom.trim(), email: email.trim(), telephone: telephone.trim(), codePostal: codePostal.trim(), pseudo: pseudo.trim(), entreprise: entreprise.trim(), emailPro: emailPro.trim(), telephonePro: telephonePro.trim() });
    setMessage('Profil enregistré.');
  };

  const retirerConsentement = async () => {
    if (!(await confirmer('Retirer votre accord ?', 'Vos données seront supprimées chez nos partenaires et vous ne recevrez plus d’offres.'))) return;
    try {
      await retirerLeads(profil.appareilId);
    } catch {
      setMessage('Serveur injoignable : réessayez plus tard.');
      return;
    }
    for (const c of contrats.filter((x) => x.recevoirOffres)) await enregistrerContrat({ ...c, recevoirOffres: false });
    await enregistrerProfil({ ...profil, consentementOffres: null });
    setMessage('Accord retiré, vos données ont été supprimées.');
  };

  const actifs = contrats.filter((c) => c.recevoirOffres).length;

  return (
    <Formulaire>
      <Titre>Mes coordonnées</Titre>
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        Elles restent sur votre téléphone. Elles ne sont transmises que si vous activez « Recevoir des offres » sur un contrat.
      </Text>
      <Champ label="Prénom" value={prenom} onChangeText={setPrenom} autoComplete="given-name" />
      <Champ label="Nom" value={nom} onChangeText={setNom} autoComplete="family-name" />
      <Champ label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Champ label="Téléphone" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" />
      <Champ label="Code postal" value={codePostal} onChangeText={setCodePostal} keyboardType="number-pad" maxLength={5} />
      <Titre>Coordonnées professionnelles</Titre>
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        Utilisées pour les contrats de l&apos;espace Pro (sinon vos coordonnées personnelles).
      </Text>
      <Champ label="Entreprise" value={entreprise} onChangeText={setEntreprise} autoComplete="organization" />
      <Champ label="E-mail pro" value={emailPro} onChangeText={setEmailPro} keyboardType="email-address" autoCapitalize="none" />
      <Champ label="Téléphone pro" value={telephonePro} onChangeText={setTelephonePro} keyboardType="phone-pad" />
      <Titre>Événements</Titre>
      <Champ label="Pseudo visible par les autres invités" value={pseudo} onChangeText={setPseudo} placeholder="Ex. Pascal R." />
      {(!emailValide || !cpValide) && <Text style={{ color: couleurs.danger }}>E-mail ou code postal invalide.</Text>}
      <Bouton label="Enregistrer" onPress={enregistrer} desactive={!emailValide || !cpValide} />

      <Titre>Rangement</Titre>
      <Bouton label="Mes catégories (créer, renommer, supprimer)" variante="secondaire" onPress={() => router.push('/categories')} />

      <Titre>Offres partenaires</Titre>
      <Carte>
        {profil.consentementOffres ? (
          <>
            <Text style={styles.carteTitre}>Accord donné le {formatDate(profil.consentementOffres.date)}</Text>
            <Text style={styles.carteSousTitre}>{actifs} contrat(s) partagé(s) avec nos partenaires.</Text>
            <Text style={[styles.carteSousTitre, { marginTop: 6 }]}>{TEXTE_CONSENTEMENT}</Text>
            <Bouton label="Retirer mon accord et supprimer mes données" variante="danger" onPress={retirerConsentement} />
          </>
        ) : (
          <Text style={styles.carteSousTitre}>
            Aucun accord donné. Vous pouvez l&apos;activer contrat par contrat (Télécom, Énergie, Assurances…).
          </Text>
        )}
      </Carte>
      {message && <Text style={{ color: couleurs.texteDoux, paddingHorizontal: 4 }}>{message}</Text>}
    </Formulaire>
  );
}
