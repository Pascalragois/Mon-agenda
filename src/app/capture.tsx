import { Text } from 'react-native';

import { BandeauEspace } from '@/components/SelecteurEspace';
import { ZoneCapture } from '@/components/ZoneCapture';
import { Formulaire, styles } from '@/components/ui';
import { useStore } from '@/lib/store';

export default function Capture() {
  const { espaceActif, espaces } = useStore();
  return (
    <Formulaire>
      {espaces.length > 1 && <BandeauEspace espace={espaceActif} />}
      <Text style={[styles.carteSousTitre, { marginBottom: 8 }]}>
        Invitation, contrat, facture, consigne… L&apos;app lit le document, trouve les dates et prépare l&apos;alerte.
      </Text>
      <ZoneCapture remplacer />
    </Formulaire>
  );
}
