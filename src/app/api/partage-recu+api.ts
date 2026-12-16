import { z } from 'zod';

import { tx } from '@/lib/i18n';
import { deposer, reprendre, TAILLE_MAX } from '@/server/partagesRecus';

type FichierWeb = { name: string; type: string; size: number; arrayBuffer(): Promise<ArrayBuffer> };
type FormulaireWeb = { get(cle: string): unknown; getAll(cle: string): unknown[] };

// Tout fichier est accepté (lu s'il est PDF, image, texte ou bureautique, sinon joint à une alerte), sauf les exécutables
const REFUSES = /\.(exe|bat|cmd|msi|sh|js|apk|app|dmg|scr)$/i;

/**
 * Cible de partage de l'application web installée (share_target du manifeste, Android).
 * - multipart/form-data : envoi du système (titre, texte, lien, fichiers) → redirection vers /partage ;
 * - JSON { id } : la page reprend le fichier déposé (une seule fois).
 */
export async function POST(request: Request) {
  const type = request.headers.get('content-type') ?? '';
  if (type.includes('application/json')) {
    const corps = z.object({ id: z.string().regex(/^[a-f0-9]{64}$/) }).safeParse(await request.json().catch(() => null));
    if (!corps.success) return Response.json({ erreur: tx('Requête invalide.') }, { status: 400 });
    const r = await reprendre(corps.data.id);
    return r ? Response.json(r) : Response.json({ erreur: tx('Le fichier partagé a expiré : partagez-le à nouveau.') }, { status: 404 });
  }

  // Types du serveur (Web standard), pas ceux de React Native
  const form = (await request.formData().catch(() => null)) as unknown as FormulaireWeb | null;
  if (!form) return Response.json({ erreur: tx('Requête invalide.') }, { status: 400 });
  const params = new URLSearchParams();
  for (const cle of ['title', 'text', 'url']) {
    const v = form.get(cle);
    if (typeof v === 'string' && v.trim()) params.set(cle, v.slice(0, 20_000));
  }
  let ancre = '';
  const fichier = form.getAll('fichiers').find((f): f is FichierWeb => typeof f === 'object' && f !== null && 'arrayBuffer' in f);
  if (fichier) {
    if (fichier.size > TAILLE_MAX) params.set('erreur', 'trop-lourd');
    else if (REFUSES.test(fichier.name)) params.set('erreur', 'type');
    else ancre = '#f=' + (await deposer(fichier.name || 'document', fichier.type, await fichier.arrayBuffer()));
  }
  const q = params.toString();
  // 303 : le navigateur ouvre /partage en GET ; l'identifiant du fichier reste après « # »
  return new Response(null, { status: 303, headers: { location: `/partage${q ? '?' + q : ''}${ancre}` } });
}
