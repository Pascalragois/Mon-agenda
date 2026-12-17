import { useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useEffect, useState } from 'react';
import { Platform, Text } from 'react-native';

import { ChampDate } from '@/components/ChampDate';
import { ChoixCategorie } from '@/components/ChoixCategorie';
import { ChoixSociete } from '@/components/LogoSociete';
import { BandeauEspace } from '@/components/SelecteurEspace';
import { Documents } from '@/components/Documents';
import { PartageEquipe } from '@/components/PartageEquipe';
import { confirmer } from '@/components/confirmer';
import { couleurs } from '@/components/theme';
import { Bouton, Champ, Choix, Formulaire } from '@/components/ui';
import { ajouterAuCalendrier, lienEtNotes } from '@/lib/calendrier';
import { notesDepuisExtraction } from '@/lib/brouillon';
import { depuisDateExtraite, nouvelId } from '@/lib/dates';
import { t } from '@/lib/i18n';
import { supprimerFichier } from '@/lib/documents';
import type { DocumentJoint } from '@/lib/types';
import { ExportAgenda } from '@/components/ExportAgenda';
import { evenementRendezVous } from '@/lib/ics';
import { retour } from '@/lib/navigation';
import { useStore } from '@/lib/store';

function dateParDefaut() {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return d;
}

export default function FormulaireRendezVous() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tout, espaceActif, societeActive, societes, equipeDe, brouillon: b, setBrouillon, enregistrerRendezVous, supprimerRendezVous } = useStore();
  const existant = tout.rendezVous.find((r) => r.id === id);
  const espace = existant?.espace ?? espaceActif;
  const [societeId, setSocieteId] = useState(existant?.societeId ?? (id === 'nouveau' ? b?.societeId : undefined) ?? societeActive ?? societes[0]?.id);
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
  const brouillon = !existant && id === 'nouveau' ? b : null;
  const e = brouillon?.extraction;

  const [titre, setTitre] = useState(existant?.titre ?? e?.titre ?? '');
  const [date, setDate] = useState(existant ? new Date(existant.date) : (depuisDateExtraite(e?.date) ?? dateParDefaut()));
  const [categorie, setCategorie] = useState(existant?.categorie ?? e?.categorie ?? 'DIV-AUT');
  const [documents, setDocuments] = useState<DocumentJoint[]>(existant?.documents ?? (brouillon?.document ? [brouillon.document] : []));
  useEffect(() => () => setBrouillon(null), [setBrouillon]);
  const [duree, setDuree] = useState(existant?.dureeMinutes ?? 60);
  const [lieu, setLieu] = useState(existant?.lieu ?? e?.lieu ?? '');
  const [contact, setContact] = useState(existant?.contact ?? '');
  const [notes, setNotes] = useState(existant?.notes ?? (e ? notesDepuisExtraction(e) : ''));
  const [rappel, setRappel] = useState<number | null>(existant ? existant.rappelMinutes : 30);

  const [idNouveau] = useState(nouvelId);
  const [message, setMessage] = useState<string | null>(null);

  const construire = () => ({
      id: existant?.id ?? idNouveau,
      titre: titre.trim(),
      date: date.toISOString(),
      dureeMinutes: duree,
      lieu: lieu.trim(),
      contact: contact.trim(),
      notes: notes.trim(),
      rappelMinutes: rappel,
      categorie,
      documents,
      espace,
      societeId: espace === 'pro' ? societeId : undefined,
      partage,
      service: partage ? service || undefined : undefined,
      responsable: partage ? responsable || undefined : undefined,
      auteur: existant?.auteur,
      notificationId: existant?.notificationId,
  });

  const enregistrer = async () => {
    await enregistrerRendezVous(construire());
    retour();
  };

  const versCalendrier = async () => {
    const rdv = construire();
    await enregistrerRendezVous(rdv);
    const { url, notes: n } = lienEtNotes(`/rendez-vous/${rdv.id}`, rdv.notes, rdv.documents);
    const ok = await ajouterAuCalendrier({
      titre: rdv.titre,
      debut: new Date(rdv.date),
      fin: new Date(new Date(rdv.date).getTime() + rdv.dureeMinutes * 60000),
      lieu: rdv.lieu || undefined,
      notes: n,
      url,
      rappelMinutesAvant: rdv.rappelMinutes ?? undefined,
      espace,
    });
    setMessage(ok ? t("Ajouté à l'agenda du téléphone.") : t("Impossible d'accéder au calendrier."));
  };

  const supprimer = async () => {
    if (!existant) return;
    if (await confirmer(t('Supprimer ce rendez-vous ?'), existant.titre)) {
      existant.documents?.forEach(supprimerFichier);
      await supprimerRendezVous(existant.id);
      retour();
    }
  };

  return (
    <Formulaire>
      <Stack.Screen options={{ title: existant ? t('Modifier le rendez-vous') : t('Nouveau rendez-vous') }} />
      <BandeauEspace espace={espace} />
      {espace === 'pro' && <ChoixSociete valeur={societeId} onChange={changerSocieteFiche} />}
      <Champ label={t('Titre *')} value={titre} onChangeText={setTitre} placeholder={t('Ex. Visite client Dupont')} autoFocus={!existant && !brouillon} />
      <ChoixCategorie valeur={categorie} onChange={setCategorie} />
      <ChampDate label={t('Date et heure')} valeur={date} onChange={setDate} />
      <Choix<number>
        label={t('Durée')}
        valeur={duree}
        onChange={setDuree}
        options={[
          { valeur: 30, libelle: t('30 min') },
          { valeur: 60, libelle: t('1 h') },
          { valeur: 90, libelle: t('1 h 30') },
          { valeur: 120, libelle: t('2 h') },
          { valeur: 240, libelle: t('½ journée') },
        ]}
      />
      <Champ label={t('Lieu')} value={lieu} onChangeText={setLieu} placeholder={t('Adresse ou visio')} />
      <Champ label={t('Contact')} value={contact} onChangeText={setContact} placeholder={t('Nom, téléphone…')} />
      <Choix<number | null>
        label={t('Rappel')}
        valeur={rappel}
        onChange={setRappel}
        options={[
          { valeur: null, libelle: t('Aucun') },
          { valeur: 15, libelle: t('15 min avant') },
          { valeur: 30, libelle: t('30 min avant') },
          { valeur: 60, libelle: t('1 h avant') },
          { valeur: 1440, libelle: t('La veille') },
        ]}
      />
      <Champ label={t('Notes')} value={notes} onChangeText={setNotes} multiline placeholder={t('Ordre du jour, documents à apporter…')} />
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
      <Bouton label={t('Enregistrer')} onPress={enregistrer} desactive={!titre.trim()} />
      {Platform.OS !== 'web' && (
        <Bouton label={t("Ajouter à l'agenda du téléphone (avec le document)")} variante="secondaire" onPress={versCalendrier} desactive={!titre.trim()} />
      )}
      {!!titre.trim() && <ExportAgenda evenement={evenementRendezVous(construire())} />}
      {existant && <Bouton label={t('Supprimer')} variante="danger" onPress={supprimer} />}
    </Formulaire>
  );
}
