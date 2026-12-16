import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Share, Text, View } from 'react-native';

import { LogoSociete } from '@/components/LogoSociete';
import { couleurs } from '@/components/theme';
import { Badge, Bouton, Carte, Choix, styles, Titre, Vide } from '@/components/ui';
import { COULEURS_STATUT, coutAnnuel, dateLimiteResiliation, formatMontant, LIBELLES_STATUT, statutContrat } from '@/lib/contrats';
import { formatDate, joursAvant, libelleEcheance } from '@/lib/dates';
import { t } from '@/lib/i18n';
import { categorie as infoCategorie } from '@/lib/nomenclature';
import { bilan, COULEURS_ETAT, etatControle, LIBELLES_ETAT, libelleTaux, pageRegistre } from '@/lib/conformite';
import { partagerPdf } from '@/lib/impression';
import { lireBase64 } from '@/lib/documents';
import { useStore } from '@/lib/store';
import { estControle, libellePeriodicite } from '@/lib/controles';
import type { Alerte, Contrat } from '@/lib/types';

type Filtre = 'tous' | 'mes_services' | 'moi';

const limiteISO = (c: Contrat) => dateLimiteResiliation(c)?.toISOString() ?? null;

/** Registre des contrats et des contrôles obligatoires de l'entreprise, rangés par service, avec les prochaines dates limites. */
export default function Echeancier() {
  const { tout, equipe, profil, societe, societes } = useStore();
  const [filtre, setFiltre] = useState<Filtre>('tous');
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
  const exporterPdf = async () => {
    // Logos en data URI : la page PDF ne peut pas lire les fichiers de l'appli.
    const logos: string[] = [];
    for (const soc of concernees) {
      if (!soc.logo?.uri) continue;
      if (soc.logo.uri.startsWith('data:')) logos.push(soc.logo.uri);
      else {
        const b64 = await lireBase64(soc.logo.uri).catch(() => '');
        if (b64) logos.push(`data:${/\.jpe?g$/i.test(soc.logo.uri) ? 'image/jpeg' : 'image/png'};base64,${b64}`);
      }
    }
    return partagerPdf(
      pageRegistre({
        entreprise: societe ? societe.nom : plusieurs ? t('Groupe : {noms}', { noms: concernees.map((x) => x.nom).join(', ') }) : (concernees[0]?.nom ?? profil.entreprise),
        logos,
        filtre: libelleFiltre,
        groupes: groupes.map((g) => ({ service: g.service, contrats: g.liste, controles: g.controles, bilan: g.bilan })),
      }),
      t('Registre des contrôles et contrats'),
    ).catch(() => undefined);
  };
  const budget = contrats.reduce((s, c) => s + coutAnnuel(c), 0);
  const sous90 = contrats.filter((c) => {
    const l = limiteISO(c);
    return l && joursAvant(l) >= 0 && joursAvant(l) <= 90;
  }).length;

  const nomSociete = (id?: string) => societes.find((x) => x.id === id)?.nom ?? '';
  const exporter = () => {
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lignes = [
      [...(plusieurs ? [t('Société')] : []), t('Type'), t('Service'), t('Contrat / contrôle'), t('Catégorie'), t('Fournisseur / organisme'), t('Référence / équipement'), t('Montant'), t('Périodicité'), t('Coût annuel'), t('Échéance'), t('Résilier avant'), t('Suivi par')],
      ...contrats.map((c) => [
        ...(plusieurs ? [nomSociete(c.societeId)] : []),
        t('Contrat'),
        c.service ?? '',
        c.nom,
        t(infoCategorie(c.categorie).libelle),
        c.partenaire,
        c.reference,
        c.montant ?? '',
        c.periodicite,
        coutAnnuel(c).toFixed(2),
        c.dateFin?.slice(0, 10) ?? '',
        limiteISO(c)?.slice(0, 10) ?? '',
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
        '',
        libellePeriodicite(a.periodiciteMois),
        '',
        a.date.slice(0, 10),
        '',
        a.responsable ?? '',
      ]),
    ];
    Share.share({ title: t('Registre des contrats et contrôles'), message: lignes.map((l) => l.map(q).join(';')).join('\n') }).catch(() => undefined);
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
      {contrats.length + controles.length > 0 && (
        <>
          <Bouton label={t('Registre en PDF (impression, envoi)')} onPress={exporterPdf} />
          <Bouton label={t('Exporter le registre (CSV, tableur)')} variante="secondaire" onPress={exporter} />
        </>
      )}
    </ScrollView>
  );
}
