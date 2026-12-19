// 5.7 «ذاكرة الكلام»: Khalfoun learns the sentences he says again and again (his greetings, the
// teacher's usual questions read back, the lesson's set phrases). The ones said often are made
// ahead in the chosen voice while the PC is quiet and kept in the voice cache, so the next time
// they play at once. Each use counts, and old habits fade (a half-life in days), so it follows
// what the class does now. Pure (no files, no timers): main/voice/phrase-memory.js keeps it on disk.

export const PHRASE_LIMITS = { max: 400, minChars: 2, maxChars: 240, halfLifeDays: 21 };
const DAY = 24 * 3600 * 1000;

/** The form a sentence is remembered by (the same text the voice gets, spaces tidied). */
export function phraseKey(text) {
  const line = String(text || '').replace(/\s+/g, ' ').trim();
  if (line.length < PHRASE_LIMITS.minChars || line.length > PHRASE_LIMITS.maxChars) return '';
  return /[\p{L}\p{N}]/u.test(line) ? line : '';
}

/**
 * @param {{data?: object, now?: () => number, max?: number, halfLifeDays?: number}} [o]
 *   data: what toJSON() gave last time ({v: 1, list: [{text, n, s, t}]})
 */
export function createPhraseMemory({ data = null, now = Date.now, max = PHRASE_LIMITS.max, halfLifeDays = PHRASE_LIMITS.halfLifeDays } = {}) {
  const items = new Map(); // text → {n: times said, s: score at t, t: last time}
  let changed = false;

  /** The score now: each use adds 1, and halves every halfLifeDays. */
  const scoreOf = (it, at = now()) => it.s * 0.5 ** (Math.max(0, at - it.t) / (halfLifeDays * DAY));

  /** Adds what was saved before (a sentence already said since then keeps both counts). */
  function load(saved) {
    for (const it of Array.isArray(saved?.list) ? saved.list.slice(0, max * 2) : []) {
      const text = phraseKey(it?.text);
      if (!text || !(Number(it.n) > 0)) continue;
      const old = { n: Math.floor(Number(it.n)), s: Math.max(0, Number(it.s) || 0), t: Number(it.t) || 0 };
      const cur = items.get(text);
      if (!cur) { items.set(text, old); continue; }
      const at = Math.max(cur.t, old.t);
      items.set(text, { n: cur.n + old.n, s: scoreOf(cur, at) + scoreOf(old, at), t: at });
    }
  }
  load(data);

  function trim() {
    if (items.size <= max) return;
    const at = now();
    const keep = [...items.entries()].sort((a, b) => scoreOf(b[1], at) - scoreOf(a[1], at)).slice(0, max);
    items.clear();
    for (const [k, v] of keep) items.set(k, v);
  }

  return {
    /** He said this sentence (once per piece of speech). @returns {number} times said so far, 0 when not kept */
    record(text) {
      const k = phraseKey(text);
      if (!k) return 0;
      const at = now();
      const it = items.get(k) || { n: 0, s: 0, t: at };
      it.s = scoreOf(it, at) + 1;
      it.n += 1;
      it.t = at;
      items.set(k, it);
      changed = true;
      if (items.size > max + 40) trim();
      return it.n;
    },
    /** The sentences worth making ahead: said at least minTimes, the most used (and recent) first. */
    top(limit = 40, { minTimes = 2 } = {}) {
      const at = now();
      return [...items.entries()].filter(([, v]) => v.n >= minTimes)
        .sort((a, b) => scoreOf(b[1], at) - scoreOf(a[1], at)).slice(0, limit).map(([k]) => k);
    },
    times: (text) => items.get(phraseKey(text))?.n || 0,
    get size() { return items.size; },
    /** True once after something changed (to save). */
    dirty() { const c = changed; changed = false; return c; },
    load(saved) { load(saved); trim(); },
    forget() { items.clear(); changed = true; },
    toJSON() { trim(); return { v: 1, list: [...items.entries()].map(([text, v]) => ({ text, ...v })) }; },
  };
}
