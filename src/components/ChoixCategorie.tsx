import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { t } from '@/lib/i18n';
import {
  categorie,
  categoriesDuDomaine,
  COULEURS_PERSO,
  domaine as domaineDe,
  ICONES_PERSO,
  nouveauDomaine,
  nouvelleCategorie,
  domainesDeLEspace,
  estMasque,
  type Domaine,
} from '@/lib/nomenclature';
import { useStore } from '@/lib/store';
import { couleurs } from './theme';
import { styles } from './ui';

type Icone = keyof typeof Ionicons.glyphMap;

type Props = {
  valeur: string;
  onChange: (code: string) => void;
  /** Domaines proposés (par défaut : tous). Les domaines personnels sont toujours proposés. */
  natures?: Domaine['nature'][];
};

function PastilleAjout({ libelle, onPress }: { libelle: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.pastille, styles.ligne, { gap: 4, borderWidth: 1, borderStyle: 'dashed', borderColor: couleurs.primaire, backgroundColor: couleurs.carte }]}
    >
      <Ionicons name="add" size={14} color={couleurs.primaire} />
      <Text style={[styles.pastilleTexte, { color: couleurs.primaire }]}>{libelle}</Text>
    </Pressable>
  );
}

export function ChoixCategorie({ valeur, onChange, natures }: Props) {
  const { domainesPerso, categoriesPerso, espaceActif, enregistrerNomenclature } = useStore();
  const [creation, setCreation] = useState<'domaine' | 'categorie' | null>(null);
  const [libelle, setLibelle] = useState('');
  const [couleur, setCouleur] = useState(COULEURS_PERSO[0]);
  const [icone, setIcone] = useState(ICONES_PERSO[0]);

  const domaineActif = domaineDe(valeur).code;
  // Les rubriques masquées ne sont plus proposées, sauf celle de la fiche ouverte
  const domaines = domainesDeLEspace(espaceActif, true).filter(
    (d) => (!estMasque(d.code) || d.code === domaineActif) && (d.perso || !natures || natures.includes(d.nature)),
  );
  const categoriesVisibles = categoriesDuDomaine(domaineActif, espaceActif, true).filter((c) => !estMasque(c.code) || c.code === valeur);

  const fermer = () => {
    setCreation(null);
    setLibelle('');
  };

  const creer = async () => {
    if (!libelle.trim()) return;
    if (creation === 'domaine') {
      const d = nouveauDomaine(libelle, couleur, icone, espaceActif);
      const c = nouvelleCategorie(d.code, t('Général'));
      await enregistrerNomenclature([...domainesPerso, d], [...categoriesPerso, c]);
      onChange(c.code);
    } else {
      const c = nouvelleCategorie(domaineActif, libelle);
      await enregistrerNomenclature(domainesPerso, [...categoriesPerso, c]);
      onChange(c.code);
    }
    fermer();
  };

  return (
    <View style={styles.champ}>
      <Text style={styles.label}>{t('Catégorie · {code}', { code: valeur })}</Text>
      <View style={styles.choix}>
        {domaines.map((d) => {
          const actif = d.code === domaineActif;
          return (
            <Pressable
              key={d.code}
              onPress={() => {
                const premiere = categoriesDuDomaine(d.code, espaceActif)[0];
                if (premiere) onChange(premiere.code);
              }}
              style={[styles.pastille, styles.ligne, { gap: 4 }, actif && { backgroundColor: d.couleur }]}
            >
              <Ionicons name={d.icone as Icone} size={14} color={actif ? '#fff' : d.couleur} />
              <Text style={[styles.pastilleTexte, actif && { color: '#fff' }]}>{t(d.libelle)}</Text>
            </Pressable>
          );
        })}
        <PastilleAjout libelle={t('Nouveau domaine')} onPress={() => setCreation('domaine')} />
      </View>
      <View style={[styles.choix, { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: couleurs.bordure }]}>
        {categoriesVisibles.map((c) => {
          const actif = c.code === valeur;
          return (
            <Pressable key={c.code} onPress={() => onChange(c.code)} style={[styles.pastille, actif && styles.pastilleActive]}>
              <Text style={[styles.pastilleTexte, actif && { color: '#fff' }]}>{t(c.libelle)}</Text>
            </Pressable>
          );
        })}
        <PastilleAjout libelle={t('Nouvelle catégorie')} onPress={() => setCreation('categorie')} />
      </View>

      {creation && (
        <View style={{ marginTop: 12, padding: 12, borderRadius: 10, backgroundColor: couleurs.fond, gap: 10 }}>
          <Text style={styles.label}>
            {creation === 'domaine' ? t('Nouveau domaine') : t('Nouvelle catégorie dans « {domaine} »', { domaine: t(domaineDe(valeur).libelle) })}
          </Text>
          <TextInput
            autoFocus
            value={libelle}
            onChangeText={setLibelle}
            onSubmitEditing={creer}
            placeholder={creation === 'domaine' ? t('Ex. Sport, Association, Enfants…') : t('Ex. Exposé, Club de foot…')}
            placeholderTextColor={couleurs.texteDoux}
            style={[styles.input, { backgroundColor: couleurs.carte, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 }]}
          />
          {creation === 'domaine' && (
            <>
              <View style={styles.choix}>
                {COULEURS_PERSO.map((c) => (
                  <Pressable
                    key={c}
                    accessibilityLabel={t('Couleur {couleur}', { couleur: c })}
                    onPress={() => setCouleur(c)}
                    style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: couleur === c ? 3 : 0, borderColor: couleurs.texte }}
                  />
                ))}
              </View>
              <View style={styles.choix}>
                {ICONES_PERSO.map((i) => (
                  <Pressable
                    key={i}
                    accessibilityLabel={t('Icône {icone}', { icone: i })}
                    onPress={() => setIcone(i)}
                    style={[styles.pastille, icone === i && { backgroundColor: couleur }]}
                  >
                    <Ionicons name={i as Icone} size={18} color={icone === i ? '#fff' : couleur} />
                  </Pressable>
                ))}
              </View>
            </>
          )}
          <View style={[styles.ligne, { justifyContent: 'flex-end', gap: 16 }]}>
            <Pressable onPress={fermer}>
              <Text style={{ color: couleurs.texteDoux, fontWeight: '600' }}>{t('Annuler')}</Text>
            </Pressable>
            <Pressable onPress={creer} disabled={!libelle.trim()}>
              <Text style={{ color: libelle.trim() ? couleurs.primaire : couleurs.texteDoux, fontWeight: '700' }}>{t('Créer')}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

export function PastilleCategorie({ code }: { code?: string }) {
  const c = categorie(code);
  const d = domaineDe(code);
  return (
    <View style={[styles.ligne, { gap: 4 }]}>
      <Ionicons name={d.icone as Icone} size={13} color={d.couleur} />
      <Text style={{ fontSize: 12, color: d.couleur, fontWeight: '600' }}>{t(c.libelle)}</Text>
    </View>
  );
}
