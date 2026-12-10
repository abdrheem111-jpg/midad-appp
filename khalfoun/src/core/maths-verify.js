// Khalfoun 3.18: checks the lesson library's answers twice, independently of the code that made them.
//  1. Here, in plain JavaScript: a small expression reader (the engine's input AND the engine's output:
//     «3x^2 + 2», «(x - 3)(x + 3)», «6π ≈ 18.85», «√(2)», «x^3/3 + ث») evaluates every claimed answer
//     against the question (an equation's roots are put back in, a factorisation is compared with
//     the expression at several points, a derivative with the slope measured numerically…).
//  2. By the maths engine (SymPy, main/math/): `engineAgrees(item, result)` reads the engine's answer
//     and says whether it is the lesson's answer. The test runs every lesson through SymPy; at
//     runtime the lesson card shows «✔ تحقق منه محرك الرياضيات» once the engine agreed.
// Pure.

const AR = '٠١٢٣٤٥٦٧٨٩';

/** Plain text the reader understands: Latin digits, ASCII signs, س/ص as x/y. */
function prep(s) {
  return String(s ?? '').replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/٫/g, '.').replace(/[−–]/g, '-')
    .replace(/×/g, '*').replace(/÷/g, '/').replace(/س/g, 'x').replace(/ص/g, 'y').replace(/π/g, ' pi ')
    .replace(/√/g, ' sqrt ').replace(/\+\s*ث\s*$/, '').replace(/\s+/g, ' ').trim();
}

function tokens(s) {
  const out = [];
  const re = /\s*(\d+(?:\.\d+)?|pi|sqrt|sin|cos|tan|[a-z]|\^|\*\*|[-+*/()])/gy;
  let m; let i = 0;
  while (i < s.length) {
    re.lastIndex = i;
    m = re.exec(s);
    if (!m) { if (/^\s*$/.test(s.slice(i))) break; throw new Error(`cannot read «${s.slice(i, i + 8)}»`); }
    out.push(m[1] === '**' ? '^' : m[1]);
    i = re.lastIndex;
  }
  return out;
}

/**
 * Evaluates an expression for given variable values. Implicit multiplication («3x», «(x+1)(x-1)», «2pi»),
 * powers, sqrt, trig in degrees (school), unary minus.
 * @returns {number}
 */
export function evalExpr(src, vars = {}) {
  const t = tokens(prep(src));
  let p = 0;
  const peek = () => t[p];
  const take = () => t[p++];
  const startsAtom = (k) => k !== undefined && (/^\d/.test(k) || k === '(' || k === 'pi' || k === 'sqrt' || /^(sin|cos|tan)$/.test(k) || /^[a-z]$/.test(k));
  function expr() {
    let v = term();
    while (peek() === '+' || peek() === '-') { const op = take(); const r = term(); v = op === '+' ? v + r : v - r; }
    return v;
  }
  function term() {
    let v = unary();
    for (;;) {
      if (peek() === '*' || peek() === '/') { const op = take(); const r = unary(); v = op === '*' ? v * r : v / r; } else if (startsAtom(peek())) v *= power(); else break;
    }
    return v;
  }
  function unary() { if (peek() === '-') { take(); return -unary(); } if (peek() === '+') { take(); return unary(); } return power(); }
  function power() { const b = atom(); if (peek() === '^') { take(); return b ** unary(); } return b; }
  function atom() {
    const k = take();
    if (k === undefined) throw new Error('unexpected end');
    if (/^\d/.test(k)) return Number(k);
    if (k === '(') { const v = expr(); if (take() !== ')') throw new Error('missing )'); return v; }
    if (k === 'pi') return Math.PI;
    if (k === 'sqrt') return Math.sqrt(power());
    if (/^(sin|cos|tan)$/.test(k)) { const a = (power() * Math.PI) / 180; return Math[k](a); }
    if (/^[a-z]$/.test(k)) { if (!(k in vars)) throw new Error(`no value for ${k}`); return vars[k]; }
    throw new Error(`unexpected «${k}»`);
  }
  const v = expr();
  if (p !== t.length) throw new Error(`left over «${t.slice(p).join('')}»`);
  return v;
}

const close = (a, b, tol = 1e-7) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const SAMPLES = [-2.3, -0.7, 0.5, 1.7, 3.1];
const sameFunction = (f, g) => SAMPLES.every((x) => close(evalExpr(f, { x }), evalExpr(g, { x }), 1e-6));

/**
 * The independent JavaScript check of one claimed answer. item: {task, expr, expect}
 *   evaluate: expect number | solve: expect number[] (roots) or {x, y} or {ineq, at} |
 *   factor / simplify / expand: expect an expression in x (same function, and for factor a product) |
 *   derivative: expect f′ as an expression | integral: {from, to, expect: number} (area) or expect F.
 * @returns {{ok: boolean, why?: string}}
 */
export function checkItem(item) {
  try {
    const { task, expr, expect } = item;
    if (task === 'evaluate') return close(evalExpr(expr), Number(expect), 1e-9) ? { ok: true } : { ok: false, why: `${expr} ≠ ${expect}` };
    if (task === 'solve') {
      if (expect && typeof expect === 'object' && 'ineq' in expect) {
        // «2x + 3 < 11»: the boundary makes both sides equal, a point beyond it on the claimed side satisfies it
        const [L, R] = expr.split(/<=|>=|<|>/); const op = /<=|>=|<|>/.exec(expr)[0];
        if (!close(evalExpr(L, { x: expect.at }), evalExpr(R, { x: expect.at }))) return { ok: false, why: 'boundary' };
        const side = expect.ineq.startsWith('>') ? 1 : -1;
        const holds = (x) => { const l = evalExpr(L, { x }); const r = evalExpr(R, { x }); return op === '<' ? l < r : op === '>' ? l > r : op === '<=' ? l <= r : l >= r; };
        return holds(expect.at + side * 0.37) && !holds(expect.at - side * 0.37) && holds(expect.at) === expect.ineq.includes('=') ? { ok: true } : { ok: false, why: 'side' };
      }
      if (expect && typeof expect === 'object' && !Array.isArray(expect)) {
        const ok = expr.split(',').every((eq) => { const [L, R] = eq.split('='); return close(evalExpr(L, expect), evalExpr(R, expect)); });
        return ok ? { ok: true } : { ok: false, why: 'system' };
      }
      const [L, R] = expr.split('=');
      const roots = [].concat(expect);
      if (!roots.length) return { ok: false, why: 'no roots' };
      for (const x of roots) if (!close(evalExpr(L, { x }), evalExpr(R, { x }), 1e-9)) return { ok: false, why: `x = ${x} does not satisfy ${expr}` };
      // nothing else solves it: sampled between and around the roots
      const lo = Math.min(...roots) - 5; const hi = Math.max(...roots) + 5;
      for (let x = lo + 0.013; x < hi; x += 0.25) {
        if (roots.some((r) => Math.abs(r - x) < 0.3)) continue;
        if (close(evalExpr(L, { x }), evalExpr(R, { x }), 1e-12)) return { ok: false, why: `another root near ${x}` };
      }
      return { ok: true };
    }
    if (task === 'factor' || task === 'simplify' || task === 'expand') {
      if (!sameFunction(expr, expect)) return { ok: false, why: `${expect} is not ${expr}` };
      if (task === 'factor' && !/\)\s*\(|\)\s*\^|^\d+\s*\(/.test(prep(expect))) return { ok: false, why: 'not a product' };
      return { ok: true };
    }
    if (task === 'derivative') {
      const h = 1e-5;
      const ok = SAMPLES.every((x) => close((evalExpr(expr, { x: x + h }) - evalExpr(expr, { x: x - h })) / (2 * h), evalExpr(expect, { x }), 1e-5));
      return ok ? { ok: true } : { ok: false, why: 'slope' };
    }
    if (task === 'integral') {
      // Simpson's rule for the area between from and to
      const { from, to } = item; const n = 400; const hh = (to - from) / n;
      let s = evalExpr(expr, { x: from }) + evalExpr(expr, { x: to });
      for (let i = 1; i < n; i += 1) s += (i % 2 ? 4 : 2) * evalExpr(expr, { x: from + i * hh });
      return close((s * hh) / 3, Number(expect), 1e-6) ? { ok: true } : { ok: false, why: 'area' };
    }
    return { ok: false, why: `unknown task ${task}` };
  } catch (err) { return { ok: false, why: String(err?.message || err) }; }
}

// ------------------------------------------------------------------ reading the engine's answers

/** «x = 2 أو x = 3» → [2, 3]; «x = 3، y = 1» → {x: 3, y: 1}; «x < 3» → {ineq: '<', at: 3}. */
export function readEngineAnswer(answer) {
  // «x = -1 (جذر مكرر)»: the engine's notes in Arabic are not maths
  const a = String(answer || '').split('≈')[0].replace(/\([^)]*[\u0600-\u06FF][^)]*\)/g, '').trim();
  const ineq = /^x\s*(<=|>=|<|>|≤|≥)\s*(.+)$/.exec(a);
  if (ineq) return { ineq: { '≤': '<=', '≥': '>=' }[ineq[1]] || ineq[1], at: evalExpr(ineq[2]) };
  if (/[،,]/.test(a) && /y\s*=/.test(a)) {
    const o = {};
    for (const part of a.split(/[،,]/)) { const m = /^\s*([xy])\s*=\s*(.+)$/.exec(part); if (m) o[m[1]] = evalExpr(m[2]); }
    return o;
  }
  if (/^x\s*=/.test(a)) return a.split('أو').map((p) => evalExpr(p.replace(/^\s*x\s*=\s*/, '')));
  return a;
}

/**
 * Does the maths engine's result agree with the lesson's answer?
 * @param {{task: string, expect: any, from?: number, to?: number}} item
 * @param {{ok: boolean, answer?: string, roots?: string[]}} r the engine's result
 */
export function engineAgrees(item, r) {
  if (!r?.ok) return false;
  try {
    const { task, expect } = item;
    const raw = String(r.answer || '');
    if (task === 'evaluate') {
      const [exact, approx] = raw.split('≈');
      try { if (close(evalExpr(exact), Number(expect), 1e-9)) return true; } catch { /* not plain */ }
      return approx !== undefined && Math.abs(evalExpr(approx) - Number(expect)) < 0.01;
    }
    if (task === 'solve') {
      const got = readEngineAnswer(raw);
      if (expect && typeof expect === 'object' && 'ineq' in expect) return got?.ineq === expect.ineq && close(got.at, expect.at);
      if (expect && typeof expect === 'object' && !Array.isArray(expect)) return close(got?.x, expect.x) && close(got?.y, expect.y);
      const want = [].concat(expect).map(Number).sort((p, q) => p - q);
      const have = (Array.isArray(r.roots) && r.roots.length ? r.roots.map((v) => evalExpr(v)) : got).map(Number).sort((p, q) => p - q);
      return Array.isArray(have) && have.length === want.length && have.every((v, i) => close(v, want[i], 1e-9));
    }
    if (task === 'factor' || task === 'simplify' || task === 'expand' || task === 'derivative') {
      const main = raw.split('،')[0].trim();
      return sameFunction(main, expect);
    }
    if (task === 'integral') {
      // the engine gives F(x) + ث: F(to) − F(from) must be the area
      const F = raw.split('≈')[0];
      return close(evalExpr(F, { x: item.to }) - evalExpr(F, { x: item.from }), Number(expect), 1e-9);
    }
  } catch { return false; }
  return false;
}

/** What to send to the engine for an item: integrals go as the indefinite integral. */
export function engineRequest(item) { return { task: item.task === 'expand' ? 'simplify' : item.task, expr: item.expr }; }
