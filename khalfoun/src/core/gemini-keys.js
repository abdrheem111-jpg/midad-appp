// Khalfoun 5.9 «أكثر من مفتاح Gemini»: up to four Gemini keys and the models behind them, chosen
// for each sentence so that one used-up allowance does not stop Khalfoun.
//
// What Google counts (Gemini API rate-limit page, checked 2026-12-20): «Rate limits are applied per
// project, not per API key», each model has its own limits, and the daily ones reset at midnight
// Pacific time. So:
//   1. a used-up allowance is first met by another Gemini MODEL on the same key (its own allowance);
//   2. a key Google refuses (deleted, wrong, its project switched off) gives way to the next key;
//   3. when every model's allowance on a key is used up, Khalfoun moves on only to a key he marked
//      «مدفوع» (a project with billing on). Google's API terms say its limits may not be
//      circumvented, so free keys are never rotated to get past the free allowance.
//
// Pure logic: keys come in as [{key, paid}], nothing here is saved or logged (a key is only named by
// its slot number).

/** The most keys he can keep. */
export const MAX_GEMINI_KEYS = 4;

/** How long a key Google refused is skipped (he may fix the project meanwhile). */
export const BAD_KEY_MS = 10 * 60000;
/** A per-minute allowance: that model on that key rests this long. */
export const BUSY_MS = 60000;

/** The next midnight in California (Google's daily reset), as epoch ms. Follows daylight saving. */
export function nextPacificMidnight(now = Date.now()) {
  const hourIn = (t) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23' }).format(new Date(t)));
  let t = Math.floor(now / 3600000) * 3600000 + 3600000; // the next whole hour
  for (let i = 0; i < 26; i += 1, t += 3600000) if (hourIn(t) === 0) return t;
  return now + 24 * 3600000; // no time-zone data: a day
}

export class GeminiKeyRing {
  /**
   * @param {{keys: () => Array<{key: string, paid?: boolean}>, models: () => string[], now?: () => number}} o
   *   keys: his keys in slot order (empty slots left out); models: the order to try, his pick first
   */
  constructor(o) {
    this.keys = o.keys;
    this.models = o.models;
    this.now = o.now || Date.now;
    this.bad = new Map(); // slot → until (Google refused the key)
    this.rest = new Map(); // `${slot}|${model}` → {until, why}
    this.lastSlot = null;
    this.sig = '';
  }

  /** His keys with their slot numbers; a change of keys forgets what was learnt about the old ones. */
  list() {
    const all = (this.keys() || []).map((k, i) => ({ key: String(k?.key || ''), paid: Boolean(k?.paid), slot: i + 1 })).filter((k) => k.key).slice(0, MAX_GEMINI_KEYS);
    const sig = all.map((k) => `${k.slot}:${k.key.length}:${k.key.slice(-6)}:${k.paid ? 1 : 0}`).join(',');
    if (sig !== this.sig) { this.sig = sig; this.reset(); }
    return all;
  }

  reset() { this.bad.clear(); this.rest.clear(); this.lastSlot = null; }

  resting(slot, model) {
    const r = this.rest.get(`${slot}|${model}`);
    return Boolean(r && r.until > this.now());
  }

  isBad(slot) { return (this.bad.get(slot) || 0) > this.now(); }

  /**
   * What to use for the next request, or null when nothing can answer now.
   * Free keys: only the first usable one (a used-up allowance is not carried to another free key).
   * @returns {{key: string, slot: number, paid: boolean, model: string}|null}
   */
  pick() {
    const models = (this.models() || []).filter(Boolean);
    const usable = this.list().filter((k) => !this.isBad(k.slot));
    if (!usable.length || !models.length) return null;
    // the order: his first usable key (free or paid), then the paid ones
    const road = [usable[0], ...usable.filter((k) => k.paid && k !== usable[0])];
    for (const k of road) {
      for (const model of models) {
        if (this.resting(k.slot, model)) continue;
        this.lastSlot = k.slot;
        return { key: k.key, slot: k.slot, paid: k.paid, model };
      }
      // every model on this key rests: on to the next PAID key (never another free one)
    }
    return null;
  }

  /** The key the voice and the hearing use now (the same key as the mind), or ''. */
  currentKey() {
    const p = this.pick();
    if (p) return p.key;
    const usable = this.list().filter((k) => !this.isBad(k.slot));
    return (usable[0] || this.list()[0])?.key || '';
  }

  /**
   * What Google answered for one request. 'auth': the key is skipped (the next key is tried);
   * 'limit' (the day's allowance): that model on that key rests till midnight in California;
   * 'busy' (the minute's allowance): that model on that key rests a minute.
   */
  report(slot, model, why) {
    if (!slot) return;
    this.list(); // learnt about the keys as they are now (a change of keys forgets it)
    if (why === 'auth') this.bad.set(slot, this.now() + BAD_KEY_MS);
    else if (why === 'limit') this.rest.set(`${slot}|${model}`, { until: nextPacificMidnight(this.now()), why });
    else if (why === 'busy') this.rest.set(`${slot}|${model}`, { until: this.now() + BUSY_MS, why });
  }

  /** What the settings may show: per slot, set or not, paid, and its state (never the key). */
  status() {
    const list = this.list();
    const models = this.models() || [];
    const inUse = this.pick();
    const out = [];
    for (let slot = 1; slot <= MAX_GEMINI_KEYS; slot += 1) {
      const k = list.find((x) => x.slot === slot);
      if (!k) { out.push({ slot, set: false }); continue; }
      const allOut = models.length > 0 && models.every((m) => this.resting(slot, m) && this.rest.get(`${slot}|${m}`).why === 'limit');
      const state = this.isBad(slot) ? 'refused' : allOut ? 'used_up' : inUse?.slot === slot ? 'in_use' : 'ready';
      out.push({ slot, set: true, paid: k.paid, state, model: inUse?.slot === slot ? inUse.model : undefined });
    }
    return out;
  }
}
