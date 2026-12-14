import { offresDuDomaine, offresPour } from '@/server/offres';

export function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const domaine = q.get('domaine');
  if (domaine) return Response.json({ offres: offresDuDomaine(domaine.toUpperCase()) });
  return Response.json({ offres: offresPour(q.get('categorie') ?? '') });
}
