// Turn-taking: when the teacher has finished a sentence, when he is not done yet, and when he
// is talking over Khalfoun (barge-in). Pure: fed numbers and text, unit-tested in Node.
//
//   • Endpointer — per 32 ms frame: the voice model's speech probability + loudness → the start
//     and the end of a sentence. Ends ~450 ms after real silence (hysteresis on the probability,
//     a loudness floor that follows the room so far-away chatter does not open a sentence).
//   • turnHoldMs — Arabic words at the end that mean «I'm not done» (و، يعني، اللي، بس…), a lone
//     command verb, a number in dictation: wait a little longer for the rest.
//   • isStopWords — «خلاص», «اسكت», «بس»… while he speaks: he stops.
//   • BargeIn — while he speaks: is that the teacher, or Khalfoun's own voice coming back from the
//     speakers? Compares the mic with Khalfoun's output loudness (the echo coupling is learned).

import { normalize } from './arabic.js';

export const TURN = Object.freeze({
  frameMs: 32, // 512 samples at 16 kHz (one Silero frame)
  startProb: 0.5,
  endProb: 0.35,
  startMs: 96,
  endMs: 450,
  maxMs: 25000,
  preRollMs: 320,
  minLevel: 0.003,
});

export class Endpointer {
  /** @param {Partial<typeof TURN>} [opts] */
  constructor(opts = {}) {
    this.o = { ...TURN, ...opts };
    this.F = this.o.frameMs;
    this.preRollFrames = Math.ceil(this.o.preRollMs / this.F);
    this.noise = this.o.minLevel / 2;
    this.seen = 0;
    this.reset();
  }

  reset() {
    this.inSpeech = false;
    this.loudMs = 0;
    this.silenceMs = 0;
    this.segmentMs = 0;
    this.voicedMs = 0;
    this.extra = 0;
    this.levels = [];
  }

  /** The loudness a voice must have to count: above the room's own level (a murmur, a fan). */
  get gate() {
    return Math.max(this.o.minLevel, Math.min(0.03, this.noise * 1.25));
  }

  /**
   * @param {number} prob the voice model's speech probability (0..1)
   * @param {number} level the frame's loudness (RMS, -1..1 samples)
   * @returns {Array<{type: 'start', preFrames: number} | {type: 'end', ms: number, voicedMs: number, silenceMs: number, cut: boolean}>}
   */
  push(prob, level) {
    const F = this.F;
    this.seen += 1;
    if (!this.inSpeech) {
      const speechy = prob >= this.o.startProb && level >= this.gate;
      if (prob < this.o.endProb) this.noise = this.noise * 0.95 + level * 0.05;
      this.loudMs = speechy ? this.loudMs + F : 0;
      if (this.loudMs < this.o.startMs) return [];
      const startFrames = Math.round(this.loudMs / F);
      const preFrames = Math.min(this.seen, this.preRollFrames + startFrames);
      this.inSpeech = true;
      this.segmentMs = preFrames * F;
      this.voicedMs = this.loudMs;
      this.silenceMs = 0;
      this.extra = 0;
      this.levels = [];
      return [{ type: 'start', preFrames }];
    }
    this.segmentMs += F;
    const voice = prob >= this.o.endProb && level >= this.gate * 0.8;
    if (voice) this.voicedMs += F;
    this.silenceMs = voice ? 0 : this.silenceMs + F;
    // a class chattering all the time: if for 3 s the quietest moment stays above the gate, that
    // level is the room — the gate rises above it so the sentence can end
    this.levels.push(level);
    const win = Math.round(3000 / F);
    if (this.levels.length > win) this.levels.shift();
    if (this.levels.length >= win) {
      const floor = Math.min(...this.levels);
      if (floor > this.gate * 0.9) { this.noise = floor * 1.1; this.levels = []; }
    }
    const cut = this.segmentMs >= this.o.maxMs;
    if (this.silenceMs < this.o.endMs + this.extra && !cut) return [];
    const ev = { type: 'end', ms: this.segmentMs, voicedMs: this.voicedMs, silenceMs: this.silenceMs, cut };
    this.reset();
    return [ev];
  }

  /** The teacher is not done (the words so far end hanging): wait this much more, this sentence only. */
  extend(ms) {
    if (this.inSpeech) this.extra = Math.max(0, Math.min(3000, Number(ms) || 0));
  }

  /** Start the sentence again from now (what came before was Khalfoun's own echo). */
  restart() {
    if (!this.inSpeech) return null;
    const preFrames = Math.min(this.seen, this.preRollFrames);
    this.segmentMs = preFrames * this.F;
    this.voicedMs = 0;
    this.silenceMs = 0;
    this.extra = 0;
    this.levels = [];
    return { type: 'start', preFrames };
  }
}

// ---------------------------------------------------------------- the smart pause (text)

// normalized words that leave a sentence hanging when they come last
// (not «بعد», «كمان», «مثلا», «قبل»: «عطني مثال بعد» is a whole order, they end one far more often)
const HANGING = new Set(['و', 'او', 'ثم', 'بعدين', 'وبعدين', 'يعني', 'اللي', 'الي', 'بس', 'لكن', 'بس', 'لان', 'لانه', 'عشان', 'علشان', 'حتي', 'اذا', 'لو', 'في', 'على', 'علي', 'من', 'الى', 'الي', 'عن', 'مع', 'اقصد', 'ال', 'زائد', 'زايد', 'ناقص', 'ضرب', 'تقسيم', 'يساوي', 'مقسوم', 'اس', 'واللي', 'انه', 'ان', 'هل', 'لين', 'لما', 'بين', 'ويا']);
// a command verb said alone: the object is coming
const LONE_VERBS = new Set(['افتح', 'اكتب', 'ارسم', 'احسب', 'حل', 'شغل', 'سكر', 'دور', 'ابحث', 'اعرض', 'وريني', 'قول', 'سوي', 'ابغي', 'ابغا', 'ابا', 'اريد', 'ابي', 'خلني', 'اختار', 'حط', 'امسح']);
const OPERATORS = new Set(['زائد', 'زايد', 'ناقص', 'ضرب', 'تقسيم', 'يساوي', 'على', 'في', 'اس']);
const NUMBER_WORDS = new Set(['صفر', 'واحد', 'وحده', 'اثنين', 'ثنين', 'ثلاثه', 'ثلاث', 'اربعه', 'اربع', 'خمسه', 'خمس', 'سته', 'ست', 'سبعه', 'سبع', 'ثمانيه', 'ثمان', 'تسعه', 'تسع', 'عشره', 'عشر', 'عشرين', 'ثلاثين', 'اربعين', 'خمسين', 'ستين', 'سبعين', 'ثمانين', 'تسعين', 'ميه', 'مايه', 'مية', 'الف', 'نص', 'ربع']);

export const HOLD = Object.freeze({ hanging: 1200, verb: 1500, number: 1000, ellipsis: 1000 });

/**
 * How much longer to wait for the rest of a sentence, from what was heard so far (0 = it is done).
 * @param {string} text
 * @param {{dictation?: boolean, cut?: boolean}} [opts]
 */
export function turnHoldMs(text, opts = {}) {
  const raw = String(text || '').trim();
  if (!raw) return 0;
  if (/(?:\.\.\.|…)\s*$/u.test(raw)) return HOLD.ellipsis;
  const words = normalize(raw).split(' ').filter((w) => w && !isName(w));
  if (!words.length) return 0;
  const last = words[words.length - 1];
  if (words.length === 1 && LONE_VERBS.has(last)) return HOLD.verb;
  // 5.5: «افتح الوورد واكتب» — a command verb joined by «و» at the end: its object is coming
  if (words.length > 1 && last.length > 2 && last.startsWith('و') && LONE_VERBS.has(last.slice(1))) return HOLD.verb;
  if (words.length === 1 && isStopWords(raw)) return 0;
  if (HANGING.has(last)) return HOLD.hanging;
  if (opts.dictation && (OPERATORS.has(last))) return HOLD.hanging;
  if (opts.dictation && (/^\d+$/.test(last) || NUMBER_WORDS.has(last))) return HOLD.number;
  // 5.5: the listener cut the sentence at its time limit: the teacher was still talking
  if (opts.cut) return HOLD.hanging;
  return 0;
}

/** True when the teacher is (probably) not done. */
export const isUnfinished = (text, opts) => turnHoldMs(text, opts) > 0;

// ---------------------------------------------------------------- stop words

const STOP_WORDS = new Set(['خلاص', 'اسكت', 'بس', 'وقف', 'كفايه', 'كفي', 'اص', 'اششش', 'شش', 'ششش', 'شششش', 'هس', 'سكوت', 'اسكتي', 'خلاااص']);
const STOP_SOFT = new Set(['شوي', 'شويه', 'لحظه', 'خلاص']);
const isName = (w) => /^(?:يا|ي)?خلف(?:و|ا)ن$/.test(w) || w === 'يا';

/**
 * «خلاص», «اسكت», «بس», «وقف»… (with his name or «شوي») — the teacher wants him to stop talking.
 * A sentence that goes on to an order («بس افتح الوورد», «وقف المؤقت») is not.
 * @param {string} text
 */
export function isStopWords(text) {
  const words = normalize(String(text || '')).split(' ').filter((w) => w && !isName(w));
  if (!words.length || words.length > 4) return false;
  if (!STOP_WORDS.has(words[0])) return false;
  return words.every((w) => STOP_WORDS.has(w) || STOP_SOFT.has(w));
}

/**
 * Said over him, these make him quiet however softly they reach the microphone, once his own words were taken off:
 * «خلاص / اسكت / وقف / كفاية» and nothing else, or a call («يا خلفون»). A lone «بس» is not enough (a pupil says it):
 * it still needs the loudness of the teacher's voice.
 * @returns {'stop'|'name'|''}
 */
export function quietsHim(text, his = '') {
  const t = normalize(String(text || ''));
  if (isStopWords(t) && /(?:^| )(?:خلاص|اسكت|اسكتي|وقف|كفايه)(?: |$)/.test(t)) return 'stop';
  if (/خلف[وا]ن/.test(normalize(String(his || '')))) return ''; // («… قول لي: يا خلفون شغل المؤقت»: he is saying it himself)
  return /(?:^| )(?:يا ?|ي)خلفون(?: |$)/.test(t) ? 'name' : '';
}

// ---------------------------------------------------------------- barge-in

export const BARGE = Object.freeze({
  frameMs: 32,
  needMs: 250, // the teacher's voice over his for this long stops him
  prob: 0.6, // the voice model must be fairly sure
  margin: 2.0, // the mic must be this much louder than his learned echo
  lagMs: 250, // echo delay + room reverb: the output's loudest moment in this window
  warmMs: 400, // the first time, learn the echo this long before trusting it
  minOut: 0.01,
  minMic: 0.004,
  // 5.17: a voice whose output cannot be measured (the online voice in Edge, the Windows voice): the
  // echo canceller does not know it either. Its LOUD moments are learned: up fast, down slowly
  noRefWarmMs: 1500,
  noRefMargin: 1.6,
  noRefUp: 0.3,
  noRefDown: 0.01,
});

export class BargeIn {
  /** @param {Partial<typeof BARGE>} [opts] */
  constructor(opts = {}) {
    this.o = { ...BARGE, ...opts };
    this.lag = Math.max(1, Math.ceil(this.o.lagMs / this.o.frameMs));
    this.k = null; // mic ÷ output while only his voice is heard (learned, kept between replies)
    this.kNoRef = null; // the same without an output level (the Windows voice): his echo's mic level
    this.learnedMs = 0;
    this.learnedNoRefMs = 0;
    this.begin();
  }

  /** He starts a reply. What was learned about his echo is kept. */
  begin() {
    this.hist = [];
    this.candMs = 0;
    this.peakMs = 0;
    this.fired = false;
    this.over = []; // (no output level) louder frames that may still turn out to be his own
  }

  /**
   * One 32 ms frame while he speaks.
   * @param {{mic: number, prob: number, out: number|null|undefined}} f mic loudness, speech probability,
   *   his output loudness (null when it cannot be measured), the room's own level (the endpointer's gate)
   * @returns {boolean} true on the frame where the teacher is judged to be talking over him (once per reply)
   */
  frame({ mic, prob, out, floor = 0 }) {
    const F = this.o.frameMs;
    const noRef = out === null || out === undefined || !Number.isFinite(out);
    this.hist.push(noRef ? 1 : Math.max(0, out));
    if (this.hist.length > this.lag + 1) this.hist.shift();
    const outMax = Math.max(...this.hist);
    const key = noRef ? 'kNoRef' : 'k';
    const learnedKey = noRef ? 'learnedNoRefMs' : 'learnedMs';
    const r = mic / Math.max(outMax, 1e-4);
    const voiced = prob >= 0.5;
    const outActive = outMax >= this.o.minOut;
    const warm = this[learnedKey] >= (noRef ? this.o.noRefWarmMs : this.o.warmMs) && this[key] !== null;
    // a frame where the mic is clearly louder than his echo could be, and it is a voice
    const minMic = Math.max(this.o.minMic, floor * 2);
    const louder = noRef ? r > this.o.noRefMargin * this[key] : outActive ? r > this.o.margin * this[key] : mic > Math.max(minMic, this.o.margin * this[key] * outMax);
    const cand = warm && prob >= this.o.prob && mic >= minMic && louder;
    // learning: frames that sound like his echo (a voice, his output playing, not the teacher)
    if (voiced && outActive && !cand) {
      if (this[key] === null) this[key] = r;
      else {
        const a = noRef ? (r > this[key] ? this.o.noRefUp : this.o.noRefDown) : warm ? 0.05 : 0.25;
        this[key] += a * (r - this[key]);
      }
      this[learnedKey] += F;
    }
    this.candMs = cand ? this.candMs + F : Math.max(0, this.candMs - F / 2);
    this.peakMs = Math.max(this.peakMs, this.candMs);
    if (noRef) { // a louder moment that passed at once was his own voice: learned as well
      if (cand) this.over.push(r);
      else if (this.candMs === 0 && this.over.length) { for (const x of this.over) this[key] += this.o.noRefUp * (x - this[key]); this.over = []; }
    }
    if (!this.fired && this.candMs >= this.o.needMs) { this.fired = true; return true; }
    return false;
  }
}
