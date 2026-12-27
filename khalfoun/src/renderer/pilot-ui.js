// 5.13 «الطيّار» in the page: takes a spoken order that is understood here for sure (core/pilot.js), has
// its steps done one after the other (main/actions/pilot.js), shows them as a list with a stop button,
// and gives the mind only what is left. The first steps may have started from the live words
// (core/pilot-live.js). Kept out of overlay.js so it can be tested in Node with stand-ins.

import { parseOrder, pressByName, stepText, ownedElsewhere, saidToPupils } from '../core/pilot.js';
import { worthAPlan } from '../core/quick-plan.js';
import { learnFrom, matchLearned, learnMeant, meantBefore, whatHeMeant, isNo } from '../core/learned-orders.js';
import { LiveOrder, isEasy } from '../core/pilot-live.js';
import { normalize } from '../core/arabic.js';
import { checkRequest } from '../core/request-guard.js';
import { keysNeedConsent } from '../core/claude-persona.js';

/** For this long after a step, «انزل», «اضغط التالي»… are still about the screen he is working on. */
export const RECENT_MS = 25000;
/** 5.18: this long after something was written or drawn on the screen, «خلها حمرا» is about it. */
export const INK_MS = 90000;

/** 5.18: his words the same this long: the quick plan is asked already, before the sentence is closed. */
export const GUESS_MS = 420;
/** A sentence that ends like this is not over: «افتح الملف اللي في…». */
const HANGING = /(?:^| )(?:و|في|على|من|الى|عن|مع|اللي|بعدين|ثم|و?بعد|لين|عشان|يعني|ال|هذا|هذي|حق)$/;
/** 5.18: his answer to a short question is waited for this long. */
export const ANSWER_MS = 25000;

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
  nothing_found: 'ما لقيت هالكلمة في الملف.', no_table: 'حط المؤشر داخل الجدول وقولها لي مرة ثانية.', no_selection: 'حدد الشي أول وقولها لي مرة ثانية.',
  no_numbers: 'ما لقيت أرقام في هالعمود.', only_slide: 'هذي الشريحة الوحيدة، فما حذفتها.', merge_loses: 'أكثر من خلية فيها كلام، والدمج يمسح الباقي، فما دمجتها.',
  no_explorer: 'افتح المجلد وحدد الملف أول، وقولها لي مرة ثانية.', nothing_picked: 'حدد الملف أول وقولها لي مرة ثانية.', many_picked: 'محدد أكثر من ملف. حدد واحد بس.',
  kids_mode: '«وضع الأطفال» شغال، وهذا مو من المواقع الآمنة.',
  many_tabs: 'محدد ملف في أكثر من تبويب. خل التحديد في واحد بس.',
  many_files: 'فيه أكثر من ملف قريب من هالاسم', no_folder: 'ما لقيت هالمجلد.', no_stick: 'ما أشوف فلاش موصول.', not_his: 'هالملف برا مجلداتك، فما ألمسه.', bad_folder: 'ما ينفع أحط المجلد داخل نفسه.',
  timeout: 'تأخر البرنامج وما رد. شوفه قبل لا تعيدها، ممكن يسويها بعد شوي.', half_done: 'كتبت جزء منها وبعدين توقف البرنامج. شوف الملف.',
  file_busy: 'الملف مفتوح في برنامج. سكره وقولها لي مرة ثانية.', no_space: 'ما فيه مساحة تكفي.',
  other_drive: 'هالمجلد في قرص ثاني، فما أنقل له. قول «انسخ» بدل «انقل»، والأصلي يبقى مكانه.',
};
/** Steps that close something: in «اسأل قبل» mode he is asked first (by the mind, as before). */
const asks = (s) => s.op === 'close' || (s.op === 'window' && s.do === 'close') || (s.op === 'key' && s.key === 'close_tab') || (s.op === 'combo' && keysNeedConsent(s.keys));
const OPENS = new Set(['open', 'program', 'url', 'folder', 'settings', 'search', 'file', 'newest', 'focus']);
/** Said by someone else already (main tells the page itself), or nothing to say. */
const QUIET = new Set(['teacher_mouse', 'loop', 'cancelled']);
/** 5.18: how often one order may stop to see the window before it goes on, and the steps that can bring up a dialog. */
const ANOTHER_WAY = new Set(['not_found', 'ambiguous', 'no_window', 'no_file', 'not_opened', 'no_office', 'bad_step', 'nothing_found', 'bad_slide']);
const MAX_LOOKS = 4; const LEAVES_OPEN = (s) => ['press', 'pick'].includes(s?.op) || (s?.op === 'key' && ['enter', 'save', 'print', 'delete_word', 'backspace', 'new_file', 'close_tab'].includes(s.key)) || (s?.op === 'combo' && /delete$|^alt\+|^ctrl\+(?:shift\+)?[swopnh]$|^f\d/.test(s.keys));

/**
 * @param {{pilot: {step: Function, begin: Function, stop: Function, done: Function}, gate: object,
 *   steps: (p: object|null) => void, show: (text: string, mood: string, long?: boolean) => void,
 *   local: (text: string) => void, toMind: (text: string, opts: object) => void, mindOn: () => boolean,
 *   plan?: (o: {text: string, pen: string, done: string[], note?: string}, onStep: (s: object) => void) => Promise<{ok: boolean, end: string, steps: number}>,
 *   learned?: {all: () => object[], keep: (list: object[]) => void}, penNow?: () => string,
 *   think?: (on: boolean) => void, ink?: (step: object) => Promise<object>, inkState?: () => {there: boolean, at: number},
 *   ready?: () => void, asking?: () => boolean, value?: (text: string) => string|null, away?: () => void, perched?: () => boolean, early?: () => boolean, note?: (line: string) => void,
 *   onDone?: (kind: 'first'|'all', opts: object) => void, now?: () => number, setTimer?: Function, clearTimer?: Function}} d
 *   value: today's date, the time, his name for «اكتب التاريخ»; ready: the page lets the mouse and the keyboard go to his program; away: the order takes him to another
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
    return { named, recent: recent || wasPen, perched: Boolean(d.perched?.()), lastOp: wasPen ? 'ink' : recent ? last.op : null, ink: pen.there, value: d.value };
  };
  // half a sentence is read by its meaning only for things that hurt nothing («كبر الصفحة»)
  const live = new LiveOrder({ read: (t, named) => {
    const a = parseOrder(t, { ...ctx(named), meaning: false }); if (a || !named) return a;
    const b = parseOrder(t, ctx(true)); return b && !b.rest && b.steps.length === 1 && isEasy(b.steps[0]) ? b : null;
  } });
  /** A plan asked for while he was finishing his sentence: {text, buf, on, end}. One for each sentence at most. */
  let guess = null; let guessTimer = null; let guessed = false;
  function dropGuess() { clearTimer(guessTimer); guessTimer = null; guess = null; guessed = false; }
  function guessPlan(text, named) {
    clearTimer(guessTimer); guessTimer = null;
    if (guessed || !named || !d.plan || !d.mindOn() || live.order || text.trim().split(/\s+/).length < 3 || HANGING.test(normalize(text))) return;
    guessTimer = setTimer(() => {
      if (guessed || live.order || (d.early && !d.early()) || !worthAPlan(text) || checkRequest(text).verdict !== 'ok' || matchLearned(text, d.learned?.all() || [])) return;
      const here = parseOrder(text, ctx(true)); if (here && !here.rest) return; // done here alone: nothing to ask
      guessed = true; const g = { at: now(), text: normalize(text), buf: [], on: null, end: null };
      g.end = d.plan({ text, pen: d.penNow?.() || '', done: [], note: '' }, (s) => { if (g.on) g.on(s); else g.buf.push(s); }).catch(() => null);
      guess = g; note(`quick plan asked while he finishes: «${text}»`);
    }, GUESS_MS);
  }
  /** Steps started from live words, still being done: each waits for the one before it. */
  let ahead = []; let timer = null; let chain = Promise.resolve();

  function send(step) {
    const mine = run;
    const p = chain.then(() => (mine === run ? d.pilot.step(step) : { ok: false, why: 'stopped' })).catch(() => ({ ok: false, handOff: true, why: 'failed' }));
    chain = p.then(() => {}, () => {});
    return p;
  }

  function forget() { clearTimer(guessTimer); guessTimer = null; guessed = false; clearTimer(timer); timer = null; live.reset(); ahead = []; }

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
    guessPlan(text, named);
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
    const ok = checkRequest(t).verdict === 'ok';
    // his answer to a short question of the quick plan
    if (asked && !o.many) {
      const q = asked; asked = null;
      if (ok && now() - q.at < ANSWER_MS && toHim({ ...opts, session: false }) && t.trim().split(/\s+/).length <= 8 && !whole(parseOrder(t, ctx(true)))) {
        if (/^(?:لا|خلاص|ولا شي|كنسل|الغ|الغيها|لا خلاص|مو لازم|اتركها|خلها)$/.test(t.trim())) { d.show('تمام 👍', 'calm'); return true; }
        note(`heard «${t}» → the answer to «${q.ask}»`);
        d.gate.begin(`plan «${q.said.slice(0, 40)}»`, (id) => flyPlan(id, q.said, opts, { said: `${q.said} (${t})`, did: q.did, mark: `You asked him: «${q.ask}». He answers: «${t}». Now the steps.` }), { key: o.key ?? null, supersede: true });
        return true;
      }
    }
    // «لا، قصدي صغّرها»: done that way now, and his first words mean it from now on
    // (a question of Claude's is waiting: «لا» answers it. And in class «لا», «غلط», «مو كذا» are said to every wrong answer: only
    //  with what he meant is it a correction there, else Claude hears it whole)
    let meant = !o.many && before && now() - before.at < 30000 && !d.asking?.() ? whatHeMeant(t) : null;
    if (meant === '' && opts.session && !opts.typed) meant = null;
    if (meant !== null && ok) { const first = before; const did = mend(t, meant, first, opts, o); if (did) return true; }
    const was = ok && !o.many && d.learned ? meantBefore(t, d.learned.all()) : null;
    let order = was && toHim(opts) ? { steps: was.steps, rest: '' } : ok ? parseOrder(t, ctx(Boolean(opts.typed || !opts.session))) : null;
    if (was && order) { taught = { at: now(), key: was.key }; note(`he taught it: «${was.key}»`); }
    if (order && order.steps.length === 1 && !order.rest && order.steps[0].op !== 'ink' && ownedElsewhere(t)) order = null;
    // «سكر النافذة» to the class is the window of the room: with no name and nothing just done here, Claude judges
    if (order && !toHim(opts) && order.steps.every((s) => s.op === 'window' && s.do === 'close' && !s.app && !s.name) && !/هالنافذ|النافذ[ةه] هذ/.test(t)) order = null;
    if (order && d.askFirst?.() && order.steps.some(asks)) order = null;
    // «لا، مو كذا» right after an order done the way he taught it: that way is forgotten
    if (!o.many && taught?.key && now() - taught.at < 30000 && isNo(t) && (opts.typed || !opts.session || /(?:^|\s)(?:مو|مب)\s/.test(t))) { d.learned?.keep(d.learned.all().filter((x) => x.key !== taught.key)); note(`forgotten: «${taught.key}»`); taught = null; }
    // 5.18: said before in these words (or with another program, colour or text in the same place)
    const knew = (!order || order.rest) && d.learned && !o.many ? matchLearned(t, d.learned.all(), !toHim(opts)) : null;
    if (knew && !(d.askFirst?.() && knew.steps.some(asks))) { order = { steps: knew.steps, rest: '' }; taught = { at: now(), key: knew.key }; note(`learned before: «${knew.key}»`); }
    // a button, a tab or a menu of whatever program is in front, by its own name
    if (!order && ok && !o.many && toHim(opts) && d.plan && d.mindOn() && !(d.askFirst?.()) && !(opts.session && !opts.typed && saidToPupils(t))) { order = pressByName(t); if (order && ownedElsewhere(t)) order = null; }
    if (!order) { if (!o.many) letGo(); return false; }
    if (o.many && order.steps.length < 2 && !order.rest) return false;
    if (order.rest && !d.mindOn()) { letGo(); return false; }
    if (!o.many || order.steps.length) before = { at: now(), said: t, steps: order.steps, guessed: Boolean(order.meant || order.steps.some((s) => s.soft)) };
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
    if (r?.why === 'many_files' && r.choices?.length === 1) { d.show(`ما لقيت هالاسم بالضبط. أقرب شي ${names}، فما حركت شي. قول اسمه كامل.`, 'thinking', true); return; }
    if (r?.why === 'many_files') { d.show(`${WHY.many_files}${names ? `: ${names}` : ''}. قول اسمه كامل.`, 'thinking', true); return; }
    d.show(r?.why === 'ambiguous' ? `فيه أكثر من واحد${names ? `: ${names}` : ''}. قول اسمه كامل.` : WHY[r?.why] || 'ما قدرت أسويها الحين.', r?.why === 'ambiguous' ? 'thinking' : 'sorry', true);
  }
  /** «تم», once what he opened is really there; the job is over meanwhile, a new order does not wait. */
  function finished(steps, mine, file = '') {
    if (!OPENS.has(steps[steps.length - 1]?.op)) { d.show(file ? `تم 👍 «${file}»` : 'تم 👍', 'happy'); return; }
    chain.then(() => d.pilot.step({ op: 'land' })).catch(() => null).then((r) => { if (r?.ok && mine === run) d.show('تم 👍', 'happy'); });
  }

  // ---------------------------------------------------------------- 5.18: an order not understood here

  /** In class his sentences are heard without the name too, and may be for the pupils: then the full mind judges, unless he was just working. */
  const toHim = (opts) => Boolean(opts.typed || !opts.session || ctx(false).recent);

  let before = null; // the last order done here or by the quick plan: {at, said, steps, guessed}
  let asked = null; // a short question the quick plan put to him: {at, ask, said, did}
  /** @returns {boolean} true: what he meant is being done */
  function mend(t, meant, first, opts, o) {
    // nothing said but «لا، مو كذا»: the quick plan puts it right, or asks him
    if (!meant) {
      if (!d.plan || !d.mindOn() || !toHim(opts)) return false;
      if (taught?.key) { d.learned?.keep(d.learned.all().filter((x) => x.key !== taught.key)); note(`forgotten: «${taught.key}»`); taught = null; }
      note(`heard «${t}» → «${first.said}» was not that`);
      d.gate.begin(`plan «${first.said.slice(0, 40)}»`, (id) => flyPlan(id, first.said, opts, { said: first.said, hint: 'قال هالكلام قبل شوي وسويته، وبعدها قال إنه مو هذا اللي يبيه. لا تعيد نفس الشي، رجّعه إذا ينرجع، وإذا ما عرفت وش يقصد اسأله.', mark: `Just done for these words: ${first.steps.map(stepText).join('، ').slice(0, 200)}. He says that is NOT what he meant. If one step takes it back (its opposite, or ctrl+z for words and looks), begin with it; then do the other thing he may mean. If you are not sure, only ask.` }), { key: o.key ?? null, supersede: true });
      return true;
    }
    const order = parseOrder(meant, ctx(true));
    if (whole(order)) {
      if (d.learned && first.guessed) { const key = learnMeant(first.said, order.steps, d.learned); if (key) { taught = { at: now(), key }; note(`learned what he means by «${key}»`); } }
      before = { at: now(), said: meant, steps: order.steps, guessed: false };
      d.gate.begin(`pilot «${meant.slice(0, 40)}»`, (id) => fly(id, meant, order, opts, [], []), { key: o.key ?? null, supersede: true });
      return true;
    }
    if (!d.plan || !d.mindOn()) return false;
    d.gate.begin(`plan «${meant.slice(0, 40)}»`, (id) => flyPlan(id, meant, opts, { said: meant, mark: `Before this he said «${first.said}» and ${first.steps.map(stepText).join('، ').slice(0, 160)} was done; that was not what he meant.`, means: first.guessed ? first.said : null }), { key: o.key ?? null, supersede: true });
    return true;
  }
  const whole = (x) => Boolean(x && !x.rest && x.steps.length);

  let taught = null; // the last order learned: «لا، مو كذا» right after it, and it is forgotten
  /** @returns {boolean} true: the quick plan has it */
  function quick(t, opts = {}, o = {}) {
    if (!d.plan || !d.mindOn() || !toHim(opts) || !worthAPlan(t) || checkRequest(t).verdict !== 'ok') return false;
    if (opts.session && !opts.typed && saidToPupils(t)) return false;
    d.think?.(true);
    note(`heard «${t}» → quick plan`);
    const g = guess && now() - guess.at < 9000 && guess.text === normalize(t) ? guess : null; dropGuess();
    d.gate.begin(`plan «${t.slice(0, 40)}»`, (id) => flyPlan(id, t, opts, { said: t, guess: g }), { key: o.key ?? null, supersede: Boolean(o.supersede) });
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
    const did = [...(p.did || [])]; const done = []; const before_ = p.done || []; // before_: his steps of this order from the looks before
    const looks = p.looks || 0;
    /** Goes on from here with what the window shows now. */
    const lookAgain = (o) => later(() => { d.gate.begin(`plan «${t.slice(0, 40)}»`, (n) => flyPlan(n, t, opts, { ...p, guess: null, did, done: [...before_, ...done], look: true, looks: looks + 1, ...o })); });
    const t0 = opts.t0 || now(); let firstAt = 0;
    const toMind = () => { d.think?.(false); d.steps(null); d.pilot.done(did); later(() => d.toMind(p.said, p.hint ? { ...opts, hint: p.hint } : opts)); };
    if (!did.length) { d.ready?.(); d.pilot.begin(); }
    const asks_ = p.guess ? (o, on) => { for (const s of p.guess.buf) on(s); p.guess.on = on; return p.guess.end; } : d.plan;
    Promise.resolve(asks_({ text: t, pen: d.penNow?.() || '', done: [...did], note: p.mark || '', ...(p.look ? { look: true } : {}) }, (s) => { queue.push(s); wake(); })).catch(() => null).then((r) => { ended = r || { ok: false, end: 'slow' }; wake(); });
    const was = before_.map(stepText);
    for (let i = 0; ; i += 1) {
      while (i >= queue.length && !ended) await new Promise((r) => { wake = r; });
      if (!on()) return;
      if (i >= queue.length) break;
      if (!i) d.think?.(false);
      const s = queue[i]; const items = [...was, ...queue.map(stepText)]; const at = was.length + i; const many = items.length > 1;
      if (d.askFirst?.() && asks(s)) { toMind(); return; } // «اسأل قبل»: the mind asks him, as before
      if (s.op === 'type' || OPENS.has(s.op)) d.away?.();
      if (many) d.steps({ items, at, state: 'doing' }); else d.show(`${items[at]}…`, 'happy');
      const r = await one(s, on);
      if (!on() || !r) return;
      if (r.ok) { did.push(items[at]); done.push(s); noteStep(s); if (at === 0) { d.onDone?.('first', { ...opts, road: 'plan' }); firstAt = now(); } if (many || queue.length > 1) d.steps({ items: [...was, ...queue.map(stepText)], at, state: 'done' }); continue; }
      if (many) d.steps({ items, at, state: 'failed' });
      if (r.why === 'stopped') { d.pilot.done(did); d.steps(null); d.show('وقفت 👍', 'calm'); return; }
      if (QUIET.has(r.why)) { d.pilot.done(did); return; }
      note(`quick plan: «${items[at]}» not done (${r.why})${r.handOff ? ', the mind takes it' : ''}`);
      // another way, twice at most, each time with what the window shows now; then the full mind with its eyes
      const tries = p.tries || 0;
      if (r.handOff && tries < 2 && looks < MAX_LOOKS && ANOTHER_WAY.has(r.why)) {
        lookAgain({ tries: tries + 1, saw: '', mark: `«${items[at].replace(/[«»]/g, '')}» could not be done (${r.why})${r.choices?.length ? `; there is: ${r.choices.join('، ').slice(0, 160)}` : ''}. This is the window as it is now. Go another way: a name from the list, a menu, a shortcut. If nothing there fits, answer mind.` });
        return;
      }
      if (r.handOff) { toMind(); return; }
      d.pilot.done(did); tell(r); return;
    }
    const all = [...before_, ...done];
    // it asked to see what its steps brought up
    if (ended.end === 'look' && done.length && looks < MAX_LOOKS) {
      note(`quick plan: looks after ${all.length} steps`); d.think?.(true);
      lookAgain({ saw: 'look', mark: 'You asked to look: this is the window as it is now. Go on from here with only the steps that are left, or {"end":true} when his order is done.' });
      return;
    }
    // (nothing left to do, once it has seen the window: that is an end too)
    if (!all.length || (!done.length && !p.saw) || ended.end !== 'done') {
      if (ended.end === 'stopped') { d.think?.(false); return; }
      // two readings, and a wrong one would cost him: one short question
      if (ended.end === 'ask' && ended.ask) { d.think?.(false); d.steps(null); d.pilot.done(did); asked = { at: now(), ask: ended.ask, said: p.said, did }; last = { at: now(), op: 'ask' }; note(`quick plan asks: «${ended.ask}»`); d.show(ended.ask, 'thinking', true); return; }
      note(`quick plan: ${ended.end}${all.length ? ` after ${all.length} steps` : ''}, the mind takes it`);
      toMind(); return;
    }
    // a dialog left open by the last step is a question to him, or a step that was forgotten: seen once
    if (p.saw !== 'dialog' && looks < MAX_LOOKS && LEAVES_OPEN(done[done.length - 1])) {
      const r = await d.pilot.step({ op: 'dialog' }).catch(() => null);
      if (!on()) return;
      if (r?.ok && r.open) {
        note('quick plan: a dialog is open after the last step, looks');
        lookAgain({ saw: 'dialog', mark: 'All your steps are done, and this dialog is in front now. If his order was to open it, or it is where he wants to be: {"end":true}. If his words already answer it: that step. If it asks him something his words do not answer (delete, replace, save or not): {"ask":"…"}.' });
        return;
      }
    }
    d.think?.(false); d.onDone?.('all', { ...opts, road: 'plan' }); d.pilot.done(did);
    note(`speed: quick plan${p.guess ? ' (asked early)' : ''}, first step ${firstAt ? firstAt - t0 : '-'} ms, all ${now() - t0} ms, ${all.length} steps${looks ? `, ${looks} looks` : ''} «${t}»`);
    before = { at: now(), said: t, steps: all, guessed: true };
    if (looks) { finished(all, mine); return; } // (what it did after seeing the window fits that window only: nothing is learned)
    if (p.means && d.learned) { const key = learnMeant(p.means, done, d.learned); if (key) { taught = { at: now(), key }; note(`learned what he means by «${key}»`); } }
    if (!p.did?.length && !p.mark && d.learned) { taught = { at: now(), key: learnFrom(t, done, d.learned) }; if (taught.key) note(`learned: «${taught.key}»`); }
    finished(all, mine);
  }

  async function fly(id, t, { steps, rest }, opts, waiting, already) {
    const mine = waiting.length ? run : ++run;
    const on = () => d.gate.live(id) && mine === run;
    const items = steps.map(stepText);
    const many = steps.length > 1;
    const did = [...already]; const t0 = opts.t0 || now(); let firstAt = 0; let picked = ''; // the file he had picked, by its name
    if (steps.some((s) => OPENS.has(s.op) || s.op === 'type')) d.away?.();
    if (!waiting.length) { d.ready?.(); d.pilot.begin(); }
    if (!many) d.show(`${items[0]}…`, 'happy');
    for (let i = 0; i < steps.length; i += 1) {
      if (!on()) return;
      const s = steps[i];
      if (many) d.steps({ items, at: i, state: 'doing' });
      const r = await one(s, on, waiting[i] || null);
      if (!on() || !r) return;
      // «خل العنوان أكبر» with no Office in front: what he has picked is the title
      if (r?.why === 'no_office' && s.op === 'office' && s.do === 'select' && i < steps.length - 1) continue;
      if (r?.ok) {
        did.push(items[i]); noteStep(s);
        if (s.op === 'filedo' && s.this) picked = String(r.data?.file || '').split(/[\\/]/).pop();
        if (!firstAt) { d.onDone?.('first', opts); firstAt = now(); }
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
        // any other step: the quick plan sees the window as it is now and goes another way, before the full mind
        else if (d.plan && ANOTHER_WAY.has(r.why)) later(() => { d.gate.begin(`plan «${t.slice(0, 40)}»`, (n) => flyPlan(n, t, opts, { said: t, did, done: steps.slice(0, i), look: true, looks: 1, tries: 1, saw: '', mark: `«${items[i].replace(/[«»]/g, '')}» could not be done (${r.why}). This is the window as it is now. Go another way: a name from the list, a menu, a shortcut. If nothing there fits, answer mind.` })); });
        else later(() => d.toMind(t, opts));
        return;
      }
      tell(r);
      return;
    }
    d.onDone?.('all', opts);
    d.pilot.done(did);
    note(`speed: here${waiting.length ? ' (began while he talked)' : ''}, first step ${firstAt - t0} ms, all ${now() - t0} ms, ${steps.length} steps «${t}»`);
    if (rest) {
      d.steps(null);
      if (d.plan && worthAPlan(rest)) later(() => { d.gate.begin(`plan «${rest.slice(0, 40)}»`, (n) => flyPlan(n, rest, opts, { said: t, did })); });
      else later(() => d.toMind(t, opts));
      return;
    }
    finished(steps, mine, picked);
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
