// How fast Khalfoun really is, measured on the teacher's own PC. Every answer notes its time;
// the settings show how close each kind is to its target, and the log keeps every line.

export const TARGETS = Object.freeze({
  wake: { ms: 300, name: 'سماع «يا خلفون»' },
  local: { ms: 1000, name: 'الأمر السريع (بدون Claude)' },
  pilot: { ms: 1000, name: 'أول خطوة من أمرك على الجهاز' }, // 5.13
  pilot_all: { ms: 2500, name: 'أمرك كامل على الجهاز' }, // 5.18
  plan: { ms: 3000, name: 'أول خطوة من أمر جديد (الطريق السريع)' },
  mind_act: { ms: 8000, name: 'أول حركة من Claude الكامل' },
  claude_first: { ms: 2500, name: 'بداية رد Claude' },
  stt: { ms: 1500, name: 'تحويل الكلام لنص' },
  first_audio: { ms: 1500, name: 'أول صوت بعد ما تخلص كلامك' },
});
const KEEP = 200;
/** A sentence older than this is not what his voice answers (no voice reply came for it). */
const STALE_MS = 30000;

/**
 * Khalfoun 3.13: time from the end of the teacher's sentence to the first sound of Khalfoun's
 * voice (a waiting phrase or the reply), measured once per sentence.
 */
export class FirstAudio {
  constructor() { this.endedAt = 0; }
  /** The teacher stopped talking at this time (Date.now()). */
  heard(endedAt) { this.endedAt = Number(endedAt) || 0; }
  /** His voice made its first sound now: the milliseconds since, or null (nothing to measure). */
  sound(now = Date.now()) {
    const t = this.endedAt;
    this.endedAt = 0;
    if (!t || now < t || now - t > STALE_MS) return null;
    return now - t;
  }
}

/**
 * 3.31: when the teacher really stopped talking. The sentence is only cut after some silence
 * (about 450 ms, more after a hanging word), so «now» is late by that silence: counting from it
 * made the first-sound numbers look better than they were.
 * @param {number} now when the sentence was cut (Date.now())
 * @param {{silenceMs?: number}} [info] from the voice detector
 */
export function speechEndedAt(now, info = {}) {
  const s = Number(info?.silenceMs);
  return Number.isFinite(s) && s > 0 && s < 10000 ? now - s : now;
}

/** The ten moments of one sentence, in order (3.31): each is noted once, the first time. */
export const MOMENTS = Object.freeze([
  ['spoke_end', 'خلص كلامه'],
  ['cut', 'قرار نهاية الجملة'],
  ['text', 'النص جاهز'],
  ['route', 'قرار: محلي أو Claude'],
  ['claude_word', 'أول كلمة من Claude'],
  ['first_sentence', 'أول جملة جاهزة للصوت'],
  ['voice_ask', 'طلب الصوت'],
  ['voice_byte', 'أول صوت وصل'],
  ['play', 'بدأ يتكلم'],
  ['done', 'خلص الرد'],
]);

/** One sentence's timeline: «spoke_end +0 · cut +452 · text +1210 · …» for the log. */
export class SentenceTimes {
  constructor(spokeEnd) { this.t = {}; if (Number.isFinite(spokeEnd)) this.t.spoke_end = spokeEnd; }
  mark(name, at = Date.now()) {
    if (!MOMENTS.some(([k]) => k === name) || !Number.isFinite(at) || name in this.t) return false;
    this.t[name] = at;
    return true;
  }
  /** ms since the teacher stopped, or null */
  since(name) { const a = this.t.spoke_end; const b = this.t[name]; return Number.isFinite(a) && Number.isFinite(b) ? b - a : null; }
  line() {
    return MOMENTS.filter(([k]) => k in this.t).map(([k]) => `${k} +${this.since(k) ?? '?'}`).join(' · ');
  }
}

export class LatencyMeter {
  constructor(data = {}) {
    this.data = {};
    for (const k of Object.keys(TARGETS)) this.data[k] = Array.isArray(data[k]) ? data[k].filter(Number.isFinite).slice(-KEEP) : [];
  }

  note(kind, ms) {
    if (!(kind in TARGETS) || !Number.isFinite(ms) || ms < 0 || ms > 120000) return false;
    this.data[kind].push(Math.round(ms));
    if (this.data[kind].length > KEEP) this.data[kind].splice(0, this.data[kind].length - KEEP);
    return true;
  }

  static pct(list, p) {
    if (!list.length) return null;
    const s = [...list].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
  }

  /** @returns {{kind: string, name: string, target: number, count: number, median: number|null, p90: number|null, ok: boolean|null}[]} */
  report() {
    return Object.entries(TARGETS).map(([kind, t]) => {
      const list = this.data[kind];
      const median = LatencyMeter.pct(list, 50); const p90 = LatencyMeter.pct(list, 90);
      return { kind, name: t.name, target: t.ms, count: list.length, median, p90, ok: median === null ? null : median <= t.ms };
    });
  }

  /** Lines for the settings panel, in Arabic. */
  lines() {
    const ar = (n) => Number(n).toLocaleString('ar-EG');
    return this.report().map((r) => (r.count
      ? `${r.ok ? '✅' : '⚠️'} ${r.name}: الوسط ${ar(r.median)} مللي ثانية (الهدف أقل من ${ar(r.target)})، من ${ar(r.count)} مرة`
      : `• ${r.name}: ما انقاس بعد`));
  }

  toJSON() { return this.data; }
}
