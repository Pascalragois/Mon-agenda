import { tx } from '@/lib/i18n';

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
    partenaire: tx('Partenaire Mobile (démo)'),
    titre: tx('Forfait 150 Go sans engagement'),
    prixMensuel: 9.99,
    argument: tx('Portabilité du numéro incluse, résiliation de l’ancien forfait prise en charge.'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-box-1',
    categorie: 'TEL-BOX',
    partenaire: tx('Partenaire Fibre (démo)'),
    titre: tx('Fibre 2 Gb/s + TV'),
    prixMensuel: 24.99,
    argument: tx('Frais de résiliation de votre box actuelle remboursés.'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-auto-1',
    categorie: 'ASS-AUTO',
    partenaire: tx('Partenaire Assurance (démo)'),
    titre: tx('Assurance auto tous risques'),
    prixMensuel: null,
    argument: tx('Devis personnalisé ; résiliation de l’ancien contrat gérée pour vous (loi Hamon).'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-ele-1',
    categorie: 'ENE-ELE',
    partenaire: tx('Partenaire Énergie (démo)'),
    titre: tx('Électricité prix fixe 2 ans'),
    prixMensuel: null,
    argument: tx('Changement de fournisseur sans coupure ni frais.'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-hab-1',
    categorie: 'ASS-HAB',
    partenaire: tx('Partenaire Assurance (démo)'),
    titre: tx('Assurance habitation dès le 1er mois'),
    prixMensuel: 7.9,
    argument: tx('Changement en ligne, ancien contrat résilié pour vous (loi Hamon).'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-san-1',
    categorie: 'ASS-SAN',
    partenaire: tx('Partenaire Mutuelle (démo)'),
    titre: tx('Mutuelle santé sans questionnaire'),
    prixMensuel: null,
    argument: tx('Devis en 2 minutes ; résiliation de votre mutuelle actuelle prise en charge.'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-gaz-1',
    categorie: 'ENE-GAZ',
    partenaire: tx('Partenaire Énergie (démo)'),
    titre: tx('Gaz : prix indexé avec remise'),
    prixMensuel: null,
    argument: tx('Sans frais de changement ni intervention.'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-cpt-1',
    categorie: 'BAN-CPT',
    partenaire: tx('Partenaire Banque (démo)'),
    titre: tx('Compte et carte sans frais'),
    prixMensuel: 0,
    argument: tx('Mobilité bancaire : la nouvelle banque transfère vos prélèvements.'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-loc-1',
    categorie: 'FOU-LOC',
    partenaire: tx('Partenaire Bureautique (démo)'),
    titre: tx('Location copieur avec maintenance incluse'),
    prixMensuel: null,
    argument: tx('Étude gratuite de votre contrat actuel et rachat du solde possible.'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-mat-1',
    categorie: 'FOU-MAT',
    partenaire: tx('Partenaire Maintenance (démo)'),
    titre: tx('Contrat de maintenance multi-marques'),
    prixMensuel: null,
    argument: tx('Intervention sous 8 h, devis sur la base de votre contrat actuel.'),
    lien: null,
    demo: true,
  },
  // Contrôles obligatoires
  {
    id: 'demo-ctv-1',
    categorie: 'CTL-CTV',
    partenaire: tx('Partenaire Contrôle technique (démo)'),
    titre: tx('Contrôle technique voiture à prix réduit'),
    prixMensuel: null,
    argument: tx('Rendez-vous en ligne dans un centre proche ; contre-visite offerte.'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-ctp-1',
    categorie: 'CTL-CTP',
    partenaire: tx('Partenaire Poids lourds (démo)'),
    titre: tx('Contrôle technique poids lourds sur créneau réservé'),
    prixMensuel: null,
    argument: tx('Tarif flotte dès 3 véhicules, rappel des échéances de toute la flotte.'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-lev-1',
    categorie: 'CTL-LEV',
    partenaire: tx('Partenaire Organisme de contrôle (démo)'),
    titre: tx('VGP levage : devis sur site'),
    prixMensuel: null,
    argument: tx('Vérification de tout le parc (chariots, nacelles, palans) en une seule visite.'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-ext-1',
    categorie: 'CTL-EXT',
    partenaire: tx('Partenaire Sécurité incendie (démo)'),
    titre: tx('Vérification annuelle des extincteurs'),
    prixMensuel: null,
    argument: tx('Prix par extincteur, remplacement des appareils non conformes au même tarif.'),
    lien: null,
    demo: true,
  },
  {
    id: 'demo-ele-ctl-1',
    categorie: 'CTL-ELE',
    partenaire: tx('Partenaire Organisme de contrôle (démo)'),
    titre: tx('Vérification électrique annuelle'),
    prixMensuel: null,
    argument: tx('Rapport conforme à l’arrêté du 26 décembre 2011, remis sous 48 h.'),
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
