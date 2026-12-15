/**
 * Ajout rapide : comprend une phrase courte, tapée ou dictée.
 * « Dentiste mardi à 15h », « rdv garage demain 9h30 », « Rappelle-moi de payer la cantine le 5 janvier »,
 * « médecin dans 2 semaines à 10h », « appeler maman ce soir ».
 */

export type Phrase = {
  titre: string;
  /** Date trouvée (9 h si aucune heure n'est dite). */
  date: Date | null;
  /** Une heure a été dite (« à 15h », « ce soir »…). */
  heure: boolean;
  lieu: string | null;
};

/** Une ligne courte : on la traite comme une phrase plutôt que comme un document. */
export function estPhrase(texte: string) {
  const t = texte.trim();
  return t.length > 0 && t.length <= 160 && !t.includes('\n');
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const NOMBRES: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, huit: 8, dix: 10, quinze: 15 };
const MOMENTS: Record<string, number> = { matin: 9, midi: 12, 'apres-midi': 14, 'apres midi': 14, soir: 19 };

/** Minuscules sans accents, même longueur que l'original (pour retirer les morceaux reconnus du titre). */
function plat(s: string) {
  return [...s]
    .map((c) => (c.length === 1 ? c.normalize('NFD').charAt(0).toLowerCase() || c : c))
    .join('')
    .replace(/[’`]/g, "'");
}

const nombre = (s: string) => (/^\d+$/.test(s) ? +s : (NOMBRES[s] ?? NaN));

export function lirePhrase(texte: string, maintenant = new Date()): Phrase {
  const original = texte.trim().replace(/\s+/g, ' ');
  const t = plat(original);
  const retirer: [number, number][] = [];
  const garder = (m: RegExpExecArray | RegExpMatchArray | null) => {
    if (m && m.index != null) retirer.push([m.index, m.index + m[0].length]);
    return m;
  };

  const aujourdhui = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
  const plus = (jours: number) => new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate() + jours);
  let jour: Date | null = null;
  let heureParDefaut: number | null = null;

  // --- Jour ---
  let m: RegExpMatchArray | null;
  if ((m = garder(t.match(/\b(?:ce |cet )(matin|midi|apres-midi|apres midi|soir)\b/)))) {
    jour = aujourdhui;
    heureParDefaut = MOMENTS[m[1]];
  } else if ((m = garder(t.match(/\bce (week-end|weekend|we)\b/)))) {
    jour = plus(aujourdhui.getDay() === 0 ? 0 : 6 - aujourdhui.getDay()); // samedi (ou aujourd'hui si dimanche)
  } else if (garder(t.match(/\baujourd'? ?hui\b/))) {
    jour = aujourdhui;
  } else if (garder(t.match(/\bapres[- ]demain\b/))) {
    jour = plus(2);
  } else if (garder(t.match(/\bdemain\b/))) {
    jour = plus(1);
  } else if ((m = garder(t.match(/\bdans (\d+|une?|deux|trois|quatre|cinq|six|huit|dix|quinze) (jours?|semaines?|mois|ans?)\b/)))) {
    const n = nombre(m[1]);
    if (m[2].startsWith('jour')) jour = plus(n);
    else if (m[2].startsWith('semaine')) jour = plus(7 * n);
    else if (m[2] === 'mois') jour = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth() + n, aujourdhui.getDate());
    else jour = new Date(aujourdhui.getFullYear() + n, aujourdhui.getMonth(), aujourdhui.getDate());
  } else if (garder(t.match(/\bla semaine prochaine\b/))) {
    jour = plus(((8 - aujourdhui.getDay()) % 7) || 7); // lundi prochain
  } else if ((m = garder(t.match(/\b(?:le |du )?(1er|\d{1,2}) (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)(?: (\d{4}))?\b/)))) {
    const j = m[1] === '1er' ? 1 : +m[1];
    const mois = MOIS.indexOf(m[2]);
    jour = new Date(m[3] ? +m[3] : aujourdhui.getFullYear(), mois, j);
    if (!m[3] && jour < aujourdhui) jour = new Date(aujourdhui.getFullYear() + 1, mois, j);
  } else if ((m = garder(t.match(/\b(?:le )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/)))) {
    const a = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : aujourdhui.getFullYear();
    jour = new Date(a, +m[2] - 1, +m[1]);
    if (!m[3] && jour < aujourdhui) jour = new Date(a + 1, +m[2] - 1, +m[1]);
  } else if ((m = garder(t.match(/\b(dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi)(?: (prochain|matin|midi|apres-midi|soir))?\b/)))) {
    const cible = JOURS.indexOf(m[1]);
    jour = plus(((cible - aujourdhui.getDay() + 7) % 7) || 7);
    if (m[2] && m[2] !== 'prochain') heureParDefaut = MOMENTS[m[2]];
  } else if ((m = garder(t.match(/\ble (1er|\d{1,2})\b(?! ?h)/)))) {
    const j = m[1] === '1er' ? 1 : +m[1];
    jour = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), j);
    if (jour < aujourdhui) jour = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth() + 1, j);
  }
  // « demain matin », « lundi soir »… : le moment après le jour
  if (jour && heureParDefaut == null && (m = garder(t.match(/\b(?:dans la |en |le )?(matinee|matin|apres-midi|soiree|soir)\b/)))) {
    heureParDefaut = MOMENTS[m[1].replace('matinee', 'matin').replace('soiree', 'soir')];
  }

  // --- Heure ---
  let heure: number | null = null;
  let minutes = 0;
  if ((m = garder(t.match(/\b(?:a |vers |pour |de )?(\d{1,2}) ?(?:h|heures?) ?(\d{2})?(?: (du matin|du soir|de l'apres-midi))?\b/)))) {
    heure = +m[1];
    minutes = m[2] ? +m[2] : 0;
    if (m[3] && m[3] !== 'du matin' && heure < 12) heure += 12;
  } else if ((m = garder(t.match(/\b(?:a |vers )?(\d{1,2}):(\d{2})\b/)))) {
    heure = +m[1];
    minutes = +m[2];
  } else if (garder(t.match(/\b(?:a |vers )?midi\b/))) {
    heure = 12;
  } else if (garder(t.match(/\b(?:a )?minuit\b/))) {
    heure = 0;
  }
  if (heure != null && (heure > 23 || minutes > 59)) heure = null;
  if (heure != null && !jour) {
    // « à 15h » sans jour : aujourd'hui si l'heure n'est pas passée, sinon demain
    jour = aujourdhui;
    if (new Date(jour.getFullYear(), jour.getMonth(), jour.getDate(), heure, minutes) <= maintenant) jour = plus(1);
  }

  const date = jour
    ? new Date(jour.getFullYear(), jour.getMonth(), jour.getDate(), heure ?? heureParDefaut ?? 9, heure != null ? minutes : 0)
    : null;

  // --- Lieu : « chez Paul », « salle B » ---
  // « chez … » reste aussi dans le titre (« Déjeuner chez Paul ») ; « salle B » en est retiré
  let lieu: string | null = null;
  let reste = enlever(original, retirer);
  const l = plat(reste).match(/\b(?:chez|salle) [^,;]+$/);
  if (l && l.index != null) {
    lieu = reste.slice(l.index).trim();
    if (/^salle/i.test(lieu)) {
      reste = reste.slice(0, l.index);
      lieu = lieu.charAt(0).toUpperCase() + lieu.slice(1);
    }
  }

  return { titre: titreDe(reste), date, heure: heure != null || heureParDefaut != null, lieu };
}

function enlever(s: string, morceaux: [number, number][]) {
  let r = s;
  for (const [a, b] of [...morceaux].sort((x, y) => y[0] - x[0])) r = `${r.slice(0, a)} ${r.slice(b)}`;
  return r;
}

function titreDe(reste: string) {
  let t = reste.replace(/\s+/g, ' ').trim();
  t = t.replace(/^(?:rappelle[- ]moi|rappelez[- ]moi|rappel(?:er)?|n'oublie pas|ne pas oublier|noter|note|penser|pense|il faut)\s*(?:de |d'|d’|que |qu'|qu’|a |à |:\s*)?/i, '');
  t = t.replace(/^(?:rdv|rendez[- ]vous)\b\s*(?:chez |avec |au |à |a )?/i, (x) => (x.trim().length > 0 ? 'Rendez-vous ' + x.replace(/^(?:rdv|rendez[- ]vous)\s*/i, '') : x));
  // Mots orphelins laissés par une date retirée : « le », « à », « pour », « de »…
  for (let i = 0; i < 3; i++) t = t.replace(/(?:^|\s)(?:le|la|à|a|pour|de|du|vers|et|,|-|:)\s*$/i, '').trim();
  t = t.replace(/\s+([,.;:])/g, '$1').replace(/[,;:\-–]+$/, '').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}
