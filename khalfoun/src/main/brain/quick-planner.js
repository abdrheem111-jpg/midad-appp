// 5.18 «الخطة السريعة» (core/quick-plan.js): the small talk with Claude that turns an order into steps.
// One Claude session of its own (the fast model, no tools, a page of instructions), opened a little after
// the full mind and closed when it has not been used for a while. Each line of the plan is handed on the
// moment it is complete. When it is slow, broken, out of credit or says «not mine», the full mind takes
// the sentence, exactly as before.

import { QUICK_PROMPT, planReader, planTurn } from '../../core/quick-plan.js';
import { ClaudeBrain, MODELS } from './claude-brain.js';

/** No first step within this long: the full mind takes it. */
export const FIRST_MS = 4500;
/** Between one line and the next. */
export const NEXT_MS = 6000;
/** Not used for this long: its program is closed (it opens again when he begins to speak). */
export const IDLE_MS = 25 * 60000;
/** After this many orders a fresh talk begins, behind the scenes. */
export const FRESH_AFTER = 25;

/**
 * @param {{sdk: object, exePath?: string, cwd: string, env: () => object, apiKeyChosen: () => boolean, ready: () => boolean,
 *   log?: Function, now?: () => number, makeBrain?: (o: object) => ClaudeBrain, firstMs?: number, nextMs?: number, idleMs?: number}} d
 *   ready: he is signed in and wants it
 */
export function createQuickPlanner(d) {
  const log = d.log || (() => {}); const now = d.now || Date.now;
  let brain = null; let idle = null; let used = 0;
  let turn = null; let seq = 0; // {reader, first, resolve, timer, dead, tag}: every word carries its order's tag
  let rests = 0; // until then it is not asked (out of credit, signed out)

  const make = () => (d.makeBrain || ((o) => new ClaudeBrain(o)))({
    sdk: d.sdk, exePath: d.exePath, bare: true, makeServer: () => null, toolNames: [], persona: () => QUICK_PROMPT, model: MODELS.fast, effort: 'low',
    cwd: d.cwd, env: d.env(), apiKeyChosen: d.apiKeyChosen(), log: (...a) => log('quick plan:', ...a), turnTimeoutMs: 20000, firstWordMs: d.firstMs ?? FIRST_MS, idleResetMs: 1e12, onEvent: heard,
  });

  function heard(e) {
    if (!turn || turn.dead || e.type !== 'delta' || (e.turn !== undefined && e.turn !== turn.tag)) return; // (a line still being written for an older order is never this one's step)
    turn.got = true; turn.reader.push(e.text); arm(d.nextMs ?? NEXT_MS);
    // «not mine»: the full mind gets it now, not when the rest of the answer has come
    if (turn.reader.end === 'mind') { close(); brain?.stop?.('timeout'); } // (and the rest of that plan is not wanted: the next order does not wait for it)
    else if (turn.reader.end && turn.reader.end !== 'look') close(); // («look»: its next words are asked for right after, so it finishes this first)
  }
  function arm(ms) { clearTimeout(turn.timer); const mine = turn; turn.timer = setTimeout(() => { if (turn === mine) { log('quick plan: too slow'); close('slow'); brain?.stop('timeout'); } }, ms); }
  function close(why = null) {
    const t = turn; if (!t || t.dead) return; t.dead = true; clearTimeout(t.timer); turn = null;
    const f = t.reader.finish();
    const end = why || f.end;
    log('quick plan:', `«${t.text.slice(0, 60)}»`, `→ ${f.steps} steps, ${end}`, `first ${t.firstAt ? t.firstAt - t.at : '-'} ms, all ${now() - t.at} ms`);
    t.resolve({ ok: end === 'done', end, steps: f.steps, ...(end === 'ask' ? { ask: f.ask } : {}), firstMs: t.firstAt ? t.firstAt - t.at : null, ms: now() - t.at });
  }

  /** Opens it ahead of his words. */
  function warm() {
    if (now() < rests || !d.ready()) return false;
    brain ??= make(); brain.start?.();
    clearTimeout(idle); idle = setTimeout(shut, d.idleMs ?? IDLE_MS); idle.unref?.();
    return true;
  }
  function shut() { brain?.close(); brain = null; used = 0; }

  return {
    warm,
    /**
     * His sentence → steps, each given to `onStep` as soon as it is written.
     * @param {{text: string, window?: string, pen?: string, done?: string[], note?: string}} o
     * @returns {Promise<{ok: boolean, end: 'done'|'look'|'ask'|'mind'|'cut'|'slow'|'stopped'|'off', steps: number}>} look: it wants to see what its steps brought up
     */
    async plan(o, onStep) {
      if (!warm()) return { ok: false, end: 'off', steps: 0 };
      if (turn) { close('stopped'); Promise.resolve(brain.stop?.('stopped')).catch(() => {}); } // (never waited for: a program that hangs would hold this order too)
      const t = { tag: ++seq, text: o.text, at: now(), firstAt: 0, dead: false, timer: null, resolve: null, reader: null };
      t.reader = planReader({ step: (s) => { t.firstAt ||= now(); if (!t.dead) onStep(s); }, bad: (l) => log('quick plan: not a step he may do', l) });
      const done = new Promise((r) => { t.resolve = r; });
      turn = t; arm(d.firstMs ?? FIRST_MS);
      const mine = brain;
      mine.ask(planTurn(o), { tag: t.tag }).then((r) => {
        if (!r.ok && ['limit', 'plan', 'auth', 'no_program'].includes(r.error)) { rests = r.back > now() ? Math.min(r.back, now() + 6 * 3600000) : now() + 10 * 60000; log('quick plan: resting', r.error); }
        if (turn === t && r.ok && !t.got && r.text) t.reader.push(`${r.text}\n`); // (a program that does not stream)
        if (turn === t) { if (!r.ok) close(r.error === 'stopped' ? 'stopped' : 'slow'); else close(); }
        used += 1;
        if (used >= FRESH_AFTER && brain === mine && !turn) { used = 0; mine.reset?.(); mine.start?.(); }
      }).catch(() => { if (turn === t) close('slow'); });
      return done;
    },
    /** «وقف». */
    stop() { if (turn) { close('stopped'); brain?.stop?.('stopped'); } },
    shut,
    /** He signed in, or his limit is over: asked again from now on. */
    awake() { rests = 0; },
    get busy() { return Boolean(turn); },
  };
}
