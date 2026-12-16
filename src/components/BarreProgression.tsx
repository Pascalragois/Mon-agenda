import { View } from 'react-native';

import { couleurs } from '@/components/theme';

export function BarreProgression({ pourcentage }: { pourcentage: number }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: couleurs.bordure, overflow: 'hidden' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pourcentage }}>
      <View style={{ width: `${pourcentage}%`, height: 8, backgroundColor: pourcentage === 100 ? couleurs.succes : couleurs.primaire }} />
    </View>
  );
}
