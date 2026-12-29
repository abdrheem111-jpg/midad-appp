// The whole road of an order, for the tests: his sentence goes through the page's OWN hearNow, askMind, flyOrder,
// localPress and localHear (their text is read from src/renderer/overlay.js when the test runs, never copied
// by hand) with the real reader, pilot-ui, TurnGate and Brain. Only the page's views and the PC are stand-ins
// that write down what would be done. A test of the reader alone misses what the page does before it: that is
// how «لا تسكر الوورد» closed Word while its reader test was green.
import fs from 'node:fs';
import { createPilotUi } from '../src/renderer/pilot-ui.js';
import { stepWord } from '../src/renderer/steps.js';
import { wantsSpeedTest } from '../src/renderer/speed-test.js';
import { memoryVoice } from '../src/renderer/memory-voice.js';
import { yesNo } from '../src/renderer/mind-ui.js';
import { signFromWords, SIGNS } from '../src/renderer/signs.js';
import { defaultMemory } from '../src/core/memory.js';
import { BookTalk } from '../src/renderer/book-talk.js';
import { LessonLibrary } from '../src/renderer/lesson-library.js';

const page = fs.readFileSync(new URL('../src/renderer/overlay.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** The text of a function of the page, from `function name(` to its closing brace at the start of a line. */
export function cut(name) {
  const a = page.search(new RegExp(`^(?:async )?function ${name}\\(`, 'm'));
  if (a < 0) throw new Error(`overlay.js has no function ${name} any more: tell tests/orders-road.mjs`);
  const one = page.slice(a, page.indexOf('\n', a));
  return one.endsWith('}') ? one : page.slice(a, page.indexOf('\n}\n', a) + 2);
}
/** Everything the page takes from core/. */
const core = {};
for (const m of page.matchAll(/^import \{([^}]+)\} from '\.\.\/core\/([^']+)';/gm)) {
  const mod = await import(`../src/core/${m[2]}`);
  for (const p of m[1].split(',')) { const [n, as] = p.trim().split(/\s+as\s+/); if (n) core[as || n] = mod[n]; }
}
const PILOT_ON = /^const pilotOn = .*$/m.exec(page)[0];
const words = (s) => { const { op, ...r } = s; return `${op}(${Object.entries(r).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ')})`; };

/** With his name, the mic button, the remote or typed. */
export const NAMED = {};
/** An open session, without his name: it may be for the pupils. */
export const SESSION = { quietIfUnknown: true, session: true };

/**
 * @param {{plan?: Function|null, learned?: object[], step?: (s: object) => object, memory?: object, now?: number}} [o]
 *   plan: the quick plan's answer (else it is only written down); step: the PC's answer
 */
export function road(o = {}) {
  const did = []; const say = (x) => did.push(x);
  let clock = o.now || Date.UTC(2026, 11, 27, 5, 0, 0);
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return clock; } }
  const view = (name) => new Proxy({ open: false }, { get: (t, k) => (k in t ? t[k] : (...a) => { say(`VIEW ${name}.${String(k)}(${a.length})`); return { ok: true, shape: [], points: [] }; }), set: (t, k, v) => { t[k] = v; return true; } });
  const memoryData = { ...defaultMemory(clock), onboarded: true, level: 3, mind: 'claude', classroom: { students: ['سالم', 'محمد', 'أحمد', 'خالد', 'علي'], points: {}, picked: [] }, orders: o.learned || [], ...(o.memory || {}) };
  const brain = new core.Brain({ memoryData, onMemoryChange: () => {}, clock: () => clock, rng: () => 0.3 });
  const notes = []; const bubbles = []; const timers = []; const asked = []; // asked: what went to Claude with each sentence
  const bridge = {
    platform: 'win32', note: (t) => notes.push(t), math: true, memory: null, screen: { present: true }, focus() {}, giveBack() {},
    pilot: { step: async (s) => { if (s.op !== 'land') say(`PC ${words(s)}`); return o.step ? o.step(s) : { ok: true }; }, begin() {}, stop() {}, done() {} },
    hands: { pressNamed: async (t) => { say(`PRESS «${t}»`); return { ok: true, name: '?' }; } },
  };
  const mind = { on: true, busy: false, question: null, ask: async (t, opts) => { asked.push(opts || {}); say(`CLAUDE «${t}»${opts?.deixis ? ` [${opts.deixis}]` : ''}`); return true; }, cancel() {}, hush() {} };
  let pilotUi = null;
  const gate = new core.TurnGate({ now: () => clock, setTimer: () => 0, clearTimer: () => {}, onCancel: () => { pilotUi?.stop(); } });
  const W = {
    did, notes, bubbles, asked, brain, gate, mind, bridge,
    hear: (t, opts) => scope.OUT.hear(t, opts),
    wait: (ms) => { clock += ms; },
    /** What his sentence did: every line of `did` it added; three seconds pass. */
    async say(t, opts = NAMED) {
      const from = did.length; scope.OUT.hear(t, opts);
      for (let i = 0; i < 40; i += 1) { await new Promise((r) => { setImmediate(r); }); for (const f of timers.splice(0).filter(Boolean)) f(); }
      clock += 3000; return did.slice(from);
    },
    /** Live words, standing still for ms. */
    async live(t, named, ms = 0) { const from = did.length; pilotUi.words(t, named); clock += ms; pilotUi.words(t, named); for (let i = 0; i < 10; i += 1) await new Promise((r) => { setImmediate(r); }); timers.length = 0; return did.slice(from); },
  };
  pilotUi = createPilotUi({
    now: () => clock, setTimer: (fn) => { timers.push(fn); return timers.length; }, clearTimer: (i) => { if (i) timers[i - 1] = null; },
    plan: o.plan === undefined ? async (p) => { say(`PLAN «${p.text}»${p.note ? ` [${p.note}]` : ''}`); return { ok: false, end: 'stopped', steps: 0 }; } : o.plan,
    learned: { all: () => brain.memory.data.orders || [], keep: (orders) => brain.memory.set({ orders }) },
    ink: async (s) => { say(`PEN ${words(s)}`); return { ok: true }; }, inkState: () => ({ there: false, at: -1e9 }),
    pilot: bridge.pilot, gate, steps: () => {}, note: bridge.note, show: (t) => bubbles.push(t), away() {},
    local: (t) => { const r = brain.hear(t); say(`CLASS «${t}»${r?.action ? ` action ${r.action.type}` : ''}`); },
    toMind: (t, opts) => W.hear(t, { ...opts, noPress: true }), mindOn: () => Boolean(mind.on), asking: () => Boolean(mind.question), askFirst: () => brain.memory.data.askFirst === true,
    ready() {}, perched: () => false, early: () => !gate.busy, onDone() {}, value: (t) => brain.typedValue(t, clock),
  });
  W.pilotUi = pilotUi;
  // the grade 9 and 10 books for real (renderer/book-talk.js), on a card that only writes down what it was given
  const lessons = new LessonLibrary({ liveExplain: { open: false, scene: null, show(sc) { this.open = true; this.scene = sc; say(`BOOK ${sc.lessonId} by ${sc.way || '-'}`); return { ok: true }; }, close() { this.open = false; this.scene = null; } } });
  const bookTalk = new BookTalk({ lessons, bubble: (t) => bubbles.push(t), choices: (l) => say(`CHOICES ${l.length}`), note: (t) => notes.push(t), period: () => o.grade ?? null, stops: () => gate.stops }); W.bookTalk = bookTalk;
  const scope = {
    ...core, console, String, Number, Date: Clock, Math, Object, Array, Set, Map, Boolean, Promise, RegExp, JSON,
    setTimeout: (fn) => { fn(); return 0; }, clearTimeout: () => {},
    ...Object.fromEntries(['showcase', 'gameShow', 'bodyMath', 'solidView', 'planeView', 'bookPlane', 'questionBoard', 'quizBoard', 'livePick', 'lessonLib', 'liveExplain', 'graphPanel'].map((n) => [n, view(n)])),
    brain, bridge, mind, gate, pilotUi, stepWord, wantsSpeedTest, yesNo, signFromWords, SIGNS, memoryVoice,
    haltedUi: false, hearingKey: null, statusNow: 'idle', seriousManual: null, followUntil: 0, recording: null, cardsWere: [], times: null, firstAudio: { heard() {} }, lastPickAt: 0,
    setStatus() {}, useSafeColors() {}, $: () => null, els: { command: { hidden: true } }, closeCommand() {}, setInteractive() {}, panelsOpen: () => false, ink: { pen: false }, isPreview: false,
    showBubble: (t) => bubbles.push(t), safety: { counting: false, cancel() {} }, screenUi: { hearHook: () => false, withDeixis: (t, go) => go(null), intent: {} }, measureSpeed() {},
    character: { setEmotion() {}, setPenColor() {} }, noteCards() {}, hisCards: () => [], cardIsIt: () => false, toCard() {}, hushCard: () => false, saveRoutine() {}, runRoutine() {}, offerSuggestion() {}, lessonWatch: { command: () => null }, rememberCommand() {}, periodNow: () => null, voiceOut: { enabled: false, speak() {} },
    lessonMem: () => ({ whereWeStopped: () => null }), lessonBoard: { results: { lastFor: () => null }, voice: () => false }, claudeOnly: true,
    signs: { show: (n) => say(`SIGN ${n}`) }, animator: { play() {} }, remember() {}, mathsLessons: { command: () => ({ ok: true }), has: () => false }, bookTalk,
    startTemplate() {}, startStage() {}, startLiveExplain() {}, startLive() {}, startGame() {}, livingBody: () => false,
    mathDigits: () => 'arabic', pickQuestion() {}, exportWeeklyReport() {}, localMath: () => say('MATH'), localPresent: (p) => say(`READS THE SCREEN ${p.op}`), smartUndo: () => { say('TAKES BACK'); }, stepsDeck: { active: false }, noteLatency() {}, politely: (r) => r, inSession: () => true,
    handle: (r) => { if (r) say(`BRAIN ${r.situation}${r.action ? ` action ${r.action.type}(${Object.values(r.action.params || {}).join(' ')})` : ''}`); },
  };
  Object.assign(scope.liveExplain, { open: false, solves: () => true }); scope.showcase.running = false; scope.planeView.spec = null; scope.OUT = {};
  // a name of the page this file does not know is an error said plainly, never silently passed over
  const S = new Proxy(scope, { has: (t, k) => typeof k === 'string' && k !== 'undefined' && (k in t || !(k in globalThis)), get: (t, k) => { if (k === Symbol.unscopables) return undefined; if (!(k in t)) throw new Error(`overlay.js uses «${String(k)}» on the road of an order: give tests/orders-road.mjs a stand-in for it`); return t[k]; }, set: (t, k, v) => { t[k] = v; return true; } });
  new Function('S', `with (S) { ${PILOT_ON}\n${['flyOrder', 'localPress', 'hearNow', 'askMind', 'localHear'].map(cut).join('\n')}\nfunction hear(text, opts = {}) { return hearNow(text, opts); }\nOUT.hear = hear; }`)(S); // eslint-disable-line no-new-func
  return W;
}

/** Of what was done: only what touches his PC, his files, his screen or the class (not «asked Claude», not a word said back). */
export const acts = (did) => did.filter((x) => /^(?:PC|PEN|PRESS|TAKES BACK|SIGN)|^(?:BRAIN|CLASS) .* action /.test(x));

/** One sentence in a fresh world. first: the order before it. @returns {Promise<string>} its acts, joined */
export async function done(t, { opts = NAMED, first = null, ...o } = {}) {
  const w = road(o); if (first) await w.say(first, NAMED);
  return acts(await w.say(t, opts)).join(' > ');
}
