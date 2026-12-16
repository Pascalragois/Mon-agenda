import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { couleurs } from '@/components/theme';
import { Choix, Interrupteur, styles } from '@/components/ui';
import { t } from '@/lib/i18n';
import type { Espace } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';

/** Option « Partager avec l'équipe » (fiches Pro) ou « avec la famille » (fiches Perso). */
export function PartageEquipe({
  espace,
  societeId,
  valeur,
  onChange,
  auteur,
  service,
  onService,
  responsable,
  onResponsable,
}: {
  espace: Espace;
  /** Société de la fiche (Pro) : chaque société a sa propre équipe. */
  societeId?: string;
  valeur: boolean;
  onChange: (v: boolean) => void;
  auteur?: string;
  service: string;
  onService: (s: string) => void;
  responsable: string;
  onResponsable: (r: string) => void;
}) {
  const { equipeDe, famille, societeActive, changerSociete } = useStore();
  const equipe = equipeDe(societeId);
  if (espace !== 'pro') {
    if (!famille) {
      return (
        <Pressable onPress={() => router.push('/famille')} style={[styles.ligne, { paddingHorizontal: 4 }]}>
          <Ionicons name="home-outline" size={18} color={couleurs.primaire} />
          <Text style={{ color: couleurs.primaire, flex: 1 }}>{t("Partager avec votre famille : créer ou rejoindre l'espace Famille")}</Text>
        </Pressable>
      );
    }
    return (
      <>
        <Interrupteur label={t('Partager avec la famille « {nom} »', { nom: famille.nom })} valeur={valeur} onChange={onChange} />
        {!!auteur && auteur !== famille.pseudo && <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>{t('Partagée par {auteur}', { auteur })}</Text>}
        {valeur && (
          <>
            <Choix<string>
              label={t('Pour qui ? (reçoit le rappel)')}
              valeur={responsable}
              onChange={onResponsable}
              options={[{ valeur: '', libelle: t('Toute la famille') }, ...famille.membres.map((m) => ({ valeur: m, libelle: m === famille.pseudo ? t('{nom} (moi)', { nom: m }) : m }))]}
            />
            <Text style={[styles.carteSousTitre, { paddingHorizontal: 4, fontSize: 13 }]}>
              {famille.membres.length > 1
                ? t('{membres} voient cette fiche et peuvent la modifier. Les photos et PDF joints restent sur votre téléphone.', {
                    membres: famille.membres.join(', '),
                  })
                : t('Les membres de la famille verront cette fiche et peuvent la modifier. Les photos et PDF joints restent sur votre téléphone.')}
            </Text>
          </>
        )}
      </>
    );
  }
  if (!equipe) {
    return (
      <Pressable
        onPress={() => {
          if (societeId && societeId !== societeActive) void changerSociete(societeId).then(() => router.push('/equipe'));
          else router.push('/equipe');
        }}
        style={[styles.ligne, { paddingHorizontal: 4 }]}>
        <Ionicons name="people-outline" size={18} color={couleurs.primaire} />
        <Text style={{ color: couleurs.primaire, flex: 1 }}>{t('Partager avec vos collègues : créer ou rejoindre une équipe')}</Text>
      </Pressable>
    );
  }
  return (
    <>
      <Interrupteur label={t("Partager avec l'équipe « {nom} »", { nom: equipe.nom })} valeur={valeur} onChange={onChange} />
      {!!auteur && auteur !== equipe.pseudo && (
        <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>{t('Partagée par {auteur}', { auteur })}</Text>
      )}
      {valeur && (
        <>
          <Choix<string>
            label={t('Service')}
            valeur={service}
            onChange={onService}
            options={[...equipe.services.map((x) => ({ valeur: x, libelle: x })), { valeur: '', libelle: t('Aucun') }]}
          />
          <Choix<string>
            label={t('Suivi par (reçoit le rappel)')}
            valeur={responsable}
            onChange={onResponsable}
            options={[...equipe.membres.map((m) => ({ valeur: m, libelle: m === equipe.pseudo ? t('{nom} (moi)', { nom: m }) : m })), { valeur: '', libelle: t('Personne') }]}
          />
        </>
      )}
      {valeur && (
        <Text style={[styles.carteSousTitre, { paddingHorizontal: 4, fontSize: 13 }]}>
          {equipe.membres.length > 1
            ? t(
                '{membres} voient cette fiche et peuvent la modifier. Le rappel est envoyé à la personne qui la suit et aux collègues qui suivent ce service. Les photos et PDF joints restent sur votre téléphone.',
                { membres: equipe.membres.join(', ') },
              )
            : t(
                'Vos collègues verront cette fiche et peuvent la modifier. Le rappel est envoyé à la personne qui la suit et aux collègues qui suivent ce service. Les photos et PDF joints restent sur votre téléphone.',
              )}
        </Text>
      )}
    </>
  );
}
