import { timingSafeEqual } from 'node:crypto';

import { categorie } from '@/lib/nomenclature';
import { categorieLead, dateLead, listerLeads } from '@/server/leads';
import { tx } from '@/lib/i18n';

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
 * GET /api/admin/leads?espace=pro&categorie=TEL-MOB&type=controle&avant=2027-07-01&format=csv
 * `avant` : date limite de résiliation (contrat) ou date du prochain contrôle (contrôle).
 * En-tête : Authorization: Bearer <ADMIN_TOKEN>
 */
export async function GET(request: Request) {
  if (!autorise(request)) return Response.json({ erreur: tx('Non autorisé') }, { status: 401 });
  const url = new URL(request.url);
  const filtreCategorie = url.searchParams.get('categorie');
  const avant = url.searchParams.get('avant');
  const espace = url.searchParams.get('espace');
  const type = url.searchParams.get('type');

  const leads = (await listerLeads()).filter(
    (l) =>
      (!espace || (l.espace ?? 'perso') === espace) &&
      (!type || (l.type ?? 'contrat') === type) &&
      (!filtreCategorie || categorieLead(l).startsWith(filtreCategorie)) &&
      (!avant || (dateLead(l) ?? '9') <= avant),
  );

  if (url.searchParams.get('format') !== 'csv') return Response.json({ total: leads.length, leads });

  const entetes = ['type', 'espace', 'entreprise', 'categorie', 'libelle', 'operateur_actuel', 'montant', 'periodicite', 'date_fin', 'date_limite_resiliation',
    'equipement', 'date_prochain_controle', 'periodicite_controle_mois',
    'prenom', 'nom', 'email', 'telephone', 'code_postal', 'consentement_version', 'consentement_date'];
  const lignes = leads.map((l) =>
    [l.type ?? 'contrat', l.espace ?? 'perso', l.contact.entreprise ?? '', categorieLead(l), categorie(categorieLead(l)).libelle,
      l.controle?.organisme ?? l.contrat?.partenaire, l.contrat?.montant, l.contrat?.periodicite,
      l.contrat?.dateFin, l.contrat?.dateLimiteResiliation, l.controle?.equipement, l.controle?.prochaineDate, l.controle?.periodiciteMois,
      l.contact.prenom, l.contact.nom, l.contact.email, l.contact.telephone,
      l.contact.codePostal, l.consentement.version, l.consentement.date].map(csv).join(';'),
  );
  return new Response([entetes.join(';'), ...lignes].join('\n'), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="leads.csv"' },
  });
}
