import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { LogoSociete } from '@/components/LogoSociete';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Choix, styles } from '@/components/ui';
import {
  feuillesExport,
  nombreFiches,
  nomFichierExport,
  pageExport,
  perimetre,
  selectionner,
  type ChoixExport,
  type TypeExport,
} from '@/lib/exportFiches';
import { partagerFichierOctets } from '@/lib/fichier';
import { t } from '@/lib/i18n';
import { partagerPdf } from '@/lib/impression';
import { logosDataUri } from '@/lib/logo';
import type { Espace } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';
import { classeurXlsx, MIME_XLSX } from '@/lib/xlsx';

const TYPES: { valeur: TypeExport; libelle: () => string; icone: keyof typeof Ionicons.glyphMap }[] = [
  { valeur: 'alertes', libelle: () => t('Alertes'), icone: 'notifications-outline' },
  { valeur: 'rendezVous', libelle: () => t('Rendez-vous'), icone: 'calendar-outline' },
  { valeur: 'contrats', libelle: () => t('Contrats'), icone: 'document-text-outline' },
];

/** Exporter à tout moment ses alertes, rendez-vous et contrats en Excel ou en PDF. */
export default function Exporter() {
  const { types: depart } = useLocalSearchParams<{ types?: string }>();
  const { tout, espaces, espaceActif, societe, societes } = useStore();
  const [types, setTypes] = useState<TypeExport[]>(() => {
    const l = (depart ?? '').split(',').filter((x): x is TypeExport => TYPES.some((y) => y.valeur === x));
    return l.length ? l : ['alertes'];
  });
  const [inclure, setInclure] = useState<ChoixExport['inclure']>('en_cours');
  const [ouEspace, setOuEspace] = useState<Espace | 'les_deux'>(espaceActif);
  const [occupe, setOccupe] = useState<'xlsx' | 'pdf' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const choix: ChoixExport = { types, inclure, espaces: ouEspace === 'les_deux' ? ['perso', 'pro'] : [ouEspace] };
  const ctx = { societes, societe };
  const selection = selectionner(tout, choix, ctx);
  const n = nombreFiches(selection);
  const basculer = (v: TypeExport) => setTypes((l) => (l.includes(v) ? l.filter((x) => x !== v) : TYPES.map((x) => x.valeur).filter((x) => x === v || l.includes(x))));
  const titre = t('Mes fiches — {perimetre}', { perimetre: perimetre(choix, ctx) });

  const excel = async () => {
    setOccupe('xlsx');
    setMessage(null);
    try {
      const octets = classeurXlsx(feuillesExport(selection, choix, ctx), { titre });
      await partagerFichierOctets(octets, nomFichierExport(choix, 'xlsx'), { mime: MIME_XLSX, uti: 'org.openxmlformats.spreadsheetml.sheet', titre });
      setMessage(t('Fichier Excel prêt : {nom}', { nom: nomFichierExport(choix, 'xlsx') }));
    } catch {
      setMessage(t('L’export n’a pas pu être fait. Réessayez.'));
    } finally {
      setOccupe(null);
    }
  };
  const pdf = async () => {
    setOccupe('pdf');
    setMessage(null);
    try {
      const pro = choix.espaces.includes('pro');
      const logos = pro ? await logosDataUri(societe ? [societe] : societes) : [];
      await partagerPdf(pageExport(selection, choix, { ...ctx, logos }), titre);
    } catch {
      setMessage(t('L’export n’a pas pu être fait. Réessayez.'));
    } finally {
      setOccupe(null);
    }
  };

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={styles.liste}>
      <Text style={styles.carteSousTitre}>{t('Éditez à tout moment la liste de vos fiches : un tableau Excel à trier et filtrer, ou un PDF à imprimer ou envoyer.')}</Text>

      <View style={styles.champ}>
        <Text style={styles.label}>{t('Que voulez-vous exporter ?')}</Text>
        <View style={styles.choix}>
          {TYPES.map((x) => {
            const actif = types.includes(x.valeur);
            return (
              <Pressable
                key={x.valeur}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: actif }}
                aria-checked={actif}
                accessibilityLabel={x.libelle()}
                onPress={() => basculer(x.valeur)}
                style={[styles.pastille, styles.ligne, { gap: 6 }, actif && styles.pastilleActive]}
              >
                <Ionicons name={actif ? 'checkmark-circle' : x.icone} size={16} color={actif ? '#fff' : couleurs.texte} />
                <Text style={[styles.pastilleTexte, actif && { color: '#fff' }]}>{x.libelle()}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {espaces.length > 1 && (
        <Choix<Espace | 'les_deux'>
          label={t('Espace')}
          valeur={ouEspace}
          onChange={setOuEspace}
          options={[
            { valeur: 'perso', libelle: t('Perso') },
            { valeur: 'pro', libelle: t('Pro') },
            { valeur: 'les_deux', libelle: t('Les deux') },
          ]}
        />
      )}
      {choix.espaces.includes('pro') && (
        <View style={[styles.ligne, { gap: 8 }]}>
          <LogoSociete societe={societe} taille={28} />
          <Text style={[styles.carteSousTitre, { flex: 1 }]}>
            {societe ? t('Société : {nom} (changez de société depuis l’accueil)', { nom: societe.nom }) : t('Toutes les sociétés du groupe')}
          </Text>
        </View>
      )}

      <Choix<ChoixExport['inclure']>
        label={t('Fiches')}
        valeur={inclure}
        onChange={setInclure}
        options={[
          { valeur: 'en_cours', libelle: t('En cours seulement') },
          { valeur: 'tout', libelle: t('Tout, historique compris') },
        ]}
      />

      <Carte accent={couleurs.primaire}>
        <Text style={styles.carteTitre}>{t('{n} fiche(s) à exporter', { n })}</Text>
        <Text style={styles.carteSousTitre}>
          {[
            types.includes('alertes') ? t('{n} alerte(s)', { n: selection.alertes.length }) : '',
            types.includes('rendezVous') ? t('{n} rendez-vous', { n: selection.rendezVous.length }) : '',
            types.includes('contrats') ? t('{n} contrat(s)', { n: selection.contrats.length }) : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </Carte>

      <Bouton label={occupe === 'xlsx' ? t('Préparation…') : t('Exporter en Excel')} onPress={() => void excel()} desactive={!types.length || !!occupe} />
      <Bouton label={occupe === 'pdf' ? t('Préparation…') : t('Exporter en PDF')} variante="secondaire" onPress={() => void pdf()} desactive={!types.length || !!occupe} />
      {message && (
        <Text accessibilityLiveRegion="polite" style={styles.carteSousTitre}>
          {message}
        </Text>
      )}
      <Text style={styles.carteSousTitre}>
        {t('Le fichier est créé sur ce téléphone : rien n’est envoyé à un serveur. Vous choisissez ensuite où l’enregistrer ou à qui l’envoyer.')}
      </Text>
    </ScrollView>
  );
}
