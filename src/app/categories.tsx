import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { ChoixCategorie } from '@/components/ChoixCategorie';
import { confirmer } from '@/components/confirmer';
import { BandeauEspace } from '@/components/SelecteurEspace';
import { couleurs } from '@/components/theme';
import { Carte, Formulaire, styles, Titre } from '@/components/ui';
import { t } from '@/lib/i18n';
import { dansEspace, domaine, tousLesDomaines } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';

type Icone = keyof typeof Ionicons.glyphMap;

function LigneEditable({ libelle, onRenommer, onSupprimer }: { libelle: string; onRenommer: (v: string) => void; onSupprimer: () => void }) {
  const [texte, setTexte] = useState(libelle);
  return (
    <View style={[styles.ligne, { paddingVertical: 4 }]}>
      <TextInput
        value={texte}
        onChangeText={setTexte}
        onBlur={() => texte.trim() && texte.trim() !== libelle && onRenommer(texte.trim())}
        style={[styles.input, { flex: 1 }]}
      />
      <Pressable hitSlop={10} onPress={onSupprimer} accessibilityLabel={t('Supprimer {nom}', { nom: libelle })}>
        <Ionicons name="trash-outline" size={20} color={couleurs.danger} />
      </Pressable>
    </View>
  );
}

export default function MesCategories() {
  const { domainesPerso, categoriesPerso, tout, espaceActif, enregistrerNomenclature } = useStore();
  const { alertes, contrats, rendezVous } = tout;
  const [essai, setEssai] = useState('DIV-AUT');

  const utilisations = (code: string) =>
    [...alertes, ...contrats, ...rendezVous].filter((x) => x.categorie === code).length;

  const supprimerCategorie = async (code: string, libelle: string) => {
    const n = utilisations(code);
    const ok = await confirmer(
      t('Supprimer « {nom} » ?', { nom: libelle }),
      n ? t('{n} élément(s) seront rangés dans « Divers ».', { n }) : t('Aucun élément ne l’utilise.'),
    );
    if (ok) await enregistrerNomenclature(domainesPerso, categoriesPerso.filter((c) => c.code !== code));
  };

  const supprimerDomaine = async (code: string, libelle: string) => {
    const codes = categoriesPerso.filter((c) => c.domaine === code).map((c) => c.code);
    const n = codes.reduce((s, c) => s + utilisations(c), 0);
    const ok = await confirmer(
      t('Supprimer le domaine « {nom} » et ses catégories ?', { nom: libelle }),
      n ? t('{n} élément(s) seront rangés dans « Divers ».', { n }) : '',
    );
    if (ok) await enregistrerNomenclature(domainesPerso.filter((d) => d.code !== code), categoriesPerso.filter((c) => c.domaine !== code));
  };

  // Domaines contenant au moins une catégorie personnelle
  const visibles = categoriesPerso.filter((c) => dansEspace(domaine(c.code), espaceActif));
  const domainesConcernes = [...new Set(visibles.map((c) => c.domaine))];

  return (
    <Formulaire>
      <BandeauEspace espace={espaceActif} />
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {t('La nomenclature proposée couvre les cas courants. Ajoutez vos propres domaines et catégories : ils sont aussi utilisés par la lecture automatique des documents.')}
      </Text>
      <Titre>{t('Créer')}</Titre>
      <ChoixCategorie valeur={essai} onChange={setEssai} />

      <Titre>{t('Mes catégories')}</Titre>
      {visibles.length === 0 && <Text style={styles.carteSousTitre}>{t("Aucune catégorie personnelle pour l'instant.")}</Text>}
      {domainesConcernes.map((codeDomaine) => {
        const d = domainesPerso.find((x) => x.code === codeDomaine);
        const base = tousLesDomaines().find((x) => x.code === codeDomaine);
        const libelleDomaine = base ? t(base.libelle) : codeDomaine;
        return (
          <Carte key={codeDomaine} accent={base?.couleur ?? couleurs.primaire}>
            {d ? (
              <View style={styles.ligne}>
                <Ionicons name={d.icone as Icone} size={18} color={d.couleur} />
                <View style={{ flex: 1 }}>
                  <LigneEditable
                    libelle={d.libelle}
                    onRenommer={(v) => enregistrerNomenclature(domainesPerso.map((x) => (x.code === d.code ? { ...x, libelle: v } : x)), categoriesPerso)}
                    onSupprimer={() => supprimerDomaine(d.code, d.libelle)}
                  />
                </View>
              </View>
            ) : (
              <Text style={styles.label}>{t('Dans « {nom} »', { nom: libelleDomaine })}</Text>
            )}
            {categoriesPerso
              .filter((c) => c.domaine === codeDomaine)
              .map((c) => (
                <View key={c.code} style={{ paddingLeft: d ? 26 : 0 }}>
                  <LigneEditable
                    libelle={c.libelle}
                    onRenommer={(v) => enregistrerNomenclature(domainesPerso, categoriesPerso.map((x) => (x.code === c.code ? { ...x, libelle: v } : x)))}
                    onSupprimer={() => supprimerCategorie(c.code, c.libelle)}
                  />
                  <Text style={[styles.carteSousTitre, { fontSize: 12 }]}>
                    {c.code} · {t('{n} élément(s)', { n: utilisations(c.code) })}
                  </Text>
                </View>
              ))}
          </Carte>
        );
      })}
    </Formulaire>
  );
}
