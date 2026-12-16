import { z } from 'zod';

import { participer, supprimerParticipations } from '@/server/evenements';
import { tx } from '@/lib/i18n';

const Corps = z.object({
  empreinte: z.string().regex(/^[a-f0-9]{64}$/),
  appareilId: z.string().min(8).max(64),
  pseudo: z.string().max(60),
  partager: z.boolean(),
});

export async function POST(request: Request) {
  const corps = Corps.safeParse(await request.json().catch(() => null));
  if (!corps.success) return Response.json({ erreur: tx('Requête invalide.') }, { status: 400 });
  if (corps.data.partager && !corps.data.pseudo.trim()) {
    return Response.json({ erreur: tx('Choisissez un pseudo dans votre profil.') }, { status: 400 });
  }
  const autres = await participer(corps.data);
  return Response.json({ autres });
}

/** « Tout effacer » : retire toutes les participations de cet appareil. */
export async function DELETE(request: Request) {
  const appareilId = new URL(request.url).searchParams.get('appareilId');
  if (!appareilId || appareilId.length < 8 || appareilId.length > 64) return Response.json({ erreur: tx('appareilId manquant') }, { status: 400 });
  const supprimees = await supprimerParticipations(appareilId);
  return Response.json({ ok: true, supprimees });
}
