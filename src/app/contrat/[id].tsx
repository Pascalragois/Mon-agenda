import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useEffect, useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';

import { ChampDate } from '@/components/ChampDate';
import { ChoixCategorie } from '@/components/ChoixCategorie';
import { ChoixRappel, PRESETS_CONTRAT, rappelContratParDefaut } from '@/components/ChoixRappel';
import { BandeauEspace } from '@/components/SelecteurEspace';
import { confirmer } from '@/components/confirmer';
import { Documents } from '@/components/Documents';
import { PartageEquipe } from '@/components/PartageEquipe';
import { couleurs } from '@/components/theme';
import { Badge, Bouton, Carte, Champ, Choix, Formulaire, Interrupteur, styles, Titre } from '@/components/ui';
import { chargerOffres, retirerLeads, type Offre } from '@/lib/api';
import { contratDepuisBrouillon } from '@/lib/brouillon';
import { ajouterAuCalendrier, lienEtNotes } from '@/lib/calendrier';
import { domainesAcceptes, offresAcceptees, profilComplet, texteConsentement } from '@/lib/consentement';
import { dateLimiteResiliation, formatMontant } from '@/lib/contrats';
import { formatDate, libelleEcheance } from '@/lib/dates';
import { supprimerFichier } from '@/lib/documents';
import { domaine as infoDomaine, categorie as infoCategorie } from '@/lib/nomenclature';
import { changerDomainesOffres, synchroniserLead } from '@/lib/offres';
import { ExportAgenda } from '@/components/ExportAgenda';
import { evenementContrat } from '@/lib/ics';
import { retour } from '@/lib/navigation';
import { useStore } from '@/lib/store';
import type { Contrat, DocumentJoint, Periodicite } from '@/lib/types';

function dansUnAn(d: Date) {
  const r = new Date(d);
  r.setFullYear(r.getFullYear() + 1);
  return r;
}

export default function FormulaireContrat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tout, espaceActif, equipe, profil, brouillon, setBrouillon, enregistrerContrat, supprimerContrat, enregistrerProfil, enregistrerAlerte } = useStore();
  const existant = tout.contrats.find((c) => c.id === id);
  const espace = existant?.espace ?? espaceActif;
  const [partage, setPartage] = useState(existant?.partage ?? (espace === 'pro' && !!equipe));
  const [service, setService] = useState(existant?.service ?? equipe?.mesServices[0] ?? '');
  const [responsable, setResponsable] = useState(existant?.responsable ?? equipe?.pseudo ?? '');
  const depart = existant ?? contratDepuisBrouillon(id === 'nouveau' ? brouillon : null, espace, true);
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
  const libelleDomaine = infoDomaine(categorie).libelle;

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
    partage,
    service: partage ? service || undefined : undefined,
    responsable: partage ? responsable || undefined : undefined,
    auteur: existant?.auteur,
    notificationId: existant?.notificationId,
  };
  const limite = dateLimiteResiliation(brouillonContrat);
  const rappelEffectif = rappel ?? (limite ? rappelContratParDefaut(limite) : null);

  const enregistrer = async () => {
    await enregistrerContrat(brouillonContrat);
    await synchroniserLead(brouillonContrat, existant, profil);
    retour();
  };

  const supprimer = async () => {
    if (!existant) return;
    if (await confirmer('Supprimer ce contrat ?', existant.nom)) {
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
      `Dernier jour pour résilier avant reconduction.\n${reference ? `Réf. ${reference}\n` : ''}${notes}`,
      documents,
    );
    const ok = await ajouterAuCalendrier({
      titre: `Résilier « ${nom.trim()} » (${partenaire.trim() || 'contrat'})`,
      debut: limite,
      journeeEntiere: true,
      notes: n,
      url,
      rappelMinutesAvant: rappelEffectif ? Math.max(0, Math.round((limite.getTime() - rappelEffectif.getTime()) / 60000)) : undefined,
      espace,
    });
    setMessage(ok ? 'Date limite ajoutée au calendrier du téléphone (rappel 15 jours avant).' : "Impossible d'accéder au calendrier.");
  };

  const optionsPreavis = [0, 30, 60, 90].includes(preavis) ? [0, 30, 60, 90] : [0, 30, 60, 90, preavis].sort((a, b) => a - b);

  return (
    <Formulaire>
      <Stack.Screen options={{ title: existant ? 'Modifier le contrat' : 'Nouveau contrat' }} />
      <BandeauEspace espace={espace} />
      {brouillon && !existant && (
        <Carte accent={couleurs.primaire}>
          <Text style={styles.carteSousTitre}>Pré-rempli à partir du document. Vérifiez les dates et montants avant d&apos;enregistrer.</Text>
        </Carte>
      )}
      <Champ label="Nom du contrat *" value={nom} onChangeText={setNom} placeholder="Ex. Forfait mobile 100 Go" autoFocus={!existant && !brouillon} />
      <ChoixCategorie valeur={categorie} onChange={setCategorie} natures={['contrat', 'rappel']} />
      <Champ label="Opérateur / fournisseur" value={partenaire} onChangeText={setPartenaire} placeholder="Ex. Free, MAAF, EDF…" />
      <Champ label="Référence" value={reference} onChangeText={setReference} placeholder="N° de contrat ou de ligne" />
      <Champ label="Montant (€)" value={montant} onChangeText={setMontant} keyboardType="decimal-pad" placeholder="0,00" />
      <Choix<Periodicite>
        label="Périodicité"
        valeur={periodicite}
        onChange={setPeriodicite}
        options={[
          { valeur: 'mensuel', libelle: 'Mensuel' },
          { valeur: 'trimestriel', libelle: 'Trimestriel' },
          { valeur: 'annuel', libelle: 'Annuel' },
          { valeur: 'unique', libelle: 'Paiement unique' },
        ]}
      />
      <ChampDate label="Date de début" valeur={dateDebut} onChange={setDateDebut} avecHeure={false} />
      <Interrupteur label="Date de fin / échéance" valeur={aUneFin} onChange={setAUneFin} />
      {aUneFin && (
        <>
          <ChampDate label="Date de fin / échéance" valeur={dateFin} onChange={setDateFin} avecHeure={false} />
          <Choix<number>
            label="Préavis de résiliation"
            valeur={preavis}
            onChange={setPreavis}
            options={optionsPreavis.map((j) => ({ valeur: j, libelle: j === 0 ? 'Aucun' : j % 30 === 0 ? `${j / 30} mois` : `${j} jours` }))}
          />
          <Interrupteur label="Reconduction tacite" valeur={tacite} onChange={setTacite} />
          {limite && (
            <Carte accent={couleurs.attention}>
              <Text style={styles.carteTitre}>À résilier avant le {formatDate(limite.toISOString())}</Text>
              <Text style={styles.carteSousTitre}>{libelleEcheance(limite.toISOString())}</Text>
              <ChoixRappel
                echeance={limite}
                valeur={rappelEffectif!}
                onChange={(d) => setRappel(Math.abs(d.getTime() - rappelContratParDefaut(limite).getTime()) < 60_000 ? null : d)}
                presets={PRESETS_CONTRAT}
                libelleEcheance="la date limite"
              />
              {Platform.OS !== 'web' && <Bouton label="Ajouter au calendrier du téléphone" variante="secondaire" onPress={versCalendrier} />}
              <ExportAgenda evenement={evenementContrat(brouillonContrat)} />
            </Carte>
          )}
        </>
      )}

      {comparable && (
        <>
          <Titre>Offres concurrentes</Titre>
          {domaineAccepte ? (
            <>
              <Interrupteur label="Recevoir des offres pour remplacer ce contrat" valeur={recevoirOffres} onChange={setRecevoirOffres} />
              {recevoirOffres && (
                <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
                  Des partenaires pourront vous contacter avant le {limite ? formatDate(limite.toISOString()) : 'terme du contrat'}.
                  Désactivez l&apos;option à tout moment pour ne plus être contacté.
                </Text>
              )}
            </>
          ) : (
            <Carte>
              <Text style={styles.carteTitre}>Recevoir des offres « {libelleDomaine} » ?</Text>
              <Text style={[styles.carteSousTitre, { color: couleurs.texte, marginTop: 4 }]}>
                {texteConsentement([...domainesAcceptes(profil), infoDomaine(categorie).code])}
              </Text>
              {profilComplet(profil) ? (
                <Bouton
                  label={`J'accepte pour ${libelleDomaine}`}
                  onPress={async () => {
                    try {
                      await changerDomainesOffres(
                        { profil, contrats: tout.contrats, alertes: tout.alertes, enregistrerProfil, enregistrerContrat, enregistrerAlerte },
                        [...domainesAcceptes(profil), infoDomaine(categorie).code],
                      );
                      setRecevoirOffres(true);
                      setMessage(null);
                    } catch {
                      setMessage('Serveur injoignable : réessayez plus tard.');
                    }
                  }}
                />
              ) : (
                <Bouton label="Compléter mon profil (prénom, e-mail, code postal)" variante="secondaire" onPress={() => router.push('/profil')} />
              )}
            </Carte>
          )}
          {(afficherOffres ? offres : []).map((o) => (
            <Carte key={o.id} accent={couleurs.succes} onPress={o.lien ? () => Linking.openURL(o.lien!) : undefined}>
              <View style={styles.ligne}>
                <Text style={[styles.carteTitre, { flex: 1 }]}>{o.titre}</Text>
                {o.demo && <Badge texte="Démo" couleur={couleurs.texteDoux} />}
              </View>
              <Text style={styles.carteSousTitre}>
                {o.partenaire}
                {o.prixMensuel != null ? ` · ${formatMontant(o.prixMensuel)}/mois` : ''}
              </Text>
              <Text style={styles.carteSousTitre}>{o.argument}</Text>
            </Carte>
          ))}
        </>
      )}

      <Champ label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Conditions, contacts, garanties…" />
      <PartageEquipe
        espace={espace}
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
          <Titre>Résilier</Titre>
          {existant.resiliationEnvoyeeLe ? (
            <Carte accent={couleurs.succes}>
              <Text style={styles.carteTitre}>Résiliation envoyée le {formatDate(existant.resiliationEnvoyeeLe)}</Text>
              <Text style={styles.carteSousTitre}>Pensez à vérifier que vous avez reçu la confirmation.</Text>
            </Carte>
          ) : null}
          <Bouton
            label={existant.resiliationEnvoyeeLe ? 'Revoir la lettre de résiliation' : 'Préparer la lettre de résiliation'}
            variante="secondaire"
            onPress={async () => {
              if (nom.trim() && montantValide) await enregistrerContrat(brouillonContrat);
              router.push(`/resiliation/${existant.id}`);
            }}
          />
        </>
      )}
      <Bouton label="Enregistrer" onPress={enregistrer} desactive={!nom.trim() || !montantValide} />
      {existant && <Bouton label="Supprimer" variante="danger" onPress={supprimer} />}
    </Formulaire>
  );
}
