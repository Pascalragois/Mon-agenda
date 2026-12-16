import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Bouton, Carte, Champ, styles } from '@/components/ui';
import { t, tx } from '@/lib/i18n';
import { useStore } from '@/lib/store';

const VERT = '#0F766E';

const ATOUTS: { icone: keyof typeof Ionicons.glyphMap; titre: string; texte: string }[] = [
  { icone: 'business-outline', titre: tx('Plusieurs sociétés'), texte: tx('Chacune avec son logo et ses fiches ; on passe de l’une à l’autre en un geste, ou on voit tout le groupe.') },
  { icone: 'checkmark-done-circle-outline', titre: tx('Contrôles obligatoires'), texte: tx('Extincteurs, appareils de levage (VGP), électricité, portails, poids lourds, chronotachygraphe : le suivant est planifié tout seul.') },
  { icone: 'shield-checkmark-outline', titre: tx('Registre de conformité'), texte: tx('Le taux de contrôles à jour, service par service, en PDF ou Excel pour un audit ou l’assureur.') },
  { icone: 'people-outline', titre: tx('Équipe et services'), texte: tx('Les collègues partagent les fiches de leur service ; chaque rappel arrive à la bonne personne.') },
  { icone: 'paper-plane-outline', titre: tx('Confier une action'), texte: tx('Un prestataire reçoit un lien, coche les étapes et joint le PV, sans compte ni application. Vous suivez l’avancement.') },
  { icone: 'briefcase-outline', titre: tx('Clients, fournisseurs, leasing'), texte: tx('Rendez-vous clients, relances de devis, contrats fournisseurs et leasing, salons et déplacements.') },
];

/** Présentation de la version Pro au particulier, et activation de l'espace Pro. */
export default function VersionPro() {
  const { profil, espaces, enregistrerProfil, changerEspace } = useStore();
  const [entreprise, setEntreprise] = useState(profil.entreprise);
  const dejaPro = espaces.includes('pro');

  const activer = async () => {
    await enregistrerProfil({ ...profil, typeCompte: profil.typeCompte === 'entreprise' ? 'entreprise' : 'les_deux', entreprise: entreprise.trim() });
    await changerEspace('pro');
    router.replace('/');
  };

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={styles.liste} keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: VERT, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="briefcase" size={32} color="#fff" />
        </View>
        <Text style={{ fontSize: 26, fontWeight: '800', color: VERT }}>{t('Mon Agenda Pro')}</Text>
        <Text style={[styles.carteSousTitre, { textAlign: 'center', fontSize: 16 }]}>
          {t('Vous avez aussi une entreprise ? La version Pro gère tout ce qui a une échéance au travail.')}
        </Text>
      </View>

      {ATOUTS.map((a) => (
        <View key={a.titre} style={[styles.ligne, { alignItems: 'flex-start', gap: 12 }]}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: VERT + '1A', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={a.icone} size={20} color={VERT} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.carteTitre}>{t(a.titre)}</Text>
            <Text style={styles.carteSousTitre}>{t(a.texte)}</Text>
          </View>
        </View>
      ))}

      {dejaPro ? (
        <Carte accent={VERT}>
          <Text style={styles.carteTitre}>{t('L’espace Pro est activé.')}</Text>
          <Text style={styles.carteSousTitre}>{t('Passez de Perso à Pro en haut de l’écran d’accueil.')}</Text>
        </Carte>
      ) : (
        <>
          <Carte>
            <Text style={styles.carteSousTitre}>
              {t('Votre espace Perso ne change pas : il reste séparé, et vos collègues ne le voient jamais. Vous pourrez revenir à la version particulier depuis votre profil.')}
            </Text>
          </Carte>
          <Champ label={t('Nom de votre entreprise')} value={entreprise} onChangeText={setEntreprise} autoComplete="organization" placeholder={t('Ex. Nova Location')} />
          <Bouton label={t('Activer l’espace Pro')} onPress={() => void activer()} />
        </>
      )}
    </ScrollView>
  );
}
