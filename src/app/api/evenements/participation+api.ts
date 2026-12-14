import { z } from 'zod';

import { participer } from '@/server/evenements';

const Corps = z.object({
  empreinte: z.string().regex(/^[a-f0-9]{64}$/),
  appareilId: z.string().min(8).max(64),
  pseudo: z.string().max(60),
  partager: z.boolean(),
});

export async function POST(request: Request) {
  const corps = Corps.safeParse(await request.json().catch(() => null));
  if (!corps.success) return Response.json({ erreur: 'Requête invalide.' }, { status: 400 });
  if (corps.data.partager && !corps.data.pseudo.trim()) {
    return Response.json({ erreur: 'Choisissez un pseudo dans votre profil.' }, { status: 400 });
  }
  const autres = await participer(corps.data);
  return Response.json({ autres });
}
