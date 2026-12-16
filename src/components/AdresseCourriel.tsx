import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { couleurs } from '@/components/theme';
import { Bouton, Carte, styles, Titre } from '@/components/ui';
import { creerAdresse, etatTransfert } from '@/lib/courriels';
import { t } from '@/lib/i18n';
import { useStore } from '@/lib/store';

/** « Mon adresse Reminder » : n'apparaît que si le serveur a un domaine de réception configuré. */
export function AdresseCourriel() {
  const { profil, enregistrerProfil } = useStore();
  const [actif, setActif] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const adresse = profil.adresseCourriel;

  useEffect(() => {
    let annule = false;
    void etatTransfert().then((e) => !annule && setActif(e.actif));
    return () => {
      annule = true;
    };
  }, []);

  if (!actif) return null;
  const texte = adresse ? `${adresse.jeton}@${adresse.domaine}` : '';
  return (
    <>
      <Titre>{t('Mon adresse Reminder')}</Titre>
      <Carte>
        <Text style={styles.carteSousTitre}>
          {t('Transférez à cette adresse vos factures, contrats, convocations et rapports de contrôle : Reminder les lit et prépare l’alerte, avec le document.')}
        </Text>
        {adresse ? (
          <>
            <Text selectable style={{ fontSize: 16, fontWeight: '700', color: couleurs.texte }} accessibilityLabel={t('Adresse : {adresse}', { adresse: texte })}>
              {texte}
            </Text>
            <Bouton
              label={t('Copier l’adresse')}
              variante="secondaire"
              onPress={async () => {
                await Clipboard.setStringAsync(texte);
                setMessage(t('Adresse copiée.'));
              }}
            />
          </>
        ) : (
          <Bouton
            label={t('Créer mon adresse')}
            onPress={async () => {
              const r = await creerAdresse();
              if (r) await enregistrerProfil({ ...profil, adresseCourriel: r });
              else setMessage(t('Service indisponible, réessayez plus tard.'));
            }}
          />
        )}
        {message && <Text style={styles.carteSousTitre}>{message}</Text>}
      </Carte>
    </>
  );
}
