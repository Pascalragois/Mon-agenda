import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useEffect, useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { enjeuAlerte } from '@/lib/enjeu';

import { ChampDate } from '@/components/ChampDate';
import { ChoixCategorie } from '@/components/ChoixCategorie';
import { ChoixRappel, PRESETS_ALERTE, PRESETS_CONTROLE, PRESETS_PAPIER } from '@/components/ChoixRappel';
import { ChoixSociete } from '@/components/LogoSociete';
import { BandeauEspace } from '@/components/SelecteurEspace';
import { confirmer } from '@/components/confirmer';
import { Documents } from '@/components/Documents';
import { PartageEquipe } from '@/components/PartageEquipe';
import { SuiviMission } from '@/components/SuiviMission';
import { couleurs } from '@/components/theme';
import { Bouton, Carte, Champ, Choix, Formulaire, Interrupteur, styles, Titre } from '@/components/ui';
import { chargerOffres, partagerParticipation, retirerLeads, type Offre } from '@/lib/api';
import { domainesAcceptes, offresAcceptees, profilComplet, texteConsentement } from '@/lib/consentement';
import { changerDomainesOffres, synchroniserLeadControle } from '@/lib/offres';
import { brouillonCategorie, alerteDepuisBrouillon } from '@/lib/brouillon';
import { joursRestants } from '@/lib/conformite';
import { rappelPapierMinutes, reglePapier } from '@/lib/papiers';
import { demandeDevis, estControle, libellePeriodicite, numeroAppel, PERIODICITES_CONTROLE, regleControle } from '@/lib/controles';
import { ajouterAuCalendrier, lienEtNotes } from '@/lib/calendrier';
import { formatDate } from '@/lib/dates';
import { conserverFichier, ouvrirDocument, supprimerFichier } from '@/lib/documents';
import { empreinteEvenement } from '@/lib/evenements';
import { t } from '@/lib/i18n';
import { categorie as infoCategorie, domaine } from '@/lib/nomenclature';
import { ExportAgenda } from '@/components/ExportAgenda';
import { evenementAlerte } from '@/lib/ics';
import { retour } from '@/lib/navigation';
import { AvertissementDoublons } from '@/components/Doublons';
import { alertesSemblables, documentsEcartes, fusionner } from '@/lib/doublons';
import { useStore } from '@/lib/store';
import type { Alerte, DocumentJoint, Priorite } from '@/lib/types';

export default function FormulaireAlerte() {
  const { id, categorie: categorieDemandee } = useLocalSearchParams<{ id: string; categorie?: string }>();
  const { tout, espaceActif, societeActive, societes, equipeDe, profil, brouillon, setBrouillon, setAnnonce, enregistrerAlerte, supprimerAlerte, effectuerControle, setNouveaute, enregistrerProfil, enregistrerContrat } = useStore();
  const existant = tout.alertes.find((a) => a.id === id);
  const espace = existant?.espace ?? espaceActif;
  const [societeId, setSocieteId] = useState(existant?.societeId ?? (id === 'nouveau' ? brouillon?.societeId : undefined) ?? societeActive ?? societes[0]?.id);
  const equipe = espace === 'pro' ? equipeDe(societeId) : null;
  const changerSocieteFiche = (id: string) => {
    setSocieteId(id);
    const e = equipeDe(id);
    if (!existant) setPartage(!!e);
    setService(e?.mesServices[0] ?? '');
    setResponsable(e?.pseudo ?? '');
  };
  const [partage, setPartage] = useState(existant?.partage ?? (espace === 'pro' && !!equipe));
  const [service, setService] = useState(existant?.service ?? equipe?.mesServices[0] ?? '');
  const [responsable, setResponsable] = useState(existant?.responsable ?? equipe?.pseudo ?? '');
  const depart = existant ?? alerteDepuisBrouillon(id === 'nouveau' ? (brouillon ?? (categorieDemandee ? brouillonCategorie(categorieDemandee, t(infoCategorie(categorieDemandee).libelle)) : null)) : null, espace);
  const [idNouveau] = useState(() => depart.id); // identifiant stable d'une nouvelle fiche

  const [titre, setTitre] = useState(depart.titre);
  const [date, setDateBrute] = useState(new Date(depart.date));
  // Document non lu : la date proposée (demain) n'est qu'un exemple tant qu'on ne l'a pas changée
  const [dateALire, setDateALire] = useState(!existant && brouillon?.extraction.moteur === 'aucun');
  const setDate = (d: Date) => {
    setDateBrute(d);
    setDateALire(false);
  };
  const [priorite, setPriorite] = useState<Priorite>(depart.priorite);
  const [rappel, setRappel] = useState(depart.rappelMinutes ?? 0);
  const [notes, setNotes] = useState(depart.notes);
  const [terminee, setTerminee] = useState(depart.terminee);
  const [categorie, setCategorie] = useState(depart.categorie ?? 'DIV-AUT');
  const [documents, setDocuments] = useState<DocumentJoint[]>(depart.documents ?? []);
  const [lieu, setLieu] = useState(depart.lieu ?? '');
  const [organisateurs, setOrganisateurs] = useState((depart.organisateurs ?? []).join(', '));
  const [partager, setPartager] = useState(depart.partagerParticipation ?? false);
  const [autresInvites, setAutresInvites] = useState<{ pseudo: string }[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Contrôle périodique (contrôle technique, extincteurs, VGP…)
  const [periodicite, setPeriodicite] = useState<number | null>(depart.periodiciteMois ?? null);
  const [equipement, setEquipement] = useState(depart.equipement ?? '');
  const [organisme, setOrganisme] = useState(depart.organisme ?? '');
  const [telOrganisme, setTelOrganisme] = useState(depart.telephoneOrganisme ?? '');
  const [dateFait, setDateFait] = useState<Date | null>(null);
  const [pv, setPv] = useState<DocumentJoint | null>(null);
  const [recevoirOffres, setRecevoirOffres] = useState(depart.recevoirOffres ?? false);
  const [offres, setOffres] = useState<Offre[]>([]);

  // Le brouillon a été consommé par ce formulaire
  useEffect(() => () => setBrouillon(null), [setBrouillon]);

  const estEvenement = domaine(categorie).nature === 'evenement';
  const controle = estControle(categorie);
  const regle = regleControle(categorie);
  const papier = reglePapier(categorie);
  // Offres d'organismes concurrents pour un contrôle (accord par domaine, comme les contrats)
  const offrePossible = controle && infoCategorie(categorie).comparable;
  const domaineAccepte = offresAcceptees(profil, categorie);
  const libelleDomaine = t(domaine(categorie).libelle);
  const afficherOffres = offrePossible && domaineAccepte && recevoirOffres;
  useEffect(() => {
    if (!afficherOffres) return;
    let annule = false;
    chargerOffres(categorie)
      .then((o) => !annule && setOffres(o))
      .catch(() => undefined);
    return () => {
      annule = true;
    };
  }, [categorie, afficherOffres]);

  const changerCategorie = (code: string) => {
    setCategorie(code);
    // Nouvelle catégorie de contrôle : périodicité réglementaire par défaut
    const r = regleControle(code);
    if (r && (!periodicite || regleControle(categorie)?.periodiciteMois === periodicite)) setPeriodicite(r.periodiciteMois);
    if (!r) setPeriodicite(null);
    // Papier d'identité, garantie : prévenir assez tôt (6 mois avant pour un passeport…)
    const p = reglePapier(code);
    if (p && !existant) setRappel(rappelPapierMinutes(p, date));
  };

  const construire = (): Alerte => ({
    id: existant?.id ?? idNouveau,
    titre: titre.trim(),
    date: date.toISOString(),
    priorite,
    notes: notes.trim(),
    terminee,
    rappelMinutes: rappel,
    categorie,
    documents,
    lieu: lieu.trim(),
    organisateurs: organisateurs.split(',').map((s) => s.trim()).filter(Boolean),
    dateLimiteReponse: depart.dateLimiteReponse ?? null,
    partagerParticipation: estEvenement && partager,
    periodiciteMois: controle ? periodicite : null,
    equipement: controle ? equipement.trim() : undefined,
    organisme: controle ? organisme.trim() : undefined,
    telephoneOrganisme: controle ? telOrganisme.trim() || undefined : undefined,
    dernierControle: existant?.dernierControle ?? depart.dernierControle ?? null,
    historique: controle ? depart.historique : undefined,
    recevoirOffres: !!(offrePossible && domaineAccepte && recevoirOffres),
    espace,
    societeId: espace === 'pro' ? societeId : undefined,
    partage,
    service: partage ? service || undefined : undefined,
    responsable: partage ? responsable || undefined : undefined,
    auteur: existant?.auteur,
    mission: existant?.mission,
    notificationId: existant?.notificationId,
  });

  // Récupère les autres invités qui partagent aussi leur participation
  const synchroniserParticipation = async (alerte: Alerte, partage: boolean) => {
    const empreinte = await empreinteEvenement(alerte);
    if (!empreinte) {
      if (partage) setMessage(t('Indiquez les organisateurs (ex. les mariés) pour retrouver les autres invités.'));
      return;
    }
    try {
      const autres = await partagerParticipation({
        empreinte,
        appareilId: profil.appareilId,
        pseudo: profil.pseudo || profil.prenom,
        partager: partage,
      });
      setAutresInvites(partage ? autres : null);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t('Serveur indisponible.'));
    }
  };

  // À l'ouverture d'un événement déjà partagé : afficher les autres invités
  useEffect(() => {
    if (!existant?.partagerParticipation) return;
    let annule = false;
    empreinteEvenement(existant)
      .then((empreinte) =>
        empreinte
          ? partagerParticipation({ empreinte, appareilId: profil.appareilId, pseudo: profil.pseudo || profil.prenom, partager: true })
          : null,
      )
      .then((autres) => !annule && autres && setAutresInvites(autres))
      .catch(() => undefined);
    return () => {
      annule = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Nouvelle fiche qui ressemble à une alerte déjà enregistrée (même passeport…)
  const semblables = existant || !titre.trim() ? [] : alertesSemblables(construire(), tout.alertes);
  const mettreAJour = async () => {
    const [garde, ...autres] = semblables;
    const maj = fusionner(autres.reduce((acc, x) => fusionner(acc, x), garde), construire());
    await enregistrerAlerte(maj);
    await synchroniserLeadControle(maj, garde, profil);
    for (const x of autres) await supprimerAlerte(x.id);
    documentsEcartes(semblables, maj).forEach(supprimerFichier);
    setNouveaute({ route: `/alerte/${maj.id}`, misAJour: true });
    retour();
  };

  const enregistrer = async () => {
    const alerte = construire();
    await enregistrerAlerte(alerte);
    await synchroniserLeadControle(alerte, existant, profil);
    if (estEvenement && (partager || existant?.partagerParticipation)) {
      await synchroniserParticipation(alerte, partager);
    }
    retour();
  };

  // Contrôle effectué : la fiche est close et le suivant est planifié (date du contrôle + périodicité)
  const validerControle = async () => {
    if (!existant || !dateFait) return;
    const alerte = construire();
    await enregistrerAlerte(alerte);
    await synchroniserLeadControle(alerte, existant, profil);
    const suivant = await effectuerControle(existant.id, dateFait, pv ?? undefined);
    setAnnonce(
      suivant
        ? t('Contrôle enregistré. Prochain « {titre} » avant le {date} : vous serez prévenu.', { titre: suivant.titre, date: formatDate(suivant.date) })
        : t('Contrôle enregistré.'),
    );
    retour();
  };

  // PV / rapport du contrôle : photo (téléphone) ou fichier PDF / image
  const joindrePv = async (source: 'photo' | 'fichier') => {
    if (source === 'photo') {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted) return setMessage(t("Autorisez l'appareil photo dans les réglages du téléphone."));
      const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.5 });
      if (!r.canceled) setPv(conserverFichier(r.assets[0].uri, t('PV {date}', { date: formatDate(dateFait?.toISOString() ?? new Date().toISOString()) }), 'image'));
      return;
    }
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (r.canceled) return;
    const a = r.assets[0];
    setPv(conserverFichier(a.uri, a.name, a.mimeType?.startsWith('image/') ? 'image' : 'pdf'));
  };

  const numero = numeroAppel(telOrganisme);
  const devis = () => {
    const { lien } = demandeDevis(construire(), profil, formatDate);
    void Linking.openURL(lien);
  };

  const supprimer = async () => {
    if (!existant) return;
    if (await confirmer(t('Supprimer cette alerte ?'), existant.titre)) {
      if (existant.partagerParticipation) await synchroniserParticipation(existant, false);
      if (existant.recevoirOffres) await retirerLeads(profil.appareilId, existant.id).catch(() => undefined);
      existant.documents?.forEach(supprimerFichier);
      await supprimerAlerte(existant.id);
      retour();
    }
  };

  const versCalendrier = async () => {
    const alerte = construire();
    await enregistrerAlerte(alerte); // la fiche doit exister pour que le lien du calendrier l'ouvre
    const { url, notes: notesAgenda } = lienEtNotes(`/alerte/${alerte.id}`, alerte.notes, alerte.documents);
    const ok = await ajouterAuCalendrier({
      titre: alerte.titre,
      debut: date,
      lieu: alerte.lieu || undefined,
      notes: notesAgenda,
      url,
      rappelMinutesAvant: rappel,
      espace,
    });
    setMessage(ok ? t('Ajouté au calendrier du téléphone.') : t("Impossible d'accéder au calendrier."));
  };

  const pseudoManquant = !(profil.pseudo || profil.prenom);

  return (
    <Formulaire>
      <Stack.Screen options={{ title: existant ? t("Modifier l'alerte") : estEvenement ? t('Nouvel événement') : t('Nouvelle alerte') }} />
      <BandeauEspace espace={espace} />
      {espace === 'pro' && <ChoixSociete valeur={societeId} onChange={changerSocieteFiche} />}
      {brouillon && !existant && brouillon.extraction.moteur === 'aucun' && (
        <Carte accent={couleurs.attention}>
          <Text style={styles.carteTitre}>{t('Document joint, à compléter')}</Text>
          <Text style={styles.carteSousTitre}>{brouillon.extraction.points_a_verifier[0]}</Text>
          <Text style={[styles.carteSousTitre, { color: couleurs.texte }]}>
            {t('Indiquez le titre, la catégorie et la date : le rappel et le document seront dans votre agenda.')}
          </Text>
        </Carte>
      )}
      {brouillon && !existant && brouillon.extraction.moteur !== 'aucun' && (
        <Carte accent={couleurs.primaire}>
          <Text style={styles.carteSousTitre}>
            {t("Pré-rempli à partir du document ({categorie}). Vérifiez avant d'enregistrer.", { categorie: t(infoCategorie(categorie).libelle) })}
          </Text>
        </Carte>
      )}
      <Champ label={t('Titre *')} value={titre} onChangeText={setTitre} placeholder={t('Ex. Mariage de Julie et Marc')} autoFocus={!existant && (!brouillon || !depart.titre)} />
      <ChoixCategorie valeur={categorie} onChange={changerCategorie} />
      {controle && (
        <>
          <Champ
            label={t('Véhicule / équipement')}
            value={equipement}
            onChangeText={setEquipement}
            placeholder={t('Ex. AB-123-CD, chariot élévateur Linde, extincteurs entrepôt')}
          />
          <Champ label={t('Organisme / centre de contrôle')} value={organisme} onChangeText={setOrganisme} placeholder={t('Ex. Apave, Bureau Veritas, Dekra')} />
          <Champ
            label={t("Téléphone de l'organisme")}
            value={telOrganisme}
            onChangeText={setTelOrganisme}
            placeholder={t('Ex. 01 23 45 67 89')}
            keyboardType="phone-pad"
          />
          {numero && (
            <Bouton label={organisme.trim() ? t('Appeler {nom}', { nom: organisme.trim() }) : t("Appeler l'organisme")} variante="secondaire" onPress={() => void Linking.openURL(`tel:${numero}`)} />
          )}
          {!!titre.trim() && <Bouton label={t('Demander des devis par e-mail')} variante="secondaire" onPress={devis} />}
          {!!titre.trim() && (
            <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
              {t("L'e-mail est pré-rempli : envoyez-le à 2 ou 3 organismes pour comparer les prix.")}
            </Text>
          )}
        </>
      )}
      <ChampDate
        label={
          controle
            ? t('Prochain contrôle avant le')
            : papier?.categorie.startsWith('ADM')
              ? t("Date d'expiration")
              : papier?.categorie === 'ACH-GAR'
                ? t('Fin de garantie')
                : papier?.categorie === 'ACH-RET'
                  ? t('Retour possible jusqu’au')
                  : estEvenement
                    ? t("Date de l'événement")
                    : t('Échéance (à faire / à rendre pour le)')
        }
        valeur={date}
        onChange={setDate}
      />
      {categorie === 'CTL-CTV' && (
        <Text style={[styles.carteSousTitre, { color: couleurs.attention, paddingHorizontal: 4, marginTop: -8 }]}>{enjeuAlerte({ categorie, terminee: false } as Alerte)?.texte}</Text>
      )}
      {dateALire && (
        <Text style={{ color: couleurs.danger, paddingHorizontal: 4, marginTop: -8 }}>
          {papier?.categorie.startsWith('ADM')
            ? t('Date non lue sur le document : recopiez la date d’expiration (en bas de la page photo du passeport, ou au dos de la carte).')
            : t('Date non lue sur le document : indiquez-la.')}
        </Text>
      )}
      <ChoixRappel
        echeance={date}
        valeur={new Date(date.getTime() - rappel * 60000)}
        onChange={(d) => setRappel(Math.round((date.getTime() - d.getTime()) / 60000))}
        presets={controle ? PRESETS_CONTROLE : papier ? PRESETS_PAPIER : PRESETS_ALERTE}
      />
      {papier && (
        <Carte accent={couleurs.primaire}>
          <Text style={styles.carteSousTitre}>{t(papier.conseil)}</Text>
        </Carte>
      )}
      {controle && (
        <>
          <Choix<number>
            label={t('Répéter')}
            valeur={periodicite ?? 0}
            onChange={(v) => setPeriodicite(v || null)}
            options={[...PERIODICITES_CONTROLE.map((m) => ({ valeur: m, libelle: libellePeriodicite(m) })), { valeur: 0, libelle: t('Jamais') }]}
          />
          <Carte accent="#B91C1C">
            {regle && <Text style={styles.carteSousTitre}>{t(regle.regle)}</Text>}
            {depart.historique?.length ? (
              <View accessibilityLabel={t('Historique des contrôles')} style={{ gap: 2 }}>
                <Text style={[styles.carteSousTitre, { color: couleurs.texte, fontWeight: '600' }]}>{t('Historique')}</Text>
                {[...depart.historique].reverse().slice(0, 6).map((h) => {
                  const ecart = h.prevu ? -joursRestants(h.prevu, new Date(h.fait)) : 0;
                  return (
                    <View key={h.fait} style={[styles.ligne, { flexWrap: 'wrap', gap: 6 }]}>
                      <Text style={styles.carteSousTitre}>
                        ✓ {h.par ? t('{date} par {nom}', { date: formatDate(h.fait), nom: h.par }) : formatDate(h.fait)}
                        {h.organisme ? ` · ${h.organisme}` : ''}
                        {ecart > 0 ? ` · ${t('{n} j de retard', { n: ecart })}` : ''}
                      </Text>
                      {h.pv && (
                        <Pressable accessibilityRole="link" accessibilityLabel={t('Ouvrir le PV du {date}', { date: formatDate(h.fait) })} onPress={() => void ouvrirDocument(h.pv!)}>
                          <Text style={[styles.carteSousTitre, { color: couleurs.primaire, fontWeight: '600' }]}>{t('📎 PV')}</Text>
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </View>
            ) : (
              depart.dernierControle && <Text style={styles.carteSousTitre}>{t('Dernier contrôle le {date}.', { date: formatDate(depart.dernierControle) })}</Text>
            )}
            <Text style={[styles.carteSousTitre, { color: couleurs.texte }]}>
              {periodicite
                ? t('Quand le contrôle est fait, le suivant est planifié automatiquement ({periodicite}).', { periodicite: libellePeriodicite(periodicite).toLowerCase() })
                : t('Pas de répétition : choisissez une périodicité pour que le suivant soit planifié.')}
            </Text>
          </Carte>
        </>
      )}

      {estEvenement && (
        <>
          <Champ label={t('Lieu')} value={lieu} onChangeText={setLieu} placeholder={t('Mairie, salle, adresse…')} />
          <Champ
            label={t('Organisateurs (séparés par des virgules)')}
            value={organisateurs}
            onChangeText={setOrganisateurs}
            placeholder={t('Ex. Julie Martin, Marc Durand')}
          />
          {depart.dateLimiteReponse && (
            <Carte accent={couleurs.attention}>
              <Text style={styles.carteSousTitre}>{t('Réponse attendue avant le {date}', { date: formatDate(depart.dateLimiteReponse) })}</Text>
            </Carte>
          )}
          <Interrupteur label={t("Voir qui d'autre y va")} valeur={partager} onChange={setPartager} />
          {partager && (
            <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
              {pseudoManquant
                ? t('Renseignez un pseudo dans votre profil pour apparaître aux autres invités.')
                : t('Les autres invités qui ont activé cette option verront « {pseudo} » et vous verrez les leurs. Ni le lieu ni les noms des organisateurs ne sont envoyés.', {
                    pseudo: profil.pseudo || profil.prenom,
                  })}
            </Text>
          )}
          {autresInvites && (
            <Carte accent="#DB2777">
              <View style={styles.ligne}>
                <Ionicons name="people-outline" size={20} color="#DB2777" />
                <Text style={styles.carteTitre}>
                  {autresInvites.length === 0
                    ? t("Aucun autre invité sur l'app pour l'instant")
                    : t("{n} autre(s) invité(s) sur l'app", { n: autresInvites.length })}
                </Text>
              </View>
              {autresInvites.map((a, i) => (
                <Text key={i} style={styles.carteSousTitre}>
                  • {a.pseudo}
                </Text>
              ))}
            </Carte>
          )}
        </>
      )}

      {offrePossible && (
        <>
          <Titre>{t("Devis d'autres organismes")}</Titre>
          {domaineAccepte ? (
            <>
              <Interrupteur label={t('Recevoir des devis pour ce contrôle')} valeur={recevoirOffres} onChange={setRecevoirOffres} />
              {recevoirOffres && (
                <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
                  {t(
                    "Des organismes partenaires pourront vous proposer un devis avant le {date}. L'immatriculation n'est jamais transmise. Désactivez l'option à tout moment pour ne plus être contacté.",
                    { date: formatDate(date.toISOString()) },
                  )}
                </Text>
              )}
              {afficherOffres &&
                offres.map((o) => (
                  <Carte key={o.id} accent="#B91C1C">
                    <Text style={styles.carteTitre}>{o.titre}</Text>
                    <Text style={styles.carteSousTitre}>
                      {o.partenaire}
                      {o.demo ? ` · ${t('démo')}` : ''}
                    </Text>
                    <Text style={styles.carteSousTitre}>{o.argument}</Text>
                  </Carte>
                ))}
            </>
          ) : (
            <Carte>
              <Text style={styles.carteTitre}>{t('Recevoir des offres « {domaine} » ?', { domaine: libelleDomaine })}</Text>
              <Text style={[styles.carteSousTitre, { color: couleurs.texte, marginTop: 4 }]}>
                {texteConsentement([...domainesAcceptes(profil), domaine(categorie).code])}
              </Text>
              {profilComplet(profil) ? (
                <Bouton
                  label={t("J'accepte pour {domaine}", { domaine: libelleDomaine })}
                  onPress={async () => {
                    try {
                      await changerDomainesOffres(
                        { profil, contrats: tout.contrats, alertes: tout.alertes, enregistrerProfil, enregistrerContrat, enregistrerAlerte },
                        [...domainesAcceptes(profil), domaine(categorie).code],
                      );
                      setRecevoirOffres(true);
                      setMessage(null);
                    } catch {
                      setMessage(t('Serveur injoignable : réessayez plus tard.'));
                    }
                  }}
                />
              ) : (
                <Bouton label={t('Compléter mon profil (prénom, e-mail, code postal)')} variante="secondaire" onPress={() => router.push('/profil')} />
              )}
            </Carte>
          )}
        </>
      )}

      <Choix<Priorite>
        label={t('Priorité')}
        valeur={priorite}
        onChange={setPriorite}
        options={[
          { valeur: 'basse', libelle: t('Basse') },
          { valeur: 'normale', libelle: t('Normale') },
          { valeur: 'haute', libelle: t('Haute') },
        ]}
      />
      <Champ label={t('Notes')} value={notes} onChangeText={setNotes} multiline />
      <PartageEquipe
        espace={espace}
        societeId={societeId}
        valeur={partage}
        onChange={setPartage}
        auteur={existant?.auteur}
        service={service}
        onService={setService}
        responsable={responsable}
        onResponsable={setResponsable}
      />
      {existant && <SuiviMission alerte={existant} onDate={setDate} />}
      <Documents documents={documents} onRetirer={(d) => setDocuments((l) => l.filter((x) => x.id !== d.id))} />
      {existant && controle && periodicite && !existant.terminee ? (
        dateFait ? (
          <Carte accent={couleurs.succes}>
            <ChampDate label={t('Date du contrôle effectué')} valeur={dateFait} onChange={setDateFait} />
            {pv ? (
              <View style={styles.ligne}>
                <Text style={[styles.carteSousTitre, { flex: 1 }]} numberOfLines={1}>
                  {t('📎 PV joint : {nom}', { nom: pv.nom })}
                </Text>
                <Pressable hitSlop={10} accessibilityLabel={t('Retirer le PV')} onPress={() => setPv(null)}>
                  <Ionicons name="close-circle-outline" size={22} color={couleurs.texteDoux} />
                </Pressable>
              </View>
            ) : (
              <>
                {Platform.OS !== 'web' && <Bouton label={t('Photographier le PV')} variante="secondaire" onPress={() => joindrePv('photo')} />}
                <Bouton label={t('Joindre le PV (PDF ou photo)')} variante="secondaire" onPress={() => joindrePv('fichier')} />
              </>
            )}
            <Bouton label={t('Valider et planifier le suivant')} onPress={validerControle} />
          </Carte>
        ) : (
          <Bouton label={t('Contrôle effectué')} variante="secondaire" onPress={() => setDateFait(new Date())} />
        )
      ) : (
        existant && <Interrupteur label={t('Terminée')} valeur={terminee} onChange={setTerminee} />
      )}
      {message && <Text style={{ color: couleurs.texteDoux, paddingHorizontal: 4 }}>{message}</Text>}
      <AvertissementDoublons doublons={semblables.map((x) => ({ titre: x.titre, date: x.date }))} />
      {semblables.length > 0 && <Bouton label={t("Mettre à jour l'alerte existante")} onPress={mettreAJour} />}
      <Bouton
        label={semblables.length ? t('Enregistrer quand même') : t('Enregistrer')}
        variante={semblables.length ? 'secondaire' : undefined}
        onPress={enregistrer}
        desactive={!titre.trim()}
      />
      {Platform.OS !== 'web' && <Bouton label={t("Ajouter à l'agenda du téléphone (avec le document)")} variante="secondaire" onPress={versCalendrier} />}
      {!!titre.trim() && !terminee && <ExportAgenda evenement={evenementAlerte(construire())} />}
      {existant && <Bouton label={t('Supprimer')} variante="danger" onPress={supprimer} />}
    </Formulaire>
  );
}
