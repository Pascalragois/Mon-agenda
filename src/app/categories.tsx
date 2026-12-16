import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Switch, Text, TextInput, View } from 'react-native';

import { ChoixCategorie } from '@/components/ChoixCategorie';
import { confirmer } from '@/components/confirmer';
import { BandeauEspace } from '@/components/SelecteurEspace';
import { couleurs } from '@/components/theme';
import { Carte, Formulaire, styles, Titre } from '@/components/ui';
import { t } from '@/lib/i18n';
import { categoriesDuDomaine, dansEspace, domaine, domainesDeLEspace, estMasque, tousLesDomaines, type Espace } from '@/lib/nomenclature';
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
        style={[styles.input, { flex: 1, minWidth: 0 }]}
      />
      <Pressable hitSlop={10} onPress={onSupprimer} accessibilityLabel={t('Supprimer {nom}', { nom: libelle })}>
        <Ionicons name="trash-outline" size={20} color={couleurs.danger} />
      </Pressable>
    </View>
  );
}

/** Rubriques de base : masquer ce qui ne sert pas allège les choix ; les fiches existantes ne bougent pas. */
function RubriquesAffichees({ espace, basculer }: { espace: Espace; basculer: (code: string) => void }) {
  const domaines = domainesDeLEspace(espace, true).filter((d) => !d.perso && d.code !== 'DIV');
  return (
    <Carte>
      {domaines.map((d) => {
        const visible = !estMasque(d.code);
        return (
          <View key={d.code} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: couleurs.bordure }}>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: visible }}
              accessibilityLabel={t('Afficher {nom}', { nom: t(d.libelle) })}
              onPress={() => basculer(d.code)}
              style={[styles.ligne, { gap: 8 }]}
            >
              <Ionicons name={d.icone as Icone} size={18} color={visible ? d.couleur : couleurs.texteDoux} />
              <Text style={[styles.carteTitre, { flex: 1, fontSize: 15 }, !visible && { color: couleurs.texteDoux }]}>{t(d.libelle)}</Text>
              <Switch value={visible} onValueChange={() => basculer(d.code)} />
            </Pressable>
            {visible && (
              <View style={[styles.choix, { marginTop: 6, paddingLeft: 26 }]}>
                {categoriesDuDomaine(d.code, espace, true)
                  .filter((c) => !c.perso)
                  .map((c) => {
                    const cachee = estMasque(c.code);
                    return (
                      <Pressable
                        key={c.code}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: !cachee }}
                        accessibilityLabel={t('Afficher {nom}', { nom: t(c.libelle) })}
                        onPress={() => basculer(c.code)}
                        style={[styles.pastille, styles.ligne, { gap: 4 }, !cachee && { backgroundColor: couleurs.primaireClair }]}
                      >
                        <Ionicons name={cachee ? 'eye-off-outline' : 'checkmark'} size={13} color={cachee ? couleurs.texteDoux : couleurs.primaire} />
                        <Text style={[styles.pastilleTexte, cachee && { color: couleurs.texteDoux, textDecorationLine: 'line-through' }]}>{t(c.libelle)}</Text>
                      </Pressable>
                    );
                  })}
              </View>
            )}
          </View>
        );
      })}
    </Carte>
  );
}

export default function MesCategories() {
  const { domainesPerso, categoriesPerso, tout, espaceActif, enregistrerNomenclature, basculerMasque } = useStore();
  const { alertes, contrats, rendezVous } = tout;
  const [essai, setEssai] = useState('DIV-AUT');

  const utilisations = (code: string) =>
    [...alertes, ...contrats, ...rendezVous].filter((x) => x.categorie === code).length;

  const supprimerCategorie = async (code: string, libelle: string) => {
    const n = utilisations(code);
    const ok = await confirmer(
      t('Supprimer « {nom} » ?', { nom: libelle }),
      n ? t('Ce qui l’utilise ({n} élément(s)) sera rangé dans « Divers ».', { n }) : t('Aucun élément ne l’utilise.'),
    );
    if (ok) await enregistrerNomenclature(domainesPerso, categoriesPerso.filter((c) => c.code !== code));
  };

  const supprimerDomaine = async (code: string, libelle: string) => {
    const codes = categoriesPerso.filter((c) => c.domaine === code).map((c) => c.code);
    const n = codes.reduce((s, c) => s + utilisations(c), 0);
    const ok = await confirmer(
      t('Supprimer le domaine « {nom} » et ses catégories ?', { nom: libelle }),
      n ? t('Ce qui l’utilise ({n} élément(s)) sera rangé dans « Divers ».', { n }) : '',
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
      <Titre>{t('Rubriques affichées')}</Titre>
      <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
        {t('Masquez ce dont vous ne vous servez pas : les choix sont plus courts. Vos fiches déjà rangées ne changent pas, et vous pouvez tout réafficher ici.')}
      </Text>
      <RubriquesAffichees espace={espaceActif} basculer={basculerMasque} />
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
