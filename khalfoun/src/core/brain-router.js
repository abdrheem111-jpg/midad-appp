// Khalfoun 4.1 «عقل مدموج»: one sentence, many minds. The router keeps a short list of brains
// (Claude on the teacher's plan, ChatGPT on his plan, a model on this PC, a free backup...), tries
// them in order and moves on at once when one cannot answer. It remembers which brain failed and
// why, so the next sentence goes straight to one that works (that is where the speed comes from:
// no waiting on a brain that is out of credit or has no internet).
//
// ROUTING TABLE (5.3) — the whole road of one sentence, in order. Each step either answers or passes
// the sentence down, and exactly one answer comes back (tests/release-530-mind.test.js checks it).
//
//   #  where                     what                                                answered by
//   1  page   overlay.hear       «وقف / بس / كنسل» while a mind works                  every mind stops, «وقفت»
//   2  page                      maths with numbers («حل ٢س + ٣ = ١١»)                 SymPy on the PC
//   3  page                      a slide read or marked («اقرا الشريحة»; not «اشرح»)    the PC
//   4  page                      «تراجع»                                               the PC
//   5  page   core/fast-layer    a known command at confidence ≥ 0.9, or a compound    the classic engine (core/brain.js)
//                                 of them (timer, pick a student, reminder, volume…)
//   6  main   brain/index.ask    «خلك على شات جي بي تي», «أي عقل تستخدم؟»              the PC (core/brain-intents.js)
//   7  main                      a request the guard refuses (core/request-guard.js)    a fixed Omani line
//   8  main                      a habit he gave twice the same way (teacher-notes)     the same tools, at once
//   9  main → THIS ROUTER         everything else, with its context (persona: core/mind-rules.js
//                                 shared by every mind; screen text wrapped as data)
//        order: the pinned mind, then his order (default claude → chatgpt → gemini → groq → local);
//        deepseek / kimi only when he pins them, never in kids mode; no internet: local first;
//        a mind that failed lately goes last (COOL_MS).
//  10  router: move on           auth, limit, offline, no_program, busy, no_answer,     the next mind, same turn
//                                 not_ready, failed_start — and only if no tool ran
//  11  router: stop              timeout, stopped, failed, or anything after a tool ran  no second mind (nothing twice)
//  12  router: deadline          no answer within turnMs (default 260 s): the mind is   'timeout'
//                                 told to stop
//  13  main: failure             {ok: false, error, acted, say} — say is one short Omani line (core/mind-rules.js
//                                 failLine), never English, never the raw error
//  14  page: failure             acted or stopped: the line is said, done. Otherwise     the classic engine
//                                 the classic engine answers the same sentence
//
// The minds' own waits: Claude, ChatGPT, Groq / DeepSeek / Kimi — 30 s for a first word, 180 s a
// turn; the model on the PC — 90 s and 240 s. A mind with no first word says 'no_answer' (step 10).
//
// Pure logic: the brains are passed in as {id, kind, ready(), ask(turn, opts), stop?()} objects.

/** The brains Khalfoun knows, in the default order (fastest strong one first, the PC last). */
// 5.6: Gemini (his free key, every hand) right after the two plans, before Groq's small backup
export const BRAIN_IDS = Object.freeze(['claude', 'chatgpt', 'gemini', 'groq', 'local']);

/** 4.4: minds he picks by name only (his own DeepSeek or Kimi key): never in the automatic order. */
export const EXTRA_BRAIN_IDS = Object.freeze(['deepseek', 'kimi']);
const PINNABLE = new Set([...BRAIN_IDS, ...EXTRA_BRAIN_IDS]);

export const BRAIN_NAMES = Object.freeze({
  claude: 'Claude',
  chatgpt: 'ChatGPT',
  gemini: 'Gemini (مجاني)',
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
export const MOVE_ON = Object.freeze(new Set(['auth', 'limit', 'plan', 'offline', 'no_program', 'busy', 'no_answer', 'not_ready', 'failed_start']));

/** 5.3: tools that only look or show a feeling: a turn that used only these has done nothing to redo. */
export const LOOK_ONLY = Object.freeze(new Set(['feel', 'body_motion', 'look_screen', 'find_text', 'read_screen', 'windows', 'ui_elements', 'screen_state', 'what_i_did', 'list_results', 'quiz_results', 'recall', 'book_lookup']));

/**
 * 5.3: the one rule for «the mind already acted» (the router's «never twice» check reads a mind's
 * `acted`, and Claude's comes from here): a step that does more than look and was really run on the
 * PC. A step refused before it ran (its input was wrong) is not; a step that ran and then reported
 * a failure still is: the hands may have typed or clicked before the error (a crash, a timeout), and
 * a second mind must never do it again.
 * @param {{name: string, ok?: boolean, ran?: boolean}[]} steps
 */
export const actedBy = (steps) => (steps || []).some((s) => s && s.ran !== false && !LOOK_ONLY.has(s.name));

/** How long a brain is skipped after each kind of failure (ms). */
export const COOL_MS = Object.freeze({
  limit: 20 * 60000, // the period's allowance: try again later, not on every sentence
  plan: 20 * 60000, // his subscription does not open it (ended, a payment)
  auth: 10 * 60000, // signed out: until he signs in again (signIn clears it)
  no_program: 10 * 60000,
  offline: 45000, // the internet: every cloud brain, briefly
  busy: 30000,
  no_answer: 60000,
  failed_start: 60000,
  not_ready: 15000,
});

/** The router's own deadline for one mind's answer (above the slowest mind's own limit, the PC's 240 s). */
export const TURN_MS = 260000;

/** Asks one brain, with the deadline: a brain that never answers is told to stop and counts as 'timeout'. */
function askWithin(b, turn, opts, ms) {
  return new Promise((resolve) => {
    let done = false;
    const end = (r) => { if (!done) { done = true; clearTimeout(timer); resolve(r); } };
    const timer = setTimeout(() => {
      try { b.stop?.(); } catch { /* the mind is gone */ }
      end({ ok: false, error: 'timeout', hung: true });
    }, ms);
    Promise.resolve().then(() => b.ask(turn, opts))
      .then(end, (err) => end({ ok: false, error: 'failed_start', detail: String(err?.message || err) }));
  });
}

export class BrainRouter {
  /**
   * @param {{brains: Array<{id: string, kind?: 'cloud'|'local', ready?: () => boolean|Promise<boolean>,
   *   ask: (turn: string, opts?: object) => Promise<{ok: boolean, text?: string, error?: string}>}>,
   *   order?: string[], pinned?: string|null, now?: () => number, log?: (...a: any[]) => void, turnMs?: number}} o
   */
  constructor(o) {
    // 5.3: no mind may hold a sentence longer than this (the minds' own limits are shorter)
    this.turnMs = Number.isFinite(o.turnMs) && o.turnMs > 0 ? o.turnMs : TURN_MS;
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
      // a limit that says when it is over: until then (at most 6 hours at a time)
      if (res.back > this.now()) h.until = Math.min(res.back, this.now() + 6 * 3600000);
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
      let res = await askWithin(b, turn, opts, this.turnMs);
      res = res && typeof res === 'object' ? res : { ok: false, error: 'failed' };
      if (!res.rested) this.note(id, res, this.now() - t0); // (rested: not asked again, so nothing new is known)
      if (res.ok) {
        if (this.last && this.last !== id) this.log('brain switch', this.last, '→', id);
        this.last = id;
        return { ...res, brain: id, tried };
      }
      this.log('brain could not answer', id, res.error);
      lastErr = { ...res, brain: id };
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
