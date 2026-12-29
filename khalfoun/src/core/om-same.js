// Khalfoun 5.13: do two answers to one question say the same thing? Claude works a free question out, and the topic of
// the book that could read it worked it out too; Khalfoun shows his own explanation of it on the class's numbers only
// when both came to the same answer. Unsure is «no»: Claude then explains it by itself. Pure.

import { evalExpr } from './maths-verify.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
const AT = [{ x: 1.7, y: -0.6 }, { x: -2.3, y: 3.1 }, { x: 0.45, y: 1.2 }];
/** One value or expression as numbers at three places (a plain number three times), with the size of its last digit; null: not maths. */
function valueOf(s) {
  let e = s.replace(/≈/g, ' ').trim(); if (!e) return null;
  for (const [a, b] of [['(', ')'], [')', '(']]) { const n = e.split(a).length - e.split(b).length; if (n > 0) for (let i = 0; i < n; i += 1) e = a === '(' ? e.replace('(', '') : e.replace(/\)(?=[^)]*$)/, ''); }
  if (!/[\dxy]/.test(e)) return null;
  try { const v = AT.map((p) => evalExpr(e, p)); if (!v.every(Number.isFinite)) return null; const d = /^\s*-?\d+\.(\d+)\s*$/.exec(e); return { v, step: d ? 10 ** -d[1].length : 0 }; } catch { return NaN; }
}
const near = (a, b) => a.v.every((v, i) => Math.abs(v - b.v[i]) <= Math.max(1e-6 * Math.max(1, Math.abs(v)), 0.51 * Math.max(a.step, b.step) + 1e-9));
/** The answer as its values, its points (a pair keeps its order) and its words. */
function partsOf(text) {
  let t = String(text ?? '').replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/٫/g, '.').replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁴/g, '^4').replace(/(\d),(?=\d{3}(?!\d))/g, '$1').replace(/[$«»"]/g, ' ');
  t = t.replace(/[ء-ي]+\/(?:س|ث|د|ساعه|ساعة|ثانية)(?:\^\d)?(?![ء-ي])/g, ' ').replace(/(?<![ء-ي])س(?![ء-ي])/g, 'x').replace(/(?<![ء-ي])ص(?![ء-ي])/g, 'y').replace(/\{|\}/g, ' ').replace(/(?<=[\d)*\s]|^)(?:ن|n)(?=\s*(?:[-+)^=]|$|[؛،]|\s))/g, 'x');
  const pct = /[%٪]|بالم[يئ]/.test(t); const points = [];
  t = t.replace(/\(\s*([^(),،;]+?)\s*[،,;]\s*([^(),،;]+?)\s*\)/g, (m, a, b) => { points.push([a, b]); return ' ; '; });
  t = t.replace(/[ء-ي]+(?:\s*\/\s*[ء-ي]+)(?:\s*\^\s*\d)?|(?<=\d\s*)(?:سم|كم|مم|م|متر|سنتيمتر)\s*\^\s*\d/g, ' '); // «م/ث^2», «سم^3»
  const words = (t.match(/[ء-ي](?:\s*\.\s*[ء-ي](?![ء-ي]))+|[ء-ي]+/g) || []).map((w) => w.replace(/\s/g, '').replace(/[أإآ]/g, 'ا').replace(/^ال/, '').replace(/ة$/, 'ه')).filter((w) => (w.length > 1 || /^[اب]$/.test(w)) && !/^(?:او|الجواب|جواب|يساوي|تقريبا|هو|هي|وحده|وحدات|مربعه|مكعبه|ريال|متر|سم|كم|ميل|كيلو|كيلومتر|كيلومترات|درجه|دقيقه|دقايق|ثانيه|ساعه|ساعات|سنه|مره|تقريباً|وطوله|طوله|المساحه|مساحه|من|في|لكل|عند)$/.test(w));
  const v = []; let bad = /\d\s*[ابجأ](?![ء-ي])/.test(t); // a vector in أ and ب is not compared
  for (const p of t.replace(/[°%٪]/g, ' ').split(/[،؛;,:<>≤≥≈]|[ء-ي]+/)) { const s = p.replace(/^\s*(?:[a-z]\s*(?:\([a-z]\))?)\s*=(?!=)/, '').trim(); for (const q of s.split('=')) { const w = valueOf(q); if (w === null) continue; if (Number.isNaN(w)) bad = true; else v.push(w); } }
  return { v, points: points.map(([a, b]) => [valueOf(a), valueOf(b)]), words, pct, bad: bad || points.some(([a, b]) => !valueOf(a) || !valueOf(b)), order: /[<>≤≥]/.test(t) ? t.replace(/≤/g, '<').replace(/≥/g, '>').replace(/[^<>x]/g, '') : '' };
}
const cover = (A, B, same) => A.every((a) => B.some((b) => same(a, b))) && B.every((b) => A.some((a) => same(a, b)));

/** @param {string} his Claude's answer @param {string} ours the worked answer of the topic */
export function sameAnswer(his, ours) {
  const a = partsOf(his); const b = partsOf(ours); if (a.bad || b.bad || a.order !== b.order || (a.pct !== b.pct && b.v.length)) return false;
  if (!b.v.length && !b.points.length) return b.words.length > 0 && cover(a.words, b.words, (x, y) => x === y) && !a.v.length && !a.points.length;
  const pair = (p, q) => near(p[0], q[0]) && near(p[1], q[1]);
  const no = (w) => w.some((x) => /^(?:لا|مو|مب|ما|ليس|ليست|غير|بدون)$/.test(x)); if (no(a.words) !== no(b.words)) return false;
  if (b.words.some((w) => !a.words.includes(w))) return false; // «زيادة 20%» is not «20%»
  return cover(a.points, b.points, pair) && cover(a.v, b.v, near);
}
