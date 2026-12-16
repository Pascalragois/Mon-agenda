import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';

import { BandeauEspace } from '@/components/SelecteurEspace';
import { ZoneCapture, type FichierRecu } from '@/components/ZoneCapture';
import { couleurs } from '@/components/theme';
import { Formulaire, styles } from '@/components/ui';
import { courrielEnAttente, oublierCourriel, partageDepuisCourriel } from '@/lib/courriels';
import { t } from '@/lib/i18n';
import { texteDuPartage } from '@/lib/partage';
import { lirePartages, oublierPartages, type PartageRecu } from '@/lib/partageEntrant';
import { useStore } from '@/lib/store';

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join('\n') : (v ?? '')).trim();
const sansAbonnement = () => () => undefined;
const BASE = process.env.EXPO_PUBLIC_API_URL ?? '';

/** Application web installée (Android) : le fichier déposé par la cible de partage, repris une seule fois. */
type LectureWeb = { fichier: FichierRecu | null; erreur: string | null };
let repriseWeb: { id: string; promesse: Promise<LectureWeb> } | null = null;

function fichierWeb(): Promise<LectureWeb> {
  const id = typeof location !== 'undefined' ? new URLSearchParams(location.hash.slice(1)).get('f') : null;
  if (!id) return repriseWeb?.promesse ?? Promise.resolve({ fichier: null, erreur: null });
  // Le serveur efface le fichier à la première lecture : une seule demande, même si l'écran se monte deux fois
  if (repriseWeb?.id !== id) {
    const promesse = (async (): Promise<LectureWeb> => {
      const r = await fetch(BASE + '/api/partage-recu', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
      const corps = await r.json().catch(() => ({}));
      if (!r.ok) return { fichier: null, erreur: corps.erreur ? t(corps.erreur) : t('Lecture impossible.') };
      return { fichier: { uri: `data:${corps.mimeType};base64,${corps.base64}`, nom: corps.nom, mimeType: corps.mimeType }, erreur: null };
    })();
    repriseWeb = { id, promesse };
  }
  history.replaceState(null, '', location.pathname + location.search); // pas de 2e lecture au rechargement
  return repriseWeb.promesse;
}

/**
 * Reçoit ce qu'une autre app partage (« Partager › Reminder ») et le lit aussitôt :
 * - application installée (iPhone, iPad, Android) : PDF, photos et textes de WhatsApp, Mail, Fichiers… ;
 * - application web installée sur Android : idem (share_target du manifeste) ;
 * - iPhone / iPad sans l'appli : raccourci « Ouvrir l'URL » /partage?texte=….
 */
export default function Partage() {
  const params = useLocalSearchParams<{ title?: string; text?: string; url?: string; texte?: string; erreur?: string; courriel?: string }>();
  const { espaceActif, espaces } = useStore();
  const monte = useSyncExternalStore(sansAbonnement, () => true, () => false);
  const [recu, setRecu] = useState<(PartageRecu & { erreur: string | null }) | null>(null);

  useEffect(() => {
    if (!monte) return;
    let annule = false;
    const courriel = params.courriel ? courrielEnAttente(params.courriel) : null;
    if (courriel) void oublierCourriel(courriel.id);
    const lecture = courriel
      ? Promise.resolve({ ...partageDepuisCourriel(courriel), erreur: null })
      : Platform.OS === 'web'
        ? fichierWeb().then(({ fichier, erreur }) => ({ texte: '', fichier, autresFichiers: 0, erreur }))
        : lirePartages().then((r) => ({ ...r, erreur: null }));
    lecture.then(
      (r) => !annule && setRecu(r),
      () => !annule && setRecu({ texte: '', fichier: null, autresFichiers: 0, erreur: t('Lecture impossible.') }),
    );
    return () => {
      annule = true;
    };
  }, [monte, params.courriel]);

  // En quittant l'écran, les copies temporaires du partage sont effacées (le document lu est déjà copié)
  useEffect(() => () => oublierPartages(), []);

  const texte = texteDuPartage({ title: un(params.title), text: un(params.text), url: un(params.url), texte: [un(params.texte), recu?.texte ?? ''].filter(Boolean).join('\n') });
  const erreurParam =
    params.erreur === 'trop-lourd' ? t('Fichier trop lourd (10 Mo au maximum).') : params.erreur === 'type' ? t('Ce type de fichier n’est pas lu : envoyez un PDF, une photo ou un texte.') : null;
  const erreur = recu?.erreur ?? erreurParam;

  if (!recu) {
    return (
      <View style={[styles.ecran, { alignItems: 'center', justifyContent: 'center', gap: 12 }]}>
        <ActivityIndicator color={couleurs.primaire} />
        <Text style={styles.carteSousTitre}>{t('Réception du document…')}</Text>
      </View>
    );
  }

  return (
    <Formulaire>
      {espaces.length > 1 && <BandeauEspace espace={espaceActif} />}
      <Text style={[styles.carteSousTitre, { marginBottom: 8 }]}>
        {recu.fichier
          ? t('Document reçu : « {nom} ». Je le lis et je prépare la fiche.', { nom: recu.fichier.nom })
          : texte
            ? t('Texte reçu : je le lis et je prépare l’alerte.')
            : t('Rien n’a été reçu. Collez ou tapez le texte ci-dessous.')}
      </Text>
      {recu.autresFichiers > 0 && (
        <Text style={[styles.carteSousTitre, { marginBottom: 8 }]}>
          {t('{n} autre(s) document(s) non lu(s) : partagez chaque document séparément.', { n: recu.autresFichiers })}
        </Text>
      )}
      {erreur && <Text style={{ color: couleurs.danger, paddingHorizontal: 4 }}>{erreur}</Text>}
      <ZoneCapture remplacer initial={recu.fichier ? undefined : texte} fichier={recu.fichier} texteSecours={recu.fichier ? texte : undefined} />
    </Formulaire>
  );
}
