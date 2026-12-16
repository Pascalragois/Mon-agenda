import { z } from 'zod';

import { modifierServices } from '@/server/equipes';
import { tx } from '@/lib/i18n';

const Service = z.string().trim().min(1).max(40);
const Corps = z
  .object({ services: z.array(Service).min(1).max(40).optional(), mesServices: z.array(Service).max(40).optional() })
  .refine((c) => c.services || c.mesServices, 'Rien à modifier');

/** Services de l'entreprise et services suivis par le membre (Authorization: Bearer <jeton>). */
export async function POST(request: Request) {
  const jeton = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!jeton) return Response.json({ erreur: tx('Non autorisé.') }, { status: 401 });
  const corps = Corps.safeParse(await request.json().catch(() => null));
  if (!corps.success) return Response.json({ erreur: tx('Requête invalide.') }, { status: 400 });
  const equipe = await modifierServices(jeton, corps.data);
  if (!equipe) return Response.json({ erreur: tx('Non autorisé.') }, { status: 401 });
  return Response.json({ equipe });
}
