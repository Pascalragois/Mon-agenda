import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { confirmer } from '@/components/confirmer';
import { EnvoiMission } from '@/components/EnvoiMission';
import { couleurs } from '@/components/theme';
import { Badge, Bouton, Carte, styles } from '@/components/ui';
import { formatDate, formatDateHeure } from '@/lib/dates';
import { ouvrirDocument } from '@/lib/documents';
import { t } from '@/lib/i18n';
import { COULEURS_STATUT_MISSION, LIBELLES_STATUT_MISSION, lienMission, messageMission, progression, telechargerPv, texteEvenement } from '@/lib/missions';
import { retour } from '@/lib/navigation';
import { useStore } from '@/lib/store';
import type { Alerte } from '@/lib/types';

/** Dans la fiche : à qui l'action est confiée, où elle en est, et que faire ensuite. */
export function SuiviMission({ alerte, onDate }: { alerte: Alerte; /** Le tiers propose une date : l'appliquer au formulaire. */ onDate: (d: Date) => void }) {
  const { actualiserMissions, agirMission, retirerMission, validerMission, enregistrerAlerte, espaces } = useStore();
  const [message, setMessage] = useState<string | null>(null);
  const [relance, setRelance] = useState(false);
  const [toutVoir, setToutVoir] = useState(false);
  const m = alerte.mission;

  // Ouverture de la fiche : dernières nouvelles
  useEffect(() => {
    if (m && !m.validee) void actualiserMissions(alerte.id).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule fois à l'ouverture
  }, [alerte.id]);

  if (alerte.terminee && !m) return null;
  if (!m) {
    // Compte particulier : pas d'actions confiées à un prestataire (fonction de l'espace Pro)
    if (!espaces.includes('pro')) return null;
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(`/confier/${alerte.id}`)}
        style={({ pressed }) => [styles.carte, styles.ligne, { gap: 10, opacity: pressed ? 0.7 : 1 }]}
      >
        <Ionicons name="person-add-outline" size={22} color={couleurs.primaire} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.carteTitre, { color: couleurs.primaire }]}>{t('Confier à quelqu’un…')}</Text>
          <Text style={styles.carteSousTitre}>{t('Un prestataire, un collègue : il coche les étapes, vous suivez.')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={couleurs.texteDoux} />
      </Pressable>
    );
  }

  const e = m.etat;
  const { faites, total } = progression(e);
  const lien = lienMission(m.jetonTiers);
  const agir = async (action: () => Promise<unknown>) => {
    setMessage(null);
    try {
      await action();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t('Action impossible.'));
    }
  };
  const journal = [...e.journal].reverse();

  return (
    <Carte accent={COULEURS_STATUT_MISSION[e.statut]}>
      <View style={[styles.ligne, { justifyContent: 'space-between' }]}>
        <Text style={[styles.carteTitre, { flex: 1 }]}>{t('Confiée à {pour}', { pour: e.pour })}</Text>
        <Badge texte={m.validee ? t('Validée') : t(LIBELLES_STATUT_MISSION[e.statut])} couleur={COULEURS_STATUT_MISSION[e.statut]} />
      </View>
      <Text style={styles.carteSousTitre}>
        {t('{faites}/{total} étape(s) · avant le {date}', { faites, total, date: formatDate(e.dateLimite) })}
      </Text>

      {e.etapes.map((x) => (
        <Pressable
          key={x.id}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: x.faite }}
          accessibilityLabel={x.texte}
          disabled={e.statut === 'terminee' || e.statut === 'retiree' || m.validee}
          onPress={() => agir(() => agirMission(alerte.id, { action: 'etape', etapeId: x.id, faite: !x.faite }))}
          style={[styles.ligne, { gap: 8, paddingVertical: 2 }]}
        >
          <Ionicons name={x.faite ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={x.faite ? couleurs.succes : couleurs.texteDoux} />
          <Text style={{ flex: 1, color: couleurs.texte, textDecorationLine: x.faite ? 'line-through' : 'none' }}>{x.texte}</Text>
          {x.faiteLe && <Text style={[styles.carteSousTitre, { fontSize: 12 }]}>{formatDate(x.faiteLe)}</Text>}
        </Pressable>
      ))}

      {!!e.dateProposee && !m.validee && e.statut !== 'retiree' && (
        <View style={{ gap: 6, marginTop: 4 }}>
          <Text style={[styles.carteSousTitre, { color: couleurs.texte }]}>
            {t('{pour} propose le {date}', { pour: e.pour, date: formatDateHeure(e.dateProposee) })}
          </Text>
          {new Date(e.dateProposee).getTime() !== new Date(alerte.date).getTime() && (
            <Bouton
              label={t('Mettre cette date dans l’agenda')}
              variante="secondaire"
              onPress={() =>
                agir(async () => {
                  await enregistrerAlerte({ ...alerte, date: e.dateProposee! });
                  onDate(new Date(e.dateProposee!));
                  setMessage(t('Date enregistrée.'));
                })
              }
            />
          )}
        </View>
      )}

      {e.pv && (
        <Bouton
          label={t('Voir le PV ({nom})', { nom: e.pv.nom })}
          variante="secondaire"
          onPress={() => agir(async () => ouvrirDocument(await telechargerPv(m.jetonDemandeur)))}
        />
      )}

      <View style={{ gap: 4, marginTop: 4 }} accessibilityLabel={t('Suivi')}>
        {(toutVoir ? journal : journal.slice(0, 4)).map((x, i) => (
          <Text key={i} style={[styles.carteSousTitre, { fontSize: 13 }]}>
            {formatDateHeure(x.le)} · {texteEvenement(x, e.pour, e.de, 'demandeur')}
          </Text>
        ))}
        {journal.length > 4 && (
          <Pressable onPress={() => setToutVoir((v) => !v)}>
            <Text style={{ color: couleurs.primaire, fontSize: 13 }}>{toutVoir ? t('Voir moins') : t('Voir tout le suivi ({n})', { n: journal.length })}</Text>
          </Pressable>
        )}
      </View>

      {e.statut === 'terminee' && !m.validee && (
        <>
          <Text style={[styles.carteSousTitre, { color: couleurs.texte, marginTop: 4 }]}>
            {alerte.periodiciteMois
              ? t('{pour} indique que c’est fait. Validez pour enregistrer le passage (avec le PV) et planifier le suivant.', { pour: e.pour })
              : t('{pour} indique que c’est fait. Validez pour clore l’alerte.', { pour: e.pour })}
          </Text>
          <Bouton
            label={t('Valider : c’est fait')}
            onPress={() =>
              agir(async () => {
                const suivant = await validerMission(alerte.id);
                if (suivant) router.replace(`/alerte/${suivant.id}`);
                else retour();
              })
            }
          />
          <Bouton label={t('Pas encore fait : rouvrir')} variante="secondaire" onPress={() => agir(() => agirMission(alerte.id, { action: 'reouvrir' }))} />
        </>
      )}

      {e.statut !== 'terminee' && e.statut !== 'retiree' && !m.validee && (
        <>
          {relance ? (
            <EnvoiMission
              message={messageMission({ pour: e.pour, de: e.de, titre: e.titre, dateLimite: e.dateLimite, lien, relance: true })}
              contact={m.contact}
              sujet={e.titre}
              onEnvoye={() => {
                setRelance(false);
                void agir(() => agirMission(alerte.id, { action: 'relance' }));
              }}
            />
          ) : (
            <Bouton label={t('Relancer {pour}', { pour: e.pour })} variante="secondaire" onPress={() => setRelance(true)} />
          )}
          <Bouton label={t('Modifier ou confier à quelqu’un d’autre')} variante="secondaire" onPress={() => router.push(`/confier/${alerte.id}`)} />
        </>
      )}
      {!m.validee && (
        <Bouton
          label={e.statut === 'retiree' ? t('Ne plus afficher') : t('Retirer l’accès')}
          variante="danger"
          onPress={() =>
            agir(async () => {
              if (e.statut === 'retiree' || (await confirmer(t('Retirer l’accès ?'), t('{pour} ne pourra plus ouvrir le lien.', { pour: e.pour })))) await retirerMission(alerte.id);
            })
          }
        />
      )}
      {message && <Text style={{ color: couleurs.texteDoux }}>{message}</Text>}
    </Carte>
  );
}
