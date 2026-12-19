// Khalfoun 5.6 «خلفون يشتغل بيده»: eight moves where Khalfoun's own body does the maths on a card
// beside the lesson. He walks to the right number, picks it up and throws it into the blank, pulls the
// question in on a rope, writes the step with a big crayon, throws the wrong answers out, hops along
// the number line, points at the step he explains, lets the numbers walk from one step to the next,
// and splits a group into equal parts. Every move means one thing (a hop is one, a push is «wrong»,
// a lift is «right»), and he always stands beside the number, never in front of it.
//
// Pure: no DOM. The teacher's words (parseMovesRequest) and Claude's tool input (cleanMove) end up
// as one checked spec that renderer/body-math-card.js plays. The texts are the maths of the lesson
// only (one short line each), never markup: the card puts them in with textContent.

import { normalize } from './arabic.js';

export const MOVES = ['carry', 'pull', 'write', 'sort', 'hop', 'point', 'morph', 'split'];

/** Arabic names (the card's title, the tool's description, the gallery). */
export const MOVE_NAMES = Object.freeze({
  carry: 'يشيل الرقم ويحطه',
  pull: 'يسحب السؤال',
  write: 'يكتب بالقلم',
  sort: 'يطلّع الجواب الغلط',
  hop: 'ينط على خط الأعداد',
  point: 'يأشّر على الخطوة',
  morph: 'الأرقام تمشي لمكانها',
  split: 'التفكيك والتجميع',
});

export const LIMITS = Object.freeze({ text: 40, short: 8, lines: 5, choices: 4, wrong: 3, hop: 10, start: 30, total: 24, groups: 6 });

const CTRL = /[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const EAST = '٠١٢٣٤٥٦٧٨٩';
/** The blank in a problem: «_», «__», «□» or a question mark. */
export const BLANK = /_+|□|؟|\?/;

/** One line of maths: plain text, no control or bidi characters, no markup; too long → ''. */
export function cleanText(v, max = LIMITS.text) {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  const s = String(v).replace(CTRL, ' ').replace(/[<>]/g, ' ').replace(/[*`#]+/g, '').replace(/\s+/g, ' ').trim();
  return Array.from(s).length > max ? '' : s;
}

/** «٣» → 3, «−2» → -2; anything else that is not a whole number → NaN. */
export function toInt(v) {
  if (typeof v === 'number') return Number.isInteger(v) ? v : NaN;
  if (typeof v !== 'string') return NaN;
  const s = v.trim().replace(/[٠-٩]/g, (d) => String(EAST.indexOf(d))).replace(/[−–]/g, '-');
  return /^-?\d{1,3}$/.test(s) ? Number(s) : NaN;
}

/** Maths as the class writes it: the digits they use, and a real minus sign. */
export function formatMath(s, digits = 'arabic') {
  let t = String(s ?? '').replace(/(^|[\s(=+×÷])-(?=\d|[٠-٩])/g, '$1−');
  if (digits !== 'latin') t = t.replace(/[0-9]/g, (d) => EAST[d]).replace(/(\d|[٠-٩])\.(?=\d|[٠-٩])/g, '$1٫');
  return t;
}

/**
 * An equation's terms, in writing order: spaces around = + × ÷, and around a minus that takes away
 * (after a number, a letter or a bracket). «3x+5=20» → ['3x', '+', '5', '=', '20'].
 */
export function termsOf(line) {
  return String(line || '')
    .replace(/([=+×÷])/g, ' $1 ')
    .replace(/([\p{L}\p{N})])\s*[-−]\s*/gu, '$1 − ')
    .split(/\s+/).filter(Boolean);
}

const bad = (error) => ({ ok: false, error });
const uniq = (a) => [...new Set(a)];

/**
 * Checks a move (Claude's tool input, or a gallery sample) and fills its defaults.
 * @returns {{ok: true, spec: object} | {ok: false, error: string}}
 */
export function cleanMove(raw) {
  if (!raw || typeof raw !== 'object') return bad('no move');
  const move = typeof raw.move === 'string' ? raw.move.trim() : '';
  if (!MOVES.includes(move)) return bad(`move: one of ${MOVES.join(', ')}`);
  const spec = { move };
  if (move === 'carry' || move === 'sort') {
    const problem = cleanText(raw.problem ?? raw.question);
    if (!problem || !BLANK.test(problem)) return bad(`${move}: problem needs ONE blank, like «8 + _ = 13»`);
    const answer = cleanText(raw.answer, LIMITS.short);
    if (!answer) return bad(`${move}: answer (a short number or word)`);
    spec.problem = problem; spec.answer = answer;
    if (move === 'carry') {
      let choices = uniq((Array.isArray(raw.choices) ? raw.choices : []).map((c) => cleanText(c, LIMITS.short)).filter(Boolean)).slice(0, LIMITS.choices);
      if (!choices.includes(answer)) choices = [...choices.slice(0, LIMITS.choices - 1), answer];
      if (choices.length === 1) {
        const n = toInt(answer);
        if (Number.isFinite(n)) choices = uniq([n - 2, n, n + 2].filter((x) => x >= 0 || n < 0)).map(String);
      }
      spec.choices = choices;
    } else {
      const wrong = uniq((Array.isArray(raw.wrong) ? raw.wrong : []).map((c) => cleanText(c, LIMITS.short)).filter((c) => c && c !== answer)).slice(0, LIMITS.wrong);
      if (!wrong.length) return bad('sort: wrong (1–3 wrong answers to throw out)');
      spec.wrong = wrong;
    }
    return { ok: true, spec };
  }
  if (move === 'pull') {
    const question = cleanText(raw.question ?? raw.problem ?? raw.text);
    if (!question) return bad('pull: question (one short line)');
    return { ok: true, spec: { move, question, label: cleanText(raw.label, 16) || 'سؤال' } };
  }
  if (move === 'write') {
    const text = cleanText(raw.text ?? raw.line);
    if (!text) return bad('write: text (one short line, like «12 × 3 = 36»)');
    let answer = cleanText(raw.answer, LIMITS.text);
    if (!answer || !text.includes(answer)) { const i = text.lastIndexOf('='); answer = i >= 0 ? text.slice(i + 1).trim() : ''; }
    return { ok: true, spec: { move, text, answer } };
  }
  if (move === 'hop') {
    const start = toInt(raw.start); const step = toInt(raw.step ?? raw.hops);
    if (!Number.isFinite(start) || Math.abs(start) > LIMITS.start) return bad(`hop: start (a whole number from −${LIMITS.start} to ${LIMITS.start})`);
    if (!Number.isFinite(step) || step === 0 || Math.abs(step) > LIMITS.hop) return bad(`hop: step (how many hops, 1 to ${LIMITS.hop}, negative goes back)`);
    const end = start + step;
    return { ok: true, spec: { move, start, step, end, lo: Math.min(start, end) - 1, hi: Math.max(start, end) + 1 } };
  }
  if (move === 'point' || move === 'morph') {
    const lines = (Array.isArray(raw.lines) ? raw.lines : []).map((l) => cleanText(l)).filter(Boolean).slice(0, LIMITS.lines);
    const need = move === 'morph' ? 2 : 1;
    if (lines.length < need) return bad(`${move}: lines (${need}–${LIMITS.lines} short lines of maths, one per step)`);
    spec.lines = lines;
    if (move === 'point') {
      const focus = Array.isArray(raw.focus) ? raw.focus : [];
      spec.focus = lines.map((l, i) => { const f = cleanText(focus[i]); return f && l.includes(f) ? f : ''; });
    } else {
      const ops = Array.isArray(raw.ops) ? raw.ops : [];
      spec.ops = lines.slice(1).map((_, i) => cleanText(ops[i], LIMITS.short));
    }
    return { ok: true, spec };
  }
  // split
  const total = toInt(raw.total); const groups = toInt(raw.groups);
  if (!Number.isFinite(total) || total < 2 || total > LIMITS.total) return bad(`split: total (2 to ${LIMITS.total} squares)`);
  if (!Number.isFinite(groups) || groups < 2 || groups > LIMITS.groups) return bad(`split: groups (2 to ${LIMITS.groups})`);
  if (total % groups) return bad('split: total must split into equal groups');
  return { ok: true, spec: { move, total, groups, per: total / groups, fraction: raw.fraction !== false } };
}

/** What a move shows on the board, for the tool's answer to the mind (it does not say it again). */
export function describeMove(spec) {
  switch (spec.move) {
    case 'carry': return `حط ${spec.answer} في الفراغ: ${spec.problem}`;
    case 'sort': return `طلّع ${spec.wrong.join('، ')} وخلى ${spec.answer}`;
    case 'pull': return `سحب السؤال: ${spec.question}`;
    case 'write': return `كتب: ${spec.text}`;
    case 'hop': return `نط من ${spec.start} ${Math.abs(spec.step)} نطات ووصل ${spec.end}`;
    case 'point': return `أشّر على ${spec.lines.length} خطوات`;
    case 'morph': return `مشّى الأرقام: ${spec.lines.join(' ← ')}`;
    default: return `وزّع ${spec.total} على ${spec.groups} مجموعات (${spec.per} في كل وحدة)`;
  }
}

/** The short lines Khalfoun says while he moves (his voice and bubble). */
export function linesOf(spec, digits = 'arabic') {
  const f = (s) => formatMath(s, digits);
  switch (spec.move) {
    case 'carry': return { ask: 'وش الرقم الناقص؟', go: 'أجيبه لكم!', got: `هذا ${f(spec.answer)}`, done: 'صح!' };
    case 'sort': return { ask: 'نطلّع الغلط برّا', no: (w) => `${f(w)} لا!`, yes: `${f(spec.answer)} هو الصح!` };
    case 'pull': return { ask: 'في شي مربوط هنا!', pull: 'شدّوا معي!', done: 'يلا نحلها!' };
    case 'write': return { ask: 'أكتبها لكم', done: 'هذا الجواب' };
    case 'hop': return { ask: `نبدأ من ${f(spec.start)}`, count: (i) => f(String(i)), done: `وصلنا ${f(spec.end)}` };
    case 'point': return { ask: 'شوفوا هنا' };
    case 'morph': return { ask: 'تابعوا الأرقام وين تروح' };
    default: return { ask: `${f(spec.total)} نوزّعها على ${f(spec.groups)}`, one: 'المجموعة وحدة' };
  }
}

/** The gallery: one sample of each move, in the order he shows them. */
export const SAMPLES = Object.freeze([
  { move: 'carry', problem: '8 + _ = 13', answer: '5', choices: ['3', '5', '7'] },
  { move: 'pull', question: '6 × 7 = ؟' },
  { move: 'write', text: '12 × 3 = 36', answer: '36' },
  { move: 'sort', problem: '9 × 6 = _', answer: '54', wrong: ['56', '45'] },
  { move: 'hop', start: -2, step: 5 },
  { move: 'point', lines: ['12 + 7 × 2', '= 12 + 14', '= 26'], focus: ['7 × 2', '14', '26'] },
  { move: 'morph', lines: ['3x + 5 = 20', '3x = 15', 'x = 5'], ops: ['− 5', '÷ 3'] },
  { move: 'split', total: 12, groups: 3 },
]);

// ------------------------------------------------------------------ the teacher's words

const SHOW = '(?:(?:وريني|ورينا|وريهم|شغل|شغلي|اعرض|افتح|ابغي اشوف|ابي اشوف|خلني اشوف) )?(?:لي |لنا |لهم )?(?:كل )?';
const GALLERY = new RegExp(`^${SHOW}(?:ال)?حركات (?:خلفون|ايد خلفون|يد خلفون|الجديده|خلفون الجديده|اليد)$`);
const CLOSE = /^(?:سكر|اقفل|وقف|طفي|بس) (?:ال)?حركات(?: خلفون)?$/;

/**
 * «وريني حركات خلفون» plays the gallery; «سكر الحركات» closes it. Works on normalize()d text too.
 * @returns {{op: 'gallery' | 'close'} | null}
 */
export function parseMovesRequest(text) {
  const t = normalize(String(text || '')).replace(/^يا خلفون /, '').replace(/ يا خلفون$/, '').trim();
  if (!t || t.length > 60) return null;
  if (GALLERY.test(t)) return { op: 'gallery' };
  if (CLOSE.test(t)) return { op: 'close' };
  return null;
}
