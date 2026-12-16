import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, Text, View } from 'react-native';

import { ouvrirDocument, useAdresseDocument } from '@/lib/documents';
import { t } from '@/lib/i18n';
import type { DocumentJoint } from '@/lib/types';
import { couleurs } from './theme';
import { styles } from './ui';

export function Documents({
  documents,
  onRetirer,
}: {
  documents: DocumentJoint[];
  onRetirer?: (doc: DocumentJoint) => void;
}) {
  if (documents.length === 0) return null;
  return (
    <View style={styles.champ}>
      <Text style={styles.label}>{t('Documents ({n})', { n: documents.length })}</Text>
      <View style={{ gap: 10 }}>
        {documents.map((doc) => (
          <LigneDocument key={doc.id} doc={doc} onRetirer={onRetirer} />
        ))}
      </View>
    </View>
  );
}

function LigneDocument({ doc, onRetirer }: { doc: DocumentJoint; onRetirer?: (doc: DocumentJoint) => void }) {
  const { adresse, perdu } = useAdresseDocument(doc.type === 'texte' ? undefined : doc.uri);
  return (
    <View style={[styles.ligne, { alignItems: 'flex-start' }]}>
      <Pressable onPress={() => ouvrirDocument(doc)} style={[styles.ligne, { flex: 1, alignItems: 'flex-start' }]}>
        {doc.type === 'image' && adresse ? (
          <Image source={{ uri: adresse }} style={{ width: 56, height: 56, borderRadius: 6, backgroundColor: couleurs.fond }} />
        ) : (
          <View style={{ width: 56, height: 56, borderRadius: 6, backgroundColor: couleurs.fond, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons
              name={perdu ? 'alert-circle-outline' : doc.type === 'pdf' ? 'document-attach-outline' : doc.type === 'image' ? 'image-outline' : doc.type === 'fichier' ? 'document-outline' : 'reader-outline'}
              size={26}
              color={perdu ? couleurs.danger : couleurs.texteDoux}
            />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.carteTitre} numberOfLines={1}>
            {doc.nom}
          </Text>
          {doc.type === 'texte' ? (
            <Text style={styles.carteSousTitre} numberOfLines={3}>
              {doc.texte}
            </Text>
          ) : perdu ? (
            <Text style={[styles.carteSousTitre, { color: couleurs.danger }]}>{t('Fichier perdu par le navigateur : retirez-le puis ajoutez-le de nouveau.')}</Text>
          ) : (
            <Text style={styles.carteSousTitre}>{t('Appuyer pour ouvrir')}</Text>
          )}
        </View>
      </Pressable>
      {onRetirer && (
        <Pressable hitSlop={10} onPress={() => onRetirer(doc)} accessibilityLabel={t('Retirer le document')}>
          <Ionicons name="close-circle-outline" size={22} color={couleurs.texteDoux} />
        </Pressable>
      )}
    </View>
  );
}
