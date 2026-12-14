import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, Text, View } from 'react-native';

import { BandeauEspace } from '@/components/SelecteurEspace';
import { couleurs } from '@/components/theme';
import { Bouton, Champ, Formulaire, styles } from '@/components/ui';
import { analyserDocument, type SourceAnalyse } from '@/lib/api';
import { conserverFichier, documentTexte, lireBase64 } from '@/lib/documents';
import { useStore } from '@/lib/store';
import type { DocumentJoint } from '@/lib/types';

type Selection = { source: SourceAnalyse; document: DocumentJoint; apercu?: string };

const TYPES_IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
type TypeImage = (typeof TYPES_IMAGE)[number];

function Action({ icone, libelle, onPress }: { icone: keyof typeof Ionicons.glyphMap; libelle: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.carte, { flex: 1, alignItems: 'center', gap: 8, opacity: pressed ? 0.7 : 1 }]}>
      <Ionicons name={icone} size={30} color={couleurs.primaire} />
      <Text style={[styles.carteSousTitre, { textAlign: 'center', color: couleurs.texte }]}>{libelle}</Text>
    </Pressable>
  );
}

export default function Capture() {
  const { setBrouillon, espaceActif } = useStore();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [texte, setTexte] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const depuisImage = async (asset: ImagePicker.ImagePickerAsset) => {
    const mediaType: TypeImage = TYPES_IMAGE.includes(asset.mimeType as TypeImage) ? (asset.mimeType as TypeImage) : 'image/jpeg';
    const base64 = asset.base64 ?? (await lireBase64(asset.uri));
    setSelection({
      source: { type: 'image', mediaType, base64 },
      document: conserverFichier(asset.uri, asset.fileName ?? 'Photo', 'image'),
      apercu: asset.uri,
    });
  };

  const photo = async () => {
    setErreur(null);
    if (Platform.OS !== 'web') {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted) return setErreur("Autorisez l'appareil photo dans les réglages du téléphone.");
    }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.5, base64: true });
    if (!r.canceled) await depuisImage(r.assets[0]);
  };

  const galerie = async () => {
    setErreur(null);
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5, base64: true });
    if (!r.canceled) await depuisImage(r.assets[0]);
  };

  const pdf = async () => {
    setErreur(null);
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (r.canceled) return;
    const a = r.assets[0];
    const estImage = a.mimeType?.startsWith('image/');
    const base64 = await lireBase64(a.uri);
    setSelection(
      estImage
        ? {
            source: { type: 'image', mediaType: TYPES_IMAGE.includes(a.mimeType as TypeImage) ? (a.mimeType as TypeImage) : 'image/jpeg', base64 },
            document: conserverFichier(a.uri, a.name, 'image'),
            apercu: a.uri,
          }
        : { source: { type: 'pdf', base64 }, document: conserverFichier(a.uri, a.name, 'pdf') },
    );
  };

  const coller = async () => {
    setErreur(null);
    const t = await Clipboard.getStringAsync();
    if (t.trim()) setTexte(t);
    else setErreur('Le presse-papiers est vide.');
  };

  const analyser = async () => {
    const choix: Selection | null =
      selection ?? (texte.trim() ? { source: { type: 'texte', texte: texte.trim() }, document: documentTexte(texte.trim()) } : null);
    if (!choix) return;
    setEnCours(true);
    setErreur(null);
    try {
      const extraction = await analyserDocument(choix.source, espaceActif);
      setBrouillon({ extraction, document: choix.document });
      const cible =
        extraction.nature === 'contrat' ? '/contrat/nouveau' : extraction.nature === 'rendez_vous' ? '/rendez-vous/nouveau' : '/alerte/nouveau';
      router.replace(cible);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Analyse impossible.');
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Formulaire>
      <BandeauEspace espace={espaceActif} />
      <Text style={[styles.carteSousTitre, { marginBottom: 4 }]}>
        Invitation, contrat, facture, courrier… L&apos;app lit le document et prépare l&apos;alerte ou la fiche contrat avec les bonnes dates.
      </Text>
      <View style={[styles.ligne, { alignItems: 'stretch' }]}>
        <Action icone="camera-outline" libelle="Prendre une photo" onPress={photo} />
        <Action icone="images-outline" libelle="Choisir une image" onPress={galerie} />
      </View>
      <View style={[styles.ligne, { alignItems: 'stretch' }]}>
        <Action icone="document-attach-outline" libelle="Importer un PDF" onPress={pdf} />
        <Action icone="clipboard-outline" libelle="Coller le texte copié" onPress={coller} />
      </View>

      {selection ? (
        <View style={[styles.carte, styles.ligne]}>
          {selection.apercu ? (
            <Image source={{ uri: selection.apercu }} style={{ width: 64, height: 64, borderRadius: 6 }} />
          ) : (
            <Ionicons name="document-text-outline" size={40} color={couleurs.texteDoux} />
          )}
          <Text style={[styles.carteTitre, { flex: 1 }]} numberOfLines={2}>
            {selection.document.nom}
          </Text>
          <Pressable hitSlop={10} onPress={() => setSelection(null)}>
            <Ionicons name="close-circle-outline" size={24} color={couleurs.texteDoux} />
          </Pressable>
        </View>
      ) : (
        <Champ
          label="…ou collez / tapez le texte ici"
          value={texte}
          onChangeText={setTexte}
          multiline
          placeholder="Ex. : « Julie et Marc ont la joie de vous inviter à leur mariage le samedi 4 juillet à 15h, mairie de Valence… »"
        />
      )}

      {erreur && <Text style={{ color: couleurs.danger, fontSize: 14 }}>{erreur}</Text>}
      {enCours ? (
        <View style={[styles.ligne, { justifyContent: 'center', padding: 16 }]}>
          <ActivityIndicator color={couleurs.primaire} />
          <Text style={styles.carteSousTitre}>Lecture du document…</Text>
        </View>
      ) : (
        <Bouton label="Analyser le document" onPress={analyser} desactive={!selection && !texte.trim()} />
      )}
    </Formulaire>
  );
}
