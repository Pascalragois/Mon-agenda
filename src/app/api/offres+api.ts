import { offresPour } from '@/server/offres';

export function GET(request: Request) {
  const categorie = new URL(request.url).searchParams.get('categorie') ?? '';
  return Response.json({ offres: offresPour(categorie) });
}
