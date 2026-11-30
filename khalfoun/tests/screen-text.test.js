// Reading the screen and presenting on it («read the document, not the pixels»): the Arabic and
// English OCR merged, numbered lines, «السطر الثاني» / «المعادلة», PowerPoint's own text placed
// on the screen, the slide show through PowerPoint, Khalfoun kept out of screen pictures, and
// the voice phrases done at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classify, mergeOcr, readingOrder, numberLines, linesHint, resolveTarget, officeRects, officeLines,
  screenHash, LruCache, upscaleFor, medianHeight,
} from '../src/core/screen-text.js';
import { parseOcrOutput, ocrScript } from '../src/main/ocr.js';
import { khalfounTools } from '../src/main/brain/tools.js';
import { validateAction, createExecutor } from '../src/main/actions/index.js';
import { decide, ACTION_RISK } from '../src/core/permissions.js';
import { captureHideMode, createHider } from '../src/main/capture-hide.js';
import { presentCommand, cleanPresent, spokenText } from '../src/core/present.js';
import { qboardImageSize } from '../src/renderer/question-board.js';
import { createEyes } from '../src/main/brain/eyes.js';
import { recognize } from '../src/core/intents.js';

const W = (line, x, y, w, h, text) => ({ line, x, y, w, h, text });

test('classify: Arabic words, English words, and maths lines', () => {
  assert.equal(classify('الدرس الأول: المعادلات'), 'ar');
  assert.equal(classify('Lesson one'), 'en');
  assert.equal(classify('2x + 3 = 11'), 'math');
  assert.equal(classify('حل المعادلة ٢س + ٣ = ١١'), 'math');
  assert.equal(classify('س² - ٤ = ٠'), 'math');
  assert.equal(classify('صفحة 12 - 2024'), 'ar', 'a page number is not an equation');
});

test('mergeOcr: Arabic words from the Arabic engine, Latin/digits/maths from the English one', () => {
  const ar = [
    W(0, 600, 10, 120, 30, 'المعادلة'), W(0, 740, 10, 40, 30, 'حل'),
    W(0, 400, 10, 60, 30, 'ZX'), // the Arabic engine misreading «2x»
    W(1, 600, 80, 150, 30, 'الدرس'),
  ];
  const en = [
    W(0, 400, 12, 60, 28, '2x'), W(0, 470, 12, 20, 28, '+'), W(0, 500, 12, 20, 28, '3'), W(0, 530, 12, 20, 28, '='), W(0, 560, 12, 30, 28, '11'),
    W(0, 610, 12, 100, 28, 'lcJl'), // junk read from Arabic letters: dropped
    W(1, 600, 82, 150, 28, 'yJI'), // junk again
    W(2, 100, 200, 200, 30, 'Hello'), // a line only the English engine saw
  ];
  const m = mergeOcr(ar, en);
  const lines = numberLines(m);
  assert.equal(lines.length, 3);
  assert.equal(lines[0].text, 'حل المعادلة 2x + 3 = 11');
  assert.equal(lines[0].lang, 'math');
  assert.equal(lines[1].text, 'الدرس');
  assert.equal(lines[2].text, 'Hello');
  assert.ok(!m.some((w) => /lcJl|yJI|ZX/.test(w.text)), 'junk and misreadings gone');
  // one engine only: unchanged words
  assert.equal(numberLines(mergeOcr(ar.slice(0, 2), [])).at(0).text, 'حل المعادلة');
  assert.equal(numberLines(mergeOcr([], en.slice(0, 5))).at(0).text, '2x + 3 = 11');
});

test('reading order: right to left, a Latin run stays left to right', () => {
  const ws = [W(0, 70, 0, 20, 10, '7'), W(0, 40, 0, 20, 10, '='), W(0, 10, 0, 20, 10, 'x'), W(0, 200, 0, 50, 10, 'حل')];
  assert.deepEqual(readingOrder(ws).map((w) => w.text), ['حل', 'x', '=', '7']);
  assert.deepEqual(readingOrder([W(0, 50, 0, 9, 9, 'b'), W(0, 5, 0, 9, 9, 'a')]).map((w) => w.text), ['a', 'b']);
});

test('OCR output: the old one-engine format still reads; the new one is merged by language', () => {
  const old = parseOcrOutput('#LANG ar\nالسلام عليكم\n#W 0 900 100 120 40 السلام\n#W 0 780 100 100 40 عليكم\n');
  assert.equal(old.data.words.length, 2);
  assert.equal(old.data.words[0].line, 0);
  assert.equal(old.data.languages, undefined);
  const out = [
    '#LANG ar', '#LANGS ar en-US', 'حل ZX', '#W ar 0 300 10 40 30 حل', '#W ar 0 100 10 60 30 ZX',
    '#W en-US 0 100 12 60 28 2x', '#W en-US 0 170 12 20 28 =', '#W en-US 0 200 12 20 28 5', '#W en-US 0 300 12 40 28 Ja',
  ].join('\r\n');
  const r = parseOcrOutput(out);
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.languages, ['ar', 'en-US']);
  assert.equal(r.data.language, 'ar');
  assert.equal(r.data.text, 'حل 2x = 5');
  assert.deepEqual(r.data.words.map((w) => w.lang), ['ar', 'en', 'en', 'en']);
  // the one-off script runs both engines and tags every word with its language
  const s = ocrScript('C:\\x.png', { words: true });
  assert.ok(s.includes("Language]::new('ar')") && s.includes("'en-US'") && s.includes('#LANGS') && s.includes("'#W ' + $tag"));
  assert.ok(!ocrScript('C:\\x.png').includes('#W'));
});

test('numbered lines: ids top to bottom, picture pixels, and the hint Claude reads', () => {
  const lines = numberLines([W(0, 200, 400, 100, 40, 'ثاني'), W(1, 200, 100, 100, 40, 'أول')], { scale: 2 });
  assert.deepEqual(lines.map((l) => [l.id, l.text]), [['L1', 'أول'], ['L2', 'ثاني']]);
  assert.deepEqual(lines[0].rect, { x: 100, y: 50, w: 50, h: 20 });
  assert.equal(linesHint(lines), 'L1 [ar] (100,50 50×20) أول\nL2 [ar] (100,200 50×20) ثاني');
});

test('resolveTarget: ids, ranges, «السطر الثاني», «اخر سطر», «المعادلة الثانية», «العنوان», a few words', () => {
  const r = (y) => ({ x: 100, y, w: 300, h: 30 });
  const lines = [
    { id: 'L1', text: 'المعادلات الخطية', rect: r(10), lang: 'ar', title: true },
    { id: 'L2', text: 'حل المعادلة التالية', rect: r(60), lang: 'ar' },
    { id: 'L3', text: '2x + 3 = 11', rect: r(110), lang: 'math' },
    { id: 'L4', text: 'س - ٤ = ٧', rect: r(160), lang: 'math' },
    { id: 'L5', text: 'تمرين منزلي', rect: r(210), lang: 'ar' },
  ];
  assert.deepEqual(resolveTarget(lines, 'L3').ids, ['L3']);
  const range = resolveTarget(lines, 'L2-L4');
  assert.deepEqual(range.ids, ['L2', 'L3', 'L4']);
  assert.deepEqual(range.rect, { x: 100, y: 60, w: 300, h: 130 });
  assert.deepEqual(resolveTarget(lines, 'السطر الثاني').ids, ['L2']);
  assert.deepEqual(resolveTarget(lines, 'ثاني سطر').ids, ['L2']);
  assert.deepEqual(resolveTarget(lines, 'آخر سطر').ids, ['L5']);
  assert.deepEqual(resolveTarget(lines, 'السطر ٣').ids, ['L3']);
  assert.deepEqual(resolveTarget(lines, 'المعادلة').ids, ['L3']);
  assert.deepEqual(resolveTarget(lines, 'المعادلة الثانية').ids, ['L4']);
  assert.deepEqual(resolveTarget(lines, 'آخر معادلة').ids, ['L4']);
  assert.deepEqual(resolveTarget(lines, 'العنوان').ids, ['L1']);
  assert.deepEqual(resolveTarget(lines, 'تمرين').ids, ['L5']);
  assert.equal(resolveTarget(lines, 'السطر العاشر'), null);
  assert.equal(resolveTarget(lines, 'غيمة'), null);
  assert.equal(resolveTarget([], 'L1'), null);
  assert.deepEqual(resolveTarget(lines, 'L1', { padding: 4 }).rect, { x: 96, y: 6, w: 308, h: 38 });
});

test('officeRects: a slide show is centred with bars; the Windows scale is found; the normal view uses PowerPoint pixels', () => {
  const shapes = [
    { text: 'العنوان', title: true, left: 0, top: 0, width: 960, height: 100, paras: [{ text: 'العنوان', left: 100, top: 20, width: 760, height: 60 }] },
    { text: 'سطر ١\rسطر ٢', left: 50, top: 150, width: 860, height: 300, paras: [{ text: 'سطر ١', left: 60, top: 160, width: 400, height: 40 }, { text: 'سطر ٢', left: 60, top: 210, width: 400, height: 40 }] },
    { text: 'بدون فقرات', left: 50, top: 500, width: 200, height: 20 },
  ];
  // 4:3 slide (960×720 pt) shown on a 1920×1080 screen at 100%: 1440 points wide window = 1920 px
  const show = officeRects({ slideW: 960, slideH: 720, inShow: true, window: { left: 0, top: 0, width: 1440, height: 810 }, shapes }, { dpi: 96, screen: { width: 1920, height: 1080 } });
  assert.deepEqual(show.frame, { x: 240, y: 0, w: 1440, h: 1080 }, 'bars left and right');
  assert.deepEqual(show.lines[0], { text: 'العنوان', rect: { x: 390, y: 30, w: 1140, h: 90 }, title: true });
  assert.equal(show.lines.length, 4);
  // 150% Windows scale: the same window in points, the screen is 2880 px wide
  const hi = officeRects({ slideW: 960, slideH: 540, inShow: true, window: { left: 0, top: 0, width: 1440, height: 810 }, shapes }, { dpi: 144, screen: { width: 2880, height: 1620 } });
  assert.deepEqual(hi.frame, { x: 0, y: 0, w: 2880, h: 1620 });
  // a PC where PowerPoint's points do not follow the scale: the reading that fits the screen wins
  const lo = officeRects({ slideW: 960, slideH: 540, inShow: true, window: { left: 0, top: 0, width: 2160, height: 1215 }, shapes }, { dpi: 144, screen: { width: 2880, height: 1620 } });
  assert.deepEqual(lo.frame, { x: 0, y: 0, w: 2880, h: 1620 });
  // normal view: the slide's corners in screen pixels from PowerPoint
  const ed = officeRects({ slideW: 960, slideH: 540, inShow: false, edit: { x0: 300, y0: 200, x1: 1260, y1: 740 }, shapes });
  assert.deepEqual(ed.frame, { x: 300, y: 200, w: 960, h: 540 });
  assert.deepEqual(ed.lines[1].rect, { x: 360, y: 360, w: 400, h: 40 });
  assert.equal(officeRects({ slideW: 0, shapes }), null);
  assert.equal(officeRects({ slideW: 960, slideH: 540, inShow: false, shapes }), null, 'no place on the screen known');
  // → numbered picture lines, the title first
  const pic = officeLines(ed.lines, (x, y) => ({ x: Math.round(x / 2), y: Math.round(y / 2) }));
  assert.equal(pic[0].id, 'L1');
  assert.equal(pic[0].title, true);
  assert.equal(pic[0].source, 'ppt');
  assert.deepEqual(pic[1].rect, { x: 180, y: 180, w: 200, h: 20 });
});

test('screenHash and the cache: the same screen hashes the same, a changed word changes it', () => {
  const w = 320; const h = 180;
  const a = new Uint8Array(w * h * 4).fill(255);
  const b = Uint8Array.from(a);
  for (let y = 40; y < 52; y += 1) for (let x = 100; x < 108; x += 1) { const i = (y * w + x) * 4; b[i] = 0; b[i + 1] = 0; b[i + 2] = 0; }
  assert.equal(screenHash(a, w, h), screenHash(Uint8Array.from(a), w, h));
  assert.notEqual(screenHash(a, w, h), screenHash(b, w, h));
  assert.equal(screenHash(null, 1, 1), '');
  const c = new LruCache(2);
  c.set('a', 1); c.set('b', 2); c.get('a'); c.set('c', 3);
  assert.equal(c.get('b'), undefined, 'the least used went');
  assert.equal(c.get('a'), 1);
});

test('upscaling: small letters are enlarged up to 3×, within the engine limit', () => {
  assert.equal(upscaleFor(400, 100, { medianH: 10 }), 3);
  assert.equal(upscaleFor(400, 100, { medianH: 20 }), 2);
  assert.equal(upscaleFor(400, 100, { medianH: 40 }), 1);
  assert.equal(upscaleFor(1800, 300, { maxDim: 4000 }), 2);
  assert.equal(upscaleFor(3000, 300, { maxDim: 4000 }), 1);
  assert.equal(medianHeight([{ h: 10 }, { h: 30 }, { h: 12 }]), 12);
  assert.equal(medianHeight([]), 0);
});

// ---------------------------------------------------------------- Claude's tools with a fake context

function toolCtx(extra = {}) {
  const calls = [];
  const ctx = {
    calls,
    run: async (a) => { calls.push(['run', a]); return { ok: true, data: { index: 4, count: 12, inShow: true } }; },
    look: async () => ({ ok: true }), find: async () => ({ ok: true, boxes: [] }),
    screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x: x * 2, y: y * 2 }), boxToOverlay: (b) => ({ x: b.x * 2, y: b.y * 2, w: b.w * 2, h: b.h * 2 }), size: () => ({ width: 1568, height: 882 }), pictureScale: () => 1 },
    ui: async (k, p) => { calls.push(['ui', k, p]); return { ok: true }; },
    snap: async (r, o) => { calls.push(['snap', r, o]); return { ok: true, image: 'data:image/png;base64,AA', rect: { x: 1, y: 2, w: 3, h: 4 } }; },
    read: async () => ({
      ok: true, source: 'ppt', slide: { index: 3, count: 12, title: 'المعادلات', notes: 'تذكير: اسأل أحمد', inShow: true },
      lines: [{ id: 'L1', text: 'المعادلات', rect: { x: 10, y: 10, w: 200, h: 40 }, lang: 'ar', source: 'ppt', title: true }, { id: 'L2', text: '2x + 3 = 11', rect: { x: 10, y: 80, w: 200, h: 40 }, lang: 'math', source: 'ppt' }],
    }),
    resolve: async (spec) => (spec === 'غيمة' ? { ok: false, error: 'not_found' } : { ok: true, rect: { x: 10, y: 80, w: 200, h: 40 }, ids: ['L2'], text: '2x + 3 = 11', source: 'ppt' }),
    sleep: async () => {}, log: () => {},
    ...extra,
  };
  const tools = Object.fromEntries(khalfounTools(ctx).map((t) => [t.name, t]));
  return { ctx, tools, calls };
}

test('read_screen: numbered lines for Claude; the speaker notes are marked for Claude only', async () => {
  const { tools, calls } = toolCtx();
  const r = await tools.read_screen.handler({});
  const t = r.content[0].text;
  assert.match(t, /الشريحة 3 من 12/);
  assert.match(t, /<speaker_notes[^>]*لا تكتبها/);
  assert.match(t, /L2 \[math\] \(10,80 200×40\) 2x \+ 3 = 11/);
  assert.equal(calls.length, 0, 'reading draws nothing on the screen');
  const { tools: t2 } = toolCtx({ read: async () => ({ ok: true, source: 'ocr', languages: ['en-US'], lines: [] }) });
  assert.match((await t2.read_screen.handler({})).content[0].text, /قارئ العربي مو مثبت/);
});

test('point_at: the right drawing for each style, at the line\'s place', async () => {
  const { tools, calls } = toolCtx();
  await tools.point_at.handler({ target: 'المعادلة', style: 'highlight' });
  assert.deepEqual(calls.at(-1), ['ui', 'ink', { op: 'mark', boxes: [{ x: 20, y: 160, w: 400, h: 80 }], mark: 'highlight', color: 'yellow' }]);
  await tools.point_at.handler({ target: 'L2', style: 'arrow' });
  assert.deepEqual(calls.at(-1), ['ui', 'mark', { kind: 'arrow', rect: { x: 20, y: 160, w: 400, h: 80 }, seconds: 4 }]);
  await tools.point_at.handler({ target: 'L2', style: 'spotlight' });
  assert.equal(calls.at(-1)[2].kind, 'spotlight');
  assert.equal(calls.at(-1)[2].seconds, 8);
  await tools.point_at.handler({ target: 'L2', style: 'zoom', seconds: 5 });
  assert.equal(calls.at(-2)[0], 'snap');
  assert.equal(calls.at(-1)[2].effect, 'zoom');
  const miss = await tools.point_at.handler({ target: 'غيمة', style: 'circle' });
  assert.equal(miss.isError, true);
  assert.match(miss.content[0].text, /read_screen/);
});

test('slide tool: one checked action; question_board takes lines and enlarges a small crop', async () => {
  const { tools, calls } = toolCtx();
  const r = await tools.slide.handler({ action: 'next' });
  assert.deepEqual(calls.at(-1), ['run', { type: 'slide', params: { action: 'next' } }]);
  assert.match(r.content[0].text, /الشريحة 4 من 12/);
  await tools.slide.handler({ action: 'goto', n: 7 });
  assert.deepEqual(calls.at(-1)[1].params, { action: 'goto', n: 7 });
  assert.equal((await tools.slide.handler({ action: 'goto' })).isError, true);
  await tools.question_board.handler({ lines: 'L2' });
  const snap = calls.find((c) => c[0] === 'snap' && c[2]?.minWidth);
  assert.deepEqual(snap[1], { x: 2, y: 72, w: 216, h: 56 });
  assert.equal(snap[2].minWidth, 1400);
  assert.equal(calls.at(-1)[1], 'qboard');
});

// ---------------------------------------------------------------- the slide action, checked twice

test('slide action: shape check, risk, PowerPoint first and its keys when PowerPoint is not there', async () => {
  assert.equal(validateAction({ type: 'slide', params: { action: 'next' } }), null);
  assert.equal(validateAction({ type: 'slide', params: { action: 'goto', n: 3 } }), null);
  assert.equal(validateAction({ type: 'slide', params: { action: 'goto' } }), 'bad_slide');
  assert.equal(validateAction({ type: 'slide', params: { action: 'goto', n: 1.5 } }), 'bad_slide');
  assert.equal(validateAction({ type: 'slide', params: { action: 'rm -rf' } }), 'bad_slide');
  assert.equal(ACTION_RISK.slide, 'system');
  assert.equal(decide({ type: 'slide', params: { action: 'next' } }, { level: 2 }).allowed, true);
  assert.equal(decide({ type: 'slide', params: { action: 'next' } }, { level: 1 }).allowed, false);
  const keys = [];
  let com = { ok: true, data: { index: 2, count: 9, inShow: true } };
  const shows = [];
  const ex = createExecutor({
    platform: { pressKey: async (k) => { keys.push(k); return { ok: true }; } },
    getSettings: () => ({ level: 2 }),
    office: { slideShow: async (p) => { shows.push(p); return com; } },
    activeWindow: async () => ({ ok: true, data: { process: 'POWERPNT', title: 'عرض' } }),
  });
  assert.deepEqual(await ex.run({ type: 'slide', params: { action: 'next' } }), com);
  assert.deepEqual(keys, []);
  com = { ok: false, error: 'no_office' };
  const r = await ex.run({ type: 'slide', params: { action: 'prev' } });
  assert.equal(r.ok, true);
  assert.equal(r.data.by, 'keys');
  assert.deepEqual(keys, ['prev_slide']);
  assert.equal((await ex.run({ type: 'slide', params: { action: 'goto', n: 4 } })).ok, false, 'no key can go to a number');
  // «الشريحة الجاية» (a key) with PowerPoint in front: PowerPoint itself moves
  com = { ok: true, data: { index: 3, count: 9 } };
  keys.length = 0; shows.length = 0;
  await ex.run({ type: 'press_key', params: { key: 'next_slide' } });
  assert.deepEqual(shows.at(-1), { action: 'next' });
  assert.deepEqual(keys, []);
  // a PDF in front: the key as before
  const ex2 = createExecutor({
    platform: { pressKey: async (k) => { keys.push(k); return { ok: true }; } }, getSettings: () => ({ level: 2 }),
    office: { slideShow: async () => { throw new Error('must not be called'); } },
    activeWindow: async () => ({ ok: true, data: { process: 'msedge', title: 'درس.pdf' } }),
  });
  await ex2.run({ type: 'press_key', params: { key: 'next_slide' } });
  assert.deepEqual(keys, ['next_slide']);
});

// ---------------------------------------------------------------- Khalfoun out of his own screen pictures

test('captureHide: opacity by default; protect only on Windows, only around the capture', async () => {
  assert.equal(captureHideMode(undefined, 'win32'), 'opacity');
  assert.equal(captureHideMode('auto', 'win32'), 'opacity', 'auto waits for its self-test');
  assert.equal(captureHideMode('protect', 'win32'), 'protect');
  assert.equal(captureHideMode('protect', 'linux'), 'opacity');
  const log = [];
  const fakeWin = (failProtect = false) => ({
    isDestroyed: () => false,
    setOpacity: (v) => log.push(`opacity ${v}`),
    setContentProtection: (v) => { if (failProtect) throw new Error('no'); log.push(`protect ${v}`); },
  });
  let mode = 'opacity';
  let w = fakeWin();
  const hide = createHider({ win: () => w, mode: () => mode, platform: 'win32', sleep: async () => {}, log: () => {} });
  assert.equal(await hide(async () => { log.push('capture'); return 7; }), 7);
  assert.deepEqual(log.splice(0), ['opacity 0', 'capture', 'opacity 1']);
  mode = 'protect';
  await hide(async () => { log.push('capture'); });
  assert.deepEqual(log.splice(0), ['protect true', 'capture', 'protect false'], 'never left on');
  await assert.rejects(hide(async () => { throw new Error('boom'); }));
  assert.deepEqual(log.splice(0), ['protect true', 'protect false'], 'turned off even when the capture fails');
  w = fakeWin(true);
  await hide(async () => { log.push('capture'); });
  assert.deepEqual(log.splice(0), ['opacity 0', 'capture', 'opacity 1'], 'protection refused → the blink');
  w = null;
  assert.equal(await hide(async () => 5), 5);
});

// ---------------------------------------------------------------- the eyes: PowerPoint first, else OCR

function fakeEyes({ process = 'POWERPNT', slide = null, ocr = '' } = {}) {
  const display = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0 }, scaleFactor: 1 };
  const shot = {
    isEmpty: () => false, getSize: () => ({ width: 1920, height: 1080 }), toBitmap: () => new Uint8Array(64 * 36 * 4),
    toJPEG: () => Buffer.from([1]), toPNG: () => Buffer.from([1]), resize: () => shot, crop: () => shot,
  };
  let captures = 0;
  const eyes = createEyes({
    platform: 'win32',
    electron: { screen: { getPrimaryDisplay: () => display, getCursorScreenPoint: () => ({ x: 0, y: 0 }) }, desktopCapturer: { getSources: async () => { captures += 1; return [{ display_id: '1', thumbnail: shot }]; } } },
    hideWhile: (fn) => fn(),
    activeWindow: async () => ({ process, title: 'x' }),
    slideRead: slide ? async () => slide : undefined,
    hands: { call: async (op) => (op === 'ocr' ? { ok: true, data: ocr } : { ok: true, data: { langs: ['ar', 'en-US'], max: 10000 } }) },
    log: () => {},
  });
  return { eyes, captures: () => captures };
}

test('eyes.read: PowerPoint in front → its own text, no screenshot; the slide elsewhere → OCR', async () => {
  const slide = {
    ok: true, data: {
      inShow: true, slideW: 960, slideH: 540, index: 2, count: 5, title: 'المعادلات', notes: 'للمعلم فقط',
      window: { left: 0, top: 0, width: 1440, height: 810 },
      shapes: [{ text: 'المعادلات', title: true, left: 0, top: 0, width: 960, height: 80, paras: [{ text: 'المعادلات', left: 300, top: 20, width: 360, height: 50 }] },
        { text: '2x = 8', left: 100, top: 200, width: 400, height: 60, paras: [{ text: '2x = 8', left: 100, top: 200, width: 400, height: 60 }] }],
    },
  };
  const { eyes, captures } = fakeEyes({ slide });
  const t = await eyes.read();
  assert.equal(t.source, 'ppt');
  assert.equal(captures(), 0, 'no picture taken');
  assert.equal(t.slide.notes, 'للمعلم فقط');
  assert.equal(t.lines[1].lang, 'math');
  // 1920×1080 → picture 1430×804 (scale ≈1.3427): 2x = 8 is at (200,400) px
  assert.ok(Math.abs(t.lines[1].rect.x - 149) <= 1 && Math.abs(t.lines[1].rect.y - 298) <= 1, JSON.stringify(t.lines[1].rect));
  const hit = await eyes.resolve('المعادلة');
  assert.equal(hit.ok, true);
  assert.deepEqual(hit.ids, ['L2']);
  // the show is on the projector (second screen): its text cannot be placed here → OCR
  const far = { ok: true, data: { ...slide.data, window: { left: 1440, top: 0, width: 1440, height: 810 } } };
  const ocr = '#LANG ar\n#LANGS ar en-US\nحل\n#W ar 0 900 100 60 40 حل\n#W en-US 0 700 100 150 40 x+1=2\n';
  const e2 = fakeEyes({ slide: far, ocr });
  const t2 = await e2.eyes.read();
  assert.equal(t2.source, 'ocr');
  assert.equal(e2.captures(), 1);
  assert.equal(t2.lines[0].text, 'حل x+1=2');
});

// ---------------------------------------------------------------- the voice, at once

test('voice: presenting phrases are understood here; single words still go to «حط دايرة على كلمة…»', () => {
  assert.deepEqual(presentCommand('اقرأ الشريحة'), { op: 'read' });
  assert.deepEqual(presentCommand('يا خلفون اقرا لنا الشريحه'), { op: 'read' });
  assert.deepEqual(presentCommand('اقرأ اللي على الشاشة'), { op: 'read' });
  assert.deepEqual(presentCommand('اشرح الشريحة'), { op: 'explain' });
  assert.deepEqual(presentCommand('اشرح لنا هالشريحة'), { op: 'explain' });
  assert.deepEqual(presentCommand('ظلل السطر الثاني'), { op: 'mark', style: 'highlight', target: 'السطر الثاني' });
  assert.deepEqual(presentCommand('ظلّل آخر سطر'), { op: 'mark', style: 'highlight', target: 'اخر سطر' });
  assert.deepEqual(presentCommand('حط سهم على المعادلة'), { op: 'mark', style: 'arrow', target: 'المعادله' });
  assert.deepEqual(presentCommand('حط سهم على المعادلة الثانية'), { op: 'mark', style: 'arrow', target: 'المعادله الثانيه' });
  assert.deepEqual(presentCommand('حط خط تحت السطر الأول'), { op: 'mark', style: 'underline', target: 'السطر الاول' });
  assert.deepEqual(presentCommand('حط دائرة على السطر الثالث'), { op: 'mark', style: 'circle', target: 'السطر الثالث' });
  assert.deepEqual(presentCommand('سلط الضوء على العنوان'), { op: 'mark', style: 'spotlight', target: 'العنوان' });
  assert.deepEqual(presentCommand('كبر المعادلة'), { op: 'mark', style: 'zoom', target: 'المعادله' });
  for (const t of ['حط دايرة على كلمة الماء', 'الشريحة الجاية', 'التالي', 'اقرأ', 'ظلل', 'اشرح لي الكسور', 'حل المعادلة ٢س + ٣ = ١١']) assert.equal(presentCommand(t), null, t);
  assert.deepEqual(cleanPresent({ op: 'mark', style: 'arrow', target: ' المعادله ' }), { op: 'mark', style: 'arrow', target: 'المعادله' });
  assert.equal(cleanPresent({ op: 'mark', style: 'explode', target: 'x' }), null);
  assert.equal(cleanPresent({ op: 'run' }), null);
  assert.equal(cleanPresent({ op: 'mark', style: 'arrow', target: 'x'.repeat(61) }), null);
  // read aloud: the title once, then the lines; the speaker notes are never said
  const said = spokenText({ source: 'ppt', slide: { title: 'المعادلات', notes: 'سر' }, lines: [{ text: 'المعادلات', title: true }, { text: 'حل ٢س = ٨' }] });
  assert.equal(said, 'المعادلات\nحل ٢س = ٨');
  assert.ok(spokenText({ lines: [{ text: 'كلمة '.repeat(300) }] }).length <= 701);
});

test('corpus: the next and previous slide stay the slide keys (done through PowerPoint when it is in front)', () => {
  for (const [t, key] of [['الشريحة الجاية', 'next_slide'], ['الشريحة اللي بعدها', 'next_slide'], ['الشريحة السابقة', 'prev_slide'], ['يا خلفون الشريحة اللي قبلها', 'prev_slide']]) {
    const r = recognize(t);
    assert.equal(r?.intent, 'key', t);
    assert.equal(r.slots?.key, key, t);
  }
});

test('question board picture: fills the page width and ＋ / － really change it (review E3)', () => {
  assert.deepEqual(qboardImageSize(1), { width: '78vw', height: 'auto', maxWidth: '96vw', maxHeight: '56vh' });
  assert.equal(qboardImageSize(1.2).width, '94vw');
  assert.equal(qboardImageSize(0.6).width, '47vw');
  assert.equal(qboardImageSize(99).width, '96vw');
});

test('the page files changed for presenting parse (a duplicate name once stopped the whole page)', async () => {
  const { execFileSync } = await import('node:child_process');
  for (const f of ['src/renderer/overlay.js', 'src/renderer/question-board.js', 'src/renderer/signs.js', 'src/renderer/bridge.js', 'src/core/present.js', 'src/core/screen-text.js']) {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  }
});
