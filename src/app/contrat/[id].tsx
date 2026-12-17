import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useEffect, useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';

import { ChampDate } from '@/components/ChampDate';
import { ChoixCategorie } from '@/components/ChoixCategorie';
import { ChoixRappel, PRESETS_CONTRAT, rappelContratParDefaut } from '@/components/ChoixRappel';
import { ChoixSociete } from '@/components/LogoSociete';
import { BandeauEspace } from '@/components/SelecteurEspace';
import { confirmer } from '@/components/confirmer';
import { Documents } from '@/components/Documents';
import { PartageEquipe } from '@/components/PartageEquipe';
import { couleurs } from '@/components/theme';
import { Badge, Bouton, Carte, Champ, Choix, Formulaire, Interrupteur, styles, Titre } from '@/components/ui';
import { chargerOffres, retirerLeads, type Offre } from '@/lib/api';
import { brouillonCategorie, contratDepuisBrouillon } from '@/lib/brouillon';
import { ajouterAuCalendrier, lienEtNotes } from '@/lib/calendrier';
import { domainesAcceptes, offresAcceptees, profilComplet, texteConsentement } from '@/lib/consentement';
import { enjeuContrat } from '@/lib/enjeu';
import { dateLimiteResiliation, formatMontant } from '@/lib/contrats';
import { formatDate, libelleEcheance } from '@/lib/dates';
import { supprimerFichier } from '@/lib/documents';
import { t } from '@/lib/i18n';
import { domaine as infoDomaine, categorie as infoCategorie } from '@/lib/nomenclature';
import { changerDomainesOffres, synchroniserLead } from '@/lib/offres';
import { ExportAgenda } from '@/components/ExportAgenda';
import { evenementContrat } from '@/lib/ics';
import { retour } from '@/lib/navigation';
import { AvertissementDoublons } from '@/components/Doublons';
import { contratsSemblables, documentsEcartes, fusionner } from '@/lib/doublons';
import { useStore } from '@/lib/store';
import type { Contrat, DocumentJoint, Periodicite } from '@/lib/types';

function dansUnAn(d: Date) {
  const r = new Date(d);
  r.setFullYear(r.getFullYear() + 1);
  return r;
}

export default function FormulaireContrat() {
  const { id, categorie: categorieDemandee } = useLocalSearchParams<{ id: string; categorie?: string }>();
  const { tout, espaceActif, societeActive, societes, equipeDe, profil, brouillon, setBrouillon, enregistrerContrat, supprimerContrat, setNouveaute, enregistrerProfil, enregistrerAlerte } = useStore();
  const existant = tout.contrats.find((c) => c.id === id);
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
  const depart = existant ?? contratDepuisBrouillon(id === 'nouveau' ? (brouillon ?? (categorieDemandee ? brouillonCategorie(categorieDemandee, t(infoCategorie(categorieDemandee).libelle)) : null)) : null, espace, true);
  const [idNouveau] = useState(() => depart.id); // identifiant stable d'une nouvelle fiche

  const [nom, setNom] = useState(depart.nom);
  const [partenaire, setPartenaire] = useState(depart.partenaire);
  const [reference, setReference] = useState(depart.reference);
  const [montant, setMontant] = useState(depart.montant != null ? String(depart.montant).replace('.', ',') : '');
  const [periodicite, setPeriodicite] = useState<Periodicite>(depart.periodicite);
  const [dateDebut, setDateDebut] = useState(new Date(depart.dateDebut));
  const [aUneFin, setAUneFin] = useState(depart.dateFin != null);
  const [dateFin, setDateFin] = useState(depart.dateFin ? new Date(depart.dateFin) : dansUnAn(new Date()));
  const [preavis, setPreavis] = useState(depart.preavisJours);
  const [tacite, setTacite] = useState(depart.reconductionTacite);
  const [notes, setNotes] = useState(depart.notes);
  const [categorie, setCategorie] = useState(depart.categorie ?? 'DIV-AUT');
  const [documents, setDocuments] = useState<DocumentJoint[]>(depart.documents ?? []);
  const [recevoirOffres, setRecevoirOffres] = useState(depart.recevoirOffres ?? false);
  // Date du rappel choisie (null = 7 jours avant la date limite)
  const [rappel, setRappel] = useState<Date | null>(depart.dateRappel ? new Date(depart.dateRappel) : null);
  const [offres, setOffres] = useState<Offre[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => () => setBrouillon(null), [setBrouillon]);

  const comparable = infoCategorie(categorie).comparable;
  const domaineAccepte = offresAcceptees(profil, categorie);
  const libelleDomaine = t(infoDomaine(categorie).libelle);

  const afficherOffres = comparable && domaineAccepte && recevoirOffres;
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

  const montantNum = montant.trim() ? Number(montant.replace(/\s/g, '').replace(',', '.')) : null;
  const montantValide = montantNum === null || !isNaN(montantNum);

  const brouillonContrat: Contrat = {
    id: existant?.id ?? idNouveau,
    nom: nom.trim(),
    partenaire: partenaire.trim(),
    reference: reference.trim(),
    montant: montantNum,
    periodicite,
    dateDebut: dateDebut.toISOString(),
    dateFin: aUneFin ? dateFin.toISOString() : null,
    preavisJours: preavis,
    reconductionTacite: tacite,
    notes: notes.trim(),
    categorie,
    documents,
    recevoirOffres: comparable && domaineAccepte && recevoirOffres,
    dateRappel: rappel?.toISOString() ?? null,
    espace,
    societeId: espace === 'pro' ? societeId : undefined,
    partage,
    service: partage ? service || undefined : undefined,
    responsable: partage ? responsable || undefined : undefined,
    auteur: existant?.auteur,
    notificationId: existant?.notificationId,
  };
  const limite = dateLimiteResiliation(brouillonContrat);
  const enjeu = existant?.resiliationEnvoyeeLe ? null : enjeuContrat(brouillonContrat);
  const rappelEffectif = rappel ?? (limite ? rappelContratParDefaut(limite) : null);

  // Nouveau contrat qui ressemble à un contrat déjà enregistré (même fournisseur…)
  const semblables = existant || !nom.trim() ? [] : contratsSemblables(brouillonContrat, tout.contrats);
  const mettreAJour = async () => {
    const [garde, ...autres] = semblables;
    const maj = fusionner(autres.reduce((acc, x) => fusionner(acc, x), garde), brouillonContrat);
    await enregistrerContrat(maj);
    await synchroniserLead(maj, garde, profil);
    for (const x of autres) await supprimerContrat(x.id);
    documentsEcartes(semblables, maj).forEach(supprimerFichier);
    setNouveaute({ route: `/contrat/${maj.id}`, misAJour: true });
    retour();
  };

  const enregistrer = async () => {
    await enregistrerContrat(brouillonContrat);
    await synchroniserLead(brouillonContrat, existant, profil);
    retour();
  };

  const supprimer = async () => {
    if (!existant) return;
    if (await confirmer(t('Supprimer ce contrat ?'), existant.nom)) {
      if (existant.recevoirOffres) await retirerLeads(profil.appareilId, existant.id).catch(() => undefined);
      existant.documents?.forEach(supprimerFichier);
      await supprimerContrat(existant.id);
      retour();
    }
  };

  const versCalendrier = async () => {
    if (!limite) return;
    await enregistrerContrat(brouillonContrat);
    const { url, notes: n } = lienEtNotes(
      `/contrat/${brouillonContrat.id}`,
      `${t('Dernier jour pour résilier avant reconduction.')}\n${reference ? `${t('Réf. {reference}', { reference })}\n` : ''}${notes}`,
      documents,
    );
    const ok = await ajouterAuCalendrier({
      titre: t('Résilier « {nom} » ({partenaire})', { nom: nom.trim(), partenaire: partenaire.trim() || t('contrat') }),
      debut: limite,
      journeeEntiere: true,
      notes: n,
      url,
      rappelMinutesAvant: rappelEffectif ? Math.max(0, Math.round((limite.getTime() - rappelEffectif.getTime()) / 60000)) : undefined,
      espace,
    });
    setMessage(ok ? t('Date limite ajoutée au calendrier du téléphone (rappel 15 jours avant).') : t("Impossible d'accéder au calendrier."));
  };

  const optionsPreavis = [0, 30, 60, 90].includes(preavis) ? [0, 30, 60, 90] : [0, 30, 60, 90, preavis].sort((a, b) => a - b);

  return (
    <Formulaire>
      <Stack.Screen options={{ title: existant ? t('Modifier le contrat') : t('Nouveau contrat') }} />
      <BandeauEspace espace={espace} />
      {espace === 'pro' && <ChoixSociete valeur={societeId} onChange={changerSocieteFiche} />}
      {brouillon && !existant && (
        <Carte accent={couleurs.primaire}>
          <Text style={styles.carteSousTitre}>{t("Pré-rempli à partir du document. Vérifiez les dates et montants avant d'enregistrer.")}</Text>
        </Carte>
      )}
      <Champ label={t('Nom du contrat *')} value={nom} onChangeText={setNom} placeholder={t('Ex. Forfait mobile 100 Go')} autoFocus={!existant && !brouillon} />
      <ChoixCategorie valeur={categorie} onChange={setCategorie} natures={['contrat', 'rappel']} />
      <Champ label={t('Opérateur / fournisseur')} value={partenaire} onChangeText={setPartenaire} placeholder={t('Ex. Free, MAAF, EDF…')} />
      <Champ label={t('Référence')} value={reference} onChangeText={setReference} placeholder={t('N° de contrat ou de ligne')} />
      <Champ label={t('Montant (€)')} value={montant} onChangeText={setMontant} keyboardType="decimal-pad" placeholder="0,00" />
      <Choix<Periodicite>
        label={t('Périodicité')}
        valeur={periodicite}
        onChange={setPeriodicite}
        options={[
          { valeur: 'mensuel', libelle: t('Mensuel') },
          { valeur: 'trimestriel', libelle: t('Trimestriel') },
          { valeur: 'annuel', libelle: t('Annuel') },
          { valeur: 'unique', libelle: t('Paiement unique') },
        ]}
      />
      <ChampDate label={t('Date de début')} valeur={dateDebut} onChange={setDateDebut} avecHeure={false} />
      <Interrupteur label={t('Date de fin / échéance')} valeur={aUneFin} onChange={setAUneFin} />
      {aUneFin && (
        <>
          <ChampDate label={t('Date de fin / échéance')} valeur={dateFin} onChange={setDateFin} avecHeure={false} />
          <Choix<number>
            label={t('Préavis de résiliation')}
            valeur={preavis}
            onChange={setPreavis}
            options={optionsPreavis.map((j) => ({ valeur: j, libelle: j === 0 ? t('Aucun') : j % 30 === 0 ? t('{n} mois', { n: j / 30 }) : t('{n} jours', { n: j }) }))}
          />
          <Interrupteur label={t('Reconduction tacite')} valeur={tacite} onChange={setTacite} />
          {limite && (
            <Carte accent={couleurs.attention}>
              <Text style={styles.carteTitre}>{t('À résilier avant le {date}', { date: formatDate(limite.toISOString()) })}</Text>
              <Text style={styles.carteSousTitre}>{libelleEcheance(limite.toISOString())}</Text>
              {enjeu && <Text style={[styles.carteSousTitre, { color: couleurs.attention, fontWeight: '600' }]}>{enjeu.texte}</Text>}
              <ChoixRappel
                echeance={limite}
                valeur={rappelEffectif!}
                onChange={(d) => setRappel(Math.abs(d.getTime() - rappelContratParDefaut(limite).getTime()) < 60_000 ? null : d)}
                presets={PRESETS_CONTRAT}
                libelleEcheance={t('la date limite')}
              />
              {Platform.OS !== 'web' && <Bouton label={t('Ajouter au calendrier du téléphone')} variante="secondaire" onPress={versCalendrier} />}
              <ExportAgenda evenement={evenementContrat(brouillonContrat)} />
            </Carte>
          )}
        </>
      )}

      {comparable && (
        <>
          <Titre>{t('Offres concurrentes')}</Titre>
          {domaineAccepte ? (
            <>
              <Interrupteur label={t('Recevoir des offres pour remplacer ce contrat')} valeur={recevoirOffres} onChange={setRecevoirOffres} />
              {recevoirOffres && (
                <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
                  {limite
                    ? t("Des partenaires pourront vous contacter avant le {date}. Désactivez l'option à tout moment pour ne plus être contacté.", {
                        date: formatDate(limite.toISOString()),
                      })
                    : t("Des partenaires pourront vous contacter avant le terme du contrat. Désactivez l'option à tout moment pour ne plus être contacté.")}
                </Text>
              )}
            </>
          ) : (
            <Carte>
              <Text style={styles.carteTitre}>{t('Recevoir des offres « {domaine} » ?', { domaine: libelleDomaine })}</Text>
              <Text style={[styles.carteSousTitre, { color: couleurs.texte, marginTop: 4 }]}>
                {texteConsentement([...domainesAcceptes(profil), infoDomaine(categorie).code])}
              </Text>
              {profilComplet(profil) ? (
                <Bouton
                  label={t("J'accepte pour {domaine}", { domaine: libelleDomaine })}
                  onPress={async () => {
                    try {
                      await changerDomainesOffres(
                        { profil, contrats: tout.contrats, alertes: tout.alertes, enregistrerProfil, enregistrerContrat, enregistrerAlerte },
                        [...domainesAcceptes(profil), infoDomaine(categorie).code],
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
          {(afficherOffres ? offres : []).map((o) => (
            <Carte key={o.id} accent={couleurs.succes} onPress={o.lien ? () => Linking.openURL(o.lien!) : undefined}>
              <View style={styles.ligne}>
                <Text style={[styles.carteTitre, { flex: 1 }]}>{o.titre}</Text>
                {o.demo && <Badge texte={t('Démo')} couleur={couleurs.texteDoux} />}
              </View>
              <Text style={styles.carteSousTitre}>
                {o.partenaire}
                {o.prixMensuel != null ? ` · ${t('{prix}/mois', { prix: formatMontant(o.prixMensuel) })}` : ''}
              </Text>
              <Text style={styles.carteSousTitre}>{o.argument}</Text>
            </Carte>
          ))}
        </>
      )}

      <Champ label={t('Notes')} value={notes} onChangeText={setNotes} multiline placeholder={t('Conditions, contacts, garanties…')} />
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
      <Documents documents={documents} onRetirer={(d) => setDocuments((l) => l.filter((x) => x.id !== d.id))} />
      {message && <Text style={{ color: couleurs.texteDoux, paddingHorizontal: 4 }}>{message}</Text>}
      {existant && (
        <>
          <Titre>{t('Résilier')}</Titre>
          {existant.resiliationEnvoyeeLe ? (
            <Carte accent={couleurs.succes}>
              <Text style={styles.carteTitre}>{t('Résiliation envoyée le {date}', { date: formatDate(existant.resiliationEnvoyeeLe) })}</Text>
              <Text style={styles.carteSousTitre}>{t('Pensez à vérifier que vous avez reçu la confirmation.')}</Text>
            </Carte>
          ) : null}
          <Bouton
            label={existant.resiliationEnvoyeeLe ? t('Revoir la lettre de résiliation') : t('Préparer la lettre de résiliation')}
            variante="secondaire"
            onPress={async () => {
              if (nom.trim() && montantValide) await enregistrerContrat(brouillonContrat);
              router.push(`/resiliation/${existant.id}`);
            }}
          />
        </>
      )}
      <AvertissementDoublons doublons={semblables.map((x) => ({ titre: x.nom, date: x.dateFin }))} />
      {semblables.length > 0 && <Bouton label={t('Mettre à jour le contrat existant')} onPress={mettreAJour} desactive={!montantValide} />}
      <Bouton
        label={semblables.length ? t('Enregistrer quand même') : t('Enregistrer')}
        variante={semblables.length ? 'secondaire' : undefined}
        onPress={enregistrer}
        desactive={!nom.trim() || !montantValide}
      />
      {existant && <Bouton label={t('Supprimer')} variante="danger" onPress={supprimer} />}
    </Formulaire>
  );
}
