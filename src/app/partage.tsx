import { useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';

import { BandeauEspace } from '@/components/SelecteurEspace';
import { ZoneCapture } from '@/components/ZoneCapture';
import { Formulaire, styles } from '@/components/ui';
import { t } from '@/lib/i18n';
import { texteDuPartage } from '@/lib/partage';
import { useStore } from '@/lib/store';

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join('\n') : (v ?? '')).trim();

/**
 * Reçoit un texte partagé depuis une autre app et le lit aussitôt :
 * - Android (application web installée) : « Partager » › Mon Agenda (share_target du manifeste) ;
 * - iPhone / iPad : raccourci « Ouvrir l'URL » monagenda://partage?texte=… ou lien /partage?texte=….
 */
export default function Partage() {
  const params = useLocalSearchParams<{ title?: string; text?: string; url?: string; texte?: string }>();
  const { espaceActif, espaces } = useStore();
  const texte = texteDuPartage({ title: un(params.title), text: un(params.text), url: un(params.url), texte: un(params.texte) });
  return (
    <Formulaire>
      {espaces.length > 1 && <BandeauEspace espace={espaceActif} />}
      <Text style={[styles.carteSousTitre, { marginBottom: 8 }]}>
        {texte ? t('Texte reçu : je le lis et je prépare l’alerte.') : t('Rien n’a été reçu. Collez ou tapez le texte ci-dessous.')}
      </Text>
      <ZoneCapture remplacer initial={texte} />
    </Formulaire>
  );
}
