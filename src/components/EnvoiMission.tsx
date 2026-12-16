import { Linking, Platform, Share, Text, View } from 'react-native';

import { Bouton, styles } from '@/components/ui';
import { numeroAppel } from '@/lib/controles';
import { t } from '@/lib/i18n';

const estEmail = (c?: string) => !!c && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.trim());

/** Envoyer le lien d'une action confiée : WhatsApp, SMS, e-mail ou partage du téléphone. */
export function EnvoiMission({ message, contact, sujet, onEnvoye }: { message: string; contact?: string; sujet: string; onEnvoye?: () => void }) {
  const email = estEmail(contact) ? contact!.trim() : '';
  const numero = !email ? (numeroAppel(contact) ?? '') : '';
  const texte = encodeURIComponent(message);
  const ouvrir = (url: string) => {
    void Linking.openURL(url).catch(() => undefined);
    onEnvoye?.();
  };
  const partager = async () => {
    if (Platform.OS === 'web' && globalThis.navigator?.clipboard && !globalThis.navigator.share) {
      await globalThis.navigator.clipboard.writeText(message).catch(() => undefined);
    } else {
      await Share.share({ message, title: sujet }).catch(() => undefined);
    }
    onEnvoye?.();
  };
  return (
    <View style={{ gap: 8 }}>
      <Bouton label={t('Envoyer par WhatsApp')} onPress={() => ouvrir(`https://wa.me/${numero.replace(/^\+/, '')}?text=${texte}`)} />
      <Bouton label={t('Envoyer par SMS')} variante="secondaire" onPress={() => ouvrir(`sms:${numero}${Platform.OS === 'ios' ? '&' : '?'}body=${texte}`)} />
      <Bouton label={t('Envoyer par e-mail')} variante="secondaire" onPress={() => ouvrir(`mailto:${email}?subject=${encodeURIComponent(sujet)}&body=${texte}`)} />
      <Bouton label={Platform.OS === 'web' ? t('Copier le message') : t('Autre (partager)')} variante="secondaire" onPress={partager} />
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4, fontSize: 13 }]}>
        {t('Toute personne qui a ce lien peut voir et cocher cette action : envoyez-le seulement à la bonne personne.')}
      </Text>
    </View>
  );
}
