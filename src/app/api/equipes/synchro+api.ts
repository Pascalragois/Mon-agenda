import { z } from 'zod';

import { synchroniser } from '@/server/equipes';
import { tx } from '@/lib/i18n';

const Corps = z.object({
  depuis: z.string().max(40).nullable(),
  elements: z
    .array(
      z.object({
        type: z.enum(['rdv', 'alerte', 'contrat']),
        id: z.string().min(1).max(64),
        donnees: z.record(z.string(), z.unknown()).nullable(),
        majLe: z.string().max(40),
        supprime: z.boolean(),
      }),
    )
    .max(500),
});

/** Envoie les fiches Pro partagées modifiées et reçoit celles des collègues (Authorization: Bearer <jeton>). */
export async function POST(request: Request) {
  const jeton = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!jeton) return Response.json({ erreur: tx('Non autorisé.') }, { status: 401 });
  const brut = await request.text();
  if (brut.length > 2_000_000) return Response.json({ erreur: tx('Envoi trop volumineux.') }, { status: 413 });
  let json: unknown = null;
  try {
    json = JSON.parse(brut);
  } catch {
    // corps invalide
  }
  const corps = Corps.safeParse(json);
  if (!corps.success) return Response.json({ erreur: tx('Requête invalide.') }, { status: 400 });
  const r = await synchroniser(jeton, corps.data.depuis, corps.data.elements);
  if (!r) return Response.json({ erreur: tx('Non autorisé.') }, { status: 401 });
  return Response.json(r);
}
