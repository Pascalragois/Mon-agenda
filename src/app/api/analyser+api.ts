import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';

import { lireTexte } from '@/lib/lecteur';
import { ExtractionImpossible, extraire } from '@/server/extraction';

const MAX_BASE64 = 20 * 1024 * 1024; // ~15 Mo de fichier

const Corps = z.object({
  aujourdhui: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  espace: z.enum(['perso', 'pro']).default('perso'),
  categoriesPerso: z
    .array(z.object({ code: z.string().regex(/^[A-Z0-9]{2,8}-[A-Z0-9]{1,10}$/), libelle: z.string().max(60), domaine: z.string().max(60) }))
    .max(100)
    .default([]),
  source: z.discriminatedUnion('type', [
    z.object({
      type: z.literal('image'),
      mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
      base64: z.string().min(10).max(MAX_BASE64),
    }),
    z.object({ type: z.literal('pdf'), base64: z.string().min(10).max(MAX_BASE64) }),
    z.object({ type: z.literal('texte'), texte: z.string().min(5).max(100_000) }),
  ]),
});

export async function POST(request: Request) {
  const corps = Corps.safeParse(await request.json().catch(() => null));
  if (!corps.success) {
    return Response.json({ erreur: 'Requête invalide.' }, { status: 400 });
  }
  const { source, aujourdhui, espace } = corps.data;
  // Sans clé Claude, un texte est lu par les règles locales (fournisseurs connus, dates, préavis)
  if (!process.env.ANTHROPIC_API_KEY && source.type === 'texte') {
    return Response.json({ extraction: lireTexte(source.texte, aujourdhui, espace) });
  }
  try {
    const extraction = await extraire(corps.data.source, corps.data.aujourdhui, corps.data.categoriesPerso, corps.data.espace);
    return Response.json({ extraction });
  } catch (e) {
    if (e instanceof ExtractionImpossible) {
      return Response.json({ erreur: e.message }, { status: 422 });
    }
    if (e instanceof Anthropic.AuthenticationError || (e instanceof Error && /API key|apiKey|authentication/i.test(e.message))) {
      console.error('Clé ANTHROPIC_API_KEY absente ou invalide côté serveur');
      return Response.json({ erreur: "La lecture automatique n'est pas configurée sur le serveur." }, { status: 503 });
    }
    if (e instanceof Anthropic.RateLimitError) {
      return Response.json({ erreur: 'Service saturé, réessayez dans un instant.' }, { status: 429 });
    }
    if (e instanceof Anthropic.APIError) {
      console.error('Erreur API Claude', e.status, e.message);
      return Response.json({ erreur: "L'analyse a échoué. Réessayez." }, { status: 502 });
    }
    console.error(e);
    return Response.json({ erreur: 'Erreur interne.' }, { status: 500 });
  }
}
