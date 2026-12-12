// 3.20 Knowing when to act. A dial the teacher sets — ساكت (never offers), يقترح (a small chip
// with up to three choices, the default) or ينفذ (does the first choice by itself, display only)
// — and a gate that decides the moment: a new exercise or slide has appeared and stayed, the
// teacher has been quiet for a few seconds, Khalfoun is not busy, and enough time has passed since
// the last offer (longer after offers that were ignored). What the teacher picks or ignores is
// counted on the PC, and the order of the choices follows it. Pure code.

import { normalize } from './arabic.js';
import { itemLabel } from './screen-state.js';

export const PROACTIVITY = ['silent', 'suggest', 'act'];
export const DEFAULT_PROACTIVITY = 'suggest';
export const proactivityOf = (v) => (PROACTIVITY.includes(v) ? v : DEFAULT_PROACTIVITY);

const AR = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const nameOf = (t) => (t.kind === 'slide' ? 'الشريحة' : t.kind === 'exercise' && t.n != null ? `السؤال ${AR(t.n)}` : itemLabel(t) || 'هذا');

/** The choices, by what appeared. prior = how likely a teacher takes it before anything is learned. */
export const OPTIONS = {
  exercise: [
    { id: 'explain', prior: 0.5, label: (t) => `أشرح ${nameOf(t)}؟`, say: (t) => `اشرح ${nameOf(t)} على الصفحة نفسها خطوة خطوة (on_screen، الهدف ${t.id})` },
    { id: 'steps', prior: 0.45, label: () => 'أحلّه خطوة خطوة؟', say: (t) => `حل ${nameOf(t)} خطوة خطوة جنبه على الصفحة (الهدف ${t.id})` },
    { id: 'similar', prior: 0.35, label: () => 'أسوي سؤال شبيه؟', say: (t) => `سو سؤال شبيه بـ${nameOf(t)} بأرقام ثانية واعرضه للصف (الهدف ${t.id})` },
    { id: 'read', prior: 0.25, label: () => 'أقرأ السؤال؟', say: (t) => `اقرأ ${nameOf(t)} للصف بصوت واضح وأشر عليه (الهدف ${t.id})` },
  ],
  slide: [
    { id: 'explain', prior: 0.5, label: () => 'أشرح الشريحة؟', say: () => 'اشرح الشريحة اللي قدامي على الشريحة نفسها بأداة on_screen' },
    { id: 'quiz', prior: 0.35, label: () => 'أسوي سؤالين عليها؟', say: () => 'سو سؤالين سريعين على الشريحة اللي قدامي' },
    { id: 'read', prior: 0.25, label: () => 'أقرأها؟', say: () => 'اقرأ الشريحة للصف وأشر على كل سطر' },
  ],
};

/** What on the screen is new and worth an offer: the slide, else the first exercise not offered yet. */
export function noticeOf(state, seen = new Set()) {
  if (!state?.items?.length) return null;
  if (state.slide) {
    const title = state.items.find((i) => i.kind === 'title');
    const key = `slide:${state.slide.index}:${normalize(title?.text || '').slice(0, 30)}`;
    if (seen.has(key)) return null;
    const ex = state.items.filter((i) => i.kind === 'exercise');
    if (ex.length === 1 && !seen.has(exKey(ex[0]))) return { key: exKey(ex[0]), target: ex[0] };
    return { key, target: { id: 'screen', kind: 'slide', text: title?.text || '', box: title?.box, ob: title?.ob } };
  }
  for (const it of state.items) {
    if (it.kind !== 'exercise') continue;
    const key = exKey(it);
    if (!seen.has(key)) return { key, target: it };
  }
  return null;
}
/** The gate's key for an item (the teacher asking about it himself marks it handled). */
export const noticeKey = (it) => (it?.kind === 'exercise' ? `ex:${it.n}:${normalize(it.text).slice(0, 40)}` : '');
const exKey = noticeKey;

export class ProactiveGate {
  /**
   * @param {{mode?: () => string, now?: () => number, stats?: object, calmMs?: number, cooldownMs?: number, settleMs?: number, repeatMs?: number}} o
   */
  constructor(o = {}) {
    this.mode = o.mode || (() => DEFAULT_PROACTIVITY);
    this.now = o.now || (() => Date.now());
    this.calmMs = o.calmMs ?? 3500;
    this.cooldownMs = o.cooldownMs ?? 90000;
    this.settleMs = o.settleMs ?? 1500;
    this.repeatMs = o.repeatMs ?? 20 * 60000;
    this.stats = normStats(o.stats);
    this.seen = new Map(); // key → when it was offered (or the teacher dealt with it)
    this.pending = null; // { key, target, since }
    this.lastSpeech = -Infinity;
    this.lastOfferAt = -Infinity;
    this.current = null; // the chip showing: { key, kind, options }
  }

  /** A fresh screen state. Returns what is waiting for a calm moment (or null). */
  screen(state) {
    const t = this.now();
    for (const [k, at] of this.seen) if (t - at > this.repeatMs) this.seen.delete(k);
    const n = noticeOf(state, new Set(this.seen.keys()));
    if (!n) { this.pending = null; return null; }
    if (this.pending?.key === n.key) { this.pending.target = n.target; return this.pending; }
    this.pending = { ...n, since: t };
    return this.pending;
  }

  /** The teacher said something (to Khalfoun or to the class): no offer for a few seconds. */
  teacherSpoke(at = this.now()) { this.lastSpeech = Math.max(this.lastSpeech, at); }

  /** The teacher dealt with this himself (he asked about it): it is not offered. */
  handled(key) { if (key) this.seen.set(key, this.now()); if (this.pending?.key === key) this.pending = null; }

  cooldown() { return this.cooldownMs * 2 ** Math.min(3, this.stats.streak); }

  /**
   * Called about once a second. Returns {type:'chip', key, target, options} (يقترح),
   * {type:'act', key, target, option} (ينفذ), or null.
   * @param {{speaking?: boolean, busy?: boolean}} [s] speaking: the teacher (or Khalfoun) is talking; busy: Khalfoun is working or showing something
   */
  tick(s = {}) {
    const mode = proactivityOf(this.mode());
    if (mode === 'silent') { this.pending = null; return null; }
    const p = this.pending;
    const t = this.now();
    if (!p || this.current) return null;
    if (t - p.since < this.settleMs) return null; // it must stay on the screen a moment
    if (s.speaking || s.busy) return null;
    if (t - this.lastSpeech < this.calmMs) return null;
    if (t - this.lastOfferAt < this.cooldown()) return null;
    const kind = p.target.kind === 'slide' ? 'slide' : 'exercise';
    const options = this.rank(kind).slice(0, 3).map((o) => ({ id: o.id, label: o.label(p.target), say: o.say(p.target) }));
    this.seen.set(p.key, t);
    this.lastOfferAt = t;
    this.pending = null;
    if (mode === 'act') { this.feedbackRaw(kind, [options[0].id], options[0].id); return { type: 'act', key: p.key, target: p.target, option: options[0] }; }
    this.current = { key: p.key, kind, options: options.map((o) => o.id) };
    return { type: 'chip', key: p.key, target: p.target, options };
  }

  /** The choices for a kind, the teacher's favourites first (counts with a prior, stable otherwise). */
  rank(kind) {
    const list = OPTIONS[kind] || OPTIONS.exercise;
    const st = this.stats.kinds[kind] || {};
    const score = (o) => { const c = st[o.id] || { shown: 0, accepted: 0 }; return (c.accepted + 2 * o.prior) / (c.shown + 2); };
    return list.map((o, i) => ({ o, i, s: score(o) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.o);
  }

  /** The chip's answer: an option id, or null (ignored / closed). */
  feedback(choice) {
    const c = this.current;
    if (!c) return;
    this.current = null;
    this.feedbackRaw(c.kind, c.options, choice && c.options.includes(choice) ? choice : null);
  }

  feedbackRaw(kind, shown, choice) {
    const st = (this.stats.kinds[kind] ||= {});
    for (const id of shown) { const c = (st[id] ||= { shown: 0, accepted: 0 }); c.shown += 1; if (id === choice) c.accepted += 1; }
    this.stats.streak = choice ? 0 : this.stats.streak + 1;
  }

  toJSON() { return this.stats; }
}

function normStats(s) {
  const out = { kinds: {}, streak: 0 };
  if (s && typeof s === 'object') {
    out.streak = Math.max(0, Math.min(10, Number(s.streak) || 0));
    for (const [k, v] of Object.entries(s.kinds || {})) {
      if (!OPTIONS[k] || !v || typeof v !== 'object') continue;
      out.kinds[k] = {};
      for (const [id, c] of Object.entries(v)) {
        if (!OPTIONS[k].some((o) => o.id === id)) continue;
        const shown = Math.max(0, Math.round(Number(c?.shown) || 0)); const accepted = Math.max(0, Math.min(shown, Math.round(Number(c?.accepted) || 0)));
        out.kinds[k][id] = { shown, accepted };
      }
    }
  }
  return out;
}

/**
 * The teacher answering the chip by voice: «الأول/الثاني/الثالث», «اشرحه», «حله», «شبيه»,
 * «اقراه»; «لا / مو الحين» closes it. Returns an option id, 'dismiss', 'yield' (close it quietly and
 * let the sentence go on: it is a command of its own), or null.
 */
/**
 * The chip's answer to a sentence. While the teacher dictates, his words belong to the dictation
 * («خلاص» ends it, any other sentence is typed): 'yield' = close the chip quietly, the sentence goes on.
 * @param {{dictating?: boolean}} [o]
 */
export function chipAnswer(text, optionIds = [], o = {}) {
  if (o.dictating) return 'yield';
  const t = normalize(String(text || '')).replace(/^يا خلفون /, '').trim();
  // words that are also commands («سكرها» closes the program, «خلاص» ends dictation or the voice
  // session, «وقف/بس» stop him): the chip goes quietly and the command still runs
  if (/^(خلاص|خلاص يا خلفون|سكر|سكره|سكرها|سكرهم|اقفله|اقفلها|وقف|بس|اسكت)$/.test(t)) return 'yield';
  if (/^(لا|لا شكرا|مو الحين|بعدين|اتركه|اتركها|لا تسوي)$/.test(t)) return 'dismiss';
  const ord = [/^(الاول|الاولي|اول واحد|واحد)$/, /^(الثاني|الثانيه|ثاني واحد|اثنين)$/, /^(الثالث|الثالثه|ثالث واحد|ثلاثه)$/];
  for (let i = 0; i < ord.length; i += 1) if (ord[i].test(t) && optionIds[i]) return optionIds[i];
  const words = [['explain', /^(اشرح|اشرحه|اشرحها|ايه اشرح|ايه اشرحه|وضحه)$/], ['steps', /^(حل|حله|حلها|خطوه خطوه|حله خطوه خطوه)$/], ['similar', /^(شبيه|سوال شبيه|سو شبيه|مثله|واحد مثله)$/], ['read', /^(اقرا|اقراه|اقراها|اقرا السوال)$/], ['quiz', /^(سوال|سوالين|اسئله|سو سوالين)$/]];
  for (const [id, re] of words) if (re.test(t) && optionIds.includes(id)) return id;
  return null;
}
