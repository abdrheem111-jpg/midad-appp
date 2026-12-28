// Exact numbers for the sums Khalfoun does himself (core/known-sums.js, core/more-sums.js): fractions of
// whole numbers, roots and multiples of π, each with how it is written and about how much it is. Pure.

const gcd = (a, b) => { let x = Math.abs(a); let y = Math.abs(b); while (y) [x, y] = [y, x % y]; return x || 1; };
/** An exact number: a fraction of whole numbers (decimals he says become one). */
export class Q {
  constructor(n, d = 1) { let a = n; let b = d; while (!Number.isInteger(a) || !Number.isInteger(b)) { a = Math.round(a * 10 * 1e6) / 1e6; b *= 10; if (b > 1e9) break; } if (b < 0) { a = -a; b = -b; } const g = gcd(a, b); this.n = a / g; this.d = b / g; }
  static of(s) { const [a, b = '1'] = String(s).split('/'); return new Q(Number(a), Number(b)); }
  add(o) { return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { return new Q(this.n * o.n, this.d * o.d); }
  div(o) { return new Q(this.n * o.d, this.d * o.n); }
  pow(k) { let r = new Q(1); for (let i = 0; i < Math.abs(k); i += 1) r = r.mul(this); return k < 0 ? new Q(1).div(r) : r; }
  get v() { return this.n / this.d; }
  get zero() { return this.n === 0; }
  toString() { return this.d === 1 ? `${this.n}` : `${this.n}/${this.d}`; }
}
export const q = (x) => (x instanceof Q ? x : new Q(x));
export const near = (v, n = 2) => { const s = (Math.round(v * 10 ** n) / 10 ** n).toFixed(n); return s.replace(/\.?0+$/, ''); };
/** √ of an exact number: whole when it is, else «√41» and about how much. */
export function root(x) {
  const r = Math.sqrt(x.v);
  if (Number.isInteger(Math.sqrt(x.n)) && Number.isInteger(Math.sqrt(x.d))) return { t: `${new Q(Math.sqrt(x.n), Math.sqrt(x.d))}`, exact: true, v: r };
  return { t: `√${x.d === 1 ? x.n : `(${x})`}`, exact: false, v: r, about: near(r) };
}
/** k × π, exact and about. */
export const pi = (k) => ({ t: `${k.n === 1 && k.d === 1 ? '' : k.d === 1 ? k.n : `(${k})`}π`, about: near(k.v * Math.PI) });
export const squareText = (x) => (x.n < 0 || x.d > 1 ? `(${x})^2` : `${x}^2`);
