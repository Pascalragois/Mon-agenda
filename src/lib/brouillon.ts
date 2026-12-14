import type { Extraction } from './types';

/** Notes pré-remplies : résumé + explications + points à vérifier. */
export function notesDepuisExtraction(e: Extraction) {
  const parties = [e.resume];
  if (e.contrat?.explication_resiliation) parties.push(`Résiliation : ${e.contrat.explication_resiliation}`);
  if (e.points_a_verifier.length) parties.push('À vérifier :\n' + e.points_a_verifier.map((p) => `• ${p}`).join('\n'));
  return parties.filter(Boolean).join('\n\n');
}
