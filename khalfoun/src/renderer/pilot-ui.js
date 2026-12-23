// 5.13 «الطيّار» in the page: takes a spoken order that is understood here for sure (core/pilot.js), has
// its steps done one after the other (main/actions/pilot.js), shows them as a list with a stop button,
// and gives the mind only what is left. The first steps may have started from the live words
// (core/pilot-live.js). Kept out of overlay.js so it can be tested in Node with stand-ins.

import { parseOrder, stepText, ownedElsewhere } from '../core/pilot.js';
import { worthAPlan } from '../core/quick-plan.js';
import { learnFrom, matchLearned, isNo } from '../core/learned-orders.js';
import { LiveOrder } from '../core/pilot-live.js';
import { checkRequest } from '../core/request-guard.js';
import { keysNeedConsent } from '../core/claude-persona.js';

/** For this long after a step, «انزل», «اضغط التالي»… are still about the screen he is working on. */
export const RECENT_MS = 25000;
/** 5.18: this long after something was written or drawn on the screen, «خلها حمرا» is about it. */
export const INK_MS = 90000;

/** Why a step was not done, in words (when there is no mind to take it from there). */
const WHY = {
  secure: 'هذي خانة كلمة سر، ما ألمسها أبداً. اكتبها بنفسك 🔒',
  level_too_low: 'أحتاج صلاحية أعلى عشان أسويها (من الإعدادات).',
  blocked_window: 'ما أكتب في موجه الأوامر أو نافذة «تشغيل» (للأمان).',
  blocked_program: 'هالبرنامج ما أفتحه (للأمان).', blocked_keys: 'هالاختصار ممنوع للأمان.',
  halted: 'أنا موقوف الحين.', not_running: 'هالبرنامج مو مفتوح أصلاً 🙂',
  risky: 'هالزر يرسل أو يحذف شي وما ينرد، فما أضغطه بالأمر السريع. اضغطه بنفسك لو متأكد.',
  needs_yes: 'هالزر يرسل أو يحذف شي وما ينرد، فما أضغطه بالأمر السريع. اضغطه بنفسك لو متأكد.',
  not_found: 'ما لقيته في النافذة اللي قدام 🤔', no_file: 'ما لقيت هالملف.', not_opened: 'البرنامج ما انفتح للحين، فما كملت.',
  not_sure: 'طلعت نافذة، بس مو متأكد إنها اللي تبيها، فما كتبت فيها.', lost_window: 'نافذة ثانية طلعت قدام، فما كتبت.',
  no_language: 'ما قدرت أغير لغة الكيبورد في هالبرنامج.',
  no_brightness: 'سطوع هالشاشة من أزرارها هي، ما أقدر أغيره من هني.', already_there: 'فيه مجلد بهالاسم من قبل، فما سويت ثاني.',
  not_installed: 'هالبرنامج مو مثبت.', app_not_found: 'ما لقيت هالبرنامج.', no_window: 'ما فيه نافذة أشتغل عليها.',
  nothing_there: 'ما فيه شي كتبته على الشاشة أغيّره.',
};
/** Steps that close something: in «اسأل قبل» mode he is asked first (by the mind, as before). */
const asks = (s) => s.op === 'close' || (s.op === 'window' && s.do === 'close') || (s.op === 'key' && s.key === 'close_tab') || (s.op === 'combo' && keysNeedConsent(s.keys));
const OPENS = new Set(['open', 'program', 'url', 'folder', 'settings', 'search', 'file', 'newest', 'focus']);
/** Said by someone else already (main tells the page itself), or nothing to say. */
const QUIET = new Set(['teacher_mouse', 'loop', 'cancelled']);

/**
 * @param {{pilot: {step: Function, begin: Function, stop: Function, done: Function}, gate: object,
 *   steps: (p: object|null) => void, show: (text: string, mood: string, long?: boolean) => void,
 *   local: (text: string) => void, toMind: (text: string, opts: object) => void, mindOn: () => boolean,
 *   plan?: (o: {text: string, pen: string, done: string[], note?: string}, onStep: (s: object) => void) => Promise<{ok: boolean, end: string, steps: number}>,
 *   learned?: {all: () => object[], keep: (list: object[]) => void}, penNow?: () => string,
 *   think?: (on: boolean) => void, ink?: (step: object) => Promise<object>, inkState?: () => {there: boolean, at: number},
 *   ready?: () => void, away?: () => void, perched?: () => boolean, early?: () => boolean, note?: (line: string) => void,
 *   onDone?: (kind: 'first'|'all', opts: object) => void, now?: () => number, setTimer?: Function, clearTimer?: Function}} d
 *   ready: the page lets the mouse and the keyboard go to his program; away: the order takes him to another
 *   program, or writes in one; early: live words may start steps; plan: 5.18 the quick plan, for an order not
 *   understood here; learned: the orders it understood before, done here the next time
 */
export function createPilotUi(d) {
  const now = d.now || (() => Date.now());
  const note = d.note || (() => {});
  const setTimer = d.setTimer || setTimeout; const clearTimer = d.clearTimer || clearTimeout;
  let last = { at: -1e9, op: null };
  let cameUp = -1e9; // when a program was last brought up here, and not closed since
  let run = 0; // the order being done: a stop or a newer order moves it on
  const ctx = (named) => {
    const recent = now() - last.at < RECENT_MS; const pen = d.inkState?.() || { there: false, at: -1e9 };
    const wasPen = pen.there && now() - pen.at < INK_MS && pen.at >= last.at - 1500; // (the mind's writing counts too)
    return { named, recent: recent || wasPen, perched: Boolean(d.perched?.()), lastOp: wasPen ? 'ink' : recent ? last.op : null, ink: pen.there };
  };
  const live = new LiveOrder({ read: (t, named) => parseOrder(t, ctx(named)) });
  /** Steps started from live words, still being done: each waits for the one before it. */
  let ahead = []; let timer = null; let chain = Promise.resolve();

  function send(step) {
    const mine = run;
    const p = chain.then(() => (mine === run ? d.pilot.step(step) : { ok: false, why: 'stopped' })).catch(() => ({ ok: false, handOff: true, why: 'failed' }));
    chain = p.then(() => {}, () => {});
    return p;
  }

  function forget() { clearTimer(timer); timer = null; live.reset(); ahead = []; }

  function startEarly(steps) {
    if (steps.length) d.away?.();
    for (const s of steps) {
      if (!ahead.length) { d.ready?.(); d.pilot.begin(); }
      note(`pilot: «${stepText(s)}» started while he is still talking`);
      ahead.push(send(s));
      d.show(`${stepText(s)}…`, 'happy');
    }
  }

  /** Live words of the sentence being said. @param {boolean} named his name was in it (or before it) */
  function words(text, named) {
    if (d.early && !d.early()) return;
    startEarly(live.words(text, now(), named));
    clearTimer(timer);
    const ms = live.waitMs(now());
    timer = ms === null ? null : setTimer(() => { if (!d.early || d.early()) startEarly(live.due(now())); }, ms + 5);
  }

  /** «وقف», a correction, the stop button, the emergency stop: nothing of the order goes on. */
  function stop() {
    if (ahead.length || live.text) forget();
    run += 1;
    d.pilot?.stop();
  }

  /** The sentence turned out not to be for Khalfoun, or not an order: what had started stays, and is known. */
  function letGo() {
    const did = live.started.map(stepText);
    forget();
    if (did.length) d.pilot.done(did);
  }

  /**
   * A whole sentence.
   * @param {string} t
   * @param {{typed?: boolean, session?: boolean, t0?: number}} opts
   * @param {{many?: boolean, key?: string|null, supersede?: boolean}} [o] many: only an order of two parts or more
   * @returns {boolean} true: it is being done here
   */
  function take(t, opts = {}, o = {}) {
    if (!d.pilot) return false;
    // what is refused before the mind is refused here too, and «اسأل قبل» keeps asking: both go the usual way
    let order = checkRequest(t).verdict === 'ok' ? parseOrder(t, ctx(Boolean(opts.typed || !opts.session))) : null;
    if (order && order.steps.length === 1 && !order.rest && order.steps[0].op !== 'ink' && ownedElsewhere(t)) order = null;
    if (order && d.askFirst?.() && order.steps.some(asks)) order = null;
    // «لا، مو كذا» right after an order done the way he taught it: that way is forgotten
    if (!o.many && taught?.key && now() - taught.at < 30000 && isNo(t)) { d.learned?.keep(d.learned.all().filter((x) => x.key !== taught.key)); note(`forgotten: «${taught.key}»`); taught = null; }
    // 5.18: said before in these words (or with another program, colour or text in the same place)
    const knew = (!order || order.rest) && d.learned && !o.many ? matchLearned(t, d.learned.all(), !toHim(opts)) : null;
    if (knew && !(d.askFirst?.() && knew.steps.some(asks))) { order = { steps: knew.steps, rest: '' }; taught = { at: now(), key: knew.key }; note(`learned before: «${knew.key}»`); }
    if (!order) { if (!o.many) letGo(); return false; }
    if (o.many && order.steps.length < 2 && !order.rest) return false;
    if (order.rest && !d.mindOn()) { letGo(); return false; }
    const { skip, extra } = live.settle(order.steps);
    const waiting = ahead.slice(0, skip);
    const already = extra.map(stepText);
    forget();
    note(`heard «${t}» → pilot: ${order.steps.map((s) => s.op).join(', ')}${order.rest ? ` + the mind: «${order.rest}»` : ''}${skip ? ` (${skip} already started)` : ''}`);
    const r = d.gate.begin(`pilot «${t.slice(0, 40)}»`, (id) => fly(id, t, order, opts, waiting, already), { key: o.key ?? null, supersede: Boolean(o.supersede) });
    if (r.act !== 'run') note(`pilot: job ${r.id} ${r.act === 'queue' ? 'waits its turn' : 'replaces the one being done'}`);
    return true;
  }

  /** One step, by whoever does it: the class's quick commands, the pen, or his computer. @returns {Promise<object|null>} null: stopped */
  async function one(s, on, begun = null) {
    let r;
    if (begun) r = await begun;
    else if (s.op === 'local') { await chain; if (on()) d.local(s.text); r = { ok: true }; } else if (s.op === 'ink') { await chain; if (!on()) return null; r = d.ink ? await d.ink(s).catch(() => null) : null; r ||= { ok: false, handOff: true, why: 'failed' }; } else r = await send(s);
    if (r?.ok && r.ink && on()) r = d.ink ? await d.ink(r.ink).catch(() => ({ ok: false, handOff: true, why: 'failed' })) : r; // «اكتب مرحبا بالأحمر» with no Office in front
    return on() ? r : null;
  }
  /** After a step that worked. */
  function noteStep(s) {
    last = { at: now(), op: s.op };
    if (OPENS.has(s.op)) cameUp = now(); else if (asks(s)) cameUp = -1e9;
  }
  /** A step that did not work, and nobody else takes it: why, in words. */
  function tell(r) {
    const names = (r?.choices || []).map((c) => `«${c}»`).join(' و');
    d.show(r?.why === 'ambiguous' ? `فيه أكثر من واحد${names ? `: ${names}` : ''}. قول اسمه كامل.` : WHY[r?.why] || 'ما قدرت أسويها الحين.', r?.why === 'ambiguous' ? 'thinking' : 'sorry', true);
  }
  /** «تم», once what he opened is really there; the job is over meanwhile, a new order does not wait. */
  function finished(steps, mine) {
    if (!OPENS.has(steps[steps.length - 1]?.op)) { d.show('تم 👍', 'happy'); return; }
    chain.then(() => d.pilot.step({ op: 'land' })).catch(() => null).then((r) => { if (r?.ok && mine === run) d.show('تم 👍', 'happy'); });
  }

  // ---------------------------------------------------------------- 5.18: an order not understood here

  /** In class his sentences are heard without the name too, and may be for the pupils: then the full mind judges, unless he was just working. */
  const toHim = (opts) => Boolean(opts.typed || !opts.session || ctx(false).recent);

  let taught = null; // the last order learned: «لا، مو كذا» right after it, and it is forgotten
  /** @returns {boolean} true: the quick plan has it */
  function quick(t, opts = {}, o = {}) {
    if (!d.plan || !d.mindOn() || !toHim(opts) || !worthAPlan(t) || checkRequest(t).verdict !== 'ok') return false;
    d.think?.(true);
    note(`heard «${t}» → quick plan`);
    d.gate.begin(`plan «${t.slice(0, 40)}»`, (id) => flyPlan(id, t, opts, { said: t }), { key: o.key ?? null, supersede: Boolean(o.supersede) });
    return true;
  }

  /**
   * Steps that come one by one from the quick plan, each done as it comes.
   * @param {{said: string, did?: string[], mark?: string}} p said: his whole sentence, for the mind if it comes to that;
   *   did: what was done before; mark: why it is asked (a button that was not found)
   */
  async function flyPlan(id, t, opts, p) {
    const mine = ++run; const on = () => d.gate.live(id) && mine === run;
    const queue = []; let ended = null; let wake = () => {};
    const did = [...(p.did || [])]; const done = [];
    const toMind = () => { d.think?.(false); d.steps(null); d.pilot.done(did); later(() => d.toMind(p.said, opts)); };
    if (!did.length) { d.ready?.(); d.pilot.begin(); }
    Promise.resolve(d.plan({ text: t, pen: d.penNow?.() || '', done: did, note: p.mark || '' }, (s) => { queue.push(s); wake(); })).catch(() => null).then((r) => { ended = r || { ok: false, end: 'slow' }; wake(); });
    for (let i = 0; ; i += 1) {
      while (i >= queue.length && !ended) await new Promise((r) => { wake = r; });
      if (!on()) return;
      if (i >= queue.length) break;
      if (!i) d.think?.(false);
      const s = queue[i]; const items = queue.map(stepText);
      if (d.askFirst?.() && asks(s)) { toMind(); return; } // «اسأل قبل»: the mind asks him, as before
      if (s.op === 'type' || OPENS.has(s.op)) d.away?.();
      if (queue.length > 1) d.steps({ items, at: i, state: 'doing' }); else d.show(`${items[i]}…`, 'happy');
      const r = await one(s, on);
      if (!on() || !r) return;
      if (r.ok) { did.push(items[i]); done.push(s); noteStep(s); if (i === 0) d.onDone?.('first', opts); if (queue.length > 1) d.steps({ items: queue.map(stepText), at: i, state: 'done' }); continue; }
      if (queue.length > 1) d.steps({ items, at: i, state: 'failed' });
      if (r.why === 'stopped') { d.pilot.done(did); d.steps(null); d.show('وقفت 👍', 'calm'); return; }
      if (QUIET.has(r.why)) { d.pilot.done(did); return; }
      note(`quick plan: «${items[i]}» not done (${r.why})${r.handOff ? ', the mind takes it' : ''}`);
      if (r.handOff) { toMind(); return; }
      d.pilot.done(did); tell(r); return;
    }
    if (!done.length || ended.end !== 'done') {
      if (ended.end === 'stopped') { d.think?.(false); return; }
      note(`quick plan: ${ended.end}${done.length ? ` after ${done.length} steps` : ''}, the mind takes it`);
      toMind(); return;
    }
    d.onDone?.('all', opts); d.pilot.done(did);
    if (!p.did?.length && d.learned) { taught = { at: now(), key: learnFrom(t, done, d.learned) }; if (taught.key) note(`learned: «${taught.key}»`); }
    finished(done, mine);
  }

  async function fly(id, t, { steps, rest }, opts, waiting, already) {
    const mine = waiting.length ? run : ++run;
    const on = () => d.gate.live(id) && mine === run;
    const items = steps.map(stepText);
    const many = steps.length > 1;
    const did = [...already];
    if (steps.some((s) => OPENS.has(s.op) || s.op === 'type')) d.away?.();
    if (!waiting.length) { d.ready?.(); d.pilot.begin(); }
    if (!many) d.show(`${items[0]}…`, 'happy');
    for (let i = 0; i < steps.length; i += 1) {
      if (!on()) return;
      const s = steps[i];
      if (many) d.steps({ items, at: i, state: 'doing' });
      const r = await one(s, on, waiting[i] || null);
      if (!on() || !r) return;
      if (r?.ok) {
        did.push(items[i]); noteStep(s);
        if (i === 0) d.onDone?.('first', opts);
        if (many) d.steps({ items, at: i, state: 'done' });
        continue;
      }
      if (many) d.steps({ items, at: i, state: 'failed' });
      d.pilot.done(did);
      if (r?.why === 'stopped') { d.steps(null); d.show('وقفت 👍', 'calm'); return; }
      if (QUIET.has(r?.why)) return;
      note(`pilot: «${items[i]}» not done (${r?.why})${r?.handOff && d.mindOn() ? ', the mind takes it' : ''}`);
      if (r?.handOff && d.mindOn()) {
        d.steps(null);
        // «اضغط على حفظ باسم» where the button says «Save As»: the quick plan sees the names of the window
        const names = ['not_found', 'ambiguous'].includes(r.why) && s.op === 'press' && d.plan;
        if (names) later(() => { d.gate.begin(`plan «${t.slice(0, 40)}»`, (n) => flyPlan(n, t, opts, { said: t, did, mark: `No button is named «${items[i].replace(/[«»]/g, '').replace(/^\S+ /, '')}» in the window: use the right name from the list, or answer mind` })); });
        else later(() => d.toMind(t, opts));
        return;
      }
      tell(r);
      return;
    }
    d.onDone?.('all', opts);
    d.pilot.done(did);
    if (rest) {
      d.steps(null);
      if (d.plan && worthAPlan(rest)) later(() => { d.gate.begin(`plan «${rest.slice(0, 40)}»`, (n) => flyPlan(n, rest, opts, { said: t, did })); });
      else later(() => d.toMind(t, opts));
      return;
    }
    finished(steps, mine);
  }

  /** After this job has ended, so the mind's job does not wait behind it; dropped by a «وقف» in between. */
  const later = (fn) => { const mine = run; const go = d.gate.guard ? d.gate.guard(fn) : fn; setTimer(() => { if (mine === run) go(); }, 0); };

  /** «انزل»، «سوي زووم»: said twice, meant twice (the gate drops other sentences heard twice). */
  function again(t) {
    const o = parseOrder(t, ctx(true));
    return Boolean(o && !o.rest && o.steps.length === 1 && ['scroll', 'combo'].includes(o.steps[0].op));
  }

  return { words, take, quick, stop, letGo, again, /** For «سكرها»: the program is what came up last, or one of his cards. */ get cameUp() { return cameUp; }, /** For the checks: what has started from live words. */ get ahead() { return live.started; } };
}

/**
 * The page's side of «pilot:plan»: steps come as events, the end as the answer; the end waits for its last step.
 * @param {{plan?: (o: object) => Promise<{ok: boolean, end: string, steps: number}>}} pilot
 * @returns {{plan: Function|null, step: (ev: {id: number, step: object}) => void}}
 */
export function planDoor(pilot, wait = (ms) => new Promise((r) => { setTimeout(r, ms); })) {
  let id = 0; const open = new Map();
  return {
    plan: pilot?.plan ? async (o, onStep) => {
      const mine = ++id; let got = 0;
      open.set(mine, (s) => { got += 1; onStep(s); });
      try {
        const r = await pilot.plan({ ...o, id: mine });
        for (let i = 0; i < 50 && got < (r?.steps || 0); i += 1) await wait(10);
        return r;
      } finally { open.delete(mine); }
    } : null,
    step(ev) { if (ev?.step) open.get(ev.id)?.(ev.step); },
  };
}
