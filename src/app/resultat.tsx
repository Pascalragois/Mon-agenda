import { reglePapier } from '@/lib/papiers';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { AvertissementDoublons } from '@/components/Doublons';
import { PastilleCategorie } from '@/components/ChoixCategorie';
import { ChoixRappel, PRESETS_ALERTE, PRESETS_CONTRAT, PRESETS_CONTROLE, rappelContratParDefaut } from '@/components/ChoixRappel';
import { BandeauEspace } from '@/components/SelecteurEspace';
import { couleurs } from '@/components/theme';
import { Badge, Bouton, Carte, styles } from '@/components/ui';
import { alerteDepuisBrouillon, contratDepuisBrouillon, rendezVousDepuisBrouillon } from '@/lib/brouillon';
import { estControle, libellePeriodicite } from '@/lib/controles';
import { offresAcceptees } from '@/lib/consentement';
import { dateLimiteResiliation, formatMontant } from '@/lib/contrats';
import { enjeuAlerte, enjeuContrat } from '@/lib/enjeu';
import { formatDate, formatDateHeure, libelleEcheance } from '@/lib/dates';
import { t, tx } from '@/lib/i18n';
import { categorie as infoCategorie, domaine } from '@/lib/nomenclature';
import { synchroniserLead, synchroniserLeadControle } from '@/lib/offres';
import { retour } from '@/lib/navigation';
import { alertesSemblables, contratsSemblables, documentsEcartes, fusionner, rendezVousSemblables } from '@/lib/doublons';
import { supprimerFichier } from '@/lib/documents';
import { useStore } from '@/lib/store';

type Icone = keyof typeof Ionicons.glyphMap;

function Ligne({ icone, texte, fort, couleur }: { icone: Icone; texte: string; fort?: boolean; couleur?: string }) {
  return (
    <View style={[styles.ligne, { alignItems: 'flex-start', paddingVertical: 4 }]}>
      <Ionicons name={icone} size={20} color={couleur ?? couleurs.texteDoux} style={{ marginTop: 1 }} />
      <Text style={{ flex: 1, fontSize: fort ? 17 : 15, fontWeight: fort ? '700' : '400', color: couleur ?? couleurs.texte }}>{texte}</Text>
    </View>
  );
}

const SUFFIXE = { mensuel: tx('{montant} / mois'), trimestriel: tx('{montant} / trimestre'), annuel: tx('{montant} / an'), unique: null } as const;

/** Ce que le lecteur a compris du document, et l'alerte qui sera créée : un geste pour enregistrer. */
/** « Expire le » pour un papier, « Fin de garantie le » pour un achat… */
function texteDate(categorie: string | undefined, nature: string | undefined, date: string) {
  const papier = reglePapier(categorie);
  if (papier?.categorie.startsWith('ADM')) return t('Expire le {date}', { date });
  if (papier?.categorie === 'ACH-GAR') return t('Garantie jusqu’au {date}', { date });
  if (papier?.categorie === 'ACH-RET') return t('Retour possible jusqu’au {date}', { date });
  return nature === 'rappel' ? t('À faire pour le {date}', { date }) : date;
}

export default function Resultat() {
  const { tout, brouillon, setBrouillon, setAnnonce, espaceActif, equipeDe, societeActive, societes, espaces, profil, enregistrerContrat, enregistrerAlerte, enregistrerRendezVous, supprimerAlerte, supprimerContrat, supprimerRendezVous, setNouveaute } = useStore();
  const versFormulaire = useRef(false);
  const [enCours, setEnCours] = useState(false);
  // Date du rappel choisie par l'utilisateur (null = proposée par l'app)
  const [rappel, setRappel] = useState<Date | null>(null);
  const [changerRappel, setChangerRappel] = useState(false);

  // Fermé sans « Modifier » : le brouillon ne doit pas pré-remplir une prochaine fiche
  useEffect(
    () => () => {
      if (!versFormulaire.current) setBrouillon(null);
    },
    [setBrouillon],
  );

  if (!brouillon) return <Redirect href="/" />;
  const e = brouillon.extraction;
  const nomDomaine = t(domaine(e.categorie).libelle);
  // Espace Pro avec une équipe : la fiche est partagée avec les collègues
  // Pro : la société nommée dans le document, sinon celle qui est affichée
  const societeFiche = espaceActif === 'pro' ? (brouillon.societeId ?? societeActive ?? societes[0]?.id) : undefined;
  const equipe = espaceActif === 'pro' ? equipeDe(societeFiche) : null;
  const partage = !!equipe;
  // Rattachée à mon premier service, suivie par moi (modifiable avec « Modifier »)
  const affectation: { partage: boolean; service?: string; responsable?: string; societeId?: string } = {
    partage,
    ...(partage ? { service: equipe!.mesServices[0], responsable: equipe!.pseudo } : {}),
    ...(societeFiche ? { societeId: societeFiche } : {}),
  };

  let lignes: { icone: Icone; texte: string; fort?: boolean; couleur?: string }[] = [];
  let choixRappel: { echeance: Date; valeur: Date; presets: typeof PRESETS_CONTRAT; libelle: string } | null = null;
  let enregistrer: () => Promise<void>;
  let cible: '/contrat/nouveau' | '/alerte/nouveau' | '/rendez-vous/nouveau';
  // Fiches déjà enregistrées qui semblent être la même (passeport lu deux fois…)
  let doublons: { titre: string; date: string | null }[] = [];
  let mettreAJour: (() => Promise<string>) | null = null;
  let libelleMaj = '';

  if (e.nature === 'contrat') {
    const c = { ...contratDepuisBrouillon(brouillon, espaceActif, true), ...affectation };
    c.recevoirOffres = infoCategorie(c.categorie).comparable && offresAcceptees(profil, c.categorie);
    const limite = dateLimiteResiliation(c);
    if (limite && rappel) c.dateRappel = rappel.toISOString();
    cible = '/contrat/nouveau';
    if (c.partenaire) lignes.push({ icone: 'business-outline', texte: c.partenaire });
    if (c.montant != null) lignes.push({ icone: 'wallet-outline', texte: SUFFIXE[c.periodicite] ? t(SUFFIXE[c.periodicite]!, { montant: formatMontant(c.montant) }) : formatMontant(c.montant) });
    if (c.dateFin) lignes.push({ icone: 'calendar-outline', texte: e.contrat?.reconduction_tacite ? t('Échéance : {date} (reconduction tacite)', { date: formatDate(c.dateFin) }) : t('Échéance : {date}', { date: formatDate(c.dateFin) }) });
    if (limite) {
      lignes.push({ icone: 'alarm-outline', texte: t('À résilier avant le {date} ({echeance})', { date: formatDate(limite.toISOString()), echeance: libelleEcheance(limite.toISOString()) }), fort: true, couleur: couleurs.attention });
      const enjeu = enjeuContrat(c);
      if (enjeu) lignes.push({ icone: 'cash-outline', texte: enjeu.texte, couleur: couleurs.attention });
      const quand = rappel ?? rappelContratParDefaut(limite);
      lignes.push({ icone: 'notifications-outline', texte: t('Je vous préviens le {date}', { date: formatDateHeure(quand.toISOString()) }) });
      choixRappel = { echeance: limite, valeur: quand, presets: PRESETS_CONTRAT, libelle: t('la date limite') };
    } else {
      lignes.push({ icone: 'checkmark-circle-outline', texte: t('Pas de date limite trouvée : résiliable à tout moment, ou échéance à compléter (Modifier).'), couleur: couleurs.succes });
    }
    if (c.recevoirOffres) lignes.push({ icone: 'pricetags-outline', texte: t('Offres « {domaine} » activées : des partenaires pourront vous proposer mieux.', { domaine: nomDomaine }), couleur: couleurs.succes });
    enregistrer = async () => {
      await enregistrerContrat(c);
      await synchroniserLead(c, undefined, profil);
    };
    const semblables = contratsSemblables(c, tout.contrats);
    if (semblables.length) {
      doublons = semblables.map((x) => ({ titre: x.nom, date: x.dateFin }));
      libelleMaj = t('Mettre à jour le contrat existant');
      mettreAJour = async () => {
        const [garde, ...autres] = semblables;
        const maj = fusionner(autres.reduce((acc, x) => fusionner(acc, x), garde), c);
        await enregistrerContrat(maj);
        await synchroniserLead(maj, garde, profil);
        for (const x of autres) await supprimerContrat(x.id);
        documentsEcartes([c, ...semblables], maj).forEach(supprimerFichier);
        return `/contrat/${maj.id}`;
      };
    }
  } else if (e.nature === 'rendez_vous') {
    const r = { ...rendezVousDepuisBrouillon(brouillon, espaceActif), ...affectation };
    cible = '/rendez-vous/nouveau';
    lignes = [
      { icone: 'calendar-outline', texte: formatDateHeure(r.date), fort: true },
      ...(r.lieu ? [{ icone: 'location-outline' as Icone, texte: r.lieu }] : []),
      { icone: 'notifications-outline', texte: t('Rappel 30 minutes avant') },
    ];
    enregistrer = () => enregistrerRendezVous(r);
    const semblables = rendezVousSemblables(r, tout.rendezVous);
    if (semblables.length) {
      doublons = semblables.map((x) => ({ titre: x.titre, date: x.date }));
      libelleMaj = t('Mettre à jour le rendez-vous existant');
      mettreAJour = async () => {
        const [garde, ...autres] = semblables;
        const maj = fusionner(autres.reduce((acc, x) => fusionner(acc, x), garde), r);
        await enregistrerRendezVous(maj);
        for (const x of autres) await supprimerRendezVous(x.id);
        documentsEcartes([r, ...semblables], maj).forEach(supprimerFichier);
        return `/rendez-vous/${maj.id}`;
      };
    }
  } else {
    const a = { ...alerteDepuisBrouillon(brouillon, espaceActif), ...affectation };
    const echeance = new Date(a.date);
    if (rappel) a.rappelMinutes = Math.round((echeance.getTime() - rappel.getTime()) / 60000);
    const quand = new Date(echeance.getTime() - (a.rappelMinutes ?? 0) * 60000);
    const controle = estControle(a.categorie);
    choixRappel = { echeance, valeur: quand, presets: controle ? PRESETS_CONTROLE : PRESETS_ALERTE, libelle: t("l'échéance") };
    cible = '/alerte/nouveau';
    const avecHeure = /T\d{2}:\d{2}/.test(e.date ?? '');
    lignes = [
      {
        icone: 'calendar-outline',
        texte: texteDate(e.categorie, e.nature, avecHeure ? formatDateHeure(a.date) : formatDate(a.date)),
        fort: true,
      },
      ...(a.lieu ? [{ icone: 'location-outline' as Icone, texte: a.lieu }] : []),
      ...(a.dateLimiteReponse ? [{ icone: 'mail-outline' as Icone, texte: t('Répondre avant le {date}', { date: formatDate(a.dateLimiteReponse) }) }] : []),
      { icone: 'notifications-outline', texte: t('Je vous préviens le {date}', { date: formatDateHeure(quand.toISOString()) }) },
    ];
    enregistrer = () => enregistrerAlerte(a);
    const semblables = alertesSemblables(a, tout.alertes);
    if (semblables.length) {
      doublons = semblables.map((x) => ({ titre: x.titre, date: x.date }));
      libelleMaj = t("Mettre à jour l'alerte existante");
      mettreAJour = async () => {
        const [garde, ...autres] = semblables;
        const maj = fusionner(autres.reduce((acc, x) => fusionner(acc, x), garde), a);
        await enregistrerAlerte(maj);
        for (const x of autres) await supprimerAlerte(x.id);
        documentsEcartes([a, ...semblables], maj).forEach(supprimerFichier);
        return `/alerte/${maj.id}`;
      };
    }
    if (controle) {
      // Offres d'organismes concurrents si l'utilisateur les accepte pour ce domaine
      a.recevoirOffres = infoCategorie(a.categorie).comparable && offresAcceptees(profil, a.categorie);
      enregistrer = async () => {
        await enregistrerAlerte(a);
        await synchroniserLeadControle(a, undefined, profil);
      };
      // Contrôle périodique : prochaine date, équipement, dernier contrôle, répétition
      const enRetard = echeance < new Date();
      const precedent = a.equipement
        ? tout.alertes.find(
            (x) =>
              !x.terminee &&
              x.categorie === a.categorie &&
              (x.espace ?? 'perso') === a.espace &&
              x.equipement?.trim().toLowerCase() === a.equipement!.trim().toLowerCase(),
          )
        : undefined;
      lignes = [
        {
          icone: 'calendar-outline',
          texte: t('Prochain contrôle avant le {date} ({echeance})', { date: formatDate(a.date), echeance: libelleEcheance(a.date) }),
          fort: true,
          couleur: enRetard ? couleurs.danger : couleurs.attention,
        },
        ...(a.equipement ? [{ icone: 'construct-outline' as Icone, texte: a.equipement }] : []),
        ...(a.dernierControle
          ? [
              {
                icone: 'checkmark-done-outline' as Icone,
                texte:
                  (a.organisme
                    ? t('Dernier contrôle le {date} par {organisme}', { date: formatDate(a.dernierControle), organisme: a.organisme })
                    : t('Dernier contrôle le {date}', { date: formatDate(a.dernierControle) })) + (e.controle?.resultat ? ` · ${e.controle.resultat}` : ''),
              },
            ]
          : []),
        { icone: 'repeat-outline', texte: t('{periodicite} : le suivant sera planifié automatiquement', { periodicite: libellePeriodicite(a.periodiciteMois) }) },
        { icone: 'notifications-outline', texte: t('Je vous préviens le {date}', { date: formatDateHeure(quand.toISOString()) }) },
      ];
      const ea = enjeuAlerte(a);
      if (ea) lignes.push({ icone: 'cash-outline', texte: ea.texte, couleur: couleurs.attention });
      if (a.recevoirOffres) {
        lignes.push({
          icone: 'pricetags-outline',
          texte: t('Offres « {domaine} » activées : des organismes partenaires pourront vous proposer un devis.', { domaine: nomDomaine }),
          couleur: couleurs.succes,
        });
      }
      if (precedent) {
        lignes.push({
          icone: 'swap-horizontal-outline',
          texte: t('Remplace le contrôle prévu le {date} (marqué comme fait)', { date: formatDate(precedent.date) }),
          couleur: couleurs.succes,
        });
        enregistrer = async () => {
          const fait = { ...precedent, terminee: true, dernierControle: a.dernierControle ?? new Date().toISOString() };
          await enregistrerAlerte(fait);
          await synchroniserLeadControle(fait, precedent, profil);
          await enregistrerAlerte(a);
          await synchroniserLeadControle(a, undefined, profil);
        };
      }
    }
  }

  const nomSociete = societes.length > 1 ? societes.find((s) => s.id === societeFiche)?.nom : undefined;
  if (nomSociete) lignes.push({ icone: 'briefcase-outline', texte: t('Société : {nom}', { nom: nomSociete }) });
  if (partage)
    lignes.push({
      icone: 'people-outline',
      texte: affectation.service
        ? t("Partagé avec l'équipe « {equipe} » · {service} · suivi par {pseudo}", { equipe: equipe!.nom, service: affectation.service, pseudo: equipe!.pseudo })
        : t("Partagé avec l'équipe « {equipe} » · suivi par {pseudo}", { equipe: equipe!.nom, pseudo: equipe!.pseudo }),
      couleur: '#0F766E',
    });

  const valider = async () => {
    setEnCours(true);
    await enregistrer();
    setBrouillon(null);
    setAnnonce(t('« {titre} » est dans votre agenda.', { titre: e.titre }));
    retour();
  };

  const validerMaj = async () => {
    if (!mettreAJour) return;
    setEnCours(true);
    const route = await mettreAJour();
    setBrouillon(null);
    setNouveaute({ route, misAJour: true });
    retour();
  };

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={styles.liste}>
      {espaces.length > 1 && <BandeauEspace espace={espaceActif} />}
      <View style={[styles.ligne, { flexWrap: 'wrap' }]}>
        {e.fournisseur ? (
          <Badge texte={t('Document {fournisseur} reconnu', { fournisseur: e.fournisseur })} couleur={couleurs.succes} />
        ) : (
          <Badge texte={t('Document lu')} couleur={couleurs.primaire} />
        )}
        {e.moteur === 'local' && <Badge texte={t('Lecture rapide')} couleur={couleurs.texteDoux} />}
      </View>
      <Carte accent={domaine(e.categorie).couleur}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: couleurs.texte }}>{e.titre}</Text>
        <PastilleCategorie code={e.categorie} />
        <View style={{ marginTop: 8 }}>
          {lignes.map((l, i) => (
            <Ligne key={i} {...l} />
          ))}
        </View>
      </Carte>
      {choixRappel &&
        (changerRappel ? (
          <Carte>
            <ChoixRappel
              label={t('Quand voulez-vous être prévenu ?')}
              echeance={choixRappel.echeance}
              valeur={choixRappel.valeur}
              onChange={setRappel}
              presets={choixRappel.presets}
              libelleEcheance={choixRappel.libelle}
            />
          </Carte>
        ) : (
          <Bouton label={t('Changer la date du rappel')} variante="secondaire" onPress={() => setChangerRappel(true)} />
        ))}
      {e.points_a_verifier.length > 0 && (
        <Carte accent={couleurs.attention}>
          <Text style={styles.carteTitre}>{t('À vérifier')}</Text>
          {e.points_a_verifier.map((p, i) => (
            <Text key={i} style={styles.carteSousTitre}>
              • {p}
            </Text>
          ))}
        </Carte>
      )}
      <AvertissementDoublons doublons={doublons} />
      {mettreAJour && <Bouton label={enCours ? t('Enregistrement…') : libelleMaj} onPress={validerMaj} desactive={enCours} />}
      <Bouton
        label={enCours ? t('Enregistrement…') : doublons.length ? t('Enregistrer quand même') : t('Enregistrer et me prévenir')}
        variante={doublons.length ? 'secondaire' : undefined}
        onPress={valider}
        desactive={enCours}
      />
      <Bouton
        label={t("Modifier avant d'enregistrer")}
        variante="secondaire"
        onPress={() => {
          versFormulaire.current = true;
          router.replace(cible);
        }}
      />
    </ScrollView>
  );
}
