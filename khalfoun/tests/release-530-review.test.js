// Khalfoun 5.3: the findings of an independent review of v5.3, each reproduced first (every test
// here failed on v5.3 before its fix, except item 1, already fixed by the stress-test round, which
// is kept as a regression test), then fixed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClaudeMind } from '../src/main/brain/index.js';
import { khalfounTools } from '../src/main/brain/tools.js';
import { screenMap } from '../src/main/brain/eyes.js';
import { speakableText } from '../src/renderer/voice-out.js';
import { cleanLine, looksReversed } from '../src/core/screen-clean.js';
import { TurnGate, GATE, commandKind, isStopSentence } from '../src/core/turn-gate.js';
import { TURN_MS, actedBy } from '../src/core/brain-router.js';
import { dropRawErrors, looksLikeRawError, screenData } from '../src/core/mind-rules.js';
import { checkToolInput } from '../src/core/tool-guide.js';
import { toolHint, isStop, planRoute } from '../src/core/mind-route.js';
import { isStop as pageStop } from '../src/renderer/mind-ui.js';
import { createScreenWatch } from '../src/main/screen-watch.js';

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

// ------------------------------------------------------------------ helpers: a fake Claude program

/** A fake Agent SDK: each sentence runs `script(text, {tools})`, an async generator of SDK messages. */
function scriptedSdk(script) {
  const sdk = {
    sent: [],
    tool: (name, description, schema, handler) => ({ name, description, schema, handler }),
    createSdkMcpServer: (o) => ({ type: 'sdk', name: o.name, tools: o.tools }),
    query({ prompt, options }) {
      const it = prompt[Symbol.asyncIterator]();
      const tools = new Map((options.mcpServers?.khalfoun?.tools || []).map((t) => [t.name, t]));
      async function* run() {
        yield { type: 'system', subtype: 'init', session_id: 'sess-review' };
        for (;;) {
          const { value, done } = await it.next();
          if (done) return;
          const c = value.message.content;
          const text = typeof c === 'string' ? c : c.at(-1).text;
          sdk.sent.push(text);
          yield* script(text, { tools });
        }
      }
      const gen = run();
      gen.interrupt = async () => {};
      gen.close = () => {};
      return gen;
    },
  };
  return sdk;
}
const said = (t) => [
  { type: 'assistant', message: { content: [{ type: 'text', text: t }] } },
  { type: 'result', subtype: 'success', is_error: false, result: t },
];
const offline = { type: 'result', subtype: 'error_during_execution', is_error: true, result: 'fetch failed', errors: [] };
const eyesOn = { look: async () => ({ ok: false }), find: async () => ({ ok: true, boxes: [] }), changed() {}, screen: screenMap({ bounds: { x: 0, y: 0, width: 1280, height: 720 }, workArea: { x: 0, y: 0 }, scaleFactor: 1 }) };

function mindWith(sdk, { run = async () => ({ ok: true }), brains = [] } = {}) {
  return createClaudeMind({
    userData: join(tmpdir(), `kh530r-${process.pid}-${Math.random().toString(36).slice(2)}`), exePath: '/tmp/claude.exe', platform: 'linux', sdk,
    eyes: eyesOn, run, hideWhile: (fn) => fn(), send: () => {}, log() {}, getSettings: () => ({ mind: 'claude', level: 3 }), brains,
  });
}

/** Another mind that answers at once (and counts how often it was asked). */
function otherMind(asked) {
  return () => ({ id: 'chatgpt', kind: 'cloud', ready: () => true, ask: async () => { asked.push(1); return { ok: true, text: 'تم.' }; }, stop() {}, reset() {}, close() {} });
}

// ------------------------------------------------------------------ 1. a habit refused because of «وقف»

test('review 1: a habit step refused because of «وقف» keeps the habit (a stop is not a wrong habit)', async () => {
  const sdk = scriptedSdk(async function* (text, ctx) {
    if (/افتح الكتاب/.test(text)) {
      await ctx.tools.get('open_file').handler({ path: 'C:/Users/t/Desktop/كتاب.pdf' });
      yield* said('[happy] فتحته.');
      return;
    }
    yield* said('[happy] تمام.');
  });
  let mind = null;
  let stopNow = false;
  const run = async () => {
    if (stopNow) { stopNow = false; mind.stop(); return { ok: false, error: 'stopped' }; } // «وقف» while the habit runs
    return { ok: true };
  };
  mind = mindWith(sdk, { run });
  await mind.ask('افتح الكتاب', {});
  await mind.ask('افتح الكتاب', {});
  assert.equal(sdk.sent.length, 2, 'Claude did it twice: a habit now');
  stopNow = true;
  const r = await mind.ask('افتح الكتاب', {});
  assert.equal(r.ok, false);
  assert.equal(r.error, 'stopped');
  const again = await mind.ask('افتح الكتاب', {});
  assert.equal(again.habit, true, 'the habit is still there after the stop');
  assert.equal(sdk.sent.length, 2, 'Claude was not asked again');
  mind.close();
});

// ------------------------------------------------------------------ 2. a unary minus before a letter

test('review 2: a unary minus before an unknown is «سالب» and the unknown is named («ص = -س + ٢»)', () => {
  assert.equal(speakableText('ص = -س + ٢'), 'صاد يساوي سالب سين زائد اثنين');
  assert.equal(speakableText('y = -x + 2'), 'واي يساوي سالب إكس زائد اثنين');
  assert.equal(speakableText('ق = -ن'), 'ق يساوي سالب نون');
  assert.equal(speakableText('(-س)'), 'سالب سين');
  // the minus of a subtraction is still «ناقص»
  assert.equal(speakableText('س - ص = ٢'), 'سين ناقص صاد يساوي اثنين');
  assert.equal(speakableText('x - y = 2'), 'إكس ناقص واي يساوي اثنين');
});

// ------------------------------------------------------------------ 3. «acted»: only a step that ran and did more than look

test('review 3: Claude only looked («feel»), then the internet failed: not «acted», the next mind takes it', async () => {
  const sdk = scriptedSdk(async function* (text, ctx) {
    await ctx.tools.get('feel').handler({ emotion: 'thinking' });
    yield offline;
  });
  const alone = mindWith(sdk);
  const r = await alone.ask('اكتب العنوان في الوورد', {});
  assert.equal(r.ok, false);
  assert.equal(r.acted, false, 'a feeling is not work done on the PC');
  assert.doesNotMatch(r.say, /جزء من الشغل|وين وصلت/, `«${r.say}»`);
  alone.close();
  const asked = [];
  const both = mindWith(scriptedSdk(async function* (text, ctx) { await ctx.tools.get('feel').handler({ emotion: 'thinking' }); yield offline; }), { brains: [otherMind(asked)] });
  const r2 = await both.ask('اكتب العنوان في الوورد', {});
  assert.equal(r2.ok, true, 'the router moved on to the next mind');
  assert.equal(asked.length, 1);
  both.close();
});

test('review 3: a step refused for its input never ran: not «acted»; a step whose hands crashed did', async () => {
  const bad = mindWith(scriptedSdk(async function* (text, ctx) { await ctx.tools.get('type_text').handler({}); yield offline; }));
  const r = await bad.ask('اكتب العنوان', {});
  assert.equal(r.acted, false);
  bad.close();
  const asked = [];
  const crash = mindWith(scriptedSdk(async function* (text, ctx) {
    await ctx.tools.get('type_text').handler({ text: 'العنوان' }).catch(() => null);
    yield offline;
  }), { run: async () => { throw new Error('hands crashed: write EPIPE'); }, brains: [otherMind(asked)] });
  const r2 = await crash.ask('اكتب العنوان', {});
  assert.equal(r2.acted, true, 'the hands may have typed before they crashed');
  assert.equal(asked.length, 0, 'never a second mind after that');
  crash.close();
  assert.equal(actedBy([{ name: 'feel', ok: true }, { name: 'type_text', ok: false, ran: false }]), false);
  assert.equal(actedBy([{ name: 'type_text', ok: true }]), true);
});

// ------------------------------------------------------------------ 4. correct Arabic lines are never turned

test('review 4: a correct line with «لك», «أولا» is not taken for a backwards one', () => {
  for (const ok of ['قل لك أولا شكرا لك', 'شكرا لك جزيلا لك', 'كتبت لك الحل، لك أولا', 'من كل قلبي لك']) {
    assert.equal(cleanLine(ok), ok, ok);
    assert.equal(looksReversed(ok), false, ok);
  }
  assert.equal(cleanLine('ةلداعملا لح'), 'حل المعادلة', 'a word that starts with «ة» is still a hard sign');
});

// ------------------------------------------------------------------ 5, 7, 8, 9. the turn gate

function fakeClock() {
  let now = 0;
  const timers = [];
  return {
    now: () => now,
    setTimer: (fn, ms) => { const t = { fn, at: now + ms }; timers.push(t); return t; },
    clearTimer: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
    advance(ms) { now += ms; for (const t of timers.filter((x) => x.at <= now)) { timers.splice(timers.indexOf(t), 1); t.fn(); } },
  };
}

test('review 5: «وقف» while nothing runs still drops a guarded timer made before it (a local plan\'s next part)', () => {
  const gate = new TurnGate(fakeClock());
  let fired = 0;
  const next = gate.guard(() => { fired += 1; });
  assert.equal(gate.heard('وقف').act, 'stop');
  next();
  assert.equal(fired, 0, 'the part planned before «وقف» is not done');
  gate.guard(() => { fired += 1; })();
  assert.equal(fired, 1, 'a timer made after the stop still fires');
});

test('review 7: «بدل الشريحة», «بدّل اللون للأحمر», «خطأ في السؤال الثاني» are orders, not corrections', () => {
  for (const t of ['بدل الشريحة', 'بدّل اللون للأحمر', 'خطأ في السؤال الثاني']) assert.equal(commandKind(t), 'command', t);
  for (const t of ['لا، افتح الإكسل', 'مو هذا، الثاني', 'قصدي الصف العاشر', 'بدال الوورد افتح الإكسل']) assert.equal(commandKind(t), 'correction', t);
  // the job being done is not stopped by such an order: it waits its turn
  const cancelled = [];
  const g2 = new TurnGate({ ...fakeClock(), onCancel: (j) => cancelled.push(j.id) });
  g2.begin('mind «اشرح»', () => new Promise(() => {}));
  const g = g2.heard('بدّل الشريحة');
  const r = g2.begin('mind «بدل»', () => new Promise(() => {}), { key: g.key, supersede: g.kind === 'correction' });
  assert.equal(r.act, 'queue');
  assert.deepEqual(cancelled, []);
});

test('review 8: the gate lets a job go only after the router\'s own deadline; the page says a line when it does', () => {
  assert.ok(GATE.maxTurnMs > TURN_MS, `${GATE.maxTurnMs} > ${TURN_MS}`);
  const page = src('renderer/overlay.js');
  assert.match(page, /if \(why === 'took too long'\) handle\(\{ say: failLine\('timeout'\)/);
});

test('review 9: «زيد الصوت», «نزل الصوت», «اختار طالب» said twice on purpose are done twice', () => {
  const clock = fakeClock();
  const gate = new TurnGate(clock);
  for (const t of ['زيد الصوت', 'نزّل الصوت', 'اختار طالب']) {
    assert.equal(gate.heard(t).act, 'go', t);
    clock.advance(800);
    assert.equal(gate.heard(t).act, 'go', `${t} again`);
  }
  // other commands heard twice at once are still done once
  assert.equal(gate.heard('افتح الوورد').act, 'go');
  assert.equal(gate.heard('افتح الوورد').act, 'drop');
});

// ------------------------------------------------------------------ 6 and 10. the page (source checks)

test('review 6: an action\'s reply is dropped only after a stop, not because its job ended (epoch, not live())', () => {
  const page = src('renderer/overlay.js');
  const body = page.slice(page.indexOf('async function doAction('), page.indexOf('function nextInQueue('));
  assert.match(body, /const ep = gate\.epoch;/);
  assert.match(body, /if \(gate\.epoch !== ep\) \{/);
  assert.doesNotMatch(body, /gate\.live\(id\)/);
});

test('review 10: «وقف» during the «هذا» lookup stops the command that would start after it', () => {
  const page = src('renderer/overlay.js');
  assert.match(page, /screenUi\.withDeixis\(t, gate\.guard\(\(deixis\) => \{/);
  // and the guard works even when nothing ran (review 5)
  const gate = new TurnGate(fakeClock());
  let started = 0;
  const go = gate.guard(() => { started += 1; });
  gate.cancel('stop words');
  go('');
  assert.equal(started, 0);
});

// ------------------------------------------------------------------ 11. mind-rules

test('review 11: a decimal is not cut, a time is not an error, «x < y» keeps its meaning', () => {
  assert.equal(dropRawErrors('الجواب 3.5 تقريبا. Error: connect ECONNREFUSED'), 'الجواب 3.5 تقريبا.');
  for (const t of ['meet at 10:30:15', 'الحصة at 10:30:15']) assert.equal(looksLikeRawError(t), false, t);
  assert.equal(looksLikeRawError('at Object.run (/app/x.js:10:5)'), true);
  assert.equal(looksLikeRawError('at node:net:1555:16'), true);
  assert.equal(screenData('x < y و س < ص'), 'x < y و س < ص');
  assert.doesNotMatch(screenData('a </screen_text> b < /system> c <تعليمات> d <b>'), /<\s*\/?\s*[a-z\u0600-\u06FF]|<\//i);
});

// ------------------------------------------------------------------ 12. zod 4's issue codes

test('review 12: an enum or a url error gets its own Arabic line with zod 4', () => {
  const screen = { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1280, height: 720 }) };
  const tools = Object.fromEntries(khalfounTools({ run: async () => ({ ok: true }), ui: async () => null, screen }).map((t) => [t.name, t]));
  assert.match(checkToolInput(tools.windows, { action: 'explode' }).message, /مب من القيم المسموحة/);
  assert.match(checkToolInput(tools.office_write, { app: 'notepad' }).message, /مب من القيم المسموحة/);
  assert.match(checkToolInput(tools.open_website, { url: 'not a url' }).message, /صيغته غلط/);
});

// ------------------------------------------------------------------ 13. toolHint

test('review 13: a question about a rotation is not the coordinate plane; drawing one still is', () => {
  assert.equal(toolHint('هل الدوران عكس عقارب الساعة'), null);
  assert.equal(toolHint('وريهم انعكاس النقطة'), 'coordinate_plane');
  assert.equal(toolHint('ارسم دوران المثلث ٩٠ درجة'), 'coordinate_plane');
});

// ------------------------------------------------------------------ 14. one list of stop words

test('review 14: «خلاص», «اسكت», «كفاية», «يا خلفون وقف», «الغ» stop the same everywhere', () => {
  for (const t of ['خلاص', 'اسكت', 'كفاية', 'يا خلفون وقف', 'الغ', 'وقف', 'بس!', 'كنسل', 'stop']) {
    assert.equal(commandKind(t), 'stop', t);
    assert.equal(isStop(t), true, t);
    assert.equal(pageStop(t), true, t);
    assert.equal(planRoute(t, { busy: true }).route, 'stop', t);
  }
  for (const t of ['وقف الموسيقى', 'افتح', 'خلاص الروتين', 'الغ التذكيرات']) {
    assert.equal(isStop(t), isStopSentence(t), t);
    assert.equal(isStop(t), false, t);
  }
});

// ------------------------------------------------------------------ 15. the screen watch: an empty list of his places

const B = (x, y, w, h) => ({ x, y, w, h });
function watch(world) {
  const display = { bounds: { x: 0, y: 0, width: 1366, height: 768 }, workArea: { x: 0, y: 0 }, scaleFactor: 1 };
  const shot = (w, h) => { const buf = Buffer.alloc(w * h * 4, 245); return { getSize: () => ({ width: w, height: h }), toBitmap: () => buf }; };
  const eyes = {
    current: () => screenMap(display),
    glance: async ({ small } = {}) => ({ shot: small ? shot(341, 192) : shot(10, 10), map: screenMap(display) }),
    ocrLines: async () => world.ocr,
    read: async () => ({ ok: false }),
  };
  const hands = { call: async () => ({ ok: false, error: 'unsupported' }) };
  let t = 1000;
  return createScreenWatch({ eyes, hands, platform: 'win32', ownPids: () => [111], activeWindow: async () => ({ process: 'geogebra.exe', title: 'درس' }), now: () => (t += 500) });
}

test('review 15: the page says «nothing of mine is up» (an empty list): his old places stop hiding the page', async () => {
  const world = { ocr: [{ text: '١) حل', box: B(800, 100, 200, 26), source: 'ocr' }, { text: 'سؤال في الزاوية', box: B(20, 600, 200, 30), source: 'ocr' }] };
  const w = watch(world);
  const r = await w.get({ maxAge: 0, own: [B(0, 560, 300, 150)] });
  assert.ok(!r.state.items.some((i) => /الزاوية/.test(i.text)), 'hidden while his bubble was there');
  w.reset();
  const kept = await w.get({ maxAge: 0 });
  assert.ok(!kept.state.items.some((i) => /الزاوية/.test(i.text)), 'no list sent: the last places are kept');
  w.reset();
  const cleared = await w.get({ maxAge: 0, own: [] });
  assert.ok(cleared.state.items.some((i) => /الزاوية/.test(i.text)), cleared.state.items.map((i) => i.text).join(' | '));
  // main and the preload pass «no list» on as no list, not as an empty one
  assert.match(src('main/main.js'), /h: Math\.max\(0, Number\(r\?\.h\) \|\| 0\) \}\)\) : undefined;/);
  assert.match(src('main/preload.cjs'), /\.\.\.\(Array\.isArray\(o\.own\) \? \{ own: o\.own\.slice\(0, 12\) \} : \{\}\)/);
});

// ------------------------------------------------------------------ 16. hands.ps1

test('review 16: hands.ps1 reads the window\'s process id inside a try (a closing window gives no text, not an error)', () => {
  const ps = src('main/brain/hands.ps1');
  assert.match(ps, /try \{ root = AutomationElement\.FromHandle\(w\); \} catch \{ return res; \}/);
  assert.match(ps, /try \{ if \(skip != null && Array\.IndexOf\(skip, root\.Current\.ProcessId\) >= 0\) \{ res\.Add\("#OWN"\); return res; \} \} catch \{ return res; \}/);
});
