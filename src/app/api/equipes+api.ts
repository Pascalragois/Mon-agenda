import { z } from 'zod';

import { creerEquipe, quitterEquipe, rejoindreEquipe } from '@/server/equipes';
import { tx } from '@/lib/i18n';

const Corps = z.discriminatedUnion('action', [
  z.object({ action: z.literal('creer'), nom: z.string().trim().min(2).max(60), pseudo: z.string().trim().min(1).max(40) }),
  z.object({ action: z.literal('rejoindre'), code: z.string().trim().min(6).max(12), pseudo: z.string().trim().min(1).max(40) }),
]);

/** Créer une équipe Pro ou la rejoindre avec un code d'invitation. */
export async function POST(request: Request) {
  const corps = Corps.safeParse(await request.json().catch(() => null));
  if (!corps.success) return Response.json({ erreur: tx('Requête invalide.') }, { status: 400 });
  const d = corps.data;
  const r = d.action === 'creer' ? await creerEquipe(d.nom, d.pseudo) : await rejoindreEquipe(d.code, d.pseudo);
  if (!r) return Response.json({ erreur: tx("Code d'invitation inconnu.") }, { status: 404 });
  return Response.json(r);
}

/** Quitter l'équipe (en-tête Authorization: Bearer <jeton>). */
export async function DELETE(request: Request) {
  const jeton = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!jeton) return Response.json({ erreur: tx('Non autorisé.') }, { status: 401 });
  const ok = await quitterEquipe(jeton);
  return ok ? Response.json({ ok: true }) : Response.json({ erreur: tx('Non autorisé.') }, { status: 401 });
}
