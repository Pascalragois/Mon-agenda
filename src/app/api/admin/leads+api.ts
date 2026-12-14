import { timingSafeEqual } from 'node:crypto';

import { categorie } from '@/lib/nomenclature';
import { listerLeads } from '@/server/leads';

function autorise(request: Request) {
  const attendu = process.env.ADMIN_TOKEN;
  const recu = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  if (!attendu || attendu.length < 16) return false;
  const a = Buffer.from(attendu);
  const b = Buffer.from(recu);
  return a.length === b.length && timingSafeEqual(a, b);
}

const csv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

/**
 * Export des leads pour le propriétaire de l'application.
 * GET /api/admin/leads?espace=pro&categorie=TEL-MOB&avant=2027-07-01&format=csv
 * En-tête : Authorization: Bearer <ADMIN_TOKEN>
 */
export async function GET(request: Request) {
  if (!autorise(request)) return Response.json({ erreur: 'Non autorisé' }, { status: 401 });
  const url = new URL(request.url);
  const filtreCategorie = url.searchParams.get('categorie');
  const avant = url.searchParams.get('avant');
  const espace = url.searchParams.get('espace');

  const leads = (await listerLeads()).filter(
    (l) =>
      (!espace || (l.espace ?? 'perso') === espace) &&
      (!filtreCategorie || l.contrat.categorie.startsWith(filtreCategorie)) &&
      (!avant || (l.contrat.dateLimiteResiliation ?? l.contrat.dateFin ?? '9') <= avant),
  );

  if (url.searchParams.get('format') !== 'csv') return Response.json({ total: leads.length, leads });

  const entetes = ['espace', 'entreprise', 'categorie', 'libelle', 'operateur_actuel', 'montant', 'periodicite', 'date_fin', 'date_limite_resiliation',
    'prenom', 'nom', 'email', 'telephone', 'code_postal', 'consentement_version', 'consentement_date'];
  const lignes = leads.map((l) =>
    [l.espace ?? 'perso', l.contact.entreprise ?? '', l.contrat.categorie, categorie(l.contrat.categorie).libelle, l.contrat.partenaire, l.contrat.montant, l.contrat.periodicite,
      l.contrat.dateFin, l.contrat.dateLimiteResiliation, l.contact.prenom, l.contact.nom, l.contact.email, l.contact.telephone,
      l.contact.codePostal, l.consentement.version, l.consentement.date].map(csv).join(';'),
  );
  return new Response([entetes.join(';'), ...lignes].join('\n'), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="leads.csv"' },
  });
}
