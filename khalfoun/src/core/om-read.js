// Khalfoun 5.13: reads a teacher's own maths question («اكتب ٤٥٠٠٠ بالصيغة العلمية», «حلل س² + ٥س + ٦»,
// «أوجد ميل المستقيم المار بالنقطتين (١، ٢) و(٣، ٨)») into plain parts, so each grade 9 / 10 lesson can
// pick out ITS numbers and answer at once, without Claude. Pure: no DOM, no engine.

import { light, numberOf } from './spoken-math.js';
import { evalExpr } from './maths-verify.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
const NUM = String.raw`-?\d+(?:\.\d+)?`;

/** Letters made comparable, signs and digits made plain, the unknowns س and ص made x and y. */
export function plainAsk(text) {
  let t = light(text).replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[؟?!؛]/g, ' ').replace(/ئ/g, 'ئ')
    .replace(/[−–—⁻]/g, '-').replace(/[×✕·]/g, '*').replace(/÷/g, '/').replace(/⁰/g, '^0').replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁴/g, '^4').replace(/⁵/g, '^5')
    .replace(/½/g, ' 1/2').replace(/¼/g, ' 1/4').replace(/¾/g, ' 3/4').replace(/√/g, ' sqrt ').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/٪/g, '%').replace(/٫/g, '.').replace(/٬/g, '').replace(/[:]/g, ' : ');
  t = t.replace(/\(\s*(-?\d+(?:\.\d+)?)\s*[,،]\s*(-?\d+(?:\.\d+)?)\s*\)/g, ' ($1; $2) '); // a point
  t = t.replace(/(\d),(\d{3})(?!\d)/g, (m, a, b) => (/^0/.test(a) ? `${a}.${b}` : `${a}${b}`)).replace(/(\d),(\d)/g, '$1.$2').replace(/[,،]/g, ' , ');
  t = t.replace(/(?:^|\s)(?:ب|في )?(?:ال)?(?:ميه|مئه|مايه|مائه|ميت)(?=\s|$)/g, (m) => (/ب|في/.test(m) || /ال/.test(m) ? ' % ' : m));
  // numbers said as words
  const w = t.split(/\s+/).filter(Boolean); const out = [];
  for (let i = 0; i < w.length;) { const n = /^\d/.test(w[i]) ? null : numberOf(w, i); if (n && !(w[i] === 'واحد' && /^(?:من|طالب)$/.test(w[i + 1] || ''))) { out.push(String(n[0])); i += n[1]; } else {
    const both = /^و./.test(w[i]) ? numberOf([w[i].slice(1), ...w.slice(i + 1)], 0) : null; // «خمسين وستين»: two numbers
    if (both && !/^\d/.test(w[i].slice(1))) { out.push('و', String(both[0])); i += both[1]; } else { out.push(w[i]); i += 1; }
  } }
  t = ` ${out.join(' ')} `;
  for (const [re, sym] of [[/\s(?:زائد|زايد)\s/g, ' + '], [/\s(?:ناقص)\s/g, ' - '], [/\s(?:مضروب في|ضرب)\s/g, ' * '], [/\s(?:تقسيم|مقسوم على|مقسوم علي)\s/g, ' / '], [/\s(?:تربيع)(?=\s)/g, '^2'], [/\s(?:تكعيب)(?=\s)/g, '^3'], [/\s(?:يساوي|تساوي)\s/g, ' = '], [/\sسالب\s+(?=[\dسص])/g, ' -'], [/\s(?:اس|للقوه)\s+(?=-?\d|\()/g, '^'], [/\sالجذر التربيعي (?:ل|لل|للعدد |للرقم )\s*(?=\d)/g, ' sqrt '], [/\sجذر\s+(?=\d)/g, ' sqrt ']]) t = t.replace(re, sym).replace(re, sym);
  // س and ص standing as unknowns (not inside a word)
  const L = 'ء-ي'; const un = (ar, la) => { t = t.replace(new RegExp(`(?<![${L}])${ar}(?![${L}])`, 'g'), la); };
  un('س', 'x'); un('ص', 'y');
  t = t.replace(/(\d)\s+(?=[xy](?![a-z]))/g, '$1').replace(/([xy])\s*\^\s*/g, '$1^').replace(/([xy])(\d)(?=\s*(?:[-+=)<>]|$|\s))/g, '$1^$2').replace(/\)\s*\^\s*/g, ')^').replace(/\s+/g, ' ');
  return t.trim();
}

/** The runs of the text that are only maths («x^2 + 5x + 6», «3/4 + 1/2»), longest first. */
export function mathRuns(t) {
  const runs = t.match(/(?:sqrt|pi|[0-9.xy+\-*/^()=<>\s]){1,}/g) || [];
  return runs.map((r) => r.trim().replace(/^[+*/=)]+|[+\-*/^(=]+$/g, '').trim()).filter((r) => /[0-9xy]/.test(r)).sort((a, b) => b.length - a.length);
}

/** The polynomial's coefficients [c0, c1, c2, c3] of an expression in one letter, or null when it is not one (degree ≤ 3). */
export function polyOf(expr, letter = 'x') {
  try {
    const f = (v) => evalExpr(expr, { [letter]: v }); const y = [0, 1, 2, 3].map(f); if (!y.every(Number.isFinite)) return null;
    const d1 = [y[1] - y[0], y[2] - y[1], y[3] - y[2]]; const d2 = [d1[1] - d1[0], d1[2] - d1[1]]; const d3 = d2[1] - d2[0];
    const c3 = d3 / 6; const c2 = d2[0] / 2 - 3 * c3; const c1 = d1[0] - c2 - c3; const c = [y[0], c1, c2, c3].map((v) => Math.round(v * 1e6) / 1e6);
    const g = (v) => c[0] + c[1] * v + c[2] * v * v + c[3] * v ** 3; if (![-2, 0.5, 5, 7].every((v) => Math.abs(g(v) - f(v)) < 1e-5 * Math.max(1, Math.abs(g(v))))) return null;
    return c;
  } catch { return null; }
}

/** «3x + 2y - 4» → {x: 3, y: 2, c: -4}, or null when it is not a straight line in x and y. */
export function linearOf(expr) {
  try {
    const f = (x, y) => evalExpr(expr, { x, y }); const c = f(0, 0); const a = f(1, 0) - c; const b = f(0, 1) - c; const r = (v) => Math.round(v * 1e6) / 1e6;
    if (![a, b, c].every(Number.isFinite) || Math.abs(f(3, -2) - (3 * a - 2 * b + c)) > 1e-6 || Math.abs(f(2, 5) - (2 * a + 5 * b + c)) > 1e-6) return null;
    return { x: r(a), y: r(b), c: r(c) };
  } catch { return null; }
}

/**
 * The question's parts.
 * @returns {{t: string, n: number[], points: number[][], runs: string[], has: (re: RegExp) => boolean, after: (re: RegExp) => number|null, before: (re: RegExp) => number|null}}
 */
export function readAsk(text) {
  const t = plainAsk(text); const points = [...t.matchAll(new RegExp(String.raw`\((${NUM}); (${NUM})\)`, 'g'))].map((m) => [Number(m[1]), Number(m[2])]);
  const n = [...t.replace(/\^\s*\(?-?\d+(?:\/\d+)?\)?/g, ' ').matchAll(new RegExp(String.raw`(?<![\d.a-z])${NUM}`, 'g'))].map((m) => Number(m[0]));
  const num = (m, i) => (m ? Number(m[i]) : null);
  return {
    t, n, points, runs: mathRuns(t.replace(/;/g, ' , ')), has: (re) => re.test(t),
    after: (re) => num(new RegExp(String.raw`(?:${re.source})[^\d-]{0,28}(${NUM})`).exec(t), t.match(new RegExp(String.raw`(?:${re.source})[^\d-]{0,28}(${NUM})`))?.length - 1),
    before: (re) => num(new RegExp(String.raw`(${NUM})\s*(?:${re.source})`).exec(t), 1),
  };
}

/** A sum of numbers worked out one operation at a time, brackets first, then powers, × ÷, + −: every line of it. */
export function reduceSteps(expr) {
  let s = String(expr).replace(/\s+/g, ''); const lines = [s]; const N = String.raw`(?:\d+(?:\.\d+)?|\(-\d+(?:\.\d+)?\))`; const val = (q) => Number(q.replace(/[()]/g, '')); const put = (v) => { const r = Math.round(v * 1e6) / 1e6; return r < 0 ? `(${r})` : String(r); };
  const inside = (q) => { // one operation inside a piece with no brackets but signed numbers
    let m = new RegExp(`(${N})\\^(${N})`).exec(q); if (m) return q.replace(m[0], put(val(m[1]) ** val(m[2])));
    m = new RegExp(`(${N})([*/])(${N})`).exec(q); if (m) return q.replace(m[0], put(m[2] === '*' ? val(m[1]) * val(m[3]) : val(m[1]) / val(m[3])));
    m = new RegExp(`(^-?\\d+(?:\\.\\d+)?|${N})([+-])(${N})`).exec(q); if (m) return q.replace(m[0], put(m[2] === '+' ? val(m[1]) + val(m[3]) : val(m[1]) - val(m[3])));
    return null;
  };
  for (let i = 0; i < 14; i += 1) {
    const b = /\((?!-?\d+(?:\.\d+)?\))((?:[^()]|\(-\d+(?:\.\d+)?\))+)\)/.exec(s); let next;
    if (b) { const q = inside(b[1]); if (q == null) return null; next = s.replace(b[0], new RegExp(`^${N}$`).test(q) ? q : `(${q})`); } else next = inside(s);
    if (next == null) break; s = next; lines.push(s);
  }
  s = s.replace(/^\((-?\d+(?:\.\d+)?)\)$/, '$1'); if (!/^-?\d+(?:\.\d+)?$/.test(s)) return null; lines[lines.length - 1] = s; return lines;
}
