import { z } from 'zod';

import { tx } from '@/lib/i18n';
import {
  adresseDe,
  corpsDuFormulaire,
  courrielActif,
  domaineAffiche,
  creerAdresse,
  deposerCourriel,
  domaineCourriel,
  FORMAT_JETON,
  jetonDesDestinataires,
  normaliserCourriel,
  releverCourriels,
  secretValide,
} from '@/server/courriels';

/**
 * Transfert d'e-mails.
 * - GET : { actif, domaine } ;
 * - POST { action: 'creer' } : nouvelle adresse ({ jeton, domaine, adresse }) ; { action: 'relever', jeton } : e-mails reçus (rendus une fois) ;
 * - POST avec le secret (en-tête x-reminder-secret ou ?secret=) : appel du service de réception,
 *   en JSON (Postmark, Cloudflare Email Worker, générique) ou en formulaire (Mailgun, SendGrid).
 */
export function GET() {
  return Response.json({ actif: courrielActif(), domaine: courrielActif() ? domaineAffiche() : null });
}

const Requete = z.discriminatedUnion('action', [
  z.object({ action: z.literal('creer') }),
  z.object({ action: z.literal('relever'), jeton: z.string().regex(FORMAT_JETON) }),
]);

export async function POST(request: Request) {
  if (!courrielActif()) return Response.json({ erreur: tx('Le transfert d’e-mails n’est pas activé.') }, { status: 404 });
  const url = new URL(request.url);
  const secret = request.headers.get('x-reminder-secret') ?? url.searchParams.get('secret');
  const type = request.headers.get('content-type') ?? '';
  const formulaire = type.includes('multipart/form-data') || type.includes('application/x-www-form-urlencoded');
  const corps = formulaire
    ? await request.formData().then(corpsDuFormulaire, () => null)
    : ((await request.json().catch(() => null)) as Record<string, unknown> | null);
  if (!corps) return Response.json({ erreur: tx('Requête invalide.') }, { status: 400 });

  if (secret !== null) {
    // Service de réception
    if (!secretValide(secret)) return Response.json({ erreur: 'secret' }, { status: 401 });
    const { destinataires, sousAdresse, courriel } = normaliserCourriel(corps);
    const jeton = jetonDesDestinataires(destinataires, domaineCourriel(), sousAdresse);
    // Adresse inconnue : accepté sans rien garder (le service ne doit pas réessayer)
    if (jeton) await deposerCourriel(jeton, courriel);
    return Response.json({ ok: true });
  }

  const r = Requete.safeParse(corps);
  if (!r.success) return Response.json({ erreur: tx('Requête invalide.') }, { status: 400 });
  if (r.data.action === 'creer') {
    const jeton = await creerAdresse();
    return Response.json({ jeton, domaine: domaineAffiche(), adresse: adresseDe(jeton) });
  }
  return Response.json({ courriels: await releverCourriels(r.data.jeton) });
}
