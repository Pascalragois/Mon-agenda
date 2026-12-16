import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, Text, View } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { LogoSociete } from '@/components/LogoSociete';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Formulaire, Interrupteur, styles, Titre } from '@/components/ui';
import { formatDateHeure } from '@/lib/dates';
import { t } from '@/lib/i18n';
import { creerEquipe, rejoindreEquipe } from '@/lib/equipe';
import { useStore } from '@/lib/store';

const formatCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;

/** Équipe de l'espace Pro : partager rendez-vous, alertes et contrats avec des collègues. */
export default function Equipe() {
  const { equipe, societe, societes, changerSociete, profil, tout, installerEquipe, quitterEquipe, synchroniserEquipe, changerServices, changerRecevoirRetards } = useStore();
  const [nouveauService, setNouveauService] = useState('');
  const [nomEquipe, setNomEquipe] = useState(societe?.nom ?? profil.entreprise);
  const [pseudo, setPseudo] = useState([profil.prenom, profil.nom].filter(Boolean).join(' ') || profil.pseudo);
  const [code, setCode] = useState('');
  const [partagerExistants, setPartagerExistants] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const nbPro = [...tout.rendezVous, ...tout.alertes, ...tout.contrats].filter((x) => x.espace === 'pro' && x.societeId === societe?.id).length;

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

  // Vue « Tout le groupe » : chaque société a sa propre équipe, on choisit d'abord laquelle.
  if (!societe) {
    return (
      <Formulaire>
        <Text style={[styles.carteSousTitre, { fontSize: 15 }]}>{t('Chaque société a sa propre équipe. Choisissez la société :')}</Text>
        {societes.map((s) => (
          <Carte key={s.id} onPress={() => changerSociete(s.id)}>
            <View style={styles.ligne}>
              <LogoSociete societe={s} taille={36} />
              <View style={{ flex: 1 }}>
                <Text style={styles.carteTitre}>{s.nom}</Text>
                <Text style={styles.carteSousTitre}>{s.equipe ? t('Équipe : {n} membre(s)', { n: s.equipe.membres.length }) : t('Pas encore d’équipe')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={couleurs.texteDoux} />
            </View>
          </Carte>
        ))}
      </Formulaire>
    );
  }

  const enTete = (
    <View style={[styles.ligne, { gap: 10 }]} accessibilityLabel={t('Équipe de {nom}', { nom: societe.nom })}>
      <LogoSociete societe={societe} taille={36} />
      <Text style={[styles.carteTitre, { fontSize: 18, flex: 1 }]}>{t('Équipe de {nom}', { nom: societe.nom })}</Text>
    </View>
  );

  if (!equipe) {
    return (
      <Formulaire>
        {enTete}
        <Text style={[styles.carteSousTitre, { fontSize: 15 }]}>
          {t("Partagez les rendez-vous clients, échéances et contrats de l'espace Pro avec vos collègues : chacun les voit, peut les modifier et reçoit les rappels. L'espace Perso n'est jamais partagé.")}
        </Text>
        <Champ label={t('Votre nom (visible par vos collègues) *')} value={pseudo} onChangeText={setPseudo} placeholder={t('Ex. Pascal R.')} />
        {nbPro > 0 && (
          <Interrupteur label={t('Partager aussi ce que j’ai déjà en Pro ({n} fiche(s))', { n: nbPro })} valeur={partagerExistants} onChange={setPartagerExistants} />
        )}

        <Titre>{t('Créer une équipe')}</Titre>
        <Champ label={t('Nom de l\'équipe')} value={nomEquipe} onChangeText={setNomEquipe} placeholder={t('Ex. Agence Valence')} />
        <Bouton
          label={t('Créer l\'équipe')}
          desactive={enCours || nomEquipe.trim().length < 2 || !pseudo.trim()}
          onPress={() => agir(async () => installerEquipe(await creerEquipe(nomEquipe.trim(), pseudo.trim()), partagerExistants))}
        />

        <Titre>{t('Rejoindre une équipe')}</Titre>
        <Champ label={t('Code d\'invitation reçu')} value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="ABCD-2345" />
        <Bouton
          label={t('Rejoindre')}
          variante="secondaire"
          desactive={enCours || code.replace(/[^A-Za-z0-9]/g, '').length < 8 || !pseudo.trim()}
          onPress={() => agir(async () => installerEquipe(await rejoindreEquipe(code.replace(/[^A-Za-z0-9]/g, ''), pseudo.trim()), partagerExistants))}
        />
        {message && <Text style={{ color: couleurs.danger }}>{message}</Text>}
      </Formulaire>
    );
  }

  const partagees = [...tout.rendezVous, ...tout.alertes, ...tout.contrats].filter((x) => x.partage && x.espace === 'pro').length;

  return (
    <Formulaire>
      {enTete}
      <Carte accent="#0F766E">
        <View style={styles.ligne}>
          <Ionicons name="people" size={22} color="#0F766E" />
          <Text style={[styles.carteTitre, { fontSize: 18 }]}>{equipe.nom}</Text>
        </View>
        {equipe.membres.map((m) => (
          <Text key={m} style={styles.carteSousTitre}>
            {m}
            {m === equipe.pseudo ? ' ' + t('(moi)') : ''} : {(equipe.affectations[m] ?? []).join(', ') || t('aucun service')}
          </Text>
        ))}
        <Text style={styles.carteSousTitre}>{t('{n} fiche(s) partagée(s)', { n: partagees })}</Text>
      </Carte>
      <Bouton label={t('Échéances par service')} onPress={() => router.push('/echeancier')} />

      <Titre>{t('Mes services')}</Titre>
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {t('Vous recevez les rappels des fiches de ces services, en plus de celles que vous suivez.')}
      </Text>
      <View style={styles.choix}>
        {equipe.services.map((x) => {
          const actif = equipe.mesServices.includes(x);
          return (
            <Pressable
              key={x}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: actif }}
              accessibilityLabel={t('Je suis le service {service}', { service: x })}
              onPress={() =>
                agir(() => changerServices({ mesServices: actif ? equipe.mesServices.filter((y) => y !== x) : [...equipe.mesServices, x] }))
              }
              style={[styles.pastille, actif && { backgroundColor: '#0F766E' }]}
            >
              <Text style={[styles.pastilleTexte, actif && { color: '#fff', fontWeight: '600' }]}>{x}</Text>
            </Pressable>
          );
        })}
      </View>

      <Interrupteur
        label={t('Direction / responsable conformité : me prévenir des contrôles en retard de tous les services (après 7 jours)')}
        valeur={!!equipe.recevoirRetards}
        onChange={(v) => agir(() => changerRecevoirRetards(v))}
      />

      <Titre>{t('Services de l\'entreprise')}</Titre>
      <Carte>
        {equipe.services.map((x) => (
          <View key={x} style={[styles.ligne, { justifyContent: 'space-between', paddingVertical: 4 }]}>
            <Text style={styles.carteTitre}>{x}</Text>
            {equipe.services.length > 1 && (
              <Pressable
                accessibilityLabel={t('Retirer le service {service}', { service: x })}
                hitSlop={10}
                onPress={async () => {
                  if (await confirmer(t('Retirer le service « {service} » ?', { service: x }), t('Les fiches déjà rattachées gardent ce nom de service.'))) {
                    await agir(() => changerServices({ services: equipe.services.filter((y) => y !== x) }));
                  }
                }}
              >
                <Ionicons name="close-circle-outline" size={22} color={couleurs.texteDoux} />
              </Pressable>
            )}
          </View>
        ))}
        <Champ label={t('Nouveau service')} value={nouveauService} onChangeText={setNouveauService} placeholder={t('Ex. Flotte automobile')} />
        <Bouton
          label={t('Ajouter le service')}
          variante="secondaire"
          desactive={!nouveauService.trim() || equipe.services.includes(nouveauService.trim())}
          onPress={() =>
            agir(async () => {
              await changerServices({ services: [...equipe.services, nouveauService.trim()] });
              setNouveauService('');
            })
          }
        />
      </Carte>

      <Titre>{t('Inviter un collègue')}</Titre>
      <Carte>
        <Text style={styles.carteSousTitre}>{t("Code d'invitation")}</Text>
        <Text selectable accessibilityLabel={t("Code d'invitation")} style={{ fontSize: 28, fontWeight: '800', letterSpacing: 2, color: couleurs.texte }}>
          {formatCode(equipe.code)}
        </Text>
        <Bouton
          label={t('Envoyer le code')}
          onPress={() =>
            Share.share({
              message: t("Rejoins l'équipe « {nom} » sur Reminder : Profil › Mon équipe › Rejoindre, code {code}", { nom: equipe.nom, code: formatCode(equipe.code) }),
            }).catch(() => undefined)
          }
        />
        <Text style={[styles.carteSousTitre, { fontSize: 13 }]}>{t("Ne transmettez ce code qu'à vos collègues : il donne accès aux fiches partagées.")}</Text>
      </Carte>

      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {equipe.synchroniseLe ? t('Synchronisé le {date}', { date: formatDateHeure(equipe.synchroniseLe) }) : t('Pas encore synchronisé')}
      </Text>
      <Bouton label={t('Synchroniser maintenant')} variante="secondaire" desactive={enCours} onPress={() => agir(synchroniserEquipe)} />
      <Bouton
        label={t('Quitter l\'équipe')}
        variante="danger"
        desactive={enCours}
        onPress={async () => {
          if (await confirmer(t("Quitter l'équipe ?"), t('Les fiches de vos collègues seront retirées de ce téléphone. Les vôtres restent, sans être partagées.'))) {
            await agir(quitterEquipe);
          }
        }}
      />
      {message && <Text style={{ color: couleurs.danger }}>{message}</Text>}
    </Formulaire>
  );
}
