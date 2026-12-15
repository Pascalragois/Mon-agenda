import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { ChoixDomainesOffres } from '@/components/ChoixDomainesOffres';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, styles } from '@/components/ui';
import { nouveauConsentement, texteConsentement } from '@/lib/consentement';
import { espacesDuCompte } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';
import type { TypeCompte } from '@/lib/types';

const TYPES: { valeur: TypeCompte; titre: string; detail: string; icone: keyof typeof Ionicons.glyphMap; couleur: string }[] = [
  { valeur: 'particulier', titre: 'Je suis un particulier', detail: 'Invitations, contrats de la maison, école, santé…', icone: 'home-outline', couleur: '#2563EB' },
  { valeur: 'entreprise', titre: 'Je suis une entreprise', detail: 'Clients, fournisseurs, leasing, échéances, salons…', icone: 'briefcase-outline', couleur: '#0F766E' },
  { valeur: 'les_deux', titre: 'Je souhaite gérer les deux', detail: 'Deux espaces séparés, Perso et Pro, dans la même app', icone: 'layers-outline', couleur: '#7C3AED' },
];

/** Création du compte : type de compte, puis offres commerciales acceptées (facultatif). */
export default function Bienvenue() {
  const { profil, enregistrerProfil } = useStore();
  const [type, setType] = useState<TypeCompte | null>(null);
  const [domaines, setDomaines] = useState<string[]>([]);
  const [prenom, setPrenom] = useState(profil.prenom);
  const [nom, setNom] = useState(profil.nom);
  const [entreprise, setEntreprise] = useState(profil.entreprise);
  const [email, setEmail] = useState(profil.email);
  const [telephone, setTelephone] = useState(profil.telephone);
  const [codePostal, setCodePostal] = useState(profil.codePostal);

  const pro = type === 'entreprise';
  const coordonneesOk =
    !!prenom.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && /^\d{5}$/.test(codePostal.trim()) && (!pro || !!entreprise.trim());

  const terminer = async (avecOffres: boolean) => {
    if (!type) return;
    await enregistrerProfil({
      ...profil,
      typeCompte: type,
      prenom: prenom.trim(),
      nom: nom.trim(),
      entreprise: entreprise.trim(),
      email: email.trim(),
      telephone: telephone.trim(),
      codePostal: codePostal.trim(),
      // Compte entreprise : les coordonnées saisies sont les coordonnées professionnelles
      emailPro: pro ? email.trim() : profil.emailPro,
      telephonePro: pro ? telephone.trim() : profil.telephonePro,
      consentementOffres: avecOffres ? nouveauConsentement(domaines) : null,
    });
    router.replace('/');
  };

  if (!type) {
    return (
      <ScrollView style={styles.ecran} contentContainerStyle={[styles.liste, { paddingTop: 72 }]}>
        <Text style={{ fontSize: 34, fontWeight: '800', color: couleurs.primaire, textAlign: 'center' }}>Mon Agenda</Text>
        <Text style={[styles.carteSousTitre, { textAlign: 'center', fontSize: 16, marginBottom: 16 }]}>
          Scannez ou collez un document : l&apos;app trouve les dates et vous prévient à temps.
        </Text>
        {TYPES.map((t) => (
          <Pressable
            key={t.valeur}
            accessibilityRole="button"
            onPress={() => setType(t.valeur)}
            style={({ pressed }) => [styles.carte, styles.ligne, { gap: 14, paddingVertical: 20, opacity: pressed ? 0.7 : 1 }]}
          >
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: t.couleur + '1A', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={t.icone} size={26} color={t.couleur} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.carteTitre, { fontSize: 17 }]}>{t.titre}</Text>
              <Text style={styles.carteSousTitre}>{t.detail}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={couleurs.texteDoux} />
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/sauvegarde?restaurer=1')}
          hitSlop={8}
          style={[styles.ligne, { alignSelf: 'center', gap: 6, marginTop: 12, padding: 8 }]}
        >
          <Ionicons name="cloud-download-outline" size={18} color={couleurs.primaire} />
          <Text style={{ color: couleurs.primaire, fontSize: 15, fontWeight: '600' }}>J&apos;ai déjà utilisé Mon Agenda : récupérer mes données</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={[styles.liste, { paddingTop: 48 }]} keyboardShouldPersistTaps="handled">
      <Pressable onPress={() => setType(null)} hitSlop={10} style={[styles.ligne, { alignSelf: 'flex-start' }]}>
        <Ionicons name="chevron-back" size={18} color={couleurs.primaire} />
        <Text style={{ color: couleurs.primaire, fontSize: 15 }}>{TYPES.find((t) => t.valeur === type)!.titre}</Text>
      </Pressable>
      <Text style={{ fontSize: 24, fontWeight: '700', color: couleurs.texte }}>Recevoir des offres ?</Text>
      <Text style={[styles.carteSousTitre, { fontSize: 15 }]}>
        Quand un contrat arrive à échéance, des partenaires peuvent vous proposer mieux. Choisissez les domaines qui vous intéressent
        (facultatif, modifiable à tout moment dans Profil).
      </Text>
      <ChoixDomainesOffres espaces={espacesDuCompte(type)} valeur={domaines} onChange={setDomaines} />

      {domaines.length > 0 && (
        <>
          <Text style={[styles.carteSousTitre, { marginTop: 8 }]}>Pour être recontacté :</Text>
          {pro && <Champ label="Entreprise *" value={entreprise} onChangeText={setEntreprise} autoComplete="organization" />}
          <Champ label="Prénom *" value={prenom} onChangeText={setPrenom} autoComplete="given-name" />
          <Champ label="Nom" value={nom} onChangeText={setNom} autoComplete="family-name" />
          <Champ label={pro ? 'E-mail professionnel *' : 'E-mail *'} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          <Champ label="Téléphone" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" />
          <Champ label="Code postal *" value={codePostal} onChangeText={setCodePostal} keyboardType="number-pad" maxLength={5} />
          <Carte>
            <Text style={[styles.carteSousTitre, { fontSize: 13 }]}>{texteConsentement(domaines)}</Text>
          </Carte>
          <Bouton label="J'accepte et je commence" onPress={() => terminer(true)} desactive={!coordonneesOk} />
        </>
      )}
      <Bouton label={domaines.length ? 'Commencer sans offres' : 'Commencer'} variante={domaines.length ? 'secondaire' : 'primaire'} onPress={() => terminer(false)} />
    </ScrollView>
  );
}
