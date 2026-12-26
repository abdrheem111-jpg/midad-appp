// One job at a time: what Khalfoun does when the teacher speaks while he is still busy.
//
// THE RULE (what the teacher can count on, and what the tests hold him to):
//   1. Khalfoun does ONE job at a time. A job (a "turn") is work that uses the mind or the PC:
//      Claude thinking and acting, or a local action (opening a program, typing, writing a file).
//      Each job gets a number (its turn id). Instant classroom things (a sign, the timer, «كمل» on
//      the steps) are not jobs: they happen at once, even while a job runs.
//   2. A stop word — «وقف», «خلاص», «بس», «اسكت», «كفاية», «الغ», «كنسل» — stops EVERYTHING at once:
//      the job being done and every job waiting. His voice stops, and whatever the stopped job still
//      had coming (words, a late answer, a tool step, the next part of a plan) is thrown away.
//   3. A correction — «لا، افتح الإكسل», «مو هذا…», «قصدي…» — replaces the job being done: it is
//      stopped and the new one starts now (jobs waiting behind it stay, in order). A new command
//      while he waits for a yes/no answer counts as a correction too (the page decides that).
//   4. Any other command said while he works waits its turn: first said, first done, at most
//      `maxQueue` waiting. When more come, the oldest waiting one is dropped (the newest words win).
//   5. The same words heard twice — two microphones, a repeated wake, the teacher repeating himself
//      because Khalfoun looked slow — are done once: dropped while that job is still waiting or
//      running, and for `dupMs` after they were first heard. Short stepping words («كمل»،
//      «التالي»، «ارجع») are never dropped: saying them twice means twice.
//   6. When he is only talking (the job is done), a new command does not wait for his talk: the
//      page cuts it (barge-in, voice-out). The gate only orders jobs, never words.
//   7. A job that never reports its end is let go after `maxTurnMs`, so nothing waits forever.
//
// A job ends when the promise its `run` returned settles (or it throws); callbacks the job left
// behind check `live(id)` (or are wrapped with `guard`) and do nothing once it was stopped.
// Pure and synchronous: the clock and timers are passed in, so tests drive it with a fake clock.

import { normalize } from './arabic.js';
import { isStopWords } from './turn-taking.js';

export const GATE = Object.freeze({
  dupMs: 2500, // the same words within this long are the same command
  dupNearMs: 1200, // 5.3: … or within this long even with another command between them
  maxQueue: 3, // jobs waiting behind the one being done (a spoken plan of three parts fits)
  // 5.3: longer than the router's own deadline (TURN_MS, 260 s, core/brain-router.js), which is above
  // every mind's own limit (Claude 180 s, the PC's mind 240 s) and the yes/no wait (58 s)
  maxTurnMs: 300000,
  recentMax: 16,
});

// normalized sentences that cancel, besides the stop words of core/turn-taking.js
const CANCEL = new Set(['الغ', 'الغي', 'الغيه', 'الغيها', 'كنسل', 'stop', 'بطل', 'خلاص وقف', 'وقف وقف', 'لا وقف', 'لا خلاص', 'لا لا وقف', 'وقف خلاص', 'خلاص خلاص']);
// short stepping words: said twice on purpose
const REPEATABLE = new Set(['كمل', 'التالي', 'بعده', 'اللي بعده', 'الي بعده', 'ارجع', 'رجع', 'السابق', 'قبله', 'عيد', 'عيدها', 'كمان', 'زيد', 'نقص', 'اسرع', 'ابطا', 'غيره', 'غيرها',
  // 5.3: a step up or down, and one more student: said twice, meant twice
  'زيد الصوت', 'نزل الصوت', 'علي الصوت', 'ارفع الصوت', 'وطي الصوت', 'قلل الصوت', 'اختار طالب', 'اختر طالب', 'طالب ثاني', 'واحد ثاني']);
// 5.3: a point or a star counts: said twice on purpose (the camel race, the class stars)
const COUNTING = /(?:^| )(?:نقطه|نقطتين|نقاط|نجمه|نجمتين|نجوم)(?: |$)/;
const NAME_WORD = /^(?:يا|ي)?خلف(?:و|ا)ن$/;
const NO_WORDS = new Set(['لا', 'لاء']);
// 5.3: not «بدل» nor «خطا»: normalized, «بدّل الشريحة» (change the slide) and «خطأ في السؤال الثاني»
// (a mistake in the question) are orders of their own, not corrections of the job being done
const CORRECTION_HEAD = /^(?:لا|لاء|مو|مب|غلط|قصدي|اقصد|بدال|بالعكس)$/;

/** The words that make two sentences «the same command»: normalized, without his name or punctuation. */
export function keyOf(text) {
  return normalize(String(text || ''))
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .split(' ')
    .filter((w) => w && w !== 'يا' && !NAME_WORD.test(w))
    .join(' ');
}

/**
 * What a sentence is, for the gate: 'stop', 'correction', 'command' or 'empty'.
 * @param {string} text
 */
export function commandKind(text) {
  const k = keyOf(text);
  if (!k) return 'empty';
  if (CANCEL.has(k) || isStopWords(text)) return 'stop';
  const words = k.split(' ');
  if (words.length >= 2 && CORRECTION_HEAD.test(words[0]) && !words.every((w) => NO_WORDS.has(w))) return 'correction';
  return 'command';
}

/**
 * 5.3: the one list of words that stop everything (core/mind-route.js and the page's mind client use
 * this too, so «خلاص», «اسكت», «كفاية», «يا خلفون وقف», «الغ» stop the same everywhere).
 * @param {string} text
 */
export const isStopSentence = (text) => commandKind(text) === 'stop';

// what may stand before «لا تسكر…» and changes nothing of it: «ممكن لا تسكر…», «خلاص لا تسكر…», «خل الوورد لا تسكره»
const BEFORE_NO = '(?:(?:لا|لاء|خلاص|وقف|ابدا|قصدي|اقصد|غلط|مو كذا|مب كذا|لو سمحت|لو سمحتي|سمحت|ممكن|بليز|رجاء|ارجوك|الله يخليك|طيب|زين|بس|الحين|اسمع|والله|انا|قلت|قلت لك|اقول|اقول لك|ابغاك|اباك|ابيك|اريدك|انتبه|خله|خلها|خليه|خليها|(?:خل|خلي|اترك) \\S+) )*';
const FORBIDS = new RegExp(`^${BEFORE_NO}(?:(?:لا|لاء) (?:عاد )?|لا(?=ت\\S{3}))(?:ت(?!راجع|بويب|كبير|صغير|وسيط|حديد|حديث|اب(?: |$)|عال|مام)\\S{2,}|[ني](?:سكر|قفل|غلق|طفي|بند|حفظ|حذف|مسح|شيل|فتح|شغل|وقف|كتب|طبع|صغر|رسل)\\S*|(?:احد|حد|داعي|حاجه|ضروره|يحتاج|يلزم) |(?:ابغاك|اباك|ابيك|اريدك|ابغي|ابي|اريد) [تن]\\S{2,})`);
/**
 * «لا تسكر الوورد», «لا عاد تكتب», «لا أبغاك تحفظ»: he is told NOT to do it. («لا، تراجع», «لا، تبويب جديد» are orders.)
 * Such a sentence is never done, nor cut: the mind gets it whole.
 */
export const forbids = (text) => FORBIDS.test(keyOf(text));

export class TurnGate {
  /**
   * @param {{now?: () => number, setTimer?: Function, clearTimer?: Function,
   *   onCancel?: (turn: {id: number, label: string}, why: string) => void,
   *   onStart?: (turn: {id: number, label: string}) => void, note?: (line: string) => void,
   *   dupMs?: number, maxQueue?: number, maxTurnMs?: number}} [o]
   */
  constructor(o = {}) {
    this.o = { ...GATE, ...o };
    this.now = o.now || (() => Date.now());
    this.setTimer = o.setTimer || ((fn, ms) => { const t = setTimeout(fn, ms); t?.unref?.(); return t; });
    this.clearTimer = o.clearTimer || ((t) => clearTimeout(t));
    this.onCancel = o.onCancel || null;
    this.onStart = o.onStart || null;
    this.note = o.note || (() => {});
    this.active = null; // {id, label, key, run, at, timer}
    this.queue = [];
    this.recent = []; // [{key, at}] sentences taken lately (for duplicates)
    this.lastKey = null; // 5.3: the last command taken (a duplicate comes right after it)
    this.seq = 0;
    this.epoch = 0; // goes up on every cancel: timers a stopped job left behind check it
    this.stops = 0; // goes up when he stops everything (not on a correction): a routine, a sum being solved look at it
    this.stats = { started: 0, ended: 0, cancelled: 0, dropped: 0, duplicates: 0 };
  }

  /** A job is running or waiting. */
  get busy() { return Boolean(this.active) || this.queue.length > 0; }

  /**
   * A sentence was heard. Stop words stop everything here and now; duplicates are dropped.
   * @param {string} text
   * @param {{internal?: boolean, repeat?: boolean}} [opts] internal: the page passing the same sentence
   *   on (a fallback, a dictionary fix) — never a duplicate; repeat: typed, so no time window
   * @returns {{act: 'drop'|'stop'|'go', kind: string, key: string, why?: string, cancelled?: number[]}}
   */
  heard(text, opts = {}) {
    const key = keyOf(text);
    const kind = commandKind(text);
    if (!key) return { act: 'drop', kind, key, why: 'empty' };
    if (kind === 'stop') return { act: 'stop', kind, key, cancelled: this.cancel('stop words') };
    if (opts.internal) return { act: 'go', kind, key };
    const now = this.now();
    this.recent = this.recent.filter((r) => now - r.at < this.o.dupMs);
    if (!REPEATABLE.has(key) && !COUNTING.test(key)) {
      const inWork = this.active?.key === key || this.queue.some((q) => q.key === key);
      // 5.3: a second microphone or a repeated wake brings the same words right after the first;
      // once another command came between them, the same words again are a new command
      // (a second microphone is never more than `dupNearMs` behind, whatever came between)
      const again = this.recent.some((r) => r.key === key && (this.lastKey === key || now - r.at < this.o.dupNearMs));
      if (inWork || (!opts.repeat && again)) {
        this.stats.duplicates += 1;
        this.note(`turn gate: «${key.slice(0, 40)}» heard again ${inWork ? 'while it is still being done' : 'a moment later'} → done once`);
        return { act: 'drop', kind, key, why: 'duplicate' };
      }
    }
    this.lastKey = key;
    this.recent.push({ key, at: now });
    if (this.recent.length > this.o.recentMax) this.recent.shift();
    return { act: 'go', kind, key };
  }

  /**
   * A job wants to start. It runs now when nothing else does; else it waits its turn, or (a
   * correction) replaces the job being done.
   * @param {string} label for the log
   * @param {(id: number) => any} run does the job; the job ends when what it returns settles
   * @param {{key?: string|null, supersede?: boolean}} [opts]
   * @returns {{id: number, act: 'run'|'queue'|'replace', dropped?: number}}
   */
  begin(label, run, opts = {}) {
    const t = { id: ++this.seq, label: String(label || ''), key: opts.key ?? null, run, at: this.now(), timer: null };
    if (!this.active) { this.start(t); return { id: t.id, act: 'run' }; }
    if (opts.supersede) {
      this.cancelActive('replaced by a correction');
      this.start(t);
      return { id: t.id, act: 'replace' };
    }
    this.queue.push(t);
    let dropped;
    if (this.queue.length > this.o.maxQueue) {
      dropped = this.queue.shift().id;
      this.stats.dropped += 1;
      this.note(`turn gate: too many waiting, the oldest (${dropped}) is dropped`);
    }
    this.note(`turn gate: ${t.id} «${t.label.slice(0, 40)}» waits for ${this.active.id}`);
    return dropped ? { id: t.id, act: 'queue', dropped } : { id: t.id, act: 'queue' };
  }

  start(t) {
    this.active = t;
    this.stats.started += 1;
    t.timer = this.setTimer(() => this.overdue(t.id), this.o.maxTurnMs);
    try { this.onStart?.(t); } catch { /* the page's hook */ }
    let out;
    try { out = t.run(t.id); } catch (err) { out = Promise.reject(err); }
    Promise.resolve(out).then(() => this.end(t.id), (err) => {
      this.note(`turn gate: ${t.id} failed: ${String(err?.message || err).slice(0, 120)}`);
      this.end(t.id);
    });
  }

  /** The job is over (stale ids are ignored); the next waiting one starts. */
  end(id) {
    if (!this.active || this.active.id !== id) return false;
    this.clearTimer(this.active.timer);
    this.active = null;
    this.stats.ended += 1;
    this.next();
    return true;
  }

  next() {
    while (!this.active && this.queue.length) this.start(this.queue.shift());
  }

  overdue(id) {
    if (this.active?.id !== id) return;
    this.note(`turn gate: ${id} never ended, let go after ${this.o.maxTurnMs} ms`);
    this.cancelActive('took too long');
    this.next();
  }

  /** Stops the job being done (not the waiting ones). */
  cancelActive(why) {
    const a = this.active;
    if (!a) return null;
    this.clearTimer(a.timer);
    this.active = null;
    this.epoch += 1;
    this.stats.cancelled += 1;
    this.note(`turn gate: ${a.id} stopped (${why})`);
    try { this.onCancel?.(a, why); } catch { /* the page's hook */ }
    return a.id;
  }

  /** Stops everything: the job being done and every waiting one. @returns {number[]} the ids stopped */
  cancel(why = 'stopped') {
    this.stops += 1;
    const waiting = this.queue.map((q) => q.id);
    this.queue = [];
    this.stats.cancelled += waiting.length;
    const a = this.cancelActive(why);
    // 5.3: a stop always moves the epoch on, also when nothing ran: a guarded timer made while idle
    // (a local plan's next part, the queue's next step) must not fire after «وقف»
    if (a === null) this.epoch += 1;
    return a === null ? waiting : [a, ...waiting];
  }

  /** This job is the one being done (not stopped, not finished). */
  live(id) { return Boolean(this.active) && this.active.id === id; }

  /** A callback that does nothing once something was stopped after it was made. */
  guard(fn) {
    const ep = this.epoch;
    return (...a) => (this.epoch === ep ? fn(...a) : undefined);
  }

  /** What the gate holds (the stress test checks it does not grow). */
  size() { return { queue: this.queue.length, recent: this.recent.length, active: this.active ? 1 : 0 }; }
}
