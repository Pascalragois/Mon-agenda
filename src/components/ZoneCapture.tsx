import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { BUREAUTIQUE, extension, TEXTE_BRUT, texteBureautique } from '@/lib/bureautique';
import { depuisBase64 } from '@/lib/chiffrement';
import { analyserDocument, type SourceAnalyse } from '@/lib/api';
import { extractionACompleter } from '@/lib/brouillon';
import { estPhrase } from '@/lib/phrase';
import { dicteeNavigateur, ecouter } from '@/lib/dictee';
import { conserverFichier, documentTexte, lireBase64 } from '@/lib/documents';
import { t } from '@/lib/i18n';
import { ESPACES } from '@/lib/nomenclature';
import { useProgressionLecture } from '@/lib/progressionLecture';
import { societeDuDocument } from '@/lib/societeDocument';
import { useStore } from '@/lib/store';
import type { DocumentJoint } from '@/lib/types';

const TYPES_IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
type TypeImage = (typeof TYPES_IMAGE)[number];
const typeImage = (m?: string | null): TypeImage => (TYPES_IMAGE.includes(m as TypeImage) ? (m as TypeImage) : 'image/jpeg');

function Rond({ icone, libelle, onPress, couleur }: { icone: keyof typeof Ionicons.glyphMap; libelle: string; onPress: () => void; couleur: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={libelle} onPress={onPress} style={({ pressed }) => ({ alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1, width: 84 })}>
      <View
        style={{
          width: 60,
          height: 60,
          borderRadius: 30,
          backgroundColor: '#fff',
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 1,
          borderColor: couleurs.bordure,
        }}
      >
        <Ionicons name={icone} size={26} color={couleur} />
      </View>
      <Text style={{ fontSize: 13, color: couleurs.texte }}>{libelle}</Text>
    </Pressable>
  );
}

/**
 * Point d'entrée unique : coller / taper un texte, scanner avec l'appareil photo, choisir une photo ou un fichier.
 * Le document est lu aussitôt, puis l'écran Résultat propose d'enregistrer l'alerte en un geste.
 */
/** Fichier reçu d'une autre app (WhatsApp, Mail…) : lu dès l'ouverture. */
export type FichierRecu = { uri: string; nom: string; mimeType: string | null };

export function ZoneCapture({
  remplacer = false,
  initial,
  fichier,
  texteSecours,
}: {
  remplacer?: boolean;
  /** Texte reçu (partage) : lu dès l'ouverture. */
  initial?: string;
  fichier?: FichierRecu | null;
  /** Texte qui accompagne le fichier (corps d'un e-mail) : lu si le fichier ne peut pas l'être (scan). */
  texteSecours?: string;
}) {
  const { setBrouillon, espaceActif, societes } = useStore();
  const [texte, setTexte] = useState(initial ?? '');
  const dejaLu = useRef(false);
  const [enCours, setEnCours] = useState<false | SourceAnalyse['type']>(false);
  const progression = useProgressionLecture();
  const [erreur, setErreur] = useState<string | null>(null);
  const [ecoute, setEcoute] = useState(false);
  const [astuce, setAstuce] = useState<string | null>(null);
  const arreter = useRef<(() => void) | null>(null);
  const champ = useRef<React.ComponentRef<typeof TextInput>>(null);
  const couleur = ESPACES[espaceActif].couleur;
  // Écran étroit : l'exemple du champ vide tient sur 3 lignes
  const etroit = useWindowDimensions().width < 600;

  const lire = async (source: SourceAnalyse, document: DocumentJoint | null) => {
    setEnCours(source.type);
    setErreur(null);
    try {
      const extraction = await analyserDocument(source, espaceActif);
      // Pro : la société du groupe nommée dans le document (locataire d'un bail…)
      const societeId = espaceActif === 'pro' && societes.length > 1 ? (societeDuDocument(extraction, societes) ?? undefined) : undefined;
      setBrouillon({ extraction, document, societeId });
      setTexte('');
      if (remplacer) router.replace('/resultat');
      else router.push('/resultat');
    } catch (e) {
      const raison = e instanceof Error ? e.message : t('Lecture impossible.');
      if (source.type !== 'texte' && document && texteSecours && texteSecours.trim().length >= 20) {
        // Pièce jointe illisible : le texte de l'e-mail est lu, le document reste joint
        return await lire({ type: 'texte', texte: texteSecours.trim() }, document);
      }
      if (source.type === 'texte' || !document) {
        setErreur(raison);
      } else {
        // Document non lu : il est quand même joint à une alerte à compléter
        joindreSansLire(document, raison);
      }
    } finally {
      setEnCours(false);
    }
  };

  const lireTexte = (contenu: string) => {
    const propre = contenu.trim();
    if (propre.length < 5) return setErreur(t('Texte trop court.'));
    // Une phrase (« Dentiste mardi 15h ») n'est pas un document à joindre
    return lire({ type: 'texte', texte: propre }, estPhrase(propre) ? null : documentTexte(propre));
  };

  const depuisImage = async (asset: ImagePicker.ImagePickerAsset) => {
    const base64 = asset.base64 ?? (await lireBase64(asset.uri));
    await lire({ type: 'image', mediaType: typeImage(asset.mimeType), base64 }, conserverFichier(asset.uri, asset.fileName ?? t('Photo'), 'image', base64));
  };

  const scanner = async () => {
    setErreur(null);
    if (Platform.OS !== 'web') {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted) return setErreur(t("Autorisez l'appareil photo dans les réglages du téléphone."));
    }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.5, base64: true });
    if (!r.canceled) await depuisImage(r.assets[0]);
  };

  const photos = async () => {
    setErreur(null);
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5, base64: true });
    if (!r.canceled) await depuisImage(r.assets[0]);
  };

  /** Document joint sans pouvoir le lire : une alerte à compléter, avec le fichier. */
  const joindreSansLire = (document: DocumentJoint, raison: string) => {
    setBrouillon({ extraction: extractionACompleter(document.nom, raison, espaceActif), document });
    const cible = '/alerte/nouveau' as const;
    if (remplacer) router.replace(cible);
    else router.push(cible);
  };

  /** N'importe quel fichier : choisi dans Fichiers ou reçu d'une autre app. */
  const lireFichier = async (uri: string, nom: string, mimeType: string | null) => {
    const ext = extension(nom);
    const mime = mimeType || (ext === 'pdf' ? 'application/pdf' : /^(jpe?g|png|webp|gif|heic)$/.test(ext) ? 'image/jpeg' : '');
    if (mime.startsWith('image/') || mime === 'application/pdf') {
      const base64 = await lireBase64(uri);
      if (mime.startsWith('image/')) {
        return lire({ type: 'image', mediaType: typeImage(mime), base64 }, conserverFichier(uri, nom, 'image', base64));
      }
      return lire({ type: 'pdf', base64 }, conserverFichier(uri, nom, 'pdf', base64));
    }
    // Word, Excel, e-mail, texte… : on en tire le texte sur l'appareil ; le fichier est joint tel quel
    let contenu: string | null = null;
    let base64: string | undefined;
    try {
      base64 = await lireBase64(uri);
      if (TEXTE_BRUT.has(ext) || mime.startsWith('text/')) contenu = await fetch(uri).then((x) => x.text());
      else if (BUREAUTIQUE.has(ext)) contenu = texteBureautique(nom, depuisBase64(base64));
    } catch {
      contenu = null;
    }
    if (ext === 'html' || ext === 'htm') contenu = contenu?.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ') ?? null;
    const document = conserverFichier(uri, nom, 'fichier', base64);
    if (contenu && contenu.trim().length >= 5) {
      return lire({ type: 'texte', texte: `${nom}\n\n${contenu.trim()}`.slice(0, 100_000) }, document);
    }
    return joindreSansLire(document, t('Ce fichier ne peut pas être lu automatiquement : indiquez la date et le titre.'));
  };

  const fichiers = async () => {
    setErreur(null);
    const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (r.canceled) return;
    const a = r.assets[0];
    return lireFichier(a.uri, a.name, a.mimeType ?? null);
  };

  const coller = async () => {
    setErreur(null);
    const colleTexte = await Clipboard.getStringAsync().catch(() => '');
    if (!colleTexte.trim()) return setErreur(t('Rien à coller : copiez d’abord le texte (SMS, e-mail, page web…).'));
    setTexte(colleTexte);
    colle.current = true;
    setCopie(false);
    await lireTexte(colleTexte);
  };

  // Application : un texte copié (SMS, e-mail…) est signalé au retour dans l'app.
  // hasStringAsync ne lit pas le contenu : pas d'alerte « coller depuis » sur iPhone tant qu'on ne touche pas Coller.
  // Après un collage, plus d'invitation (on ne peut pas savoir si c'est le même texte sans le lire).
  const [copie, setCopie] = useState(false);
  const colle = useRef(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const verifier = () => void Clipboard.hasStringAsync().then((oui) => setCopie(oui && !colle.current), () => setCopie(false));
    verifier();
    const abonnement = AppState.addEventListener('change', (etat) => etat === 'active' && verifier());
    return () => abonnement.remove();
  }, []);

  useEffect(() => {
    if (dejaLu.current) return;
    if (fichier) {
      dejaLu.current = true;
      const f = fichier;
      void Promise.resolve()
        .then(() => lireFichier(f.uri, f.nom, f.mimeType))
        .catch(() => setErreur(t('Lecture impossible.')));
      return;
    }
    if (!initial?.trim()) return;
    dejaLu.current = true;
    const texteRecu = initial;
    void Promise.resolve().then(() => lireTexte(texteRecu));
  });

  /** Navigateur : dictée intégrée, puis lecture de la phrase. Application : micro du clavier. */
  const dicter = () => {
    setErreur(null);
    if (ecoute) {
      arreter.current?.();
      return;
    }
    if (!dicteeNavigateur()) {
      champ.current?.focus();
      setAstuce(
        Platform.OS === 'web'
          ? t('Ce navigateur ne propose pas la dictée : tapez votre phrase, par exemple « Forfait mobile Free jusqu’au 15 mars ».')
          : t('Touchez le micro 🎤 du clavier et dites par exemple « Assurance auto à résilier avant le 1er mars ».'),
      );
      return;
    }
    setAstuce(t('Parlez : « Assurance auto à résilier avant le 1er mars », « passeport valable jusqu’au 17 novembre 2035 »…'));
    setEcoute(true);
    arreter.current = ecouter({
      partiel: setTexte,
      fin: (dit) => {
        setEcoute(false);
        setAstuce(null);
        arreter.current = null;
        if (dit.trim()) void lireTexte(dit);
      },
      erreur: (m) => {
        setEcoute(false);
        setAstuce(null);
        arreter.current = null;
        setErreur(m);
      },
    });
  };

  return (
    <View style={{ gap: 18 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          backgroundColor: '#fff',
          borderRadius: 26,
          borderWidth: 1,
          borderColor: couleurs.bordure,
          paddingLeft: 18,
          paddingRight: 6,
          paddingVertical: 6,
          shadowColor: '#000',
          shadowOpacity: 0.08,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 3 },
          elevation: 3,
        }}
      >
        <TextInput
          ref={champ}
          accessibilityLabel={t('Texte du document')}
          value={texte}
          onChangeText={setTexte}
          placeholder={t('Photographiez un carton d’invitation de mariage, collez un contrat ou un e-mail…')}
          placeholderTextColor={couleurs.texteDoux}
          multiline
          style={{ flex: 1, fontSize: 16, color: couleurs.texte, minHeight: texte || !etroit ? 40 : 84, maxHeight: 140, paddingVertical: 9 }}
          onSubmitEditing={() => lireTexte(texte)}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={texte.trim() ? t('Lire le texte') : t('Coller')}
          onPress={() => (texte.trim() ? lireTexte(texte) : coller())}
          disabled={!!enCours}
          style={{ height: 40, paddingHorizontal: texte.trim() ? 0 : 14, width: texte.trim() ? 40 : undefined, borderRadius: 20, backgroundColor: couleur, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}
        >
          {texte.trim() ? (
            <Ionicons name="arrow-forward" size={22} color="#fff" />
          ) : (
            <>
              <Ionicons name="clipboard-outline" size={18} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>{t('Coller')}</Text>
            </>
          )}
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        <Rond icone="scan-outline" libelle={t('Scanner')} onPress={scanner} couleur={couleur} />
        <Rond icone="images-outline" libelle={t('Photos')} onPress={photos} couleur={couleur} />
        <Rond icone="folder-open-outline" libelle={t('Fichiers')} onPress={fichiers} couleur={couleur} />
        <Rond icone={ecoute ? 'stop-circle-outline' : 'mic-outline'} libelle={ecoute ? t('J’écoute…') : t('Dicter')} onPress={dicter} couleur={ecoute ? couleurs.danger : couleur} />
      </View>
      {copie && !texte.trim() && !enCours && !astuce && (
        <Text style={{ color: couleurs.texteDoux, textAlign: 'center' }}>{t('📋 Vous avez copié un texte : touchez « Coller » pour l’ajouter.')}</Text>
      )}
      {astuce && <Text style={{ color: couleurs.texteDoux, textAlign: 'center' }}>{astuce}</Text>}

      {enCours && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}>
          <ActivityIndicator color={couleur} />
          <Text style={{ color: couleurs.texteDoux }}>{enCours === 'image' ? t('Lecture de la photo… (quelques secondes)') : progression ? t('Lecture de la page {page} sur {total}…', progression) : t('Lecture du document…')}</Text>
        </View>
      )}
      {erreur && <Text style={{ color: couleurs.danger, textAlign: 'center' }}>{erreur}</Text>}
    </View>
  );
}
