/**
 * Catalogue des offres partenaires affichées à l'utilisateur.
 * Données de DÉMONSTRATION : à remplacer par les offres réellement fournies par les partenaires
 * (base de données ou API partenaire), avec leur accord et des prix à jour.
 */
export type Offre = {
  id: string;
  categorie: string;
  partenaire: string;
  titre: string;
  prixMensuel: number | null;
  argument: string;
  lien: string | null;
  demo: boolean;
};

const OFFRES: Offre[] = [
  {
    id: 'demo-mob-1',
    categorie: 'TEL-MOB',
    partenaire: 'Partenaire Mobile (démo)',
    titre: 'Forfait 150 Go sans engagement',
    prixMensuel: 9.99,
    argument: 'Portabilité du numéro incluse, résiliation de l’ancien forfait prise en charge.',
    lien: null,
    demo: true,
  },
  {
    id: 'demo-box-1',
    categorie: 'TEL-BOX',
    partenaire: 'Partenaire Fibre (démo)',
    titre: 'Fibre 2 Gb/s + TV',
    prixMensuel: 24.99,
    argument: 'Frais de résiliation de votre box actuelle remboursés.',
    lien: null,
    demo: true,
  },
  {
    id: 'demo-auto-1',
    categorie: 'ASS-AUTO',
    partenaire: 'Partenaire Assurance (démo)',
    titre: 'Assurance auto tous risques',
    prixMensuel: null,
    argument: 'Devis personnalisé ; résiliation de l’ancien contrat gérée pour vous (loi Hamon).',
    lien: null,
    demo: true,
  },
  {
    id: 'demo-ele-1',
    categorie: 'ENE-ELE',
    partenaire: 'Partenaire Énergie (démo)',
    titre: 'Électricité prix fixe 2 ans',
    prixMensuel: null,
    argument: 'Changement de fournisseur sans coupure ni frais.',
    lien: null,
    demo: true,
  },
];

export function offresPour(categorie: string) {
  return OFFRES.filter((o) => o.categorie === categorie);
}
