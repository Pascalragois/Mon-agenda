import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Image, Pressable, Text, View } from 'react-native';

import { t } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import type { Societe } from '@/lib/types';
import { couleurs } from './theme';

/** Initiales d'une société : « Nova Location » → NL, « Medimat » → ME. */
export function initiales(nom: string) {
  const mots = nom.trim().split(/[\s\-_'’.&]+/).filter((m) => /\w/.test(m));
  if (mots.length >= 2) return (mots[0][0] + mots[1][0]).toUpperCase();
  return (mots[0] ?? '?').slice(0, 2).toUpperCase();
}

/** Logo de la société, ou ses initiales sur sa couleur. societe = null : le groupe entier. */
export function LogoSociete({ societe, taille = 28 }: { societe: Societe | null; taille?: number }) {
  const rayon = Math.round(taille * 0.22);
  if (!societe) {
    return (
      <View style={{ width: taille, height: taille, borderRadius: rayon, backgroundColor: '#334155', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="grid-outline" size={Math.round(taille * 0.55)} color="#fff" />
      </View>
    );
  }
  if (societe.logo?.uri) {
    return (
      <Image
        source={{ uri: societe.logo.uri }}
        accessibilityLabel={t('Logo de {nom}', { nom: societe.nom })}
        style={{ width: taille, height: taille, borderRadius: rayon, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0' }}
        resizeMode="contain"
      />
    );
  }
  return (
    <View style={{ width: taille, height: taille, borderRadius: rayon, backgroundColor: societe.couleur, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: Math.round(taille * 0.4) }}>{initiales(societe.nom)}</Text>
    </View>
  );
}

/** En-tête de l'espace Pro : société sur laquelle on travaille ; touchez pour en changer. */
export function BoutonSociete() {
  const { societe } = useStore();
  const nom = societe ? societe.nom : t('Tout le groupe');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Société : {nom}. Changer de société', { nom })}
      onPress={() => router.push('/societes')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 210, opacity: pressed ? 0.7 : 1 })}
    >
      <LogoSociete societe={societe} taille={30} />
      <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: couleurs.texte, flexShrink: 1 }}>
        {nom}
      </Text>
      <Ionicons name="chevron-down" size={16} color={couleurs.texteDoux} />
    </Pressable>
  );
}

/** Pastille discrète d'une fiche Pro (vue « Tout le groupe ») : petit logo + nom. */
export function PastilleSociete({ societeId, avecNom = false }: { societeId?: string; avecNom?: boolean }) {
  const { societeDe } = useStore();
  const s = societeDe(societeId);
  if (!s) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} accessibilityLabel={s.nom}>
      <LogoSociete societe={s} taille={18} />
      {avecNom && (
        <Text numberOfLines={1} style={{ fontSize: 12, color: couleurs.texteDoux, fontWeight: '600', maxWidth: 120 }}>
          {s.nom}
        </Text>
      )}
    </View>
  );
}

/** Petit logo de la société d'une fiche, affiché seulement dans la vue « Tout le groupe ». */
export function SocieteSiGroupe({ societeId }: { societeId?: string }) {
  const { espaceActif, societeActive, societes } = useStore();
  if (espaceActif !== 'pro' || societeActive || societes.length < 2) return null;
  return <PastilleSociete societeId={societeId} avecNom />;
}

/** Formulaires Pro : la société concernée (avec son logo) et, s'il y en a plusieurs, le choix. */
export function ChoixSociete({ valeur, onChange }: { valeur?: string; onChange: (id: string) => void }) {
  const { societes } = useStore();
  if (societes.length === 0) return null;
  if (societes.length === 1) {
    const s = societes[0];
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }} accessibilityLabel={t('Société : {nom}', { nom: s.nom })}>
        <LogoSociete societe={s} taille={28} />
        <Text style={{ fontWeight: '700', color: couleurs.texte, fontSize: 15 }}>{s.nom}</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontWeight: '600', color: couleurs.texte, paddingHorizontal: 4 }}>{t('Société')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="radiogroup">
        {societes.map((s) => {
          const actif = s.id === valeur;
          return (
            <Pressable
              key={s.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: actif }}
              accessibilityLabel={s.nom}
              onPress={() => onChange(s.id)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingVertical: 6,
                paddingHorizontal: 10,
                borderRadius: 20,
                borderWidth: 2,
                borderColor: actif ? couleurs.primaire : '#E2E8F0',
                backgroundColor: actif ? couleurs.primaire + '14' : '#fff',
              }}
            >
              <LogoSociete societe={s} taille={24} />
              <Text style={{ fontWeight: actif ? '700' : '500', color: couleurs.texte }}>{s.nom}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
