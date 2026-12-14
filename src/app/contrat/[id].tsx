import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useEffect, useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';

import { ChampDate } from '@/components/ChampDate';
import { ChoixCategorie } from '@/components/ChoixCategorie';
import { BandeauEspace } from '@/components/SelecteurEspace';
import { confirmer } from '@/components/confirmer';
import { Documents } from '@/components/Documents';
import { couleurs } from '@/components/theme';
import { Badge, Bouton, Carte, Champ, Choix, Formulaire, Interrupteur, styles, Titre } from '@/components/ui';
import { chargerOffres, envoyerLead, retirerLeads, type Offre } from '@/lib/api';
import { notesDepuisExtraction } from '@/lib/brouillon';
import { ajouterAuCalendrier, lienEtNotes } from '@/lib/calendrier';
import { consentementAJour, nouveauConsentement, TEXTE_CONSENTEMENT } from '@/lib/consentement';
import { dateLimiteResiliation, formatMontant } from '@/lib/contrats';
import { depuisDateExtraite, formatDate, joursAvant, libelleEcheance, nouvelId } from '@/lib/dates';
import { supprimerFichier } from '@/lib/documents';
import { categorie as infoCategorie } from '@/lib/nomenclature';
import { useStore } from '@/lib/store';
import type { Brouillon, Contrat, DocumentJoint, Periodicite, Profil } from '@/lib/types';

function dansUnAn(d: Date) {
  const r = new Date(d);
  r.setFullYear(r.getFullYear() + 1);
  return r;
}

function initial(existant: Contrat | undefined, brouillon: Brouillon | null): Contrat {
  if (existant) return existant;
  const e = brouillon?.extraction;
  const c = e?.contrat;
  const debut = depuisDateExtraite(c?.date_debut) ?? new Date();
  let fin = depuisDateExtraite(c?.date_fin);
  const limite = depuisDateExtraite(c?.date_limite_resiliation);
  let preavis = c?.preavis_jours ?? null;
  if (preavis == null && fin && limite) preavis = Math.max(0, joursAvant(fin.toISOString()) - joursAvant(limite.toISOString()));
  if (!fin && limite) {
    fin = limite;
    preavis = 0;
  }
  return {
    id: nouvelId(),
    nom: e?.titre ?? '',
    partenaire: c?.partenaire ?? '',
    reference: c?.reference ?? '',
    montant: c?.montant ?? null,
    periodicite: c?.periodicite ?? 'mensuel',
    dateDebut: debut.toISOString(),
    dateFin: (fin ?? (brouillon ? null : dansUnAn(new Date())))?.toISOString() ?? null,
    preavisJours: preavis ?? 30,
    reconductionTacite: c?.reconduction_tacite ?? true,
    notes: e ? notesDepuisExtraction(e) : '',
    categorie: e?.categorie ?? 'TEL-MOB',
    documents: brouillon ? [brouillon.document] : [],
    recevoirOffres: false,
  };
}

const profilComplet = (p: Profil) => !!(p.prenom && p.email && /^\d{5}$/.test(p.codePostal));

export default function FormulaireContrat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tout, espaceActif, profil, brouillon, setBrouillon, enregistrerContrat, supprimerContrat, enregistrerProfil } = useStore();
  const existant = tout.contrats.find((c) => c.id === id);
  const espace = existant?.espace ?? espaceActif;
  const depart = initial(existant, id === 'nouveau' ? brouillon : null);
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
  const [offres, setOffres] = useState<Offre[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => () => setBrouillon(null), [setBrouillon]);

  const comparable = infoCategorie(categorie).comparable;

  const afficherOffres = comparable && recevoirOffres;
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
    recevoirOffres: comparable && recevoirOffres,
    espace,
    notificationId: existant?.notificationId,
  };
  const limite = dateLimiteResiliation(brouillonContrat);

  const enregistrer = async () => {
    await enregistrerContrat(brouillonContrat);
    try {
      if (brouillonContrat.recevoirOffres) await envoyerLead(brouillonContrat, profil);
      else if (existant?.recevoirOffres) await retirerLeads(profil.appareilId, existant.id);
    } catch (e) {
      console.warn('Synchronisation des offres impossible', e);
    }
    router.back();
  };

  const supprimer = async () => {
    if (!existant) return;
    if (await confirmer('Supprimer ce contrat ?', existant.nom)) {
      if (existant.recevoirOffres) await retirerLeads(profil.appareilId, existant.id).catch(() => undefined);
      existant.documents?.forEach(supprimerFichier);
      await supprimerContrat(existant.id);
      router.back();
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
      rappelJoursAvant: 15,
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
              <Text style={styles.carteSousTitre}>
                {libelleEcheance(limite.toISOString())} · une notification vous sera envoyée 7 jours avant.
              </Text>
              {Platform.OS !== 'web' && <Bouton label="Ajouter au calendrier du téléphone" variante="secondaire" onPress={versCalendrier} />}
            </Carte>
          )}
        </>
      )}

      {comparable && (
        <>
          <Titre>Offres concurrentes</Titre>
          <Interrupteur
            label="Recevoir des offres pour remplacer ce contrat"
            valeur={recevoirOffres}
            onChange={(v) => {
              setMessage(null);
              if (v && !consentementAJour(profil)) {
                setMessage('Donnez votre accord ci-dessous pour activer cette option.');
                return;
              }
              setRecevoirOffres(v);
            }}
          />
          {!consentementAJour(profil) && (
            <Carte>
              <Text style={[styles.carteSousTitre, { color: couleurs.texte }]}>{TEXTE_CONSENTEMENT}</Text>
              {profilComplet(profil) ? (
                <Bouton
                  label="J'accepte"
                  onPress={async () => {
                    await enregistrerProfil({ ...profil, consentementOffres: nouveauConsentement() });
                    setRecevoirOffres(true);
                    setMessage(null);
                  }}
                />
              ) : (
                <Bouton label="Compléter mon profil (prénom, e-mail, code postal)" variante="secondaire" onPress={() => router.push('/profil')} />
              )}
            </Carte>
          )}
          {recevoirOffres && (
            <Text style={[styles.carteSousTitre, { paddingHorizontal: 4 }]}>
              Des partenaires pourront vous contacter avant le {limite ? formatDate(limite.toISOString()) : 'terme du contrat'}.
              Désactivez l&apos;option à tout moment pour ne plus être contacté.
            </Text>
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
      <Documents documents={documents} onRetirer={(d) => setDocuments((l) => l.filter((x) => x.id !== d.id))} />
      {message && <Text style={{ color: couleurs.texteDoux, paddingHorizontal: 4 }}>{message}</Text>}
      <Bouton label="Enregistrer" onPress={enregistrer} desactive={!nom.trim() || !montantValide} />
      {existant && <Bouton label="Supprimer" variante="danger" onPress={supprimer} />}
    </Formulaire>
  );
}
