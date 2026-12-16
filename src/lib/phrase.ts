/**
 * Ajout rapide : comprend une phrase courte, tapée ou dictée, en français, anglais ou espagnol.
 * « Dentiste mardi à 15h », « rdv garage demain 9h30 », « Rappelle-moi de payer la cantine le 5 janvier »,
 * « médecin dans 2 semaines à 10h », « appeler maman ce soir ».
 * « Dentist on Tuesday at 3pm », « remind me to pay the rent on 5 January », « call mum tonight ».
 * « Dentista el martes a las 15h », « recuérdame pagar el alquiler el 5 de enero », « llamar a mamá esta noche ».
 * Les trois langues sont toujours comprises, quelle que soit la langue de l'application.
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

// Anglais
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MOMENTS_EN: Record<string, number> = { morning: 9, noon: 12, afternoon: 14, evening: 19, night: 20, tonight: 19 };
// Espagnol (sans accents)
const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MOMENTOS: Record<string, number> = { manana: 9, mediodia: 12, tarde: 16, noche: 20 };

const NUMBERS: Record<string, number> = {
  ...{ one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, fifteen: 15 },
  ...{ uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, ocho: 8, diez: 10, quince: 15 },
};
const MOTS_NOMBRES = 'one|an?|two|three|four|five|six|eight|ten|fifteen|uno|una?|dos|tres|cuatro|cinco|seis|ocho|diez|quince';

/** Minuscules sans accents, même longueur que l'original (pour retirer les morceaux reconnus du titre). */
function plat(s: string) {
  return [...s]
    .map((c) => (c.length === 1 ? c.normalize('NFD').charAt(0).toLowerCase() || c : c))
    .join('')
    .replace(/[’`]/g, "'");
}

/** « mañana » seul = demain ; « por la mañana », « de la mañana »… = le matin (sans lookbehind : iOS 15). */
function demainEspagnol(t: string): RegExpMatchArray | null {
  const r = /\b(?:(la|esta|de|por) )?manana\b/g;
  let m: RegExpExecArray | null;
  while ((m = r.exec(t))) if (!m[1]) return m;
  return null;
}

const nombre = (s: string) => (/^\d+$/.test(s) ? +s : (NOMBRES[s] ?? NUMBERS[s] ?? NaN));
/** Jour du mois : « 5 », « 1er », « 5th », « 1st ». */
const quantieme = (s: string) => parseInt(s, 10);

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
  /** Prochain jour de la semaine (0 = dimanche), jamais aujourd'hui. */
  const prochain = (cible: number) => plus(((cible - aujourdhui.getDay() + 7) % 7) || 7);
  /** Date sans année : cette année, ou l'an prochain si elle est passée. */
  const dateDuMois = (j: number, mois: number, annee?: string) => {
    const d = new Date(annee ? +annee : aujourdhui.getFullYear(), mois, j);
    return !annee && d < aujourdhui ? new Date(aujourdhui.getFullYear() + 1, mois, j) : d;
  };
  const dansN = (n: number, unite: string) => {
    if (/^(?:jour|day|dia)/.test(unite)) return plus(n);
    if (/^(?:semaine|week|semana)/.test(unite)) return plus(7 * n);
    if (/^(?:mois|month|mes)/.test(unite)) return new Date(aujourdhui.getFullYear(), aujourdhui.getMonth() + n, aujourdhui.getDate());
    return new Date(aujourdhui.getFullYear() + n, aujourdhui.getMonth(), aujourdhui.getDate());
  };
  if ((m = garder(t.match(/\b(?:ce |cet )(matin|midi|apres-midi|apres midi|soir)\b/)))) {
    jour = aujourdhui;
    heureParDefaut = MOMENTS[m[1]];
  } else if ((m = garder(t.match(/\b(?:this (morning|afternoon|evening)|(tonight))\b/)))) {
    jour = aujourdhui;
    heureParDefaut = MOMENTS_EN[m[1] ?? m[2]];
  } else if ((m = garder(t.match(/\b(?:esta |este )(manana|mediodia|tarde|noche)\b/)))) {
    jour = aujourdhui;
    heureParDefaut = MOMENTOS[m[1]];
  } else if ((m = garder(t.match(/\b(?:ce (?:week-end|weekend|we)|this weekend|este fin de semana)\b/)))) {
    jour = plus(aujourdhui.getDay() === 0 ? 0 : 6 - aujourdhui.getDay()); // samedi (ou aujourd'hui si dimanche)
  } else if (garder(t.match(/\b(?:aujourd'? ?hui|today|hoy)\b/))) {
    jour = aujourdhui;
  } else if (garder(t.match(/\b(?:apres[- ]demain|(?:the )?day after tomorrow|pasado manana)\b/))) {
    jour = plus(2);
  } else if (garder(t.match(/\b(?:demain|tomorrow)\b/) ?? demainEspagnol(t))) {
    jour = plus(1);
  } else if ((m = garder(t.match(/\bdans (\d+|une?|deux|trois|quatre|cinq|six|huit|dix|quinze) (jours?|semaines?|mois|ans?)\b/)))) {
    jour = dansN(nombre(m[1]), m[2]);
  } else if ((m = garder(t.match(new RegExp(`\\bin (\\d+|${MOTS_NOMBRES}) (days?|weeks?|months?|years?)\\b`))))) {
    jour = dansN(nombre(m[1]), m[2]);
  } else if ((m = garder(t.match(new RegExp(`\\b(?:en|dentro de) (\\d+|${MOTS_NOMBRES}) (dias?|semanas?|mes|meses|anos?)\\b`))))) {
    jour = dansN(nombre(m[1]), m[2]);
  } else if (garder(t.match(/\b(?:la semaine prochaine|next week|la semana que viene|la proxima semana|la semana proxima)\b/))) {
    jour = plus(((8 - aujourdhui.getDay()) % 7) || 7); // lundi prochain
  } else if ((m = garder(t.match(/\b(?:le |du )?(1er|\d{1,2}) (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)(?: (\d{4}))?\b/)))) {
    jour = dateDuMois(m[1] === '1er' ? 1 : +m[1], MOIS.indexOf(m[2]), m[3]);
  } else if ((m = garder(t.match(/\b(?:el )?(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)(?: (?:de |del )?(\d{4}))?\b/)))) {
    jour = dateDuMois(+m[1], MESES.indexOf(m[2]), m[3]);
  } else if ((m = garder(t.match(/\b(?:on )?(?:the )?(\d{1,2})(?:st|nd|rd|th)?(?: of)? (january|february|march|april|may|june|july|august|september|october|november|december)(?:,? (\d{4}))?\b/)))) {
    jour = dateDuMois(quantieme(m[1]), MONTHS.indexOf(m[2]), m[3]);
  } else if ((m = garder(t.match(/\b(?:on )?(january|february|march|april|may|june|july|august|september|october|november|december) (?:the )?(\d{1,2})(?:st|nd|rd|th)?(?:,? (\d{4}))?\b/)))) {
    jour = dateDuMois(quantieme(m[2]), MONTHS.indexOf(m[1]), m[3]);
  } else if ((m = garder(t.match(/\b(?:le |on |el )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/)))) {
    const a = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : aujourdhui.getFullYear();
    jour = new Date(a, +m[2] - 1, +m[1]);
    if (!m[3] && jour < aujourdhui) jour = new Date(a + 1, +m[2] - 1, +m[1]);
  } else if ((m = garder(t.match(/\b(dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi)(?: (prochain|matin|midi|apres-midi|soir))?\b/)))) {
    jour = prochain(JOURS.indexOf(m[1]));
    if (m[2] && m[2] !== 'prochain') heureParDefaut = MOMENTS[m[2]];
  } else if ((m = garder(t.match(/\b(?:on |next |this )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?: (morning|afternoon|evening|night))?\b/)))) {
    jour = prochain(DAYS.indexOf(m[1]));
    if (m[2]) heureParDefaut = MOMENTS_EN[m[2]];
  } else if ((m = garder(t.match(/\b(?:el |este |el proximo |el )?(domingo|lunes|martes|miercoles|jueves|viernes|sabado)(?: (?:que viene|proximo))?(?: (?:por la |a la |en la )?(manana|tarde|noche))?\b/)))) {
    jour = prochain(DIAS.indexOf(m[1]));
    if (m[2]) heureParDefaut = MOMENTOS[m[2]];
  } else if ((m = garder(t.match(/\ble (1er|\d{1,2})\b(?! ?h)/)))) {
    const j = m[1] === '1er' ? 1 : +m[1];
    jour = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), j);
    if (jour < aujourdhui) jour = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth() + 1, j);
  } else if ((m = garder(t.match(/\b(?:on the (\d{1,2})(?:st|nd|rd|th)?|el (?:dia )?(\d{1,2})(?! ?h)(?!:))\b/)))) {
    const j = +(m[1] ?? m[2]);
    jour = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), j);
    if (jour < aujourdhui) jour = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth() + 1, j);
  }
  // « demain matin », « lundi soir »… : le moment après le jour
  if (jour && heureParDefaut == null && (m = garder(t.match(/\b(?:dans la |en |le )?(matinee|matin|apres-midi|soiree|soir)\b/)))) {
    heureParDefaut = MOMENTS[m[1].replace('matinee', 'matin').replace('soiree', 'soir')];
  } else if (jour && heureParDefaut == null && (m = garder(t.match(/\b(?:in the |at )(morning|afternoon|evening|night)\b/)))) {
    heureParDefaut = MOMENTS_EN[m[1]];
  } else if (jour && heureParDefaut == null && (m = garder(t.match(/\b(?:por la |en la |a la )(manana|tarde|noche)\b/)))) {
    heureParDefaut = MOMENTOS[m[1]];
  }

  // --- Heure ---
  let heure: number | null = null;
  let minutes = 0;
  if ((m = garder(t.match(/\b(?:at |around |by )?(\d{1,2})(?:[:.](\d{2}))? ?(am|pm|a\.m\.|p\.m\.)(?=\W|$)/)))) {
    heure = +m[1];
    minutes = m[2] ? +m[2] : 0;
    if (heure > 12) heure = 99; // « 15pm » : invalide
    else if (m[3].startsWith('p') && heure < 12) heure += 12;
    else if (m[3].startsWith('a') && heure === 12) heure = 0;
  } else if ((m = garder(t.match(/\b(?:a las |a la |sobre las |hacia las |a |vers |pour |de )?(\d{1,2}) ?(?:h|heures?|horas?) ?(\d{2})?(?: (du matin|du soir|de l'apres-midi|de la manana|de la tarde|de la noche))?\b/)))) {
    heure = +m[1];
    minutes = m[2] ? +m[2] : 0;
    if (m[3] && m[3] !== 'du matin' && m[3] !== 'de la manana' && heure < 12) heure += 12;
  } else if ((m = garder(t.match(/\b(?:a las |a la |sobre las )(\d{1,2})(?::(\d{2}))?(?: (de la manana|de la tarde|de la noche))?\b/)))) {
    heure = +m[1];
    minutes = m[2] ? +m[2] : 0;
    if (m[3] && m[3] !== 'de la manana' && heure < 12) heure += 12;
  } else if ((m = garder(t.match(/\b(?:a |vers |at |around )?(\d{1,2}):(\d{2})\b/)))) {
    heure = +m[1];
    minutes = +m[2];
  } else if (garder(t.match(/\b(?:a |vers )?midi\b/) ?? t.match(/\b(?:at )?noon\b/) ?? t.match(/\b(?:al |a )?mediodia\b/))) {
    heure = 12;
  } else if (garder(t.match(/\b(?:a )?minuit\b/) ?? t.match(/\b(?:at )?midnight\b/) ?? t.match(/\b(?:a )?medianoche\b/))) {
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

  // --- Lieu : « chez Paul », « salle B », « room B », « sala B », « en casa de Paul » ---
  // « chez … » reste aussi dans le titre (« Déjeuner chez Paul ») ; « salle B » en est retiré
  let lieu: string | null = null;
  let reste = enlever(original, retirer);
  const l = plat(reste).match(/\b(?:chez|salle|room|sala|en casa de) [^,;]+$/);
  if (l && l.index != null) {
    lieu = reste.slice(l.index).trim();
    if (/^(?:salle|room|sala)\b/i.test(lieu)) {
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
  t = t.replace(/^(?:remind me|reminder|don['’]t forget|do not forget|remember|note)\s*(?:to |that |about |:\s*)?/i, '');
  t = t.replace(/^(?:recu[eé]rdame|recordatorio|recordar|no olvides|no olvidar|acu[eé]rdate de|apuntar|anotar|hay que)\s*(?:de |que |:\s*)?/i, '');
  t = t.replace(/^(?:rdv|rendez[- ]vous)\b\s*(?:chez |avec |au |à |a )?/i, (x) => (x.trim().length > 0 ? 'Rendez-vous ' + x.replace(/^(?:rdv|rendez[- ]vous)\s*/i, '') : x));
  // Mots orphelins laissés par une date retirée : « le », « à », « on », « el », « a las »…
  for (let i = 0; i < 3; i++)
    t = t.replace(/(?:^|\s)(?:le|la|las|el|à|a|al|pour|para|de|del|du|vers|et|y|on|at|by|in|the|for|and|,|-|:)\s*$/i, '').trim();
  t = t.replace(/\s+([,.;:])/g, '$1').replace(/[,;:\-–]+$/, '').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}
