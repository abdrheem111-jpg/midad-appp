// School maths typeset the way an Omani maths book writes it: stacked fractions, small raised
// powers, a real root sign, Arabic-Indic digits with «٫», the unknowns س ص ع, and the whole line
// read from right to left (or left to right when the teacher prefers).
//
// The trick that keeps it correct: nothing here relies on the browser's bidi algorithm. A line is
// first laid out in READING order (the first thing read at x = 0), then — for right-to-left — every
// x is mirrored and the few asymmetric signs (< > ≤ ≥ ∈ → …) are swapped. Each atom (a number such
// as ١٢٫٥, a letter, a function name, an Arabic phrase) is drawn on its own, so digits never get
// reordered and «١١/٢» can never read one way here and the other way there. Brackets, the root sign
// and fraction bars are drawn as paths, so mirroring them is just flipping x.
//
// Pure: no DOM. Text widths come from an injected `measure(text, size, role)`; a deterministic
// estimate is used when none is given (tests, the main process).

import { MARK } from './math-sketch.js';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const SUPS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+', 'ⁿ': 'n' };
const SUBS = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
/** Function names, Latin and Arabic, to one canonical name. */
const FN_NAMES = { sin: 'sin', cos: 'cos', tan: 'tan', log: 'log', ln: 'ln', sqrt: 'sqrt', abs: 'abs', exp: 'exp', جا: 'sin', جتا: 'cos', ظا: 'tan', لو: 'log', لن: 'ln', جذر: 'sqrt', مطلق: 'abs' };
const FN_AR = { sin: 'جا', cos: 'جتا', tan: 'ظا', log: 'لو', ln: 'لن', exp: 'exp' };
const LAT_AR = { x: 'س', y: 'ص', z: 'ع', a: 'أ', b: 'ب', c: 'ج', d: 'د', k: 'ك', m: 'م', n: 'ن', t: 'ت', r: 'ر', h: 'هـ', l: 'ل' };
const AR_LAT = { س: 'x', ص: 'y', ع: 'z', أ: 'a', ا: 'a', ب: 'b', ج: 'c', د: 'd', ك: 'k', م: 'm', ن: 'n', ت: 't', ر: 'r', ل: 'l' };
/** Arabic letters that can be a single unknown or parameter («٤أج» is ٤·أ·ج). */
const MATH_LETTERS = new Set('سصعأابجدكمنتلرثهـ'.split(''));
const RELS = new Set(['=', '≠', '≈', '<', '>', '≤', '≥', '∈', '∉', '≡', '→', '←', '⇒', '⇐', '⇔']);
/** Signs that point somewhere: swapped when the line is mirrored for right-to-left. */
export const MIRROR = { '<': '>', '>': '<', '≤': '≥', '≥': '≤', '∈': '∋', '∋': '∈', '∉': '∌', '→': '←', '←': '→', '⇒': '⇐', '⇐': '⇒' };
const ARABIC_RUN = /[ء-يٱ-ۓ]/;

// ------------------------------------------------------------------ tokens

/**
 * Splits a line into tokens. Accepts the solver's plain form («2x^2 - 3x + 1 = 0», «x = 4/k»,
 * «√(13)», «]−∞ ، 4]»), the teacher's Arabic («٢س² − ٩»، «جا ٣٠»), and the screen form made by
 * mathText (raised pieces marked with MARK characters).
 */
export function tokenize(src) {
  let s = String(src ?? '').slice(0, 400);
  s = s.split(MARK.supOpen).join('^(').split(MARK.supClose).join(')').split(MARK.subOpen).join('_(').split(MARK.subClose).join(')');
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿ]+/g, (m) => `^(${[...m].map((c) => SUPS[c]).join('')})`);
  s = s.replace(/[₀-₉]+/g, (m) => `_(${[...m].map((c) => SUBS[c]).join('')})`);
  s = s.replace(/\*\*/g, '^').replace(/<=|=<|⩽/g, '≤').replace(/>=|=>|⩾/g, '≥').replace(/!=/g, '≠').replace(/\+-|\+\/-/g, '±').replace(/->/g, '→');
  s = s.replace(/[ً-ْ]/g, '').replace(/ـ(?!$)/g, (m, i) => (s[i - 1] === 'ه' ? m : ''));
  const out = [];
  let i = 0; let sp = false;
  const push = (k, v, extra = {}) => { out.push({ k, v, sp, ...extra }); sp = false; };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { sp = true; i += 1; continue; }
    if (/[0-9٠-٩]/.test(c)) {
      let j = i; let v = '';
      while (j < s.length) {
        const d = s[j];
        if (/[0-9]/.test(d)) v += d;
        else if (/[٠-٩]/.test(d)) v += String(AR_DIGITS.indexOf(d));
        else if (/[.٫]/.test(d) && /[0-9٠-٩]/.test(s[j + 1] || '') && !v.includes('.')) v += '.';
        else if (d === '٬') { /* thousands separator: dropped */ } else break;
        j += 1;
      }
      push('num', v); i = j; continue;
    }
    if (/[A-Za-z]/.test(c)) {
      let j = i; while (j < s.length && /[A-Za-z]/.test(s[j])) j += 1;
      const w = s.slice(i, j); const lw = w.toLowerCase();
      if (FN_NAMES[lw]) push('fn', FN_NAMES[lw]);
      else if (lw === 'pi') push('const', 'π');
      else if (lw === 'oo' || lw === 'inf' || lw === 'infinity') push('inf', '∞');
      else if (w === 'E') push('const', 'e');
      else if (lw === 'abs') push('fn', 'abs');
      else [...w].forEach((ch) => push('id', ch));
      i = j; continue;
    }
    if (ARABIC_RUN.test(c)) {
      let j = i; while (j < s.length && (ARABIC_RUN.test(s[j]) || s[j] === 'ـ')) j += 1;
      let w = s.slice(i, j);
      if (w === 'هـ') { push('const', 'e'); i = j; continue; }
      w = w.replace(/ـ/g, '');
      const before = s[i - 1] || ' '; const after = s[j] || ' ';
      if (FN_NAMES[w]) push('fn', FN_NAMES[w]);
      else if (w.length >= 2 && after === '(') push('fn', w); // «إشارة(…)»: any Arabic name written like a function
      else if (w.length === 1 && w !== 'و') push('id', w);
      else if (w.length <= 3 && [...w].every((ch) => MATH_LETTERS.has(ch)) && (/[0-9٠-٩)^²³]/.test(before) || /[(^²³⁰-⁹]/.test(after))) [...w].forEach((ch) => push('id', ch));
      else push('text', w);
      i = j; continue;
    }
    if (c === '√') { push('fn', 'sqrt'); i += 1; continue; }
    if (c === 'π') { push('const', 'π'); i += 1; continue; }
    if (c === '∞') { push('inf', '∞'); i += 1; continue; }
    if ('+±∓'.includes(c)) { push('op', c === '∓' ? '±' : c); i += 1; continue; }
    if ('-−–—'.includes(c)) { push('op', '−'); i += 1; continue; }
    if ('*×·'.includes(c)) { push('op', '×'); i += 1; continue; }
    if (c === '÷' || c === '/' || c === '^' || c === '_') { push('op', c); i += 1; continue; }
    if (c === '∪' || c === '∩') { push('op', c); i += 1; continue; }
    if (RELS.has(c)) { push('rel', c); i += 1; continue; }
    if ('([{'.includes(c)) { push('open', c); i += 1; continue; }
    if (')]}'.includes(c)) { push('close', c); i += 1; continue; }
    if (c === '|') { push('bar', c); i += 1; continue; }
    if ('،,؛;'.includes(c)) { push('sep', c); i += 1; continue; }
    if ('°%٪!'.includes(c)) { push('post', c === '%' ? '٪' : c); i += 1; continue; }
    push('text', c); i += 1;
  }
  return out;
}

// ------------------------------------------------------------------ parser

/**
 * The line as a tree. Grammar (implicit multiplication as SymPy reads it, so «1/2x» is ½·x, the
 * way the solver computed it; `/` and implicit products are one left-to-right level):
 *   line   := item (sep? item)*            sep: ، , ؛ ;  (and words like «أو» become text items)
 *   item   := expr (rel expr)*             rel: = ≠ ≈ < > ≤ ≥ ∈ → …
 *   expr   := sign? term ((+ | − | ± | ∪ | ∩) term)*
 *   term   := factor ((× | ÷ | /)? factor)*
 *   factor := (− | + | ±) factor | power post*
 *   power  := atom (^ tight)? (_ atom)?      post: ° ٪ !
 *   atom   := num | letter | π | e | ∞ | fn arg | √ arg | ( line ) | |expr| | interval | text
 *   interval := (] | [) item ، item (] | [)   «]−∞ ، 4]»: open at −∞, closed at 4
 * Never throws: anything it cannot read comes back as one text node, with ok = false.
 * @returns {{ok: boolean, tree: object, warnings: string[]}}
 */
export function parseDisplay(src) {
  const toks = tokenize(src);
  let p = 0; let id = 0; let absDepth = 0;
  const warnings = [];
  const N = (t, o) => ({ t, id: ++id, ...o });
  const peek = (k = 0) => toks[p + k];
  const is = (k, v) => { const t = peek(); return Boolean(t) && t.k === k && (v === undefined || t.v === v); };
  const fail = (m) => { throw new Error(m); };

  const startsAtom = (t) => t && (['num', 'id', 'const', 'inf', 'fn', 'open'].includes(t.k) || (t.k === 'bar' && absDepth === 0) || (t.k === 'close' && t.v === ']'));

  function line(stop) {
    const kids = [];
    let guard = 0;
    while (p < toks.length && !(stop && stop())) {
      if (guard++ > 200) fail('loop');
      if (is('sep')) { kids.push(N('sep', { v: peek().v })); p += 1; continue; }
      const before = p;
      kids.push(item());
      if (p === before) fail(`unexpected ${peek()?.v}`);
    }
    if (!kids.length) return N('row', { kids: [] });
    return kids.length === 1 ? kids[0] : N('row', { kids });
  }

  function item() {
    const first = expr();
    if (!is('rel')) return first;
    const kids = [first]; const ops = [];
    while (is('rel')) { ops.push(peek().v); p += 1; kids.push(expr()); }
    return N('rel', { kids, ops });
  }

  function expr() {
    let lead = null;
    if (is('op', '−') || is('op', '+') || is('op', '±')) { lead = peek().v; p += 1; }
    let first = term();
    if (lead === '−') first = N('neg', { a: first });
    else if (lead === '±') first = N('pm', { a: first });
    const kids = [first]; const ops = [];
    while (is('op') && ['+', '−', '±', '∪', '∩'].includes(peek().v)) {
      ops.push(peek().v); p += 1;
      kids.push(term());
    }
    return kids.length === 1 ? kids[0] : N('sum', { kids, ops });
  }

  function term() {
    if (is('text')) return text();
    let acc = [factor()]; let ops = [];
    const collapse = () => (acc.length === 1 ? acc[0] : N('prod', { kids: acc, ops }));
    for (;;) {
      const t = peek();
      if (!t) break;
      if (t.k === 'op' && t.v === '/') {
        p += 1;
        // once stacked, the brackets around the top or the bottom are not needed: (س² − ١)/(س + ١) is drawn as the book does
        const bare = (n) => (n && n.t === 'group' && n.open === '(' ? n.a : n);
        const num = bare(collapse()); const den = bare(factor());
        const f = num.t === 'neg' ? N('neg', { a: N('frac', { num: num.a, den }) }) : N('frac', { num, den });
        acc = [f]; ops = [];
        continue;
      }
      if (t.k === 'op' && (t.v === '×' || t.v === '÷')) { p += 1; ops.push(t.v); acc.push(factor()); continue; }
      if (startsAtom(t) && t.k !== 'close' && !(t.k === 'open' && t.v !== '(')) { ops.push(null); acc.push(factor()); continue; }
      break;
    }
    return collapse();
  }

  function factor() {
    if (is('op', '−')) { p += 1; return N('neg', { a: factor() }); }
    if (is('op', '+')) { p += 1; return factor(); }
    if (is('op', '±')) { p += 1; return N('pm', { a: factor() }); }
    let a = power();
    while (is('post')) { a = N('post', { a, v: peek().v }); p += 1; }
    return a;
  }

  function power() {
    let base = atom();
    if (is('op', '^')) {
      p += 1;
      let exp;
      if (is('op', '−')) { p += 1; exp = N('neg', { a: atom() }); } else exp = atom();
      if (exp.t === 'group' && exp.open === '(') exp = exp.a;
      if (is('op', '^')) { p += 1; exp = N('pow', { base: exp, exp: unwrap(atom()) }); } // 2^3^2: right to left
      base = N('pow', { base, exp });
    }
    if (is('op', '_')) { p += 1; base = N('sub', { base, idx: unwrap(atom()) }); }
    return base;
  }

  const unwrap = (n) => (n.t === 'group' && n.open === '(' ? n.a : n);

  function text() {
    const words = [];
    while (is('text')) { words.push((peek().sp && words.length ? ' ' : '') + peek().v); p += 1; }
    return N('text', { v: words.join('') });
  }

  function atom() {
    const t = peek();
    if (!t) fail('end');
    if (t.k === 'num') {
      p += 1;
      const whole = N('num', { v: t.v });
      const [a, bar, b] = [peek(), peek(1), peek(2)];
      if (a?.k === 'num' && a.sp && bar?.k === 'op' && bar.v === '/' && b?.k === 'num' && ![t, a, b].some((q) => q.v.includes('.')) && Number(a.v) < Number(b.v)) { // «3 1/2»: three and a half, not «31/2»
        p += 3;
        return N('prod', { kids: [whole, N('frac', { num: N('num', { v: a.v }), den: N('num', { v: b.v }) })], ops: [null], mixed: true });
      }
      return whole;
    }
    if (t.k === 'id') { p += 1; return N('id', { v: t.v }); }
    if (t.k === 'const') { p += 1; return N('const', { v: t.v }); }
    if (t.k === 'inf') { p += 1; return N('inf', { v: '∞' }); }
    if (t.k === 'text') return text();
    if (t.k === 'fn') {
      p += 1;
      if (t.v === 'sqrt') { const a = is('open', '(') ? unwrap(atom()) : power(); return N('sqrt', { a }); }
      if (t.v === 'abs' && is('open', '(')) return N('abs', { a: unwrap(atom()) });
      if (is('open', '(')) return N('fn', { name: t.v, arg: atom(), paren: true });
      let arg = power();
      while (is('post')) { arg = N('post', { a: arg, v: peek().v }); p += 1; }
      return N('fn', { name: t.v, arg, paren: false });
    }
    if (t.k === 'bar') {
      p += 1; absDepth += 1;
      const a = expr();
      absDepth -= 1;
      if (!is('bar')) fail('abs');
      p += 1;
      return N('abs', { a });
    }
    if (t.k === 'open' || (t.k === 'close' && t.v === ']')) {
      if (t.v === '[' || t.v === ']') { const iv = tryInterval(); if (iv) return iv; }
      if (t.k === 'close') fail('bracket');
      const close = { '(': ')', '[': ']', '{': '}' }[t.v];
      p += 1;
      const saved = absDepth; absDepth = 0;
      const a = line(() => is('close'));
      absDepth = saved;
      if (!is('close', close)) fail('paren');
      p += 1;
      return N('group', { open: t.v, close, a });
    }
    fail(`atom ${t.v}`);
    return null;
  }

  function tryInterval() {
    const start = p; const open = peek().v;
    try {
      p += 1;
      const saved = absDepth; absDepth = 0;
      const lo = item();
      if (!is('sep')) throw new Error('no sep');
      p += 1;
      const hi = item();
      absDepth = saved;
      const c = peek();
      if (!c || !((c.k === 'close' && c.v === ']') || (c.k === 'open' && c.v === '['))) throw new Error('no close');
      p += 1;
      return N('interval', { lo, hi, loClosed: open === '[', hiClosed: c.v === ']' });
    } catch { p = start; return null; }
  }

  try {
    const tree = line();
    if (p < toks.length) fail('rest');
    return { ok: true, tree, warnings };
  } catch (err) {
    warnings.push(String(err.message || err));
    return { ok: false, tree: { t: 'text', id: 1, v: String(src ?? '').replace(/[-]/g, '').trim() }, warnings };
  }
}

/** Does the tree hold real maths (an operator, a relation, a fraction, a power…), not just words? */
export function isMathy(tree) {
  let maths = 0; let words = 0; let things = 0;
  walk(tree, (n) => {
    if (['rel', 'sum', 'frac', 'pow', 'sqrt', 'abs', 'interval', 'sub', 'pm'].includes(n.t)) maths += 1;
    if (n.t === 'prod' && n.ops.some(Boolean)) maths += 1;
    if (n.t === 'fn') maths += 1;
    if (['num', 'id', 'const', 'inf'].includes(n.t)) things += 1;
    if (n.t === 'text') words += n.v.split(/\s+/).filter((w) => ARABIC_RUN.test(w) || /[A-Za-z]{2}/.test(w)).length;
  });
  return { maths: maths > 0 && things > 0, words };
}

export function walk(n, fn) {
  if (!n || typeof n !== 'object') return;
  fn(n);
  for (const k of ['kids', 'a', 'num', 'den', 'base', 'exp', 'idx', 'arg', 'lo', 'hi']) {
    const v = n[k];
    if (Array.isArray(v)) v.forEach((c) => walk(c, fn)); else if (v && typeof v === 'object' && v.t) walk(v, fn);
  }
}

/** A canonical string of a subtree (no ids): equal maths, equal key. */
export function keyOf(n) {
  if (!n) return '';
  switch (n.t) {
    case 'id': return `id:${AR_LAT[n.v] || n.v}`; // س and x are the same unknown
    case 'num': case 'const': case 'inf': case 'text': case 'sep': return `${n.t}:${n.v}`;
    case 'rel': return `rel(${n.kids.map((k, i) => `${i ? n.ops[i - 1] : ''}${keyOf(k)}`).join('')})`;
    case 'sum': return `sum(${n.kids.map((k, i) => `${i ? n.ops[i - 1] : ''}${keyOf(k)}`).join('')})`;
    case 'prod': return `prod(${n.kids.map((k, i) => `${i ? n.ops[i - 1] || '·' : ''}${keyOf(k)}`).join('')})`;
    case 'frac': return `frac(${keyOf(n.num)}/${keyOf(n.den)})`;
    case 'neg': return `neg(${keyOf(n.a)})`;
    case 'pm': return `pm(${keyOf(n.a)})`;
    case 'pow': return `pow(${keyOf(n.base)}^${keyOf(n.exp)})`;
    case 'sub': return `sub(${keyOf(n.base)}_${keyOf(n.idx)})`;
    case 'post': return `post(${keyOf(n.a)}${n.v})`;
    case 'fn': return `fn:${n.name}(${keyOf(n.arg)})`;
    case 'sqrt': return `sqrt(${keyOf(n.a)})`;
    case 'abs': return `abs(${keyOf(n.a)})`;
    case 'group': return `${n.open}${keyOf(n.a)}${n.close}`;
    case 'interval': return `iv(${n.loClosed}${keyOf(n.lo)},${keyOf(n.hi)}${n.hiClosed})`;
    case 'row': return `row(${n.kids.map(keyOf).join(' ')})`;
    default: return '?';
  }
}

// ------------------------------------------------------------------ what changed between two steps

const core = (n) => (n && n.t === 'row' && n.kids.length === 1 ? n.kids[0] : n);
function termsOf(side) {
  if (side.t === 'sum') return side.kids.map((k, i) => ({ node: k, key: `${i ? side.ops[i - 1] : '+'}${keyOf(k)}` }));
  if (side.t === 'neg') return [{ node: side, key: `−${keyOf(side.a)}` }];
  return [{ node: side, key: `+${keyOf(side)}` }];
}

/**
 * The parts of `next` that are new compared with the step before it, side by side: in
 * «٢س + ٣ = ١١» → «٢س = ١١ − ٣» only «− ٣» is new. Returns the ids of the new nodes.
 * @param {object|string|null} prev tree or text of the previous step
 * @param {object|string} next tree or text of this step
 */
export function diffSteps(prev, next) {
  const set = new Set();
  const P = core(typeof prev === 'string' ? parseDisplay(prev).tree : prev);
  const Q = core(typeof next === 'string' ? parseDisplay(next).tree : next);
  if (!P || !Q || P.t !== 'rel' || Q.t !== 'rel') return set;
  Q.kids.forEach((side, i) => {
    const before = P.kids[i];
    if (!before) { set.add(side.id); return; } // a new side («… ≈ ٠٫٦٩٧»): all of it is new
    if (keyOf(before) === keyOf(side)) return;
    const pool = termsOf(before).map((t) => t.key);
    for (const t of termsOf(side)) {
      const at = pool.indexOf(t.key);
      if (at >= 0) pool.splice(at, 1); else set.add(t.node.id);
    }
  });
  return set;
}

// ------------------------------------------------------------------ layout

/** A width estimate in em per character class (close to Tajawal bold). */
export function estimateWidth(text, size) {
  let w = 0;
  for (const c of String(text)) {
    if (/[0-9٠-٩]/.test(c)) w += 0.56;
    else if (ARABIC_RUN.test(c)) w += 0.5;
    else if (/[a-z]/i.test(c)) w += 0.55;
    else if (c === ' ') w += 0.25;
    else if ('٫.،,'.includes(c)) w += 0.28;
    else w += 0.62;
  }
  return w * size;
}

const emptyBox = () => ({ w: 0, asc: 0, desc: 0, items: [], hls: [], anchor: null });

function shift(dst, box, dx, dy) {
  for (const it of box.items) {
    if (it.k === 'p') dst.items.push({ ...it, pts: it.pts.map(([x, y]) => [x + dx, y + dy]) });
    else dst.items.push({ ...it, x: it.x + dx, y: it.y + dy });
  }
  for (const h of box.hls) dst.hls.push({ ...h, x: h.x + dx, y: h.y + dy });
}

/** Boxes one after another in reading order, each with a gap before it (in px). */
function hrow(parts) {
  const out = emptyBox();
  let x = 0;
  for (const { box, gap = 0 } of parts) {
    if (!box) continue;
    x += gap;
    shift(out, box, x, 0);
    if (out.anchor === null && box.anchor !== null) out.anchor = x + box.anchor;
    out.asc = Math.max(out.asc, box.asc); out.desc = Math.max(out.desc, box.desc);
    x += box.w;
  }
  out.w = x;
  return out;
}

/**
 * Lays a tree out as positioned atoms, bars and paths.
 * @param {object} tree from parseDisplay
 * @param {{dir?: 'rtl'|'ltr', digits?: 'arabic'|'latin', size?: number, measure?: Function, minusSide?: 'auto'|'left'|'right', mixed?: boolean, highlight?: Set<number>}} [o]
 * @returns {{w: number, asc: number, desc: number, items: object[], hls: object[], anchor: number|null, dir: string, size: number}}
 *   items: {k:'t', s, x (left), y (baseline), w, size, role, rtl} · {k:'r', x, y, w, h} · {k:'p', pts, lw};
 *   y grows downwards from the baseline; anchor: x of the first relation sign («=») centre.
 */
export function layout(tree, o = {}) {
  const opt = { dir: 'rtl', digits: 'arabic', size: 40, minusSide: 'auto', mixed: false, ...o };
  const size0 = Math.max(8, Number(opt.size) || 40);
  const measure = typeof opt.measure === 'function' ? opt.measure : estimateWidth;
  const hl = opt.highlight instanceof Set ? opt.highlight : new Set(opt.highlight || []);
  const ar = opt.digits !== 'latin';
  const rtl = opt.dir !== 'ltr';
  const minusFirst = !((rtl && opt.minusSide === 'left') || (!rtl && opt.minusSide === 'right'));

  const num = (v) => (ar ? v.replace('.', '٫').replace(/[0-9]/g, (d) => AR_DIGITS[d]) : v);
  const letter = (v) => (ar ? LAT_AR[v] || v : AR_LAT[v] || v);
  const words = (v) => (ar ? v.replace(/(\d)\.(\d)/g, '$1٫$2').replace(/[0-9]/g, (d) => AR_DIGITS[d]) : v.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))));

  function atom(s, size, role) {
    const w = measure(s, size, role);
    const tall = ARABIC_RUN.test(s);
    return { w, asc: size * (tall ? 0.8 : 0.74), desc: size * (tall ? 0.36 : 0.24), items: [{ k: 't', s, x: 0, y: 0, w, size, role, rtl: tall && role !== 'id' }], hls: [], anchor: null };
  }
  const em = (size, f) => size * f;

  function fence(kind, box, size, side) {
    // a bracket drawn as a path, as tall as what it holds; side: 'open' | 'close' in reading order
    const top = -Math.max(box.asc, size * 0.76); const bot = Math.max(box.desc, size * 0.24);
    const h = bot - top; const pw = Math.min(size * 0.42, size * 0.24 + h * 0.06); const lw = Math.max(1.5, size * 0.07);
    let pts;
    if (kind === '(' || kind === ')') {
      pts = [];
      for (let k = 0; k <= 12; k += 1) { const t = k / 6 - 1; pts.push([pw * 0.25 + pw * 0.55 * t * t, top + (t + 1) * h / 2]); }
    } else if (kind === '[' || kind === ']') {
      pts = [[pw * 0.8, top], [pw * 0.3, top], [pw * 0.3, bot], [pw * 0.8, bot]];
    } else if (kind === '|') {
      pts = [[pw * 0.5, top], [pw * 0.5, bot]];
    } else { // { }
      const m = (top + bot) / 2;
      pts = [[pw * 0.85, top], [pw * 0.5, top + h * 0.06], [pw * 0.5, m - h * 0.08], [pw * 0.15, m], [pw * 0.5, m + h * 0.08], [pw * 0.5, bot - h * 0.06], [pw * 0.85, bot]];
    }
    // a closing bracket in reading order is the opening one flipped
    if (side === 'close') pts = pts.map(([x, y]) => [pw - x, y]);
    return { w: pw, asc: -top + lw, desc: bot + lw / 2, items: [{ k: 'p', pts, lw, x: 0, y: 0 }], hls: [], anchor: null };
  }

  function fenced(open, close, box, size) {
    const b = hrow([{ box: fence(open, box, size, 'open') }, { box, gap: em(size, 0.04) }, { box: fence(close, box, size, 'close'), gap: em(size, 0.04) }]);
    b.anchor = null;
    return b;
  }

  function L(n, size, depth) {
    const b = L0(n, size, depth);
    if (n && hl.has(n.id)) {
      for (const it of b.items) it.hl = true;
      b.hls.push({ x: -size * 0.08, y: -b.asc - size * 0.04, w: b.w + size * 0.16, h: b.asc + b.desc + size * 0.08 });
    }
    return b;
  }

  function L0(n, size, depth) {
    switch (n?.t) {
      case 'num': return atom(num(n.v), size, 'num');
      case 'id': return atom(letter(n.v), size, 'id');
      case 'const': return atom(n.v === 'e' ? (ar ? 'هـ' : 'e') : n.v, size, 'id');
      case 'inf': return atom('∞', size, 'op');
      case 'text': return atom(words(n.v), size * 0.92, 'text');
      case 'sep': return atom(ar ? '،' : ',', size, 'sep');
      case 'row': {
        const parts = [];
        n.kids.forEach((k, i) => {
          const prev = n.kids[i - 1];
          const gap = !i ? 0 : k.t === 'sep' ? em(size, 0.06) : prev?.t === 'sep' ? em(size, 0.42) : em(size, 0.36);
          parts.push({ box: L(k, size, depth), gap });
        });
        return hrow(parts);
      }
      case 'rel': {
        const parts = []; let anchor = null;
        n.kids.forEach((k, i) => {
          if (i) {
            const r = atom(n.ops[i - 1], size, 'rel');
            parts.push({ box: r, gap: em(size, 0.3) });
            if (anchor === null) anchor = parts.length - 1;
          }
          parts.push({ box: L(k, size, depth), gap: i ? em(size, 0.3) : 0 });
        });
        const out = hrow(parts);
        // anchor: the centre of the first relation sign
        let x = 0;
        for (let k = 0; k < parts.length; k += 1) { x += parts[k].gap; if (k === anchor) { out.anchor = x + parts[k].box.w / 2; break; } x += parts[k].box.w; }
        return out;
      }
      case 'sum': {
        const parts = [];
        n.kids.forEach((k, i) => {
          const kb = L(k, size, depth);
          if (i) {
            const op = atom(n.ops[i - 1], size, 'op');
            if (hl.has(k.id)) { for (const it of op.items) it.hl = true; }
            parts.push({ box: op, gap: em(size, 0.22) });
          }
          parts.push({ box: kb, gap: i ? em(size, 0.22) : 0 });
        });
        const out = hrow(parts); out.anchor = null; return out;
      }
      case 'prod': {
        const parts = [];
        n.kids.forEach((k, i) => {
          const kb = L(k, size, depth);
          if (i) {
            const op = n.ops[i - 1];
            if (op) { parts.push({ box: atom(op, size, 'op'), gap: em(size, 0.16) }); parts.push({ box: kb, gap: em(size, 0.16) }); return; }
            const prevNum = n.kids[i - 1].t === 'num' && k.t === 'num';
            parts.push({ box: kb, gap: em(size, prevNum ? 0.2 : 0.03) });
            return;
          }
          parts.push({ box: kb });
        });
        const out = hrow(parts); out.anchor = null; return out;
      }
      case 'neg': case 'pm': {
        const sign = atom(n.t === 'neg' ? '−' : '±', size, 'op');
        const a = L(n.a, size, depth);
        const out = minusFirst ? hrow([{ box: sign }, { box: a, gap: em(size, 0.03) }]) : hrow([{ box: a }, { box: sign, gap: em(size, 0.03) }]);
        out.anchor = null; return out;
      }
      case 'frac': {
        if (opt.mixed && n.num.t === 'num' && n.den.t === 'num' && /^\d+$/.test(n.num.v) && /^\d+$/.test(n.den.v)) {
          const a = Number(n.num.v); const d = Number(n.den.v);
          if (d > 0 && a > d && a % d) {
            const whole = atom(num(String(Math.floor(a / d))), size, 'num');
            const f = L0({ t: 'frac', num: { t: 'num', v: String(a % d) }, den: { t: 'num', v: String(d) } }, size, depth);
            const out = hrow([{ box: whole }, { box: f, gap: em(size, 0.06) }]); out.anchor = null; return out;
          }
        }
        const inner = depth === 0 ? size * 0.88 : Math.max(size * 0.78, 9);
        const nb = L(n.num, inner, depth + 1); const db = L(n.den, inner, depth + 1);
        const t = Math.max(2, size * 0.065); const axis = size * 0.3; const gap = size * 0.12; const pad = size * 0.1;
        const w = Math.max(nb.w, db.w) + pad * 2;
        const out = emptyBox();
        shift(out, nb, (w - nb.w) / 2, -(axis + t / 2 + gap + nb.desc));
        shift(out, db, (w - db.w) / 2, -axis + t / 2 + gap + db.asc);
        out.items.push({ k: 'r', x: 0, y: -axis - t / 2, w, h: t });
        out.w = w;
        out.asc = axis + t / 2 + gap + nb.desc + nb.asc;
        out.desc = Math.max(0, -axis + t / 2 + gap + db.asc + db.desc);
        return out;
      }
      case 'pow': {
        const base = L(n.base, size, depth);
        const es = Math.max(size * 0.74, 9); // Tajawal's small ٢ ٣ need the room to read from the back
        const e = L(n.exp, es, depth + 1);
        const rise = Math.max(size * 0.42, base.asc - e.asc * 0.55);
        const out = emptyBox();
        shift(out, base, 0, 0);
        shift(out, e, base.w + size * 0.04, -rise);
        out.w = base.w + size * 0.04 + e.w;
        out.asc = Math.max(base.asc, rise + e.asc); out.desc = Math.max(base.desc, e.desc - rise);
        return out;
      }
      case 'sub': {
        const base = L(n.base, size, depth);
        const e = L(n.idx, Math.max(size * 0.62, 9), depth + 1);
        const out = emptyBox();
        shift(out, base, 0, 0); shift(out, e, base.w + size * 0.03, size * 0.22);
        out.w = base.w + size * 0.03 + e.w; out.asc = base.asc; out.desc = Math.max(base.desc, size * 0.22 + e.desc);
        return out;
      }
      case 'post': {
        const a = L(n.a, size, depth);
        const g = atom(n.v, n.v === '°' ? size * 0.8 : size, 'op');
        if (n.v === '°') g.items[0].y = -size * 0.08;
        const out = hrow([{ box: a }, { box: g, gap: size * 0.02 }]); out.anchor = null; return out;
      }
      case 'fn': {
        const name = atom(ar ? FN_AR[n.name] || n.name : n.name, size * 0.95, 'fn');
        const arg = n.paren && n.arg.t === 'group' ? fenced('(', ')', L(n.arg.a, size, depth), size) : L(n.arg, size, depth);
        const out = hrow([{ box: name }, { box: arg, gap: em(size, n.paren ? 0.06 : 0.16) }]); out.anchor = null; return out;
      }
      case 'sqrt': {
        const r = L(n.a, size, depth);
        const lw = Math.max(1.5, size * 0.065); const pad = size * 0.14; const sw = size * 0.5;
        const top = -(Math.max(r.asc, size * 0.7) + pad); const bot = Math.max(r.desc, size * 0.12);
        const x0 = size * 0.03;
        const pts = [[x0, top * 0.42], [x0 + sw * 0.22, top * 0.5], [x0 + sw * 0.52, bot], [x0 + sw, top], [x0 + sw + size * 0.06 + r.w + size * 0.08, top]];
        const out = emptyBox();
        out.items.push({ k: 'p', pts, lw, x: 0, y: 0 });
        shift(out, r, x0 + sw + size * 0.06, 0);
        out.w = x0 + sw + size * 0.06 + r.w + size * 0.1;
        out.asc = -top + lw; out.desc = bot + lw / 2;
        return out;
      }
      case 'abs': return fenced('|', '|', L(n.a, size, depth), size);
      case 'group': return fenced(n.open, n.close, L(n.a, size, depth), size);
      case 'interval': {
        const lo = L(n.lo, size, depth); const hi = L(n.hi, size, depth);
        const mid = hrow([{ box: lo }, { box: atom(ar ? '،' : ',', size, 'sep'), gap: em(size, 0.08) }, { box: hi, gap: em(size, 0.36) }]);
        // French notation, as in the books: a closed end's bracket faces the number, an open end's faces away
        const ob = fence('[', mid, size, n.loClosed ? 'open' : 'close');
        const cb = fence('[', mid, size, n.hiClosed ? 'close' : 'open');
        const out = hrow([{ box: ob }, { box: mid, gap: em(size, 0.06) }, { box: cb, gap: em(size, 0.06) }]); out.anchor = null; return out;
      }
      default: return emptyBox();
    }
  }

  const box = L(tree, size0, 0);
  box.asc = Math.max(box.asc, size0 * 0.74); box.desc = Math.max(box.desc, size0 * 0.24);
  if (rtl) {
    const W = box.w; const lone = tree?.t === 'text' && /^\s*[<>≤≥]\s*$/.test(String(tree.v)); // 5.13: a sign that stands alone opens towards the same side as in its line
    for (const it of box.items) {
      if (it.k === 'p') it.pts = it.pts.map(([x, y]) => [W - x, y]);
      else it.x = W - it.x - it.w;
      if (it.k === 't' && (lone || it.role === 'rel' || it.role === 'op') && MIRROR[it.s]) it.s = MIRROR[it.s];
    }
    for (const h of box.hls) h.x = W - h.x - h.w;
    if (box.anchor !== null) box.anchor = W - box.anchor;
  }
  for (const it of box.items) if (it.k === 'r' && it.w === undefined) it.w = 0;
  return { ...box, dir: rtl ? 'rtl' : 'ltr', size: size0 };
}

/**
 * Where each step's box goes so the first «=» of every step is in one column, and the block
 * is centred on `centerX`. Steps without a relation are centred. Returns each box's left x.
 */
export function alignSteps(boxes, centerX = 0) {
  const a = boxes.filter((b) => b && b.anchor !== null && b.anchor !== undefined);
  if (!a.length) return boxes.map((b) => centerX - (b?.w || 0) / 2);
  const left = Math.max(...a.map((b) => b.anchor)); const right = Math.max(...a.map((b) => b.w - b.anchor));
  const col = centerX - (left + right) / 2 + left;
  return boxes.map((b) => (b && b.anchor !== null && b.anchor !== undefined ? col - b.anchor : centerX - (b?.w || 0) / 2));
}

/** The column x where the «=» signs go for a set of lines (estimated widths), centred on centerX. */
export function anchorColumn(texts, { size = 40, dir = 'rtl', digits = 'arabic', centerX = 0, measure } = {}) {
  const boxes = texts.map((t) => layout(parseDisplay(t).tree, { size, dir, digits, measure }));
  const lefts = alignSteps(boxes, centerX);
  const i = boxes.findIndex((b) => b.anchor !== null);
  return i >= 0 ? lefts[i] + boxes[i].anchor : centerX;
}

/**
 * x and y inside Arabic words, or alone in a table's cell, the way the class writes them: «نقسم 6x» → «نقسم 6س»
 * (the digits are turned by whoever draws). An English phrase, and a letter inside a word, stay.
 */
export function arabicTerms(text) {
  const t = String(text ?? '').replace(/([0-9٠-٩])\s*x\s*(?=[0-9٠-٩])/g, '$1 × ').replace(/(^|[^A-Za-z])(sin|cos|tan)(?=\s*[xyسص(\d])/g, (m, p, f) => p + { sin: 'جا', cos: 'جتا', tan: 'ظا' }[f]); if (!/[xy]/.test(t) || (/[A-Za-z]{2,}/.test(t) && !/[\u0600-\u06ff]/.test(t))) return t;
  return t.replace(/(^|[^A-Za-z])([xy])(?![A-Za-z])/g, (m, p, v) => p + (v === 'x' ? 'س' : 'ص'));
}

/**
 * The line as plain text in reading order, for speech, a tooltip or Word: «٢س² + ٣ = ١١»,
 * fractions as «أ/ب» (with brackets when needed), powers as raised digits when possible.
 */
export function mathPlain(src, { digits = 'arabic' } = {}) {
  const { tree } = typeof src === 'string' ? parseDisplay(src) : { tree: src };
  const ar = digits !== 'latin';
  const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '−': '⁻' };
  const num = (v) => (ar ? v.replace('.', '٫').replace(/[0-9]/g, (d) => AR_DIGITS[d]) : v);
  const simple = (n) => ['num', 'id', 'const', 'inf', 'group', 'abs', 'fn', 'sqrt'].includes(n.t);
  const S = (n) => {
    switch (n?.t) {
      case 'num': return num(n.v);
      case 'id': return ar ? LAT_AR[n.v] || n.v : AR_LAT[n.v] || n.v;
      case 'const': return n.v === 'e' ? (ar ? 'هـ' : 'e') : n.v;
      case 'inf': return '∞';
      case 'text': return ar ? n.v.replace(/[0-9]/g, (d) => AR_DIGITS[d]) : n.v;
      case 'sep': return ar ? '،' : ',';
      case 'row': return n.kids.map((k) => (k.t === 'sep' ? S(k) : ` ${S(k)}`)).join('').trim();
      case 'rel': return n.kids.map((k, i) => (i ? ` ${n.ops[i - 1]} ` : '') + S(k)).join('');
      case 'sum': return n.kids.map((k, i) => (i ? ` ${n.ops[i - 1]} ` : '') + S(k)).join('');
      case 'prod': return n.mixed ? n.kids.map(S).join(' ') : n.kids.map((k, i) => (i ? (n.ops[i - 1] ? ` ${n.ops[i - 1]} ` : '') : '') + S(k)).join('');
      case 'frac': return `${simple(n.num) ? S(n.num) : `(${S(n.num)})`}/${simple(n.den) ? S(n.den) : `(${S(n.den)})`}`;
      case 'neg': return `−${S(n.a)}`;
      case 'pm': return `±${S(n.a)}`;
      case 'pow': {
        const e = n.exp.t === 'num' && /^\d+$/.test(n.exp.v) ? [...n.exp.v].map((d) => SUP[d]).join('') : `^(${S(n.exp)})`;
        return `${simple(n.base) ? S(n.base) : `(${S(n.base)})`}${e}`;
      }
      case 'sub': return `${S(n.base)}_${S(n.idx)}`;
      case 'post': return `${S(n.a)}${n.v}`;
      case 'fn': return `${ar ? FN_AR[n.name] || n.name : n.name}${n.paren ? '' : ' '}${S(n.arg)}`;
      case 'sqrt': return `√${simple(n.a) ? S(n.a) : `(${S(n.a)})`}`;
      case 'abs': return `|${S(n.a)}|`;
      case 'group': return `${n.open}${S(n.a)}${n.close}`;
      case 'interval': return `${n.loClosed ? '[' : ']'}${S(n.lo)} ${ar ? '،' : ','} ${S(n.hi)}${n.hiClosed ? ']' : '['}`;
      default: return '';
    }
  };
  return S(tree);
}
