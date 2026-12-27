// «سجل الحلول»: every question solved in the lesson gets a label (سؤال ١، سؤال ٢…) and its answer
// is kept, so the teacher can say «استخدم جواب سؤال ١» or «عوّض الناتج في السؤال الثاني» and the
// next question builds on the last. The label is always «سؤال N», never «س١» — «س٢» is x² in
// Omani maths. The answers are also kept per class (a few dozen), for «وين وقفنا؟».

import { classOf } from './lesson-memory.js';

const GAP = 40 * 60000; // a quiet this long starts a new lesson (labels start again from ١)
const PER_LESSON = 30;
const PER_CLASS = 30;
const AR = '٠١٢٣٤٥٦٧٨٩';
export const arDigits = (n) => String(n).replace(/\d/g, (d) => AR[d]);
const toLatin = (s) => String(s || '').replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)));
export const labelOf = (n) => `سؤال ${arDigits(n)}`;

const ORDINALS = { الاول: 1, الثاني: 2, الثالث: 3, الرابع: 4, الخامس: 5, السادس: 6, السابع: 7, الثامن: 8, التاسع: 9, العاشر: 10, اول: 1, ثاني: 2, ثالث: 3, رابع: 4, خامس: 5 };

/**
 * A spoken/typed reference to a result, after normalize(): «1», «الاول», «السابق», «الاخير».
 * @returns {number|'previous'|null}
 */
export function parseRef(words) {
  const w = toLatin(String(words || '')).replace(/ؤ/g, 'و').replace(/[أإآ]/g, 'ا').trim().replace(/^(?:ال)?(?:سوال|س)(?=\s|\d|$)\s*/, '').trim();
  if (/^\d{1,2}$/.test(w)) return Number(w);
  if (ORDINALS[w]) return ORDINALS[w];
  if (/^(?:السابق|اللي قبل|اللي فات|الاخير|اخر واحد|اخير)$/.test(w) || w === '') return 'previous';
  return null;
}

/**
 * The values in an answer from the maths engine: «x = 4» → {x: '4'}; «x = 2 أو x = -2» → {x: '2'}
 * (the first); a system «x = 2، y = 3» → both. Arabic letters/digits are read too.
 */
export function valuesOf(answer) {
  const out = {};
  const t = toLatin(answer).replace(/−/g, '-').replace(/\([^)]*[؀-ۿ][^)]*\)/g, ''); // «(جذر مكرر)»
  for (const part of t.split(/\s*(?:،|,|\sأو\s|\sاو\s)\s*/)) {
    const m = /^\s*([a-zسصع])\s*=\s*([^=]+?)\s*$/u.exec(part);
    if (!m) continue;
    const v = { س: 'x', ص: 'y', ع: 'z' }[m[1]] || m[1];
    const val = m[2].split('≈')[0].replace(/°/g, '').replace(/\s+/g, ' ').trim(); // the exact value: «5/2 ≈ 2.5» can't go into the next sum
    if (!val) continue;
    if (!(v in out) && val.length <= 40) out[v] = val;
  }
  return out;
}

/**
 * «عوّض»: the variable(s) in an expression replaced by the values, each in brackets so the class
 * sees the substitution: («3x + 2», {x: '4'}) → «3(4) + 2». Only standalone letters change.
 */
export function substitute(expr, values) {
  let s = String(expr || '');
  for (const [v, val] of Object.entries(values || {})) {
    const ar = { x: 'س', y: 'ص', z: 'ع' }[v];
    const letters = ar ? `${v}${ar}` : v;
    s = s.replace(new RegExp(`(^|[^\\p{L}])([${letters}])(?![\\p{L}])`, 'gu'), (all, pre) => `${pre}(${val})`);
  }
  return s;
}

/**
 * The maths in a question's words: «احسب ٣س + ٢» → «٣س + ٢»; «حل المعادلة: ٢س + ٣ = ١١» → «٢س + ٣ = ١١»
 * (the longest run of maths words; a lone س/ص/ع counts, the س inside «احسب» does not).
 */
export function mathOf(text) {
  let best = []; let run = [];
  for (const w of String(text || '').split(/\s+/)) {
    const ok = /^[0-9٠-٩xyzسصع+\-−×÷*/^=().²³√,،:]+$/u.test(w) && (/[0-9٠-٩+\-−×÷*/^=√]/.test(w) || /^[xyzسصع]$/.test(w));
    if (ok) run.push(w.replace(/^[:,،]+|[:,،]+$/g, '')); else { if (run.length > best.length) best = run; run = []; }
  }
  if (run.length > best.length) best = run;
  return best.join(' ').trim();
}

export class ResultsMemory {
  /**
   * @param {{lesson?: {key: string, at: number, items: object[]}, byClass?: Object<string, object[]>}} data
   */
  constructor(data = {}, now = () => Date.now()) {
    this.now = now;
    const l = data.lesson && typeof data.lesson === 'object' ? data.lesson : null;
    this.lesson = { key: String(l?.key || ''), at: Number(l?.at) || 0, items: Array.isArray(l?.items) ? l.items.slice(-PER_LESSON) : [] };
    this.byClass = data.byClass && typeof data.byClass === 'object' ? { ...data.byClass } : {};
    this.pending = 0; // the number the open question card shows («سؤال ٣») before it is solved
  }

  get items() { return this.lesson.items; }

  /** A new lesson when the period changes or after a long quiet: labels start again. */
  touch(period = '') {
    const t = this.now();
    const key = `${new Date(t).toDateString()}|${classOf(period)}`;
    if (key !== this.lesson.key || t - this.lesson.at > GAP) { this.lesson = { key, at: t, items: [] }; this.pending = 0; }
    this.lesson.at = t;
  }

  /** The next free number (the label an open question card shows). */
  nextNumber() { return (this.items.at(-1)?.n || 0) + 1; }

  /** A question went on the board: it is «سؤال N» until it is solved. */
  reserve(period = '') { this.touch(period); this.pending = this.pending || this.nextNumber(); return labelOf(this.pending); }

  /**
   * A solved question. Keeps it for this lesson and for the class.
   * @param {{expr: string, task?: string, answer: string, label?: number|string}} r
   */
  add(r, period = '') {
    const answer = String(r?.answer || '').trim().slice(0, 160);
    if (!answer) return null;
    this.touch(period);
    let n = Number(toLatin(String(r.label ?? '')).replace(/\D/g, '')) || this.pending || this.nextNumber();
    // solving the same numbered question again replaces it
    this.lesson.items = this.items.filter((it) => it.n !== n);
    if (n > 99) n = this.nextNumber();
    const item = { n, label: labelOf(n), expr: String(r.expr || '').slice(0, 200), task: String(r.task || 'solve').slice(0, 20), answer, values: valuesOf(answer), at: this.now(), uses: [] };
    this.lesson.items.push(item);
    this.lesson.items.sort((a, b) => a.n - b.n);
    if (this.lesson.items.length > PER_LESSON) this.lesson.items.splice(0, this.lesson.items.length - PER_LESSON);
    this.pending = 0;
    const cls = classOf(period) || '_'; // no timetable: one record for «the class»
    {
      const list = (this.byClass[cls] || []).concat({ label: item.label, expr: item.expr, answer, at: item.at });
      this.byClass[cls] = list.slice(-PER_CLASS);
    }
    return item;
  }

  /** «سؤال ١» / 1 / 'previous' → the result (previous: the last solved one, or the one before `before`). */
  get(ref, before = 0) {
    if (ref === 'previous' || ref === null || ref === undefined) {
      const list = before ? this.items.filter((it) => it.n < before) : this.items;
      return list.at(-1) || null;
    }
    const n = typeof ref === 'number' ? ref : parseRef(ref);
    if (n === 'previous') return this.get('previous', before);
    return this.items.find((it) => it.n === n) || null;
  }

  /** One result used in another question (remembered, for Claude to talk about the connection). */
  use(item, into = '') {
    if (!item) return null;
    const target = String(into || '').slice(0, 30);
    if (target && !item.uses.includes(target)) item.uses.push(target);
    return item;
  }

  /** The last answer kept for a class (for «وين وقفنا؟»). */
  lastFor(period = '') {
    return this.byClass[classOf(period) || '_']?.at(-1) || null;
  }

  /** A short line for Claude with every request. */
  forClaude() {
    if (!this.items.length) return '';
    return `سجل الحلول: ${this.items.slice(-6).map((it) => `${it.label}: ${it.expr ? `${it.expr} ← ` : ''}${it.answer}${it.uses.length ? ` (استُخدم في ${it.uses.join('، ')})` : ''}`).join(' | ')}`.slice(0, 400);
  }

  lessonJSON() { return { key: this.lesson.key, at: this.lesson.at, items: this.items }; }
  classJSON() { return this.byClass; }
}

/** «وين وقفنا؟» with the last answer of that class added. */
export function withLastAnswer(text, last) {
  if (!text || !last) return text;
  return `${text} وآخر جواب: ${last.label}${last.expr ? ` (${last.expr})` : ''}: ${last.answer}.`;
}
