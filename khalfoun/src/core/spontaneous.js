// 3.38 «عفوي، كأنه معلم صغير»: the small things that make Khalfoun feel like a person in the
// room, each kept in rules here (a model can forget, code doesn't):
//  - بنك العبارات المعتمد: short Omani lines for praise, encouragement, thinking… Khalfoun only
//    says the ones the teacher approved. Our own suggestions wait until he approves them.
//  - وقت الانتظار: after a question to the class he waits 3–5 seconds (longer for «ليش» and
//    «كيف», and for young classes) with a thinking look, instead of answering himself.
//  - مفاجآت تحمل الدرس: a surprise is always the lesson itself (a planted mistake, a ten-second
//    challenge, a mystery number) — fun that has nothing to do with the lesson lowers learning.
//  - عدّة التقييم: an exit ticket at three levels, an A–D hands vote and a fist-to-five, each
//    turned into one percent for the class's understanding gauge.

import { threeLevels, LEVEL_KINDS } from './three-levels.js';
import { plantedError, seeded } from './find-the-error.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
const ar = (n) => String(n).replace(/\d/g, (d) => AR[d]);

export const PHRASE_KINDS = { praise: 'مدح', encourage: 'تشجيع', thinking: 'تفكير', oops: 'غلطة', celebrate: 'فرحة', wait: 'انتظار' };

/** Our own suggestions: never said until the teacher approves them. */
export const SUGGESTED = {
  praise: ['ما شاء الله عليك!', 'كفو!', 'يا سلام، جواب مرتب.', 'شغل نظيف.'],
  encourage: ['قربت، فكر فيها مرة ثانية.', 'خطوة وحدة بس وتوصل.', 'ما عليه، جرب.'],
  thinking: ['اممم… خلوني أفكر.', 'سؤال حلو، نفكر فيه شوي.'],
  oops: ['أوه، غلطت أنا، خلني أصلحها.', 'لحظة، فيه شي مو مضبوط.'],
  celebrate: ['يا سلام عليكم!', 'هذا هو الشغل!'],
  wait: ['خذوا وقتكم.', 'فكروا بهدوء، ما فيه عجلة.'],
};

const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 80);
/** Lines that may not go in the bank: links, long numbers (phones), mentions. */
const unsafe = (t) => /https?:|www\.|@|[0-9٠-٩]{6,}/i.test(t);

export class PhraseBank {
  /** @param {{approved?: Record<string, string[]>, dropped?: string[]}} data */
  constructor(data = {}) {
    this.approved = {};
    for (const k of Object.keys(PHRASE_KINDS)) {
      const list = Array.isArray(data?.approved?.[k]) ? data.approved[k] : [];
      this.approved[k] = [...new Set(list.map(clean).filter((t) => t && !unsafe(t)))].slice(0, 30);
    }
    this.dropped = Array.isArray(data?.dropped) ? data.dropped.map(clean).slice(0, 200) : [];
  }

  toJSON() { return { approved: this.approved, dropped: this.dropped }; }

  /** Our suggestions for a kind that he hasn't approved or dropped yet. */
  suggestions(kind) {
    const have = new Set([...(this.approved[kind] || []), ...this.dropped]);
    return (SUGGESTED[kind] || []).filter((t) => !have.has(t));
  }

  approve(kind, text) {
    const t = clean(text);
    if (!PHRASE_KINDS[kind]) return { ok: false, say: `أي نوع؟ ${Object.values(PHRASE_KINDS).join('، ')}.` };
    if (!t || unsafe(t)) return { ok: false, say: 'العبارة فاضية أو فيها رابط أو رقم طويل.' };
    if (!this.approved[kind].includes(t)) this.approved[kind].push(t);
    if (this.approved[kind].length > 30) this.approved[kind].shift();
    this.dropped = this.dropped.filter((d) => d !== t);
    return { ok: true, say: `اعتمدت «${t}» (${PHRASE_KINDS[kind]}).` };
  }

  drop(text) {
    const t = clean(text);
    let found = false;
    for (const k of Object.keys(this.approved)) {
      const n = this.approved[k].length;
      this.approved[k] = this.approved[k].filter((x) => x !== t);
      found ||= n !== this.approved[k].length;
    }
    if (!this.dropped.includes(t)) this.dropped.push(t);
    return found;
  }

  /** An approved line of this kind, not one of the last few said; null when he approved none. */
  pick(kind, recent = [], random = Math.random) {
    const list = this.approved[kind] || [];
    if (!list.length) return null;
    const fresh = list.filter((t) => !recent.includes(t));
    const pool = fresh.length ? fresh : list;
    return pool[Math.floor(random() * pool.length)];
  }
}

const WHY = /(?:ليش|لماذا|لماذ|كيف|برر|بر[ّ]?ر|اشرح|وضح|ليه|why|how|explain)/i;

/** Is this line a question to the class (and not a question to the teacher)? */
export function isClassQuestion(text) {
  const t = String(text || '').trim();
  if (!/[؟?]\s*$/.test(t)) return false;
  return !/(?:تبغاني|تبيني|تريدني|أكمل\b|اكمل\b|أشرح لك|اشرح لك|استاذ|أستاذ|يا معلم)/.test(t);
}

/**
 * How long to wait after a question to the class, in ms: 3 s for a quick fact, 5 s for «ليش/كيف»;
 * one second more for young classes (grade 1–4), never more than 5 s.
 */
export function waitTimeMs(question, { grade = 0 } = {}) {
  let ms = WHY.test(String(question || '')) ? 5000 : 3000;
  if (grade >= 1 && grade <= 4) ms += 1000;
  return Math.min(5000, ms);
}

/** One surprise that carries the lesson. kind: equation | fractions | percent (else a planted mistake). */
export function lessonSurprise(kind = 'equation', seed = Date.now() % 100000) {
  const rand = seeded(seed);
  const pick = Math.floor(rand() * 3);
  if (pick === 0 || !LEVEL_KINDS.includes(kind)) {
    const topic = kind === 'fractions' ? 'fractions' : 'equations';
    const e = plantedError({ topic, rand });
    return { kind: 'mistake', say: `مفاجأة! أنا حليت هذي وفيها غلطة وحدة مخبية. من يلقاها؟ ${e.question}`, steps: e.wrong, answer: e.answer, at: e.at };
  }
  const lv = threeLevels(kind, seed);
  if (pick === 1) {
    const q = lv.find((l) => l.level === 'medium');
    return { kind: 'speed', say: `تحدي العشر ثواني! ${q.q} — يلا!`, answer: q.answer, seconds: 10 };
  }
  const q = lv.find((l) => l.level === 'easy');
  return { kind: 'mystery', say: `في جيبي رقم سري: هو جواب ${q.q}. من يعرفه قبلي؟`, answer: q.answer };
}

/** An exit ticket: three questions, easy to hard, on the lesson's kind. */
export function exitTicket(kind = 'equation', seed = 1) {
  const k = LEVEL_KINDS.includes(kind) ? kind : 'equation';
  return threeLevels(k, seed).map((l, i) => ({ n: i + 1, level: l.ar, q: l.q, answer: l.answer }));
}

const LETTER = { a: 'أ', b: 'ب', c: 'ج', d: 'د', أ: 'أ', ا: 'أ', ب: 'ب', ج: 'ج', د: 'د', 1: 'أ', 2: 'ب', 3: 'ج', 4: 'د', '١': 'أ', '٢': 'ب', '٣': 'ج', '٤': 'د' };

/**
 * A hands vote A–D: votes like {أ: 3, ب: 12} or a list of letters. With the right letter, the
 * percent who chose it.
 */
export function tallyVotes(votes, right = '') {
  const counts = { أ: 0, ب: 0, ج: 0, د: 0 };
  const add = (k, n) => { const L = LETTER[String(k).trim().toLowerCase()]; if (L) counts[L] += Math.max(0, Math.round(Number(n) || 0)); };
  if (Array.isArray(votes)) for (const v of votes) add(v, 1);
  else for (const [k, n] of Object.entries(votes || {})) add(k, n);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const most = total ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] : '';
  const r = LETTER[String(right).trim().toLowerCase()] || '';
  const percent = total && r ? Math.round((counts[r] / total) * 100) : null;
  const say = !total ? 'ما فيه أصوات.' : r
    ? `${ar(percent)}٪ اختاروا ${r} (الصح).${most !== r ? ` أكثرهم اختاروا ${most}: نشوف ليش.` : ''}`
    : `أكثرهم اختاروا ${most}.`;
  return { counts, total, most, right: r, percent, say };
}

/** Fist to five (0–5 fingers): the average, how many are lost (0–2), and a percent for the gauge. */
export function fistToFive(values) {
  const v = (Array.isArray(values) ? values : []).map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 5);
  if (!v.length) return { ok: false, say: 'ما فيه أصابع.' };
  const avg = v.reduce((a, b) => a + b, 0) / v.length;
  const lost = v.filter((x) => x <= 2).length;
  const percent = Math.round((avg / 5) * 100);
  return { ok: true, avg: Math.round(avg * 10) / 10, lost, percent, say: `المعدل ${ar(Math.round(avg * 10) / 10)} من ٥.${lost ? ` ${ar(lost)} يحتاجون مساعدة.` : ' الكل ماشي.'}` };
}
