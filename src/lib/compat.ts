/**
 * Compatibilité avec les appareils anciens (iPhone 7, iPhone SE, iPad Air 2,
 * iPad mini 4… restés sous iOS 15, et tablettes Android 7).
 * Ajoute les fonctions récentes des tableaux quand le navigateur ne les a pas.
 * Sans effet sur les appareils récents. Importé en premier par src/app/_layout.tsx.
 */
/* eslint-disable no-extend-native */
type Tableau = unknown[];
const proto = Array.prototype as unknown as Record<string, unknown>;

function definir(nom: string, fn: (this: Tableau, ...args: never[]) => unknown) {
  if (typeof proto[nom] !== 'function') {
    Object.defineProperty(Array.prototype, nom, { value: fn, writable: true, configurable: true });
  }
}

definir('at', function (this: Tableau, i: number) {
  const n = Math.trunc(i) || 0;
  return this[n < 0 ? this.length + n : n];
});
definir('findLast', function (this: Tableau, f: (v: unknown, i: number, t: Tableau) => unknown) {
  for (let i = this.length - 1; i >= 0; i--) if (f(this[i], i, this)) return this[i];
  return undefined;
});
definir('findLastIndex', function (this: Tableau, f: (v: unknown, i: number, t: Tableau) => unknown) {
  for (let i = this.length - 1; i >= 0; i--) if (f(this[i], i, this)) return i;
  return -1;
});
definir('toSpliced', function (this: Tableau, debut: number, nb?: number, ...ajouts: unknown[]) {
  const copie = this.slice();
  if (nb === undefined) copie.splice(debut);
  else copie.splice(debut, nb, ...ajouts);
  return copie;
});
definir('toSorted', function (this: Tableau, cmp?: (a: unknown, b: unknown) => number) {
  return this.slice().sort(cmp);
});
definir('toReversed', function (this: Tableau) {
  return this.slice().reverse();
});
definir('with', function (this: Tableau, i: number, v: unknown) {
  const copie = this.slice();
  copie[i < 0 ? this.length + i : i] = v;
  return copie;
});

if (typeof Object.hasOwn !== 'function') {
  Object.defineProperty(Object, 'hasOwn', {
    value: (o: object, k: PropertyKey) => Object.prototype.hasOwnProperty.call(o, k),
    writable: true,
    configurable: true,
  });
}

export {};
