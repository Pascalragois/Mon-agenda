import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { LogoSociete } from '@/components/LogoSociete';
import { couleurs } from '@/components/theme';
import { Badge, Bouton, Carte, Choix, styles, Titre, Vide } from '@/components/ui';
import { COULEURS_STATUT, coutAnnuel, dateLimiteResiliation, formatMontant, LIBELLES_STATUT, statutContrat } from '@/lib/contrats';
import { formatDate, joursAvant, libelleEcheance } from '@/lib/dates';
import { t } from '@/lib/i18n';
import { categorie as infoCategorie } from '@/lib/nomenclature';
import { bilan, COULEURS_ETAT, etatControle, LIBELLES_ETAT, libelleTaux, pageRegistre } from '@/lib/conformite';
import { partagerPdf } from '@/lib/impression';
import { partagerFichierOctets } from '@/lib/fichier';
import { classeurXlsx, MIME_XLSX, type Feuille } from '@/lib/xlsx';
import { logosDataUri } from '@/lib/logo';
import { pageRapportAnnuel, rapportAnnuel } from '@/lib/rapportAnnuel';
import { useStore } from '@/lib/store';
import { estControle, libellePeriodicite } from '@/lib/controles';
import type { Alerte, Contrat } from '@/lib/types';

type Filtre = 'tous' | 'mes_services' | 'moi';

const limiteISO = (c: Contrat) => dateLimiteResiliation(c)?.toISOString() ?? null;

/** Registre des contrats et des contrôles obligatoires de l'entreprise, rangés par service, avec les prochaines dates limites. */
export default function Echeancier() {
  const { tout, equipe, profil, societe, societes } = useStore();
  const [filtre, setFiltre] = useState<Filtre>('tous');
  const anneeCourante = new Date().getFullYear();
  const [annee, setAnnee] = useState(anneeCourante);
  const SANS_SERVICE = t('Sans service');

  const garder = (f: { responsable?: string; service?: string }) =>
    filtre === 'moi'
      ? f.responsable === equipe?.pseudo
      : filtre === 'mes_services'
        ? !!f.service && !!equipe?.mesServices.includes(f.service)
        : true;
  // Société active, ou toutes les sociétés dans la vue « Tout le groupe »
  const concernees = societe ? [societe] : societes;
  const dansPerimetre = (f: { societeId?: string }) => !societe || f.societeId === societe.id;
  const contrats = tout.contrats
    .filter((c) => c.espace === 'pro' && dansPerimetre(c) && statutContrat(c) !== 'expire')
    .filter(garder)
    .sort((a, b) => (limiteISO(a) ?? '9').localeCompare(limiteISO(b) ?? '9'));
  const controles = tout.alertes
    .filter((a) => a.espace === 'pro' && dansPerimetre(a) && !a.terminee && estControle(a.categorie))
    .filter(garder)
    .sort((a, b) => a.date.localeCompare(b.date));

  // Par service (services de l'équipe de chaque société) ; dans la vue groupe, d'abord par société.
  const plusieurs = concernees.length > 1;
  const groupes = concernees.flatMap((soc) => {
    const services = [...(soc.equipe?.services ?? []), SANS_SERVICE];
    const serviceDe = (f: { service?: string }) => (f.service && services.includes(f.service) ? f.service : SANS_SERVICE);
    const deLaSociete = <T extends { societeId?: string }>(l: T[]) => (plusieurs ? l.filter((f) => f.societeId === soc.id) : l);
    const c = deLaSociete(contrats);
    const a = deLaSociete(controles);
    return services
      .map((s) => ({
        societe: soc,
        service: plusieurs ? `${soc.nom} · ${s}` : s,
        liste: c.filter((x) => serviceDe(x) === s),
        controles: a.filter((x) => serviceDe(x) === s),
      }))
      .filter((g) => g.liste.length + g.controles.length > 0)
      .map((g) => ({ ...g, bilan: bilan(g.controles) }));
  });
  const global = bilan(controles);
  const libelleFiltre =
    filtre === 'moi' ? t('Suivis par {nom}', { nom: equipe?.pseudo ?? t('moi') }) : filtre === 'mes_services' ? t('Mes services') : t('Toute l’entreprise');
  const nomEntreprise = societe ? societe.nom : plusieurs ? t('Groupe : {noms}', { noms: concernees.map((x) => x.nom).join(', ') }) : (concernees[0]?.nom ?? profil.entreprise);
  const exporterPdf = async () => {
    const logos = await logosDataUri(concernees);
    return partagerPdf(
      pageRegistre({
        entreprise: nomEntreprise,
        logos,
        filtre: libelleFiltre,
        groupes: groupes.map((g) => ({ service: g.service, contrats: g.liste, controles: g.controles, bilan: g.bilan })),
      }),
      t('Registre des contrôles et contrats'),
    ).catch(() => undefined);
  };
  // Rapport annuel : toutes les fiches Pro du périmètre, terminées et expirées comprises
  const serviceDe = (f: { service?: string; societeId?: string }) => {
    const soc = concernees.find((x) => x.id === f.societeId) ?? concernees[0];
    const services = soc?.equipe?.services ?? [];
    const s = f.service && services.includes(f.service) ? f.service : SANS_SERVICE;
    return plusieurs && soc ? `${soc.nom} · ${s}` : s;
  };
  const rapport = rapportAnnuel({
    annee,
    alertes: tout.alertes.filter((a) => a.espace === 'pro' && dansPerimetre(a)).filter(garder),
    contrats: tout.contrats.filter((c) => c.espace === 'pro' && dansPerimetre(c)).filter(garder),
    serviceDe,
  });
  const exporterRapport = async () => {
    const logos = await logosDataUri(concernees);
    return partagerPdf(pageRapportAnnuel(rapport, { entreprise: nomEntreprise, logos }), t('Rapport annuel {annee}', { annee })).catch(() => undefined);
  };
  const budget = contrats.reduce((s, c) => s + coutAnnuel(c), 0);
  const sous90 = contrats.filter((c) => {
    const l = limiteISO(c);
    return l && joursAvant(l) >= 0 && joursAvant(l) <= 90;
  }).length;

  const nomSociete = (id?: string) => societes.find((x) => x.id === id)?.nom ?? '';
  const exporter = () => {
    const d = (iso?: string | null) => (iso ? new Date(iso) : null);
    const feuille: Feuille = {
      nom: t('Registre'),
      colonnes: [
        ...(plusieurs ? [{ titre: t('Société'), largeur: 18 }] : []),
        { titre: t('Type'), largeur: 10 },
        { titre: t('Service'), largeur: 14 },
        { titre: t('Contrat / contrôle'), largeur: 32 },
        { titre: t('Catégorie'), largeur: 24 },
        { titre: t('Fournisseur / organisme'), largeur: 20 },
        { titre: t('Référence / équipement'), largeur: 24 },
        { titre: t('Montant'), largeur: 12, type: 'montant' },
        { titre: t('Périodicité'), largeur: 14 },
        { titre: t('Coût annuel'), largeur: 13, type: 'montant' },
        { titre: t('Échéance'), largeur: 13, type: 'date' },
        { titre: t('Résilier avant'), largeur: 13, type: 'date' },
        { titre: t('État'), largeur: 14 },
        { titre: t('Suivi par'), largeur: 14 },
      ],
      lignes: [
        ...contrats.map((c) => [
          ...(plusieurs ? [nomSociete(c.societeId)] : []),
          t('Contrat'),
          c.service ?? '',
          c.nom,
          t(infoCategorie(c.categorie).libelle),
          c.partenaire,
          c.reference,
          c.montant,
          c.periodicite,
          c.montant != null ? Math.round(coutAnnuel(c) * 100) / 100 : null,
          d(c.dateFin),
          dateLimiteResiliation(c),
          LIBELLES_STATUT[statutContrat(c)],
          c.responsable ?? '',
        ]),
        ...controles.map((a: Alerte) => [
          ...(plusieurs ? [nomSociete(a.societeId)] : []),
          t('Contrôle'),
          a.service ?? '',
          a.titre,
          t(infoCategorie(a.categorie).libelle),
          a.organisme ?? '',
          a.equipement ?? '',
          null,
          libellePeriodicite(a.periodiciteMois),
          null,
          d(a.date),
          null,
          LIBELLES_ETAT[etatControle(a)],
          a.responsable ?? '',
        ]),
      ],
    };
    const nom = `registre-${new Date().toISOString().slice(0, 10)}.xlsx`;
    partagerFichierOctets(classeurXlsx([feuille], { titre: t('Registre des contrats et contrôles') }), nom, {
      mime: MIME_XLSX,
      uti: 'org.openxmlformats.spreadsheetml.sheet',
      titre: t('Registre des contrats et contrôles'),
    }).catch(() => undefined);
  };

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={styles.liste}>
      {equipe && (
        <Choix<Filtre>
          label={t('Afficher')}
          valeur={filtre}
          onChange={setFiltre}
          options={[
            { valeur: 'tous', libelle: t('Toute l’entreprise') },
            { valeur: 'mes_services', libelle: t('Mes services') },
            { valeur: 'moi', libelle: t('Suivis par moi') },
          ]}
        />
      )}
      {controles.length > 0 && (
        <Carte accent={global.retard ? COULEURS_ETAT.retard : global.bientot ? COULEURS_ETAT.bientot : COULEURS_ETAT.ok}>
          <Text style={styles.carteSousTitre}>{t('Conformité des contrôles obligatoires')}</Text>
          <Text accessibilityLabel={t('Taux de conformité')} style={{ fontSize: 30, fontWeight: '800', color: couleurs.texte }}>
            {libelleTaux(global)}
          </Text>
          <View style={[styles.ligne, { flexWrap: 'wrap' }]}>
            {(['retard', 'bientot', 'ok'] as const).map((e) => (
              <Badge key={e} texte={`${global[e]} ${t(LIBELLES_ETAT[e]).toLowerCase()}`} couleur={COULEURS_ETAT[e]} />
            ))}
          </View>
          {groupes
            .filter((g) => g.bilan.total > 0)
            .map((g) => (
              <View key={g.service} style={[styles.ligne, { justifyContent: 'space-between' }]}>
                <Text style={[styles.carteSousTitre, { color: couleurs.texte, flex: 1 }]}>{g.service}</Text>
                <Text style={[styles.carteSousTitre, { color: g.bilan.retard ? COULEURS_ETAT.retard : g.bilan.bientot ? COULEURS_ETAT.bientot : COULEURS_ETAT.ok, fontWeight: '600' }]}>
                  {libelleTaux(g.bilan)}
                  {g.bilan.retard ? ' · ' + t('{n} en retard', { n: g.bilan.retard }) : ''}
                </Text>
              </View>
            ))}
        </Carte>
      )}
      <Carte>
        <Text style={styles.carteTitre}>
          {t('{n} contrat(s) · {montant} / an', { n: contrats.length, montant: formatMontant(budget) })}
        </Text>
        <Text style={[styles.carteSousTitre, sous90 > 0 && { color: couleurs.attention }]}>
          {t('{n} date(s) limite(s) de résiliation dans les 90 jours', { n: sous90 })}
        </Text>
      </Carte>
      {groupes.length === 0 && (
        <Vide icone="business-outline" texte={t('Aucun contrat ni contrôle Pro.\nScannez un contrat ou un rapport de contrôle depuis l’accueil.')} />
      )}
      {groupes.map((g) => (
        <View key={g.service} style={{ gap: 8 }}>
          {plusieurs && <LogoSociete societe={g.societe} taille={28} />}
          <Titre>
            {t('{service} · {n} contrat(s) · {montant} / an', {
              service: g.service,
              n: g.liste.length,
              montant: formatMontant(g.liste.reduce((s, c) => s + coutAnnuel(c), 0)),
            })}
            {g.controles.length > 0 ? ' · ' + t('{n} contrôle(s)', { n: g.controles.length }) : ''}
          </Titre>
          {g.liste.map((c) => {
            const statut = statutContrat(c);
            const l = limiteISO(c);
            return (
              <Carte key={c.id} accent={COULEURS_STATUT[statut]} onPress={() => router.push(`/contrat/${c.id}`)}>
                <View style={styles.ligne}>
                  <Text style={[styles.carteTitre, { flex: 1 }]}>{c.nom}</Text>
                  <Badge texte={t(LIBELLES_STATUT[statut])} couleur={COULEURS_STATUT[statut]} />
                </View>
                <Text style={styles.carteSousTitre}>
                  {[c.partenaire, c.montant != null ? t('{montant} / an', { montant: formatMontant(coutAnnuel(c)) }) : ''].filter(Boolean).join(' · ')}
                </Text>
                <Text style={[styles.carteSousTitre, { color: couleurs.texte }]}>
                  {l ? t('Résilier avant le {date} ({delai})', { date: formatDate(l), delai: libelleEcheance(l) }) : t('Sans date limite')}
                </Text>
                <Text style={styles.carteSousTitre}>{t('Suivi par {nom}', { nom: c.responsable ?? t('personne') })}</Text>
              </Carte>
            );
          })}
          {g.controles.map((a) => {
            const etat = etatControle(a);
            const dernier = a.historique?.[a.historique.length - 1];
            return (
              <Carte key={a.id} accent={COULEURS_ETAT[etat]} onPress={() => router.push(`/alerte/${a.id}`)}>
                <View style={styles.ligne}>
                  <Text style={[styles.carteTitre, { flex: 1 }]}>{a.titre}</Text>
                  <Badge texte={etat === 'retard' ? t('En retard ({n} j)', { n: -joursAvant(a.date) }) : t(LIBELLES_ETAT[etat])} couleur={COULEURS_ETAT[etat]} />
                </View>
                <Text style={styles.carteSousTitre}>
                  {[t(infoCategorie(a.categorie).libelle), a.organisme, libellePeriodicite(a.periodiciteMois)].filter(Boolean).join(' · ')}
                </Text>
                <Text style={[styles.carteSousTitre, { color: couleurs.texte }]}>
                  {t('Prochain contrôle avant le {date} ({delai})', { date: formatDate(a.date), delai: libelleEcheance(a.date) })}
                </Text>
                {(dernier || a.dernierControle) && (
                  <Text style={styles.carteSousTitre}>
                    {dernier?.par
                      ? t('Dernier fait le {date} par {nom}', { date: formatDate(dernier.fait ?? a.dernierControle!), nom: dernier.par })
                      : t('Dernier fait le {date}', { date: formatDate(dernier?.fait ?? a.dernierControle!) })}
                  </Text>
                )}
                <Text style={styles.carteSousTitre}>{t('Suivi par {nom}', { nom: a.responsable ?? t('personne') })}</Text>
              </Carte>
            );
          })}
        </View>
      ))}
      {contrats.length + controles.length + rapport.passages.length + rapport.resilies.length > 0 && (
        <>
          <Titre>{t('Rapport annuel')}</Titre>
          <Carte>
            <Choix<number>
              label={t('Année')}
              valeur={annee}
              onChange={setAnnee}
              options={[anneeCourante, anneeCourante - 1].map((a) => ({ valeur: a, libelle: String(a) }))}
            />
            <Text style={styles.carteSousTitre}>
              {t('{n} contrôle(s) effectué(s), {taux} à temps · {pv} avec PV · {retard} en retard aujourd’hui', {
                n: rapport.passages.length,
                taux: rapport.ponctualite == null ? '—' : `${rapport.ponctualite} %`,
                pv: rapport.avecPv,
                retard: rapport.enRetard.length,
              })}
            </Text>
            {rapport.resilies.length > 0 && (
              <Text style={styles.carteSousTitre}>
                {t('{n} contrat(s) résilié(s) à temps · {montant} évités', { n: rapport.resilies.length, montant: formatMontant(rapport.economies) })}
              </Text>
            )}
            <Bouton label={t('Rapport annuel {annee} en PDF', { annee })} onPress={exporterRapport} />
          </Carte>
        </>
      )}
      {contrats.length + controles.length > 0 && (
        <>
          <Bouton label={t('Registre en PDF (impression, envoi)')} onPress={exporterPdf} />
          <Bouton label={t('Registre en Excel')} variante="secondaire" onPress={exporter} />
        </>
      )}
    </ScrollView>
  );
}
