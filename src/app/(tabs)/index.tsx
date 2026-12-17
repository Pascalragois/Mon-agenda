import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { PastilleCategorie } from '@/components/ChoixCategorie';
import { ZoneCapture } from '@/components/ZoneCapture';
import { LogoSociete, SocieteSiGroupe } from '@/components/LogoSociete';
import { ouvrirMenuEspace, useMenuEspaceUtile } from '@/components/MenuEspace';
import { couleurs } from '@/components/theme';
import { Carte, styles } from '@/components/ui';
import { elementsAgenda, type ElementAgenda } from '@/lib/agenda';
import { domainesAcceptes, libellesDomaines } from '@/lib/consentement';
import { formatDate, formatDateHeure, formatHeure } from '@/lib/dates';
import { locale, t } from '@/lib/i18n';
import { domaine, ESPACES } from '@/lib/nomenclature';
import { phraseResume, resumeJour, resumeVide } from '@/lib/resume';
import { useStore } from '@/lib/store';
import { useCourrielsRecus } from '@/lib/courriels';
import { bilanAnnee, bilanVide } from '@/lib/enjeu';
import { etatDossier, lienPapier, type EtatDossier } from '@/lib/dossier';
import { BarreProgression } from '@/components/BarreProgression';
import { formatMontant } from '@/lib/contrats';

/** duJour : élément d'aujourd'hui, seule l'heure est utile. */
function LigneAgenda({ e, duJour = false }: { e: ElementAgenda; duJour?: boolean }) {
  return (
    <Carte accent={domaine(e.categorie).couleur} onPress={() => router.push(e.route)}>
      <View style={styles.ligne}>
        <Text style={[styles.carteTitre, { flex: 1 }]} numberOfLines={1}>
          {e.titre}
        </Text>
        {e.nbDocuments > 0 && <Ionicons name="attach" size={18} color={couleurs.primaire} />}
        {e.partage && <Ionicons name="people-outline" size={16} color="#0F766E" accessibilityLabel={t('Partagé')} />}
        {!!e.pour && <Text style={[styles.carteSousTitre, { fontSize: 12 }]}>{t('pour {nom}', { nom: e.pour })}</Text>}
      </View>
      <View style={[styles.ligne, { justifyContent: 'space-between' }]}>
        <View style={[styles.ligne, { gap: 8, flexShrink: 1 }]}>
          <SocieteSiGroupe societeId={e.societeId} />
          <PastilleCategorie code={e.categorie} />
        </View>
        <Text style={styles.carteSousTitre}>
          {duJour ? (e.journeeEntiere ? t('Toute la journée') : formatHeure(e.date)) : e.journeeEntiere ? formatDate(e.date) : formatDateHeure(e.date)}
        </Text>
      </View>
    </Carte>
  );
}

/** La fiche qu'on vient d'ajouter, en haut de l'accueil : on voit tout de suite l'échéance et le rappel. */
function CarteNouveaute({ e, rappel, misAJour, onFermer }: { e: ElementAgenda; rappel: string | null; misAJour?: boolean; onFermer: () => void }) {
  return (
    <Carte accent={couleurs.succes} onPress={() => router.push(e.route)}>
      <View style={styles.ligne}>
        <Ionicons name="checkmark-circle" size={22} color={couleurs.succes} />
        <Text style={[styles.carteSousTitre, { flex: 1, color: couleurs.succes, fontWeight: '700' }]}>{misAJour ? t('Rappel mis à jour') : t('Ajouté à vos rappels')}</Text>
        <Pressable onPress={onFermer} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Fermer')}>
          <Ionicons name="close" size={20} color={couleurs.texteDoux} />
        </Pressable>
      </View>
      <Text style={{ fontSize: 19, fontWeight: '700', color: couleurs.texte, marginTop: 6 }} numberOfLines={2}>
        {e.titre}
      </Text>
      <View style={[styles.ligne, { gap: 8 }]}>
        <SocieteSiGroupe societeId={e.societeId} />
        <PastilleCategorie code={e.categorie} />
      </View>
      <View style={[styles.ligne, { marginTop: 8 }]}>
        <Ionicons name="calendar-outline" size={18} color={couleurs.texte} />
        <Text style={[styles.carteTitre, { flex: 1 }]}>{e.journeeEntiere ? formatDate(e.date) : formatDateHeure(e.date)}</Text>
      </View>
      {rappel && (
        <View style={styles.ligne}>
          <Ionicons name="notifications-outline" size={18} color={couleurs.texteDoux} />
          <Text style={[styles.carteSousTitre, { flex: 1 }]}>{t('Je vous préviens le {date}', { date: rappel })}</Text>
        </View>
      )}
    </Carte>
  );
}

/** Premier lancement : 3 papiers à ajouter ; ensuite, le pourcentage du dossier et le prochain papier. */
function CarteDossier({ d }: { d: EtatDossier }) {
  const debut = d.presents === 0;
  const suivants = d.manquants.slice(0, debut ? 3 : 1);
  return (
    <Carte accent={couleurs.primaire} onPress={() => router.push('/dossier')}>
      <View style={{ gap: 8 }} accessibilityLabel={t('Mon dossier')}>
        <View style={styles.ligne}>
          <Ionicons name={debut ? 'timer-outline' : 'folder-open-outline'} size={22} color={couleurs.primaire} />
          <Text style={[styles.carteTitre, { flex: 1 }]}>
            {debut ? t('3 papiers en 3 minutes') : t('Mon dossier est complet à {pourcentage} %', { pourcentage: d.pourcentage })}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={couleurs.texteDoux} />
        </View>
        {debut ? (
          <Text style={styles.carteSousTitre}>{t('Photographiez-les avec le bouton ci-dessus, ou touchez-en un pour le saisir. Reminder vous préviendra avant chaque échéance.')}</Text>
        ) : (
          <BarreProgression pourcentage={d.pourcentage} />
        )}
        {suivants.map((p) => (
          <Pressable key={p.id} onPress={() => router.push(lienPapier(p))} accessibilityRole="button" accessibilityLabel={t('Ajouter : {papier}', { papier: t(p.libelle) })} style={[styles.ligne, { paddingVertical: 4 }]}>
            <Ionicons name={p.icone as keyof typeof Ionicons.glyphMap} size={18} color={couleurs.attention} />
            <Text style={{ flex: 1, color: couleurs.texte }}>
              {debut ? t(p.libelle) : t('Prochain : {papier}', { papier: t(p.libelle) })}
              <Text style={{ color: couleurs.texteDoux }}>{' · ' + t(p.aide)}</Text>
            </Text>
            <Ionicons name="add-circle-outline" size={20} color={couleurs.primaire} />
          </Pressable>
        ))}
      </View>
    </Carte>
  );
}

/** Accueil épuré : coller / scanner / photos, puis les 3 prochaines échéances. */
export default function Accueil() {
  const { rendezVous, alertes, contrats, espaceActif, dossierSansObjet, profil, annonce, setAnnonce, nouveaute, setNouveaute, societe, societes } = useStore();
  const maintenant = new Date();
  const demain = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + 1).toISOString();
  const jour = resumeJour(rendezVous, alertes, contrats, maintenant);
  // « À venir » : après aujourd'hui (la journée est dans le résumé)
  const aVenir = elementsAgenda(rendezVous, alertes, contrats)
    .filter((x) => !x.terminee && x.date >= demain)
    .slice(0, 3);
  const enRetard = jour.enRetard.length;
  // Dernière fiche ajoutée (dans l'espace affiché) et le moment du rappel
  const nouvelle = nouveaute ? elementsAgenda(rendezVous, alertes, contrats).find((x) => x.route === nouveaute.route) : undefined;
  const source = nouvelle && (nouvelle.type === 'alerte' ? alertes : nouvelle.type === 'rdv' ? rendezVous : []).find((x) => nouvelle.route.endsWith(`/${x.id}`));
  const quand = source && 'rappelMinutes' in source && source.rappelMinutes != null ? new Date(new Date(source.date).getTime() - source.rappelMinutes * 60000) : null;
  const rappelNouvelle = quand && quand > maintenant ? formatDateHeure(quand.toISOString()) : null;
  const avecResume = aVenir.length > 0 || !resumeVide(jour);
  const offres = domainesAcceptes(profil);
  const bilan = bilanAnnee(contrats, alertes, maintenant);
  const courriels = useCourrielsRecus();
  const dossier = etatDossier(espaceActif, alertes, contrats, dossierSansObjet);
  const menuUtile = useMenuEspaceUtile();

  useEffect(() => {
    if (!annonce) return;
    const minuterie = setTimeout(() => setAnnonce(null), 6000);
    return () => clearTimeout(minuterie);
  }, [annonce, setAnnonce]);

  return (
    <ScrollView style={styles.ecran} contentContainerStyle={[styles.liste, { paddingTop: 40, gap: 16 }]} keyboardShouldPersistTaps="handled">
      {espaceActif === 'pro' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Société : {nom}. Changer de société', { nom: societe ? societe.nom : t('Tout le groupe') })}
          onPress={menuUtile ? ouvrirMenuEspace : () => router.push('/societes')}
          style={({ pressed }) => ({ alignItems: 'center', gap: 8, opacity: pressed ? 0.7 : 1 })}
        >
          <LogoSociete societe={societe} taille={64} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 26, fontWeight: '800', color: ESPACES.pro.couleur, textAlign: 'center', letterSpacing: -0.5 }}>
              {societe ? societe.nom : t('Tout le groupe')}
            </Text>
            {menuUtile && <Ionicons name="chevron-down" size={22} color={ESPACES.pro.couleur} />}
          </View>
          {menuUtile && (
            <Text style={{ fontSize: 13, color: couleurs.texteDoux }}>
              {societes.length > 1 ? t('Touchez pour changer de société ou passer en Perso') : t('Touchez pour passer en Perso')}
            </Text>
          )}
        </Pressable>
      ) : (
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 34, fontWeight: '800', color: ESPACES[espaceActif].couleur, textAlign: 'center', letterSpacing: -0.5 }}>
            Reminder
          </Text>
          {menuUtile && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Espace Perso. Passer à une société')}
              onPress={ouvrirMenuEspace}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, backgroundColor: ESPACES.perso.couleur + '1A', opacity: pressed ? 0.7 : 1 })}
            >
              <Ionicons name="home-outline" size={15} color={ESPACES.perso.couleur} />
              <Text style={{ fontWeight: '700', color: ESPACES.perso.couleur }}>{t('Perso')}</Text>
              <Ionicons name="chevron-down" size={15} color={ESPACES.perso.couleur} />
            </Pressable>
          )}
        </View>
      )}
      <ZoneCapture />

      {nouvelle && <CarteNouveaute e={nouvelle} rappel={rappelNouvelle} misAJour={nouveaute?.misAJour} onFermer={() => setNouveaute(null)} />}

      {courriels.length > 0 && (
        <Carte accent={couleurs.primaire} onPress={() => router.push({ pathname: '/partage', params: { courriel: courriels[0].id } })}>
          <View style={styles.ligne}>
            <Ionicons name="mail-unread-outline" size={22} color={couleurs.primaire} />
            <View style={{ flex: 1 }}>
              <Text style={styles.carteTitre}>
                {courriels.length > 1 ? t('{n} e-mails reçus à ajouter', { n: courriels.length }) : t('1 e-mail reçu à ajouter')}
              </Text>
              <Text style={styles.carteSousTitre} numberOfLines={1}>
                {courriels[0].objet || courriels[0].piece?.nom || courriels[0].de}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={couleurs.texteDoux} />
          </View>
        </Carte>
      )}

      {annonce && !nouvelle && (
        <Carte accent={couleurs.succes}>
          <View style={styles.ligne}>
            <Ionicons name="checkmark-circle" size={20} color={couleurs.succes} />
            <Text style={[styles.carteTitre, { flex: 1 }]}>{annonce}</Text>
          </View>
        </Carte>
      )}

      {!bilanVide(bilan) && (
        <Carte accent={couleurs.succes}>
          <View style={styles.ligne} accessibilityLabel={t('Bilan de l’année')}>
            <Ionicons name="shield-checkmark" size={22} color={couleurs.succes} />
            <View style={{ flex: 1 }}>
              <Text style={styles.carteTitre}>
                {bilan.economies > 0
                  ? t('Cette année, Reminder vous a évité {montant}', { montant: formatMontant(bilan.economies) })
                  : t('Cette année, rien d’oublié')}
              </Text>
              <Text style={styles.carteSousTitre}>
                {[
                  bilan.resiliations > 0 && (bilan.resiliations > 1 ? t('{n} résiliations envoyées à temps', { n: bilan.resiliations }) : t('1 résiliation envoyée à temps')),
                  bilan.controlesATemps > 0 && (bilan.controlesATemps > 1 ? t('{n} contrôles faits à temps', { n: bilan.controlesATemps }) : t('1 contrôle fait à temps')),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          </View>
        </Carte>
      )}

      {avecResume && (
        <View style={{ gap: 8, marginTop: 8 }} accessibilityLabel={t('Résumé du jour')}>
          <View style={{ paddingHorizontal: 4 }}>
            <Text style={styles.titreSection}>
              {profil.prenom ? t('Bonjour {prenom}', { prenom: profil.prenom }) : t('Bonjour')} · {maintenant.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}
            </Text>
            <Text style={[styles.carteSousTitre, { marginTop: 2 }]}>{phraseResume({ ...jour, enRetard: [] })}</Text>
          </View>
          {jour.aujourdhui.map((x) => (
            <LigneAgenda key={x.cle} e={x} duJour />
          ))}
          {enRetard > 0 && (
            <Pressable onPress={() => router.push('/alertes')} accessibilityRole="button">
              <Carte accent={couleurs.danger}>
                <View style={styles.ligne}>
                  <Ionicons name="alert-circle" size={20} color={couleurs.danger} />
                  <Text style={[styles.carteTitre, { flex: 1, color: couleurs.danger }]}>
                    {enRetard > 1 ? t('{n} alertes en retard', { n: enRetard }) : t('{n} alerte en retard', { n: enRetard })}
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={couleurs.texteDoux} />
                </View>
              </Carte>
            </Pressable>
          )}
        </View>
      )}

      {maintenant.getDate() <= 7 && alertes.length + contrats.length > 0 && (
        <Carte accent={ESPACES[espaceActif].couleur} onPress={() => router.push('/point')}>
          <View style={styles.ligne}>
            <Ionicons name="calendar-number-outline" size={22} color={ESPACES[espaceActif].couleur} />
            <Text style={[styles.carteTitre, { flex: 1 }]}>
              {t('Votre point de {mois} est prêt', { mois: maintenant.toLocaleDateString(locale(), { month: 'long' }) })}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={couleurs.texteDoux} />
          </View>
        </Carte>
      )}
      {dossier && dossier.pourcentage < 100 && <CarteDossier d={dossier} />}

      {aVenir.length > 0 && (
        <View style={{ gap: 8, marginTop: 8 }}>
          <View style={[styles.ligne, { justifyContent: 'space-between', paddingHorizontal: 4 }]}>
            <Text style={styles.titreSection}>{t('À venir')}</Text>
            <Pressable onPress={() => router.push('/agenda')} hitSlop={10}>
              <Text style={{ color: ESPACES[espaceActif].couleur, fontWeight: '600' }}>{t('Tout voir')}</Text>
            </Pressable>
          </View>
          {aVenir.map((x) => (
            <LigneAgenda key={x.cle} e={x} />
          ))}
        </View>
      )}

      {offres.length > 0 && (
        <Pressable onPress={() => router.push('/offres')} style={[styles.ligne, { justifyContent: 'center', marginTop: 4 }]}>
          <Ionicons name="pricetags-outline" size={16} color={couleurs.texteDoux} />
          <Text style={styles.carteSousTitre}>{t('Offres : {domaines}', { domaines: libellesDomaines(offres) })}</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}
