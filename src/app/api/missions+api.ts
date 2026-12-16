import { z } from 'zod';

import { tx } from '@/lib/i18n';
import { agirMission, creerMission, joindrePv, lireMission, lirePv, retirerMission, TAILLE_MAX_PV } from '@/server/missions';

const Texte = (max: number) => z.string().trim().max(max);
const DateIso = z.string().datetime({ offset: true });

const Requete = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('creer'),
    titre: Texte(120).min(1),
    details: Texte(2000),
    lieu: Texte(200).optional(),
    organisme: Texte(120).optional(),
    equipement: Texte(120).optional(),
    dateLimite: DateIso,
    pour: Texte(60).min(1),
    de: Texte(80).min(1),
    societe: Texte(80).optional(),
    etapes: z.array(Texte(200).min(1)).min(1).max(15),
  }),
  z.object({ action: z.literal('lire') }),
  z.object({ action: z.literal('etape'), etapeId: z.string().uuid(), faite: z.boolean() }),
  z.object({ action: z.literal('commentaire'), texte: Texte(1000).min(1) }),
  z.object({ action: z.literal('date'), date: DateIso }),
  z.object({ action: z.literal('terminer') }),
  z.object({ action: z.literal('reouvrir') }),
  z.object({ action: z.literal('relance') }),
  z.object({
    action: z.literal('pv'),
    nom: Texte(120).min(1),
    type: z.enum(['image', 'pdf']),
    base64: z.string().min(1).max(TAILLE_MAX_PV).regex(/^[A-Za-z0-9+/=]+$/),
  }),
  z.object({ action: z.literal('lirePv') }),
  z.object({ action: z.literal('retirer'), effacer: z.boolean().optional() }),
]);

const ERREURS = {
  inconnue: { statut: 404, texte: tx('Ce lien n’est pas valide ou a expiré.') },
  retiree: { statut: 410, texte: tx('Cette demande a été retirée par la personne qui vous l’avait confiée.') },
  interdit: { statut: 403, texte: tx('Non autorisé.') },
  invalide: { statut: 409, texte: tx('Action impossible : la demande est déjà terminée.') },
} as const;

/**
 * Actions confiées à un tiers. Tout passe par POST, le jeton dans l'en-tête Authorization :
 * il n'apparaît ainsi jamais dans une adresse ni dans les journaux du serveur.
 */
export async function POST(request: Request) {
  const corps = Requete.safeParse(await request.json().catch(() => null));
  if (!corps.success) return Response.json({ erreur: tx('Requête invalide.') }, { status: 400 });
  const r = corps.data;

  if (r.action === 'creer') {
    const { action, ...n } = r;
    void action;
    return Response.json(await creerMission(n));
  }

  const jeton = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(jeton)) return Response.json({ erreur: ERREURS.inconnue.texte }, { status: 404 });

  if (r.action === 'lire') {
    const m = await lireMission(jeton);
    return m ? Response.json({ mission: m }) : Response.json({ erreur: ERREURS.inconnue.texte }, { status: 404 });
  }
  if (r.action === 'lirePv') {
    const pv = await lirePv(jeton);
    return pv ? Response.json(pv) : Response.json({ erreur: tx('Aucun PV joint.') }, { status: 404 });
  }
  if (r.action === 'retirer') {
    const ok = await retirerMission(jeton, r.effacer ?? false);
    return ok ? Response.json({ ok: true }) : Response.json({ erreur: ERREURS.interdit.texte }, { status: 403 });
  }

  const resultat = r.action === 'pv' ? await joindrePv(jeton, { nom: r.nom, type: r.type, base64: r.base64 }) : await agirMission(jeton, r);
  if (!resultat.ok) {
    const e = ERREURS[resultat.code];
    return Response.json({ erreur: e.texte, code: resultat.code }, { status: e.statut });
  }
  return Response.json({ mission: resultat.mission });
}
