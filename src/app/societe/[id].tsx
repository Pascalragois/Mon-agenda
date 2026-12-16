import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { LogoSociete } from '@/components/LogoSociete';
import { couleurs } from '@/components/theme';
import { Bouton, Champ, Formulaire, styles } from '@/components/ui';
import { t } from '@/lib/i18n';
import { choisirLogo } from '@/lib/logo';
import { retour } from '@/lib/navigation';
import { COULEURS_SOCIETES, useStore } from '@/lib/store';
import type { DocumentJoint } from '@/lib/types';

/** Créer une société (id « nouvelle ») ou modifier son nom, son logo, sa couleur. */
export default function FicheSociete() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { societes, ajouterSociete, modifierSociete, supprimerSociete } = useStore();
  const existante = societes.find((s) => s.id === id) ?? null;
  const [nom, setNom] = useState(existante?.nom ?? '');
  const [logo, setLogo] = useState<DocumentJoint | null>(existante?.logo ?? null);
  const [couleur, setCouleur] = useState(existante?.couleur ?? COULEURS_SOCIETES[societes.length % COULEURS_SOCIETES.length]);
  const [message, setMessage] = useState<string | null>(null);
  const apercu = { id: existante?.id ?? 'apercu', nom: nom.trim() || '?', logo, couleur, equipe: null };

  const changerLogo = async () => {
    try {
      const l = await choisirLogo();
      if (l) setLogo(l);
    } catch {
      setMessage(t('Image illisible : essayez un autre fichier (PNG ou JPG).'));
    }
  };

  const enregistrer = async () => {
    if (existante) await modifierSociete(existante.id, { nom: nom.trim(), logo, couleur });
    else {
      const nouvelleId = await ajouterSociete(nom.trim(), logo);
      await modifierSociete(nouvelleId, { couleur });
    }
    retour();
  };

  const supprimer = async () => {
    if (!existante) return;
    if (!(await confirmer(t('Retirer cette société ?'), existante.nom))) return;
    if (await supprimerSociete(existante.id)) retour();
    else setMessage(t('Impossible : la société a encore des fiches ou une équipe (ou c’est la seule). Déplacez ses fiches et quittez son équipe d’abord.'));
  };

  return (
    <Formulaire>
      <Stack.Screen options={{ title: existante ? t('Modifier la société') : t('Nouvelle société') }} />
      <View style={[styles.carte, { alignItems: 'center', gap: 10, paddingVertical: 20 }]}>
        <LogoSociete societe={apercu} taille={88} />
        <Text style={[styles.carteTitre, { fontSize: 18 }]}>{nom.trim() || t('Nom de la société')}</Text>
      </View>
      <Champ label={t('Nom de la société *')} value={nom} onChangeText={setNom} placeholder={t('Ex. Nova Location')} autoFocus={!existante} />
      <Bouton label={logo ? t('Changer le logo') : t('Ajouter le logo (image)')} variante="secondaire" onPress={changerLogo} />
      {logo && <Bouton label={t('Retirer le logo')} variante="secondaire" onPress={() => setLogo(null)} />}
      {!logo && (
        <View style={styles.champ}>
          <Text style={styles.label}>{t('Couleur (sans logo)')}</Text>
          <View style={[styles.ligne, { flexWrap: 'wrap', gap: 10 }]}>
            {COULEURS_SOCIETES.map((c) => (
              <Pressable
                key={c}
                accessibilityRole="button"
                accessibilityLabel={t('Couleur {c}', { c })}
                accessibilityState={{ selected: c === couleur }}
                onPress={() => setCouleur(c)}
                style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c, borderWidth: 3, borderColor: c === couleur ? couleurs.texte : 'transparent' }}
              />
            ))}
          </View>
        </View>
      )}
      {message && <Text style={{ color: couleurs.danger, paddingHorizontal: 4 }}>{message}</Text>}
      <Bouton label={t('Enregistrer')} onPress={enregistrer} desactive={!nom.trim()} />
      {existante && societes.length > 1 && <Bouton label={t('Retirer cette société')} variante="danger" onPress={supprimer} />}
    </Formulaire>
  );
}
