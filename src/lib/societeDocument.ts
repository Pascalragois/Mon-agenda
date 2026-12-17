import type { Extraction, Societe } from './types';

const FORMES = /\b(?:sas|sasu|sarl|eurl|sci|sa|snc|scea|earl|groupe|societe)\b/g;
const normaliser = (x: string) =>
  x
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9&]+/g, ' ')
    .replace(FORMES, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const echapper = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Société du groupe concernée par un document lu.
 * 1. Le locataire (preneur) nommé dans un bail, s'il est l'une des sociétés ;
 * 2. sinon la société la plus souvent citée. Un nom plus long l'emporte (« Nova Location » sur « Nova »),
 *    et « SCI NOVA GAP » ne compte pas pour « Nova » (nom suivi d'un autre mot en capitales).
 */
export function societeDuDocument(e: Pick<Extraction, 'texte_lu' | 'preneur'>, societes: Pick<Societe, 'id' | 'nom'>[]): string | null {
  const connues = societes.map((s) => ({ id: s.id, nom: normaliser(s.nom), brut: s.nom })).filter((s) => s.nom.length >= 3);
  if (!connues.length) return null;
  if (e.preneur) {
    const p = normaliser(e.preneur);
    const exacte = connues.find((s) => s.nom === p);
    if (exacte) return exacte.id;
  }
  const texte = e.texte_lu ?? '';
  if (!texte) return null;
  // Les plus longs d'abord : leurs mentions sont retirées avant de compter les noms plus courts
  let reste = texte;
  const comptes = new Map<string, number>();
  for (const s of [...connues].sort((a, b) => b.nom.length - a.nom.length)) {
    // Nom en majuscules ou minuscules ; la suite (mot en capitales ou non) reste sensible à la casse
    const sansCasse = (mot: string) => [...mot].map((c) => (/[a-z]/.test(c) ? `[${c}${c.toUpperCase()}]` : echapper(c))).join('');
    const mots = s.nom.split(' ').map(sansCasse).join('[^A-Za-zÀ-ÿ0-9&]+');
    // Pas précédé d'une forme d'une autre société (« SCI NOVA GAP ») ni suivi d'un mot en capitales ou en majuscule
    const re = new RegExp(`(?<![A-Za-zÀ-ÿ0-9])${mots}(?![A-Za-zÀ-ÿ0-9])(?!\\s+(?!(?:SAS|SASU|SARL|SA|SCI|EURL|SNC)\\b)(?:[A-ZÀ-Ý]{2,}|[A-ZÀ-Ý][a-zà-ÿ]+)\\b)`, 'g');
    const sansAccents = reste.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    let n = 0;
    reste = sansAccents.replace(re, (m) => {
      n++;
      return ' '.repeat(m.length);
    });
    if (n) comptes.set(s.id, n);
  }
  let meilleur: string | null = null;
  for (const [id, n] of comptes) if (!meilleur || n > comptes.get(meilleur)!) meilleur = id;
  return meilleur;
}
