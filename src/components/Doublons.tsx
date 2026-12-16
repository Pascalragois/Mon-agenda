import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { couleurs } from '@/components/theme';
import { Carte, styles } from '@/components/ui';
import { formatDate } from '@/lib/dates';
import { supprimerFichier } from '@/lib/documents';
import { alertesSemblables, contratsSemblables, declarerDistinctes, documentsEcartes, groupesDoublons, reunir } from '@/lib/doublons';
import { t } from '@/lib/i18n';
import { categorie as infoCategorie } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';

const libelleCategorie = (code?: string) => (code ? t(infoCategorie(code).libelle) : undefined);

/** « Déjà dans vos rappels » : la fiche qu'on s'apprête à créer existe déjà. */
export function AvertissementDoublons({ doublons }: { doublons: { titre: string; date: string | null }[] }) {
  if (!doublons.length) return null;
  return (
    <Carte accent={couleurs.attention}>
      <View style={styles.ligne}>
        <Ionicons name="copy-outline" size={20} color={couleurs.attention} />
        <Text style={[styles.carteTitre, { flex: 1 }]}>{t('Déjà dans vos rappels')}</Text>
      </View>
      <Text style={styles.carteSousTitre}>
        {doublons.length > 1 ? t('{nombre} fiches semblables existent déjà :', { nombre: String(doublons.length) }) : t('Une fiche semblable existe déjà :')}
      </Text>
      {doublons.map((d, i) => (
        <Text key={i} style={[styles.carteSousTitre, { color: couleurs.texte }]}>
          • {d.titre}
          {d.date ? ` · ${formatDate(d.date)}` : ''}
        </Text>
      ))}
      <Text style={styles.carteSousTitre}>{t('Mettez-la à jour plutôt que de créer un doublon : les documents sont réunis sur une seule fiche.')}</Text>
    </Carte>
  );
}

type Fiche = { id: string; titre: string; date: string | null; detail?: string };

/** Doublons déjà enregistrés (créés avant la vérification) : choisir la fiche à garder. */
export function DoublonsExistants() {
  const { alertes, contrats, enregistrerAlerte, supprimerAlerte, enregistrerContrat, supprimerContrat } = useStore();
  const [enCours, setEnCours] = useState(false);
  const groupes: { fiches: Fiche[]; garder: (id: string) => Promise<void>; distinctes: () => Promise<void> }[] = [
    ...groupesDoublons(alertes, alertesSemblables).map((g) => ({
      fiches: g.map((a) => ({ id: a.id, titre: a.titre, date: a.date, detail: libelleCategorie(a.categorie) })),
      garder: async (id: string) => {
        const garde = g.find((a) => a.id === id)!;
        const autres = g.filter((a) => a.id !== id);
        const maj = reunir(garde, autres);
        await enregistrerAlerte(maj);
        for (const a of autres) await supprimerAlerte(a.id);
        documentsEcartes(g, maj).forEach(supprimerFichier);
      },
      distinctes: async () => {
        for (const a of declarerDistinctes(g)) await enregistrerAlerte(a);
      },
    })),
    ...groupesDoublons(contrats, contratsSemblables).map((g) => ({
      fiches: g.map((c) => ({ id: c.id, titre: c.partenaire ? `${c.nom} · ${c.partenaire}` : c.nom, date: c.dateFin, detail: libelleCategorie(c.categorie) })),
      garder: async (id: string) => {
        const garde = g.find((c) => c.id === id)!;
        const autres = g.filter((c) => c.id !== id);
        const maj = reunir(garde, autres);
        await enregistrerContrat(maj);
        for (const c of autres) await supprimerContrat(c.id);
        documentsEcartes(g, maj).forEach(supprimerFichier);
      },
      distinctes: async () => {
        for (const c of declarerDistinctes(g)) await enregistrerContrat(c);
      },
    })),
  ];
  if (!groupes.length) return null;
  const agir = async (f: () => Promise<void>) => {
    setEnCours(true);
    try {
      await f();
    } finally {
      setEnCours(false);
    }
  };
  return (
    <>
      {groupes.map((g) => (
        <Carte key={g.fiches[0].id} accent={couleurs.attention}>
          <View style={styles.ligne}>
            <Ionicons name="copy-outline" size={20} color={couleurs.attention} />
            <Text style={[styles.carteTitre, { flex: 1 }]}>{t('{n} fiches en double', { n: g.fiches.length })}</Text>
          </View>
          <Text style={styles.carteSousTitre}>{t('Choisissez celle à garder : les documents des autres y seront ajoutés, puis elles seront supprimées.')}</Text>
          {g.fiches.map((f) => (
            <View key={f.id} style={[styles.ligne, { paddingVertical: 4, flexWrap: 'wrap' }]}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={{ color: couleurs.texte, fontWeight: '600' }}>{f.titre}</Text>
                <Text style={styles.carteSousTitre}>{[f.date ? formatDate(f.date) : null, f.detail].filter(Boolean).join(' · ')}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={enCours}
                onPress={() => void agir(() => g.garder(f.id))}
                style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, backgroundColor: couleurs.primaire, opacity: enCours ? 0.5 : 1 }}
              >
                <Text style={{ color: '#fff', fontWeight: '600' }}>{t('Garder celle-ci')}</Text>
              </Pressable>
            </View>
          ))}
          <Pressable accessibilityRole="button" disabled={enCours} onPress={() => void agir(g.distinctes)} style={{ paddingTop: 6 }}>
            <Text style={{ color: couleurs.primaire, fontWeight: '600' }}>{t('Ce ne sont pas des doublons')}</Text>
          </Pressable>
        </Carte>
      ))}
    </>
  );
}
