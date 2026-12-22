// 5.13: the mind's «fly» tool: many steps in one call through the pilot, his yes where it is needed,
// the window's buttons with a control sentence, and what the page did by itself told to the mind.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { khalfounTools } from '../src/main/brain/tools.js';
import { flyStep, FLY_DO } from '../src/core/pilot.js';
import { createStreamSession } from '../src/main/stream-stt.js';

function hands({ steps = {}, ui = {}, askFirst = false, list = '', win = { hwnd: '5', process: 'WINWORD', title: 'درس ١ - Word', own: false } } = {}) {
  const did = []; const shown = [];
  let now = null;
  const ctx = {
    run: async (a) => { did.push(a); return a.type === 'ui_list' ? { ok: true, data: `G\t7\n${list}` } : { ok: true }; },
    look: async () => ({ ok: false }), find: async () => ({ ok: false }),
    screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 10, height: 10 }) },
    ui: async (k, p) => { shown.push([k, p]); return ui[k] || { ok: true }; }, sleep: async () => {}, askFirst: () => askFirst,
    front: async () => ({ stops: 0, win }),
    onWindowNow: (f) => { now = f; },
    pilot: { begin() { did.push('begin'); }, step: async (s) => { did.push(s); const r = steps[s.op]; return typeof r === 'function' ? r(s) : r || { ok: true, ms: 1 }; } },
  };
  const tools = khalfounTools(ctx);
  return { fly: (s) => tools.find((t) => t.name === 'fly').handler({ steps: s }), did, shown, window: (...a) => now(...a), tools };
}
const said = (r) => r.content.map((c) => c.text).join('\n');

test('the mind\'s words for a step, each checked like the page\'s', () => {
  assert.deepEqual(flyStep({ do: 'open', what: 'word' }), { op: 'open', app: 'word' });
  assert.deepEqual(flyStep({ do: 'open', what: 'GeoGebra Classic' }), { op: 'program', name: 'geogebra classic' });
  assert.deepEqual(flyStep({ do: 'site', text: 'https://moe.gov.om/a' }), { op: 'web', url: 'https://moe.gov.om/a' });
  assert.deepEqual(flyStep({ do: 'keys', what: 'Ctrl + S' }), { op: 'combo', keys: 'ctrl+s', times: 1 });
  assert.deepEqual(flyStep({ do: 'type', what: 'Subject', text: 'اجتماع' }), { op: 'type', text: 'اجتماع', field: 'Subject' });
  assert.deepEqual(flyStep({ do: 'format', what: '24' }), { op: 'format', fmt: 'size', value: 24 });
  assert.equal(flyStep({ do: 'press', what: 'Blank document' }).target.name.length > 0, true);
  for (const bad of [{ do: 'open', what: 'powershell' }, { do: 'open', what: 'cmd' }, { do: 'keys', what: 'win+r' }, { do: 'site', text: 'http://x.com' }, { do: 'site', text: 'file:///c:/' }, { do: 'site', text: 'https://a:b@c.com' }, { do: 'press' }, { do: 'type' }, { do: 'settings', what: 'nothing' }, { do: 'run', what: 'x' }, null]) assert.equal(flyStep(bad), null, JSON.stringify(bad));
  for (const d of FLY_DO) assert.doesNotThrow(() => flyStep({ do: d }));
});

test('an order in one call: every step, then the window in front with its buttons by number', async () => {
  const h = hands({ list: '0\tButton\tحفظ\t10,10,40,20\t\n1\tEdit\tالعنوان\t10,40,40,20\tv\n2\tEdit\tPassword\t10,70,40,20\tp' });
  const r = await h.fly([{ do: 'open', what: 'word' }, { do: 'type', text: 'مرحبا' }, { do: 'keys', what: 'ctrl+s' }]);
  assert.equal(r.isError, undefined);
  assert.deepEqual(h.did.filter((a) => a.op).map((a) => a.op), ['open', 'type', 'combo', 'land']);
  assert.match(said(r), /درس ١ - Word/); assert.match(said(r), /\[\d+\] Button «حفظ»/); assert.match(said(r), /Edit «العنوان»/);
  assert.doesNotMatch(said(r), /Password/, 'a password box is never offered');
  assert.equal(h.shown.filter(([k]) => k === 'hands_steps').length, 6, 'the class sees the list');
});

test('it stops at the first step that does not work and says why; the rest is not tried', async () => {
  const h = hands({ steps: { press: { ok: false, handOff: true, why: 'not_found' } } });
  const r = await h.fly([{ do: 'open', what: 'word' }, { do: 'press', what: 'زر إدراج' }, { do: 'type', text: 'x' }]);
  assert.equal(r.isError, true); assert.match(said(r), /ما لقيت/);
  assert.deepEqual(h.did.filter((a) => a.op).map((a) => a.op), ['open', 'press']);
});

test('a button that sends is pressed only on his yes', async () => {
  const risky = { press: { ok: false, handOff: true, why: 'risky', name: 'إرسال' } }; const list = '0\tButton\tإرسال\t10,10,40,20\t';
  const no = hands({ steps: risky, list, ui: { ask: { answer: 'no' } } });
  const r = await no.fly([{ do: 'press', what: 'إرسال' }, { do: 'type', text: 'x' }]);
  assert.equal(r.isError, true); assert.equal(no.did.some((a) => a.type === 'ui_do'), false); assert.equal(no.did.some((a) => a.op === 'type'), false);
  const yes = hands({ steps: risky, list, ui: { ask: { answer: 'yes' } } });
  assert.equal((await yes.fly([{ do: 'press', what: 'إرسال' }])).isError, undefined);
  assert.equal(yes.did.filter((a) => a.type === 'ui_do').length, 1);
});

test('«وقف» or Esc in the middle: told to stop, nothing after it', async () => {
  const h = hands({ steps: { type: { ok: false, why: 'stopped' } } });
  const r = await h.fly([{ do: 'open', what: 'notepad' }, { do: 'type', text: 'x' }, { do: 'keys', what: 'ctrl+s' }]);
  assert.match(said(r), /أوقفك/); assert.equal(h.did.some((a) => a.op === 'combo'), false);
});

test('«اسأل قبل» mode: a closing shortcut is not pressed by fly', async () => {
  const h = hands({ askFirst: true });
  const r = await h.fly([{ do: 'keys', what: 'alt+f4' }]);
  assert.equal(r.isError, true); assert.equal(h.did.some((a) => a.op === 'combo'), false);
});

test('what goes with a sentence by itself: the program\'s buttons only, and nothing from a chat or a mail', async () => {
  const list = '0\tButton\tحفظ\t10,10,40,20\t\n1\tListItem\tدرجات أحمد سالم.xlsx\t10,40,40,20\t';
  const h = hands({ list });
  const auto = await h.window(700, true);
  assert.match(auto, /«حفظ»/); assert.doesNotMatch(auto, /أحمد/);
  assert.match(await h.window(700), /أحمد/, 'after his own steps there the mind sees the files too');
  const chat = hands({ list, win: { hwnd: '5', process: 'WhatsApp', title: 'WhatsApp', own: false } });
  assert.equal(await chat.window(700, true), '');
});

// ------------------------------------------------ the live hearing ends as soon as its words are in

function azure() {
  let rec = null; let closed = 0;
  class Rec { constructor() { rec = this; } startContinuousRecognitionAsync(ok) { ok(); } stopContinuousRecognitionAsync() {} close() { closed += 1; } }
  const sdk = {
    AudioStreamFormat: { getWaveFormatPCM: () => ({}) }, AudioInputStream: { createPushStream: () => ({ write() {}, close() {} }) },
    SpeechConfig: { fromSubscription: () => ({ setProperty() {} }) }, AudioConfig: { fromStreamInput: () => ({}) }, PropertyId: {}, SpeechRecognizer: Rec, ResultReason: { RecognizedSpeech: 3 },
  };
  const words = [];
  const s = createStreamSession({ key: 'k', region: 'r', sdk, onPartial: (t) => words.push(t) });
  const say = (text, from, to) => rec.recognized(null, { result: { reason: 3, text, offset: from * 1e4, duration: (to - from) * 1e4 } });
  return { s, words, say, live: (t) => rec.recognizing(null, { result: { text: t } }), sound: (ms) => s.push(new Float32Array(ms * 16)), closed: () => closed };
}

test('live hearing: the last words are in and only silence follows → ready at once', async () => {
  const a = azure(); a.sound(2500); a.live('افتح'); a.say('افتح المفكرة', 100, 2000);
  const t = Date.now(); const r = await a.s.end(1000);
  assert.equal(r.text, 'افتح المفكرة'); assert.ok(Date.now() - t < 100);
});

test('live hearing: a word after a pause is waited for, never dropped', async () => {
  const a = azure(); a.sound(3500); a.say('افتح المفكرة', 100, 2000); a.live('واكتب');
  assert.deepEqual(a.words, ['افتح المفكرة واكتب']);
  const p = a.s.end(1000); setTimeout(() => a.say('واكتب مرحبا', 2400, 3000), 60);
  const t = Date.now(); const r = await p;
  assert.equal(r.text, 'افتح المفكرة واكتب مرحبا'); assert.ok(Date.now() - t >= 50 && Date.now() - t < 500);
  // the same when the last word had no live words yet: more sound was sent than was read
  const b = azure(); b.sound(3500); b.say('افتح المفكرة', 100, 2000);
  const q = b.s.end(1000); setTimeout(() => b.say('واحفظ', 2500, 3000), 60);
  assert.equal((await q).text, 'افتح المفكرة واحفظ');
});
