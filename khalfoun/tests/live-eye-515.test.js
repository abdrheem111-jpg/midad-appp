// 5.15 «عين حية»: the window's buttons are ready before the order. What Windows itself does is checked on
// Windows (tools/eye-check.mjs); here: who tells the eye what, what is never read, and that nothing old is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLiveEye, parseEye, SOON_MS } from '../src/main/live-eye.js';
import { createPilot, parseFront } from '../src/main/actions/pilot.js';
import { validateAction } from '../src/main/actions/index.js';
import { EYE_SKIPS, talksInIt } from '../src/core/privacy.js';
import { createEyes, meanGrid, AHEAD_MS } from '../src/main/brain/eyes.js';
import { changedRegions } from '../src/core/screen-state.js';
import { saysByLook } from '../src/core/pilot.js';
import { createVoicePress } from '../src/main/ui-voice.js';

const hands = readFileSync(new URL('../src/main/brain/hands.ps1', import.meta.url), 'utf8');

function helper() {
  const h = { child: { id: 1 }, ready: true, calls: [], call: async (op, a) => { h.calls.push([op, a]); return { ok: true, data: 'on\t0\t0\t0\t0\t0\t1\tread\t0\t0' }; } };
  return h;
}

test('the eye opens once, closes with the setting and the emergency stop, and opens again in a new helper', async () => {
  const h = helper(); let on = true;
  const eye = createLiveEye({ host: () => h, wanted: () => on, ownPids: () => [7, 8], platform: 'win32' });
  assert.equal(await eye.apply(), true);
  await eye.apply(); await eye.apply();
  assert.equal(h.calls.length, 1, 'told once');
  assert.deepEqual(h.calls[0], ['eye', { on: true, own: [7, 8], ...EYE_SKIPS }]);
  on = false; await eye.apply();
  assert.equal(h.calls.at(-1)[1].on, false);
  on = true; h.child = { id: 2 };
  await eye.apply();
  assert.equal(h.calls.at(-1)[1].on, true, 'a new helper is told again');
  // a helper that never had it open is not told to close it
  h.child = { id: 3 }; on = false; const n = h.calls.length; await eye.apply();
  assert.equal(h.calls.length, n);
});

test('«an order may be near» goes at most every 0.4 s, and never while it is off', async () => {
  const h = helper(); let on = true; let t = 1000; let started = 0;
  const eye = createLiveEye({ host: () => h, wanted: () => on, ownPids: () => [7], platform: 'win32', now: () => t, start: async () => { started += 1; } });
  await eye.soon(); await eye.soon(); t += 500; await eye.soon();
  assert.deepEqual(h.calls.map(([op, a]) => `${op}:${a.soon || (a.on ? 'on' : 'off')}`), ['eye:on', `eye:${SOON_MS}`, `eye:${SOON_MS}`]);
  assert.equal(started, 2);
  on = false; t += 5000; await eye.soon();
  assert.equal(h.calls.length, 3);
  const other = createLiveEye({ host: () => h, wanted: () => true, ownPids: () => [], platform: 'linux' });
  await other.soon(); assert.equal(await other.apply(), false); assert.equal(h.calls.length, 3);
});

test('a helper that did not take it is told again the next time', async () => {
  const h = helper(); h.call = async (op) => { h.calls.push(op); return h.calls.length === 1 ? { ok: false, error: 'timeout' } : { ok: true, data: '' }; };
  const eye = createLiveEye({ host: () => h, wanted: () => true, ownPids: () => [], platform: 'win32' });
  assert.equal(await eye.apply(), false); assert.equal(await eye.apply(), true);
});

test('«open» that got no answer may still arrive: stopping him sends «shut» all the same', async () => {
  const h = helper(); let on = true; h.call = async (op, a) => { h.calls.push(a.on); return a.on ? { ok: false, error: 'timeout' } : { ok: true, data: '' }; };
  const eye = createLiveEye({ host: () => h, wanted: () => on, ownPids: () => [], platform: 'win32' });
  await eye.apply(); on = false; await eye.apply();
  assert.deepEqual(h.calls, [true, false]);
});

test('its numbers only: nothing of what a window says', () => {
  assert.deepEqual(parseEye('on\t12\t3\t800\t61\t40\t99\tskip private\t0\t0'), { on: true, reads: 12, reused: 3, readMs: 800, lastTook: 61, notices: 40, marks: 99, reading: 'skip private', items: 0, ready: false });
  assert.equal(parseEye(''), null);
  const info = hands.slice(hands.indexOf('public static string EyeInfo()'), hands.indexOf('static bool Mine('));
  assert.ok(!/Title|Infos\[|Sig/.test(info), 'EyeInfo gives counts, no names and no titles');
});

test('chats, mail, calls and cameras: the same list as for an order, and as regular expressions .NET reads too', () => {
  const skip = ({ process, title }) => new RegExp(EYE_SKIPS.programs, 'i').test(process) || new RegExp(EYE_SKIPS.titles, 'i').test(title)
    || (new RegExp(EYE_SKIPS.browsers, 'i').test(process) && new RegExp(EYE_SKIPS.browserTitles, 'i').test(title));
  const never = [['chrome', 'general | team - Slack'], ['chrome', '(2) Discord | #math'], ['msedge', 'Instagram • Chats'], ['chrome', 'Yahoo Mail'], ['chrome', 'Google Chat'], ['firefox', 'Facebook'],
    ['ApplicationFrameHost', 'Skype'], ['ApplicationFrameHost', 'Sent Items - MOE - Mail'], ['msedge', 'الرسائل - منصة نور'], ['WhatsApp', 'WhatsApp'], ['ms-teams', 'Chat | Teams'], ['OUTLOOK', 'Inbox - Outlook'], ['msedge', 'Inbox (3) - Gmail - Edge'], ['chrome', 'WhatsApp Web'], ['Zoom', 'Zoom Meeting']];
  const read = [['msedge', 'ChatGPT'], ['ApplicationFrameHost', 'Settings'], ['msedge', 'منصة نور - Edge'], ['POWERPNT', 'الكسور.pptx - PowerPoint'], ['explorer', 'Downloads'], ['notepad', 'Untitled - Notepad'], ['WINWORD', 'درس.docx - Word']];
  for (const [process, title] of never) assert.equal(skip({ process, title }), true, `${process} «${title}»`);
  for (const [process, title] of read) assert.equal(skip({ process, title }), false, `${process} «${title}»`);
  // (calls and cameras on top of what an order leaves out)
  for (const [process, title] of [...never, ...read]) if (talksInIt({ program: process, title })) assert.ok(skip({ process, title }), `${process} «${title}»`);
  // …and an order in such a window does not send its buttons by itself either
  for (const [program, title] of never.slice(0, 9)) assert.ok(talksInIt({ program, title }), `${program} «${title}»`);
  for (const [program, title] of read) assert.ok(!talksInIt({ program, title }), `${program} «${title}»`);
  for (const r of Object.values(EYE_SKIPS)) assert.ok(!/\(\?<|\\p\{|\\u\{/.test(r), r);
});

test('hands.ps1: what the eye may hand out, and what ends it', () => {
  const still = hands.slice(hands.indexOf('static bool StillTrue('), hands.indexOf('static Seen Ready('));
  assert.match(still, /s\.Mark != Interlocked\.Read\(ref marks\)/); assert.match(still, /KEEP_MS/); assert.match(still, /SamePlace/); assert.match(still, /TitleOf\(win\) == s\.Title/);
  // every act of his own hands ends the kept list, before it and after it
  const loop = hands.slice(hands.lastIndexOf('while ($true) {'));
  assert.match(loop, /\$acts = \[string\]\$req\.op -in @\('click', 'drag', 'scroll', 'keys', 'win_do', 'ui_do'\)/);
  assert.ok((loop.match(/if \(\$acts\) \{ \[KUia\]::Mark\(\) \}/g) || []).length >= 3);
  // which keys he pressed is never looked at: only that there was one
  const pump = hands.slice(hands.indexOf('static void Pump()'), hands.indexOf('static void Reader()'));
  assert.ok(!/ToUnicode|MapVirtualKey|WH_KEYBOARD/.test(pump)); assert.deepEqual([...pump.matchAll(/Down\((\d+)\)/g)].map((m) => m[1]), ['1', '2', '4']);
});

test('reading the screen (OCR) runs beside the hands, so a press does not wait behind it', () => {
  const loop = hands.slice(hands.lastIndexOf('while ($true) {'));
  assert.match(loop, /-in @\('ocr', 'ocr_init'\)[^\n]*\{ Side \$req; continue \}/);
  const names = /foreach \(\$n in @\(([^)]*)\)\)/.exec(hands.slice(hands.indexOf('function Side-Start')))[1].match(/[\w-]+/g);
  for (const n of names) assert.ok(hands.includes(`function ${n}`), `${n} exists`);
  // everything those functions call is there too
  const body = names.map((n) => { const i = hands.indexOf(`function ${n}`); const j = hands.indexOf('\nfunction ', i + 5); return hands.slice(i, j < 0 ? undefined : j); }).join('\n');
  const all = [...hands.matchAll(/^function ([\w-]+)/gm)].map((m) => m[1]);
  for (const f of all) if (!names.includes(f) && new RegExp(`(^|[^\\w-])${f}([^\\w-]|$)`, 'm').test(body.replace(/#.*$/gm, '').replace(/^function .*$/gm, ''))) assert.fail(`${f} is used beside the hands but not given to them`);
});

test('the pilot: the first look may be the ready one, after something moved it is a new one', async () => {
  assert.deepEqual(parseFront('0\n12\t5\tnotepad\tNotepad\t0,0,100,100\tUntitled\n12:44').stamp, '12:44');
  assert.equal(parseFront('0\n12\t5\tnotepad\tNotepad\t0,0,100,100\tUntitled').stamp, undefined);
  assert.equal(validateAction({ type: 'ui_list', params: { quick: true, fresh: true } }), null);
  assert.equal(validateAction({ type: 'ui_list', params: { fresh: 1 } }), 'bad_window');
  const seen = [];
  const make = () => createPilot({
    ownPids: () => [], sleep: async () => {}, platform: 'win32',
    hands: async () => ({ ok: true, data: '0\n12\t5\tnotepad\tNotepad\t0,0,100,100\tUntitled\n12:44' }),
    run: async (a) => {
      seen.push(a);
      if (a.type === 'ui_list') return { ok: true, data: 'W\t12\tUntitled - Notepad\tnotepad\n0\tButton\tFile\t1,1,20,20\t\t0' };
      return { ok: true };
    },
  });
  const p = make(); p.begin();
  const r = await p.step({ op: 'press', target: { name: 'File', ordinal: null } });
  assert.equal(r.ok, true, JSON.stringify(r));
  const lists = seen.filter((a) => a.type === 'ui_list').map((a) => a.params.fresh === true);
  assert.equal(lists[0], false, 'the first look takes what the eye has');
});

// ---- the picture taken when he begins to speak
function world({ stamp = '12:1' } = {}) {
  const w = { stamp, pictures: 0, blinks: 0, looks: 0, screen: 40 };
  const image = (v) => ({ v, isEmpty: () => false, getSize: () => ({ width: 392, height: 221 }), toBitmap: () => Buffer.alloc(392 * 221 * 4, v), toJPEG: () => Buffer.from([v]), resize: () => image(v), crop: () => image(v) });
  const display = { id: 1, bounds: { x: 0, y: 0, width: 1568, height: 882 }, workArea: { x: 0, y: 0, width: 1568, height: 882 }, scaleFactor: 1 };
  w.eyes = createEyes({
    electron: { screen: { getPrimaryDisplay: () => display, getCursorScreenPoint: () => ({ x: 10, y: 20 }) },
      desktopCapturer: { getSources: async ({ thumbnailSize }) => { if (thumbnailSize.width < 500) w.looks += 1; else w.pictures += 1; return [{ display_id: '1', thumbnail: image(w.screen) }]; } } },
    hideWhile: async (fn) => { w.blinks += 1; return fn(); }, stamp: async () => w.stamp, activeWindow: async () => ({ title: 'درس' }), platform: 'linux', log() {},
  });
  return w;
}

test('taken when he begins to speak, still the same at the end: one picture for the whole sentence', async () => {
  const w = world();
  await w.eyes.ahead('start'); await w.eyes.ahead('end');
  assert.deepEqual([w.pictures, w.blinks, w.looks], [1, 1, 1], 'one picture (one blink), one small look to compare');
  const r = await w.eyes.look();
  assert.equal(r.ok, true); assert.equal(w.pictures, 1);
  await w.eyes.look();
  assert.equal(w.pictures, 2, 'used once: the next look is a new one');
});

test('the window changed, the page moved by itself, or Khalfoun drew: a new picture', async () => {
  const a = world(); await a.eyes.ahead('start'); a.stamp = '12:2'; await a.eyes.ahead('end');
  assert.equal(a.pictures, 2, 'a click, a key, another window');
  const b = world(); await b.eyes.ahead('start'); b.screen = 200; await b.eyes.ahead('end');
  assert.equal(b.pictures, 2, 'a video or a page that turned by itself');
  const c = world(); await c.eyes.ahead('start'); c.eyes.changed('click'); await c.eyes.ahead('end');
  assert.equal(c.pictures, 2, 'his own act');
  const d = world(); await d.eyes.ahead('end'); d.stamp = '12:9'; await d.eyes.look();
  assert.equal(d.pictures, 2, 'changed between the end of his words and the use');
});

test('with the eye off there is no early picture, and the old rule stands', async () => {
  const w = world({ stamp: '' });
  await w.eyes.ahead('start'); assert.equal(w.pictures, 0);
  await w.eyes.ahead('end'); await w.eyes.ahead('end'); assert.equal(w.pictures, 1);
  assert.equal(await w.eyes.takeReady(false), null, 'an order does not take the whole screen along: nobody can say it is still true');
  await w.eyes.look({ said: true }); assert.equal(w.pictures, 1, 'the sentence it was taken for uses it');
  await w.eyes.ahead('end'); await w.eyes.look(); assert.equal(w.pictures, 3, 'look_screen always takes a new one');
  await w.eyes.ahead('end'); w.eyes.leave(); await w.eyes.look({ said: true });
  assert.equal(w.pictures, 4, 'a sentence that was not about the screen leaves it, and it is not used later');
  assert.ok(AHEAD_MS <= 4000);
});

test('not a picture at every breath: another start picture only after some seconds, and none is waited for', async () => {
  const w = world();
  await w.eyes.ahead('start'); assert.ok(await w.eyes.takeReady(false));
  await w.eyes.ahead('start'); assert.equal(w.pictures, 1);
  assert.equal(await w.eyes.takeReady(false), null);
});

test('the comparison: a full picture made small and a small one agree; one changed word is seen', () => {
  const W = 392; const H = 221; const page = (edit) => { const b = Buffer.alloc(W * H * 4, 255); for (let y = 10; y < 200; y += 12) for (let x = 20; x < 300; x += 1) if ((x * 7 + y) % 5 < 2) b.fill(20, (y * W + x) * 4, (y * W + x) * 4 + 4); edit?.(b); return b; };
  const a = meanGrid(page(), W, H); const same = meanGrid(page(), W, H);
  assert.deepEqual([...a], [...same]); assert.equal(a.length, 48 * 27);
  const c = meanGrid(page((b) => { for (let y = 100; y < 110; y += 1) for (let x = 100; x < 130; x += 1) b.fill(20, (y * W + x) * 4, (y * W + x) * 4 + 4); }), W, H);
  assert.ok(changedRegions(a, c, { width: 1568, height: 882 }).length >= 1);
});

test('a voice press: not in the list that was ready → read now, once', async () => {
  const seen = []; const v = createVoicePress({ run: async (a) => {
    seen.push(a); if (a.type !== 'ui_list') return { ok: true };
    return { ok: true, data: `G\t${seen.length}\n0\tButton\t${a.params.fresh ? 'حفظ' : 'قديم'}\t1,1,20,20\te\t` };
  } });
  const r = await v.press('اضغط على زر حفظ'); assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(seen.filter((a) => a.type === 'ui_list').map((a) => a.params.fresh === true), [false, true]);
});

test('outside a session the class is not «an order may be near»; opening the box always warms his hands', () => {
  const page = readFileSync(new URL('../src/renderer/overlay.js', import.meta.url), 'utf8'); const main = readFileSync(new URL('../src/main/main.js', import.meta.url), 'utf8');
  assert.match(page, /if \(inSession\(\) && !haltedUi && !voiceOut\.speaking\) bridge\.eye/);
  assert.match(main, /handsReady\(\)\.catch\(\(\) => \{\}\); liveEye\?\.soon\(\)/);
  assert.match(main, /mind\?\.changed\?\.\(\); \/\/ 5\.15/);
});

test('a button described by its look', () => {
  assert.equal(saysByLook('اضغط على الزر الأزرق'), true);
  assert.equal(saysByLook('اضغط على حفظ'), false);
});
