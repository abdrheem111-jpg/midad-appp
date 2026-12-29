// Khalfoun 5.13: exact algebra for the exercises of the grade 9 / 10 books: fractions that stay fractions
// («5/6 × (1/4 + 1/8)») and expressions in two letters with any power («9xy + 3x + 6xy - 2x», «3x × 2x^3y^2»,
// «(81x^6)^(1/2)»), so a question a class really gets is answered on the PC. Pure: numbers and strings only.

const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const F = (n, d = 1) => { if (!d || !Number.isSafeInteger(n) || !Number.isSafeInteger(d)) throw new Error('no fraction'); const g = gcd(n, d) * Math.sign(d); return { n: n / g || 0, d: d / g }; };
const add = (a, b) => F(a.n * b.d + b.n * a.d, a.d * b.d); const mul = (a, b) => F(a.n * b.n, a.d * b.d); const div = (a, b) => F(a.n * b.d, a.d * b.n); const negF = (a) => ({ n: -a.n, d: a.d });
const powF = (a, k) => { let r = F(1); for (let i = 0; i < Math.abs(k); i += 1) r = mul(r, a); return k < 0 ? div(F(1), r) : r; };
/** «2.5» → 5/2. */
const ofText = (s) => { const [w, f = ''] = String(s).split('.'); return F(Number(w + f), 10 ** f.length); };
export const fracOf = (v) => { for (let d = 1; d <= 1000; d += 1) if (Math.abs(Math.round(v * d) / d - v) < 1e-10) return F(Math.round(v * d), d); return null; };
export const fText = (f) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`);

// ------------------------------------------------------------------ a sum of fractions, one operation at a time
/** «5/6 * (1/4 + 1/8)» → {lines: ['5/6 × (1/4 + 1/8)', '5/6 × 3/8', '5/16'], value: {n, d}, whys}, or null. A fraction is «a/b» with no spaces, or in brackets. */
export function fracSteps(expr) {
  try {
    const T = []; const s = String(expr).replace(/\((-?\d+)\/(\d+)\)/g, ' {$1/$2} '); const re = /\s*(?:\{(-?\d+)\/(\d+)\}|(\d+)\/(\d+)(?![\d.])|(\d+(?:\.\d+)?)|([+\-*/^()×÷]))/y; let at = 0;
    while (at < s.trimEnd().length) { re.lastIndex = at; const m = re.exec(s); if (!m) return null; at = re.lastIndex; if (m[1]) T.push(F(+m[1], +m[2])); else if (m[3]) T.push(F(+m[3], +m[4])); else if (m[5]) T.push(ofText(m[5])); else T.push({ '×': '*', '÷': '/' }[m[6]] || m[6]); }
    const num = (x) => typeof x === 'object'; for (let i = 0; i < T.length; i += 1) if (T[i] === '-' && (i === 0 || (!num(T[i - 1]) && T[i - 1] !== ')')) && num(T[i + 1])) T.splice(i, 2, negF(T[i + 1]));
    const text = () => T.map((x, i) => (num(x) ? (x.n < 0 && i && T[i - 1] !== '(' ? `(${fText(x)})` : x.d > 1 && T[i + 1] === '^' ? `(${fText(x)})` : fText(x)) : { '*': ' × ', '/': ' ÷ ', '+': ' + ', '-': ' - ' }[x] || x)).join('').trim();
    const lines = [text()]; const whys = [];
    for (let guard = 0; guard < 24 && T.length > 1; guard += 1) {
      const c = T.indexOf(')'); let a = 0; let b = T.length; if (c >= 0) { a = T.lastIndexOf('(', c) + 1; if (!a) return null; b = c; } const inBracket = c >= 0;
      if (b - a === 1) { T.splice(a - 1, 3, T[a]); continue; }
      let i = -1; for (const ops of ['^', '*/', '+-']) { for (let k = a; k < b; k += 1) if (typeof T[k] === 'string' && ops.includes(T[k])) { i = k; break; } if (i >= 0) break; }
      if (i < 1 || !num(T[i - 1]) || !num(T[i + 1])) return null; const [x, op, y] = [T[i - 1], T[i], T[i + 1]];
      if (op === '^' && (y.d !== 1 || Math.abs(y.n) > 12)) return null;
      T.splice(i - 1, 3, op === '+' ? add(x, y) : op === '-' ? add(x, negF(y)) : op === '*' ? mul(x, y) : op === '/' ? div(x, y) : powF(x, y.n));
      whys.push(inBracket ? 'القوس أول' : { '^': 'القوة', '*': 'بسط في بسط ومقام في مقام', '/': 'نضرب في المقلوب', '+': 'نوحد المقامات ونجمع', '-': 'نوحد المقامات ونطرح' }[op]);
      if (inBracket && T[a] === ')' && T[a - 2] === '(') T.splice(a - 2, 3, T[a - 1]);
      lines.push(text());
    }
    return T.length === 1 && num(T[0]) ? { lines, whys, value: T[0] } : null;
  } catch { return null; }
}

// ------------------------------------------------------------------ expressions in x and y
// a sum is a Map from «i|j» (the powers of x and y, whole or a fraction) to its coefficient
const key = (i, j) => `${Math.round(i * 5040) / 5040}|${Math.round(j * 5040) / 5040}`; const pw = (k) => k.split('|').map(Number);
const clean = (P) => { for (const [k, c] of P) if (!c.n) P.delete(k); return P; };
const sum = (A, B, s = 1) => { const P = new Map(A); for (const [k, c] of B) P.set(k, add(P.get(k) || F(0), s < 0 ? negF(c) : c)); return clean(P); };
const prod = (A, B) => { const P = new Map(); for (const [k, c] of A) for (const [l, d] of B) { const [i, j] = pw(k); const [m, n] = pw(l); const q = key(i + m, j + n); P.set(q, add(P.get(q) || F(0), mul(c, d))); } return clean(P); };
const ONE = () => new Map([[key(0, 0), F(1)]]);
const rootF = (c, d) => { if (c.n < 0) throw new Error('root'); const r = (v) => { const z = Math.round(v ** (1 / d)); if (z ** d !== v) throw new Error('root'); return z; }; return F(r(c.n), r(c.d)); };
function power(A, n, d) {
  if (d === 1 && n >= 0 && n <= 6) { let P = ONE(); for (let i = 0; i < n; i += 1) P = prod(P, A); return P; }
  if (A.size !== 1) throw new Error('power'); const [[k, c]] = A; const [i, j] = pw(k); return new Map([[key((i * n) / d, (j * n) / d), powF(d === 1 ? c : rootF(c, d), n)]]);
}
/** The expression as a Map, or null. */
export function algebra(expr) {
  const s = String(expr).replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/'); let i = 0; const eat = (c) => (s[i] === c ? ((i += 1), true) : false);
  const exponent = () => { const m = /^(?:\((-?\d+)(?:\/(\d+))?\)|(-?\d+))/.exec(s.slice(i)); if (!m) throw new Error('exponent'); i += m[0].length; return [Number(m[1] ?? m[3]), Number(m[2] || 1)]; };
  const atom = () => { let P; if (eat('(')) { P = total(); if (!eat(')')) throw new Error(')'); } else { const m = /^\d+(?:\.\d+)?/.exec(s.slice(i)); if (m) { i += m[0].length; P = new Map([[key(0, 0), ofText(m[0])]]); clean(P); } else if (eat('x')) P = new Map([[key(1, 0), F(1)]]); else if (eat('y')) P = new Map([[key(0, 1), F(1)]]); else throw new Error('atom'); } if (eat('^')) P = power(P, ...exponent()); return P; };
  const near = () => { let P = atom(); while (i < s.length && /[(xy]/.test(s[i])) P = prod(P, atom()); return P; }; // 2xy is one thing, so 6xy/2x divides by 2x
  const signed = () => (eat('-') ? prod(new Map([[key(0, 0), F(-1)]]), signed()) : near());
  const term = () => { let P = signed(); while (s[i] === '*' || s[i] === '/') { const op = s[i]; i += 1; const Q = signed(); if (op === '*') P = prod(P, Q); else { if (Q.size !== 1) throw new Error('divide'); const [[k, c]] = Q; const [a, b] = pw(k); P = prod(P, new Map([[key(-a, -b), div(F(1), c)]])); } } return P; };
  const total = () => { let P = term(); while (s[i] === '+' || s[i] === '-') { const op = s[i]; i += 1; P = sum(P, term(), op === '-' ? -1 : 1); } return P; };
  try { const P = total(); return i === s.length && P.size < 24 ? P : null; } catch { return null; }
}
const exp = (v, e) => { if (!e) return ''; if (e === 1) return v; const f = fracOf(e); return `${v}^${f.d > 1 || f.n < 0 ? `(${fText(f)})` : f.n}`; };
const order = (P) => [...P].sort(([a], [b]) => { const [i, j] = pw(a); const [m, n] = pw(b); return m + n - (i + j) || m - i; });
const one = (c, i, j, first) => { const a = { n: Math.abs(c.n), d: c.d }; const v = exp('x', i) + exp('y', j); const k = fText(a); const t = !v ? k : k === '1' ? v : a.d > 1 ? `(${k})${v}` : k + v; return first ? (c.n < 0 ? `-${t}` : t) : ` ${c.n < 0 ? '-' : '+'} ${t}`; };
/** «-6y + 1» reads better as «1 - 6y». */
const first = (L) => (L.length === 2 && L[0][1].n < 0 && L[1][1].n > 0 ? [L[1], L[0]] : L);
/** The Map as the board writes it, highest power first. */
export const algText = (P) => first(order(P)).map(([k, c], n) => one(c, ...pw(k), n === 0)).join('') || '0';
/** Its terms alone: [{c: number, i, j, text}], highest power first. */
export const algTerms = (P) => order(P).map(([k, c]) => { const [i, j] = pw(k); return { c: c.n / c.d, i, j, text: one(c, i, j, true) }; });
export const algKey = (P) => order(P).map(([k, c]) => `${k}:${fText(c)}`).join(' ');
/** The number it makes for these x and y. */
export const algValue = (P, x, y) => [...P].reduce((s, [k, c]) => { const [i, j] = pw(k); return s + (c.n / c.d) * x ** i * y ** j; }, 0);

/** «2x(4 - x^2) + 3(x - 1)» → its pieces between the outer + and -: ['2x(4 - x^2)', '+ 3(x - 1)'] (a piece keeps its sign). */
export function outerTerms(expr) { const s = String(expr).trim(); const out = []; let d = 0; let cur = ''; for (let i = 0; i < s.length; i += 1) { const c = s[i]; if (c === '(') d += 1; if (c === ')') d -= 1; if (d === 0 && (c === '+' || c === '-') && cur.trim() && !/[*/^(×÷]\s*$/.test(cur)) { out.push(cur.trim()); cur = c; } else cur += c; } if (cur.trim()) out.push(cur.trim()); return out; }
/** The biggest thing in every term, taken out: {k, i, j, inside: Map, out: string}, or null when there is nothing. */
export function commonOut(P) {
  const T = algTerms(P); if (T.length < 2 || !T.every((t) => Number.isInteger(t.c) && Number.isInteger(t.i) && Number.isInteger(t.j) && t.i >= 0 && t.j >= 0)) return null;
  const k = T.reduce((a, t) => gcd(a, t.c), 0) * (T.every((t) => t.c < 0) ? -1 : 1); const i = Math.min(...T.map((t) => t.i)); const j = Math.min(...T.map((t) => t.j)); if (Math.abs(k) === 1 && !i && !j) return null;
  const inside = prod(P, new Map([[key(-i, -j), F(1, k)]])); return { k, i, j, inside, out: one(F(k), i, j, true) };
}
