import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';

import { categorie, categoriesDuDomaine, DOMAINES, type Domaine } from '@/lib/nomenclature';
import { couleurs } from './theme';
import { styles } from './ui';

type Props = {
  valeur: string;
  onChange: (code: string) => void;
  /** Domaines proposés (par défaut : tous) */
  natures?: Domaine['nature'][];
};

export function ChoixCategorie({ valeur, onChange, natures }: Props) {
  const domaines = DOMAINES.filter((d) => !natures || natures.includes(d.nature));
  const domaineActif = categorie(valeur).domaine;

  return (
    <View style={styles.champ}>
      <Text style={styles.label}>Catégorie · {valeur}</Text>
      <View style={styles.choix}>
        {domaines.map((d) => {
          const actif = d.code === domaineActif;
          return (
            <Pressable
              key={d.code}
              onPress={() => onChange(categoriesDuDomaine(d.code)[0].code)}
              style={[styles.pastille, styles.ligne, { gap: 4 }, actif && { backgroundColor: d.couleur }]}
            >
              <Ionicons name={d.icone as keyof typeof Ionicons.glyphMap} size={14} color={actif ? '#fff' : d.couleur} />
              <Text style={[styles.pastilleTexte, actif && { color: '#fff' }]}>{d.libelle}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.choix, { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: couleurs.bordure }]}>
        {categoriesDuDomaine(domaineActif).map((c) => {
          const actif = c.code === valeur;
          return (
            <Pressable key={c.code} onPress={() => onChange(c.code)} style={[styles.pastille, actif && styles.pastilleActive]}>
              <Text style={[styles.pastilleTexte, actif && { color: '#fff' }]}>{c.libelle}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function PastilleCategorie({ code }: { code?: string }) {
  const c = categorie(code);
  const d = DOMAINES.find((x) => x.code === c.domaine)!;
  return (
    <View style={[styles.ligne, { gap: 4 }]}>
      <Ionicons name={d.icone as keyof typeof Ionicons.glyphMap} size={13} color={d.couleur} />
      <Text style={{ fontSize: 12, color: d.couleur, fontWeight: '600' }}>{c.libelle}</Text>
    </View>
  );
}
