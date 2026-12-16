import { router } from 'expo-router';
import { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Platform, Text, View } from 'react-native';

import { AdresseCourriel } from '@/components/AdresseCourriel';
import { confirmer } from '@/components/confirmer';
import { ChoixDomainesOffres } from '@/components/ChoixDomainesOffres';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Choix, Formulaire, Interrupteur, styles, Titre } from '@/components/ui';
import { consentementAJour, domainesAcceptes, profilComplet } from '@/lib/consentement';
import { formatDate } from '@/lib/dates';
import { changerDomainesOffres } from '@/lib/offres';
import { HEURES_RESUME, libelleHeure, RESUME_PAR_DEFAUT } from '@/lib/resume';
import { LANGUES, langue, t, type Langue } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import type { TypeCompte } from '@/lib/types';

export default function Profil() {
  const { profil, tout, espaces, equipe, societes, famille, sauvegarde, enregistrerProfil, enregistrerContrat, enregistrerAlerte } = useStore();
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
    setMessage(t('Profil enregistré.'));
  };

  const changerDomaines = async (domaines: string[]) => {
    setMessage(null);
    const retrait = domaines.length < domainesAcceptes(profil).length;
    if (retrait && !(await confirmer(t('Ne plus recevoir ces offres ?'), t('Les données de vos contrats et contrôles concernés seront supprimées chez nos partenaires.')))) return;
    try {
      await changerDomainesOffres({ profil, contrats, alertes: tout.alertes, enregistrerProfil, enregistrerContrat, enregistrerAlerte }, domaines);
      setMessage(domaines.length ? t('Préférences d’offres enregistrées.') : t('Accord retiré, vos données ont été supprimées.'));
    } catch {
      setMessage(t('Serveur injoignable : réessayez plus tard.'));
    }
  };

  const resume = profil.resumeMatin ?? RESUME_PAR_DEFAUT;
  const acceptes = domainesAcceptes(profil);
  const actifs = contrats.filter((c) => c.recevoirOffres).length;
  const controlesActifs = tout.alertes.filter((a) => a.recevoirOffres && !a.terminee).length;
  const accordAncien = !!profil.consentementOffres && !consentementAJour(profil);

  return (
    <Formulaire>
      <Titre>{t('Mon compte')}</Titre>
      <Choix<Langue>
        label="Langue / Language / Idioma"
        valeur={langue()}
        onChange={(l) => void enregistrerProfil({ ...profil, langue: l })}
        options={LANGUES.map((l) => ({ valeur: l.code, libelle: l.libelle }))}
      />
      {profil.typeCompte === 'particulier' && (
        <Carte accent="#0F766E" onPress={() => router.push('/version-pro')}>
          <View style={styles.ligne}>
            <Ionicons name="briefcase-outline" size={20} color="#0F766E" />
            <Text style={[styles.carteTitre, { flex: 1, color: '#0F766E' }]}>{t('Il existe une version Pro qui gère tout')}</Text>
            <Ionicons name="chevron-forward" size={18} color={couleurs.texteDoux} />
          </View>
          <Text style={styles.carteSousTitre}>
            {t('Plusieurs sociétés, équipes, contrôles obligatoires, registre de conformité, actions confiées à un prestataire. Votre espace Perso reste séparé.')}
          </Text>
        </Carte>
      )}
      <Choix<TypeCompte>
        label={t('Je suis')}
        valeur={typeCompte}
        onChange={setTypeCompte}
        options={[
          { valeur: 'particulier', libelle: t('Un particulier') },
          { valeur: 'entreprise', libelle: t('Une entreprise') },
          { valeur: 'les_deux', libelle: t('Les deux') },
        ]}
      />

      <Titre>{entrepriseSeule ? t('Mon entreprise') : t('Mes coordonnées')}</Titre>
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {t('Elles restent sur votre téléphone. Elles ne sont transmises que pour les offres que vous acceptez.')}
      </Text>
      {entrepriseSeule && <Champ label={t('Entreprise')} value={entreprise} onChangeText={setEntreprise} autoComplete="organization" />}
      <Champ label={t('Prénom')} value={prenom} onChangeText={setPrenom} autoComplete="given-name" />
      <Champ label={t('Nom')} value={nom} onChangeText={setNom} autoComplete="family-name" />
      <Champ label={t('E-mail')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Champ label={t('Téléphone')} value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" />
      <Champ label={t('Code postal')} value={codePostal} onChangeText={setCodePostal} keyboardType="number-pad" maxLength={5} />
      {avecPro && !entrepriseSeule && (
        <>
          <Titre>{t('Coordonnées professionnelles')}</Titre>
          <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
            {t("Utilisées pour les contrats de l'espace Pro (sinon vos coordonnées personnelles).")}
          </Text>
          <Champ label={t('Entreprise')} value={entreprise} onChangeText={setEntreprise} autoComplete="organization" />
          <Champ label={t('E-mail pro')} value={emailPro} onChangeText={setEmailPro} keyboardType="email-address" autoCapitalize="none" />
          <Champ label={t('Téléphone pro')} value={telephonePro} onChangeText={setTelephonePro} keyboardType="phone-pad" />
        </>
      )}
      {!entrepriseSeule && (
        <>
          <Titre>{t('Événements')}</Titre>
          <Champ label={t('Pseudo visible par les autres invités')} value={pseudo} onChangeText={setPseudo} placeholder={t('Ex. Pascal R.')} />
        </>
      )}
      {(!emailValide || !cpValide) && <Text style={{ color: couleurs.danger }}>{t('E-mail ou code postal invalide.')}</Text>}
      <Bouton label={t('Enregistrer')} onPress={enregistrer} desactive={!emailValide || !cpValide} />

      {espaces.includes('perso') && (
        <>
          <Titre>{t('Famille')}</Titre>
          <Bouton
            label={famille ? t('Ma famille : {nom} ({n})', { nom: famille.nom, n: famille.membres.length }) : t('Partager avec ma famille')}
            variante="secondaire"
            onPress={() => router.push('/famille')}
          />
        </>
      )}

      {espaces.includes('pro') && (
        <>
          <Titre>{t('Sociétés et équipe Pro')}</Titre>
          <Bouton
            label={societes.length > 1 ? t('Mes sociétés ({n})', { n: societes.length }) : t('Ma société, logo, ajouter une société')}
            variante="secondaire"
            onPress={() => router.push('/societes')}
          />
          <Bouton
            label={equipe ? t('Mon équipe : {nom} ({n})', { nom: equipe.nom, n: equipe.membres.length }) : t('Partager avec des collègues')}
            variante="secondaire"
            onPress={() => router.push('/equipe')}
          />
        </>
      )}

      <Titre>{t('Sauvegarde')}</Titre>
      <Carte accent={!sauvegarde ? couleurs.attention : sauvegarde.conflit || sauvegarde.erreur ? couleurs.danger : couleurs.succes} onPress={() => router.push('/sauvegarde')}>
        <Text style={styles.carteTitre}>
          {!sauvegarde
            ? t('Sauvegarde désactivée')
            : sauvegarde.conflit
              ? t('Action requise : sauvegarde faite depuis un autre appareil')
              : sauvegarde.erreur
                ? t('Sauvegarde en attente')
                : sauvegarde.derniereLe
                  ? t('Sauvegardé le {date}', { date: formatDate(sauvegarde.derniereLe) })
                  : t('Sauvegarde activée')}
        </Text>
        <Text style={styles.carteSousTitre}>
          {sauvegarde
            ? t('Chiffrée, automatique après chaque changement. Toucher pour voir votre clé ou exporter un fichier.')
            : t('Si vous perdez ou changez de téléphone, vos données seraient perdues. Toucher pour activer la sauvegarde chiffrée.')}
        </Text>
      </Carte>

      <AdresseCourriel />

      <Titre>{t('Résumé du matin')}</Titre>
      <Carte>
        <Text style={styles.carteSousTitre}>
          {t('Chaque matin, une notification avec vos rendez-vous, alertes et contrats du jour (les jours sans rien, pas de notification).')}
        </Text>
        <Choix<number>
          label={t('Heure')}
          valeur={resume.actif ? resume.heure : -1}
          onChange={(h) => void enregistrerProfil({ ...profil, resumeMatin: h < 0 ? { ...resume, actif: false } : { actif: true, heure: h } })}
          options={[...HEURES_RESUME.map((h) => ({ valeur: h, libelle: libelleHeure(h) })), { valeur: -1, libelle: t('Désactivé') }]}
        />
        <Interrupteur
          label={t('Point du mois (le 1er, à 10 h)')}
          valeur={profil.pointDuMois ?? true}
          onChange={(v) => void enregistrerProfil({ ...profil, pointDuMois: v })}
        />
        <Bouton label={t('Voir le point du mois')} variante="secondaire" onPress={() => router.push('/point')} />
        {Platform.OS === 'web' && (
          <Text style={styles.carteSousTitre}>{t('Les notifications arrivent sur l’application installée (iPhone, iPad, Android).')}</Text>
        )}
      </Carte>

      <Titre>{t('Confidentialité')}</Titre>
      <Bouton label={t('Vos données : ce qui est gardé, partagé, effacer')} variante="secondaire" onPress={() => router.push('/donnees')} />

      <Titre>{t('Rangement')}</Titre>
      <Bouton label={t('Mes catégories (masquer, créer, renommer)')} variante="secondaire" onPress={() => router.push('/categories')} />
      <Bouton
        label={t('Exporter mes fiches (Excel, PDF)')}
        variante="secondaire"
        onPress={() => router.push({ pathname: '/exporter', params: { types: 'alertes,rendezVous,contrats' } })}
      />

      <Titre>{t('Offres commerciales')}</Titre>
      <Carte>
        <Text style={styles.carteSousTitre}>
          {t('Choisissez les domaines pour lesquels vous acceptez de recevoir des offres de nos partenaires.')}
          {acceptes.length
            ? ' ' +
              t('Accord donné le {date} · {contrats} contrat(s) et {controles} contrôle(s) concerné(s).', {
                date: formatDate(profil.consentementOffres!.date),
                contrats: actifs,
                controles: controlesActifs,
              })
            : ''}
        </Text>
        {accordAncien && (
          <Text style={[styles.carteSousTitre, { color: couleurs.attention, marginTop: 6 }]}>
            {t("Le texte de l'accord a changé (offres pour les contrôles obligatoires) : cochez à nouveau vos domaines pour continuer à recevoir des offres.")}
          </Text>
        )}
        {profilComplet(profil) ? (
          <ChoixDomainesOffres espaces={espaces} valeur={acceptes} onChange={changerDomaines} />
        ) : (
          <Text style={[styles.carteSousTitre, { color: couleurs.attention, marginTop: 6 }]}>
            {t('Renseignez prénom, e-mail et code postal puis enregistrez pour pouvoir recevoir des offres.')}
          </Text>
        )}
        {acceptes.length > 0 && (
          <>
            <Bouton label={t('Voir les offres')} variante="secondaire" onPress={() => router.push('/offres')} />
            <Bouton label={t('Retirer mon accord et supprimer mes données')} variante="danger" onPress={() => changerDomaines([])} />
          </>
        )}
      </Carte>
      {message && <Text style={{ color: couleurs.texteDoux, paddingHorizontal: 4 }}>{message}</Text>}
    </Formulaire>
  );
}
