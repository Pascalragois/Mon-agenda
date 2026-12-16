import type { ResolvedSharePayload } from 'expo-sharing';

import type { FichierRecu } from '@/components/ZoneCapture';
import { texteDuPartage } from './partage';

export type PartageRecu = { texte: string; fichier: FichierRecu | null; autresFichiers: number };

/** WhatsApp, Mail… : premier PDF ou photo à lire, textes et liens réunis. */
export function depuisPayloads(recus: ResolvedSharePayload[]): PartageRecu {
  const fichiers: FichierRecu[] = [];
  const textes: string[] = [];
  for (const p of recus) {
    if (p.contentUri && (p.contentType === 'image' || p.contentType === 'file')) {
      fichiers.push({ uri: p.contentUri, nom: p.originalName || p.contentUri.split('/').pop() || 'document', mimeType: p.contentMimeType ?? p.mimeType ?? null });
    } else if (p.value) {
      textes.push(p.value);
    }
  }
  // Les PDF passent avant les photos (un mail avec logo + contrat en PDF)
  fichiers.sort((a, b) => Number(b.mimeType === 'application/pdf') - Number(a.mimeType === 'application/pdf'));
  return { texte: texteDuPartage({ text: textes.join('\n') }), fichier: fichiers[0] ?? null, autresFichiers: Math.max(0, fichiers.length - 1) };
}

