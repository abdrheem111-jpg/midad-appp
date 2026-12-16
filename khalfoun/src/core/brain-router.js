// Khalfoun 4.1 «عقل مدموج»: one sentence, many minds. The router keeps a short list of brains
// (Claude on the teacher's plan, ChatGPT on his plan, a model on this PC, a free backup...), tries
// them in order and moves on at once when one cannot answer. It remembers which brain failed and
// why, so the next sentence goes straight to one that works (that is where the speed comes from:
// no waiting on a brain that is out of credit or has no internet).
//
// Pure logic: the brains are passed in as {id, kind, ready(), ask(turn, opts)} objects.

/** The brains Khalfoun knows, in the default order (fastest strong one first, the PC last). */
export const BRAIN_IDS = Object.freeze(['claude', 'chatgpt', 'groq', 'local']);

/** 4.4: minds he picks by name only (his own DeepSeek or Kimi key): never in the automatic order. */
export const EXTRA_BRAIN_IDS = Object.freeze(['deepseek', 'kimi']);
const PINNABLE = new Set([...BRAIN_IDS, ...EXTRA_BRAIN_IDS]);

export const BRAIN_NAMES = Object.freeze({
  claude: 'Claude',
  chatgpt: 'ChatGPT',
  groq: 'Groq (مجاني)',
  local: 'العقل اللي على الجهاز',
  deepseek: 'DeepSeek',
  kimi: 'Kimi',
});

/**
 * Errors after which another brain may take the same sentence: nothing was done on the screen yet
 * (no answer started). A turn that stopped halfway (timeout after tools ran, «وقف») is not retried,
 * so a click or a typed line never happens twice.
 */
export const MOVE_ON = Object.freeze(new Set(['auth', 'limit', 'offline', 'no_program', 'busy', 'no_answer', 'not_ready', 'failed_start']));

/** How long a brain is skipped after each kind of failure (ms). */
export const COOL_MS = Object.freeze({
  limit: 20 * 60000, // the period's allowance: try again later, not on every sentence
  auth: 10 * 60000, // signed out: until he signs in again (signIn clears it)
  no_program: 10 * 60000,
  offline: 45000, // the internet: every cloud brain, briefly
  busy: 30000,
  no_answer: 60000,
  failed_start: 60000,
  not_ready: 15000,
});

export class BrainRouter {
  /**
   * @param {{brains: Array<{id: string, kind?: 'cloud'|'local', ready?: () => boolean|Promise<boolean>,
   *   ask: (turn: string, opts?: object) => Promise<{ok: boolean, text?: string, error?: string}>}>,
   *   order?: string[], pinned?: string|null, now?: () => number, log?: (...a: any[]) => void}} o
   */
  constructor(o) {
    this.brains = new Map();
    for (const b of o.brains || []) this.add(b);
    this.preferred = Array.isArray(o.order) ? o.order.filter((id) => BRAIN_IDS.includes(id)) : [...BRAIN_IDS];
    this.pinned = o.pinned && PINNABLE.has(o.pinned) ? o.pinned : null;
    this.now = o.now || Date.now;
    this.log = o.log || (() => {});
    this.health = new Map(); // id → {until, why, ms (smoothed), ok, fails}
    this.last = null; // the brain that answered the last sentence
  }

  add(brain) {
    if (!brain?.id || typeof brain.ask !== 'function') return;
    this.brains.set(brain.id, { kind: 'cloud', ready: () => true, ...brain });
  }

  remove(id) { this.brains.delete(id); }

  /** «خلك على ChatGPT»: that brain first while it can answer. null = automatic. */
  pin(id) {
    this.pinned = id && PINNABLE.has(id) ? id : null;
    return this.pinned;
  }

  setOrder(order) {
    if (!Array.isArray(order)) return;
    const seen = order.filter((id, i) => BRAIN_IDS.includes(id) && order.indexOf(id) === i);
    this.preferred = [...seen, ...BRAIN_IDS.filter((id) => !seen.includes(id))];
  }

  /** A brain the teacher just signed into (or fixed): no longer skipped. */
  clear(id) { if (id) this.health.delete(id); else this.health.clear(); }

  cooling(id) {
    const h = this.health.get(id);
    return Boolean(h && h.until > this.now());
  }

  /** The order for the next sentence: pinned first, then his order; cooling brains last (still a last try). */
  order() {
    // a mind he picks by name only (manual) is never tried unless it is the one he picked
    const known = this.preferred.filter((id) => this.brains.has(id) && !this.brains.get(id).manual);
    const first = this.pinned && this.brains.has(this.pinned) ? [this.pinned] : [];
    const rest = known.filter((id) => !first.includes(id));
    const list = [...first, ...rest];
    const warm = list.filter((id) => !this.cooling(id));
    const cold = list.filter((id) => this.cooling(id));
    // No internet: the brain on the PC goes first (it answers without waiting on the network).
    const offline = this.health.get('_net')?.until > this.now();
    if (offline) {
      const local = warm.filter((id) => this.brains.get(id).kind === 'local');
      return [...local, ...warm.filter((id) => !local.includes(id)), ...cold];
    }
    return [...warm, ...cold];
  }

  note(id, res, ms) {
    const h = this.health.get(id) || { until: 0, why: null, ms: null, ok: 0, fails: 0 };
    if (res.ok) {
      h.until = 0; h.why = null; h.ok += 1; h.fails = 0;
      h.ms = h.ms == null ? ms : Math.round(h.ms * 0.7 + ms * 0.3);
      if (this.brains.get(id)?.kind === 'cloud') this.health.delete('_net');
    } else if (MOVE_ON.has(res.error)) {
      h.fails += 1;
      h.why = res.error;
      // the same failure again and again: skip it a little longer each time (at most 4×)
      h.until = this.now() + (COOL_MS[res.error] || 30000) * Math.min(4, h.fails);
      if (res.error === 'offline') this.health.set('_net', { until: this.now() + COOL_MS.offline });
    }
    this.health.set(id, h);
  }

  /**
   * One sentence. Tries the brains in order until one answers.
   * @returns {Promise<{ok: boolean, text?: string, error?: string, brain?: string, tried: string[]}>}
   */
  async ask(turn, opts = {}) {
    const tried = [];
    let lastErr = { ok: false, error: 'no_brain' };
    const offline = () => this.health.get('_net')?.until > this.now();
    for (const id of this.order()) {
      const b = this.brains.get(id);
      if (!b) continue;
      // no internet right now: a cloud brain is not even tried while a local one exists
      if (offline() && b.kind === 'cloud' && tried.length && [...this.brains.values()].some((x) => x.kind === 'local')) continue;
      let ready = false;
      try { ready = await b.ready(); } catch { ready = false; }
      if (!ready) { tried.push(id); this.note(id, { ok: false, error: 'not_ready' }, 0); continue; }
      tried.push(id);
      const t0 = this.now();
      let res;
      try { res = await b.ask(turn, opts); } catch (err) { res = { ok: false, error: 'failed_start', detail: String(err?.message || err) }; }
      res = res && typeof res === 'object' ? res : { ok: false, error: 'failed' };
      this.note(id, res, this.now() - t0);
      if (res.ok) {
        if (this.last && this.last !== id) this.log('brain switch', this.last, '→', id);
        this.last = id;
        return { ...res, brain: id, tried };
      }
      this.log('brain could not answer', id, res.error);
      lastErr = res;
      if (!MOVE_ON.has(res.error) || res.acted) break; // it started acting: never twice
    }
    return { ...lastErr, ok: false, tried };
  }

  /** For the settings page and «أي عقل تستخدم؟». */
  status() {
    return this.order().map((id) => {
      const h = this.health.get(id);
      return { id, name: BRAIN_NAMES[id] || id, kind: this.brains.get(id)?.kind || 'cloud', pinned: this.pinned === id,
        cooling: this.cooling(id), why: h?.until > this.now() ? h.why : null, ms: h?.ms ?? null, last: this.last === id };
    });
  }
}

/** The line Khalfoun says when asked which mind he is using. */
export function brainLine(status, last) {
  const name = (id) => BRAIN_NAMES[id] || id;
  const pinned = status.find((s) => s.pinned);
  const now = last ? name(last) : status[0] ? name(status[0].id) : '';
  if (!now) return 'ما عندي عقل مربوط الحين. اربط Claude أو ChatGPT من الإعدادات.';
  const others = status.filter((s) => s.id !== last && !s.cooling).map((s) => name(s.id));
  return `${pinned ? `ماشي على ${name(pinned.id)} مثل ما طلبت` : `أفكر الحين بـ ${now}`}${others.length ? `، ولو تعطّل أتحول لـ ${others.join(' ثم ')}` : ''}.`;
}
