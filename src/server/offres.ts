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
  {
    id: 'demo-hab-1',
    categorie: 'ASS-HAB',
    partenaire: 'Partenaire Assurance (démo)',
    titre: 'Assurance habitation dès le 1er mois',
    prixMensuel: 7.9,
    argument: 'Changement en ligne, ancien contrat résilié pour vous (loi Hamon).',
    lien: null,
    demo: true,
  },
  {
    id: 'demo-san-1',
    categorie: 'ASS-SAN',
    partenaire: 'Partenaire Mutuelle (démo)',
    titre: 'Mutuelle santé sans questionnaire',
    prixMensuel: null,
    argument: 'Devis en 2 minutes ; résiliation de votre mutuelle actuelle prise en charge.',
    lien: null,
    demo: true,
  },
  {
    id: 'demo-gaz-1',
    categorie: 'ENE-GAZ',
    partenaire: 'Partenaire Énergie (démo)',
    titre: 'Gaz : prix indexé avec remise',
    prixMensuel: null,
    argument: 'Sans frais de changement ni intervention.',
    lien: null,
    demo: true,
  },
  {
    id: 'demo-cpt-1',
    categorie: 'BAN-CPT',
    partenaire: 'Partenaire Banque (démo)',
    titre: 'Compte et carte sans frais',
    prixMensuel: 0,
    argument: 'Mobilité bancaire : la nouvelle banque transfère vos prélèvements.',
    lien: null,
    demo: true,
  },
  {
    id: 'demo-loc-1',
    categorie: 'FOU-LOC',
    partenaire: 'Partenaire Bureautique (démo)',
    titre: 'Location copieur avec maintenance incluse',
    prixMensuel: null,
    argument: 'Étude gratuite de votre contrat actuel et rachat du solde possible.',
    lien: null,
    demo: true,
  },
  {
    id: 'demo-mat-1',
    categorie: 'FOU-MAT',
    partenaire: 'Partenaire Maintenance (démo)',
    titre: 'Contrat de maintenance multi-marques',
    prixMensuel: null,
    argument: 'Intervention sous 8 h, devis sur la base de votre contrat actuel.',
    lien: null,
    demo: true,
  },
];

export function offresPour(categorie: string) {
  return OFFRES.filter((o) => o.categorie === categorie);
}

/** Offres d'un domaine de la nomenclature (ASS, TEL…). */
export function offresDuDomaine(domaine: string) {
  return OFFRES.filter((o) => o.categorie.split('-')[0] === domaine);
}
