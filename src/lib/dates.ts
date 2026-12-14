const JOUR = 24 * 60 * 60 * 1000;

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatHeure(iso: string) {
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export function formatDateHeure(iso: string) {
  return `${formatDate(iso)} à ${formatHeure(iso)}`;
}

/** Nombre de jours (arrondi) entre aujourd'hui et la date donnée. Négatif si passée. */
export function joursAvant(iso: string) {
  const debutJour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((debutJour(new Date(iso)) - debutJour(new Date())) / JOUR);
}

export function libelleEcheance(iso: string) {
  const j = joursAvant(iso);
  if (j === 0) return "aujourd'hui";
  if (j === 1) return 'demain';
  if (j === -1) return 'hier';
  if (j > 0) return `dans ${j} jours`;
  return `il y a ${-j} jours`;
}

export function memeJour(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  );
}

export function ajouterJours(iso: string, jours: number) {
  return new Date(new Date(iso).getTime() + jours * JOUR);
}

export function nouvelId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
