import { z } from 'zod';

import { ecrireSauvegarde, effacerSauvegarde, lireSauvegarde, TAILLE_MAX } from '@/server/sauvegardes';
import { stockageDurable } from '@/server/stockage';
import { tx } from '@/lib/i18n';

/** Identifiant dérivé de la clé de l'utilisateur (64 caractères hexadécimaux). */
const Id = z.string().regex(/^[a-f0-9]{64}$/);

const Requete = z.discriminatedUnion('action', [
  z.object({ action: z.literal('lire'), id: Id }),
  z.object({
    action: z.literal('ecrire'),
    id: Id,
    contenu: z.string().min(1).max(TAILLE_MAX).regex(/^[A-Za-z0-9+/=]+$/),
    versionAttendue: z.number().int().nonnegative().nullable(),
    forcer: z.boolean().optional(),
  }),
  z.object({ action: z.literal('effacer'), id: Id }),
]);

/**
 * Sauvegarde chiffrée : tout passe par POST pour que l'identifiant n'apparaisse jamais dans une adresse
 * (et donc pas dans les journaux du serveur).
 */
export async function POST(request: Request) {
  const corps = Requete.safeParse(await request.json().catch(() => null));
  if (!corps.success) return Response.json({ erreur: tx('Requête de sauvegarde invalide.') }, { status: 400 });
  const r = corps.data;

  if (r.action === 'lire') {
    const s = await lireSauvegarde(r.id);
    if (!s) return Response.json({ erreur: tx('Aucune sauvegarde ne correspond à cette clé.'), code: 'introuvable' }, { status: 404 });
    return Response.json({ contenu: s.contenu, version: s.version, majLe: s.majLe, durable: stockageDurable() });
  }

  if (r.action === 'effacer') {
    await effacerSauvegarde(r.id);
    return Response.json({ ok: true });
  }

  const resultat = await ecrireSauvegarde(r.id, r.contenu, r.versionAttendue, r.forcer ?? false);
  if (!resultat.ok) {
    return Response.json(
      { erreur: tx('Une sauvegarde plus récente a été faite depuis un autre appareil.'), code: 'conflit', ...resultat.conflit },
      { status: 409 },
    );
  }
  return Response.json(resultat);
}
