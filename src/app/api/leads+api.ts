import { z } from 'zod';

import { enregistrerLead, SchemaLead, supprimerLeads } from '@/server/leads';
import { tx } from '@/lib/i18n';

/** Création / mise à jour d'un lead, uniquement avec consentement explicite. */
export async function POST(request: Request) {
  const corps = SchemaLead.safeParse(await request.json().catch(() => null));
  if (!corps.success) {
    return Response.json({ erreur: tx('Données ou consentement invalides.'), details: z.treeifyError(corps.error) }, { status: 400 });
  }
  const lead = await enregistrerLead(corps.data);
  return Response.json({ ok: true, id: lead.id });
}

/** Retrait du consentement : ?appareilId=…[&contratId=…] */
export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const appareilId = url.searchParams.get('appareilId');
  const contratId = url.searchParams.get('contratId') ?? undefined;
  if (!appareilId) return Response.json({ erreur: tx('appareilId manquant') }, { status: 400 });
  const supprimes = await supprimerLeads(appareilId, contratId);
  return Response.json({ ok: true, supprimes });
}
