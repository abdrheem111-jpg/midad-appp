// 3.20 the screen watch (main): cheapest first with fake system parts — PowerPoint without a
// picture, a browser's own text through UIA with the selection, OCR only after the screen is calm
// and only of the part that changed; off Windows it says unsupported.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createScreenWatch, parseUiText } from '../src/main/screen-watch.js';
import { screenMap } from '../src/main/brain/eyes.js';

const display = { bounds: { x: 0, y: 0, width: 1366, height: 768 }, workArea: { x: 0, y: 0 }, scaleFactor: 1 };
function shot(w, h, paint = []) {
  const buf = Buffer.alloc(w * h * 4, 245);
  for (const r of paint) for (let y = r.y; y < r.y + r.h; y += 1) for (let x = r.x; x < r.x + r.w; x += 1) { const i = (y * w + x) * 4; buf[i] = buf[i + 1] = buf[i + 2] = 10; }
  return { getSize: () => ({ width: w, height: h }), toBitmap: () => buf };
}
function fakes() {
  const calls = [];
  const world = { proc: 'msedge', title: 'كتاب.pdf', paint: [], uia: '', ocr: [] };
  const eyes = {
    current: () => screenMap(display),
    glance: async ({ small } = {}) => { calls.push(small ? 'glance-small' : 'glance-full'); return { shot: small ? shot(341, 192, world.paint) : shot(10, 10), map: screenMap(display) }; },
    ocrLines: async (_g, region) => { calls.push(region ? `ocr-region` : 'ocr-full'); return region ? world.ocr.filter((l) => l.box.y >= region.y && l.box.y <= region.y + region.h) : world.ocr; },
    read: async () => { calls.push('ppt'); return { ok: true, source: 'ppt', slide: { index: 2, count: 8 }, lines: [{ text: 'الكسور', rect: { x: 300, y: 100, w: 400, h: 60 }, title: true }, { text: '١/٢ = ٢/٤', rect: { x: 400, y: 250, w: 200, h: 40 } }] }; },
  };
  const hands = { call: async (op) => { calls.push(op); return world.uia ? { ok: true, data: world.uia } : { ok: false, error: 'unsupported' }; } };
  let t = 1000;
  const w = createScreenWatch({ eyes, hands, platform: 'win32', activeWindow: async () => ({ process: `${world.proc}.exe`, title: world.title }), now: () => (t += 500) });
  return { w, world, calls };
}

test('parseUiText: lines and the selection; junk rows dropped', () => {
  const r = parseUiText('L\tحل المعادلة\t100,200,300,30\nS\t٢س + ٣\t150,240,80,28\nL\tbad\t1,2,x,4\nZ\tq\t1,1,1,1');
  assert.equal(r.lines.length, 1);
  assert.equal(r.selection.text, '٢س + ٣');
});

test('off Windows: unsupported, nothing captured', async () => {
  const w = createScreenWatch({ eyes: {}, activeWindow: async () => null, platform: 'linux' });
  assert.deepEqual(await w.get(), { ok: false, error: 'unsupported' });
});

test('PowerPoint in front: its own text, no picture, the slide change is a change', async () => {
  const { w, world, calls } = fakes();
  world.proc = 'POWERPNT';
  const r = await w.get();
  assert.equal(r.state.source, 'ppt');
  assert.equal(r.state.slide.index, 2);
  assert.ok(r.state.items.every((i) => i.ob), 'overlay boxes added');
  assert.deepEqual(calls, ['ppt']);
  assert.equal(r.state.changes.length, 1);
});

test('a browser page: the document\'s own text through UIA with the selection; no OCR', async () => {
  const { w, world, calls } = fakes();
  world.uia = 'L\tالدرس الثالث\t700,60,400,40\nL\t١) حل المعادلة\t800,180,300,26\nL\t٢س + ٣ = ١١\t900,214,170,26\nS\t٢س + ٣ = ١١\t900,214,170,26';
  const r = await w.get();
  assert.equal(r.state.source, 'uia');
  assert.equal(r.state.selection.text, '٢س + ٣ = ١١');
  assert.ok(r.state.items.some((i) => i.id === 'q1'));
  assert.ok(!calls.includes('ocr-full') && !calls.includes('ocr-region'), calls.join(','));
});

test('a program without text: OCR of all at first, then only the changed part once the screen is calm; Khalfoun\'s own drawings ignored', async () => {
  const { w, world, calls } = fakes();
  world.proc = 'geogebra';
  world.ocr = [{ text: '١) حل', box: { x: 800, y: 100, w: 200, h: 26 }, source: 'ocr' }];
  await w.get({ maxAge: 0 });
  assert.ok(calls.includes('ocr-full'));
  calls.length = 0;
  // nothing changed → nothing read
  await w.get({ maxAge: 0 });
  assert.deepEqual(calls, ['glance-small']);
  // a new exercise appears at the bottom, and Khalfoun drew on the top left
  world.paint = [{ x: 150, y: 120, w: 120, h: 20 }, { x: 5, y: 5, w: 40, h: 30 }];
  world.ocr.push({ text: '٢) أوجد', box: { x: 640, y: 500, w: 300, h: 26 }, source: 'ocr' });
  calls.length = 0;
  const moving = await w.get({ maxAge: 0, own: [{ x: 0, y: 0, w: 200, h: 150 }] });
  assert.equal(moving.moving, true, 'still moving: not read yet');
  assert.deepEqual(calls, ['glance-small']);
  calls.length = 0;
  const calm = await w.get({ maxAge: 0 });
  assert.ok(calls.includes('ocr-region') && !calls.includes('ocr-full'), calls.join(','));
  assert.deepEqual(calm.state.items.filter((i) => i.kind === 'exercise').map((i) => i.id), ['q1', 'q2']);
  assert.ok(calm.state.changes.length >= 1);
  assert.ok(calm.state.changes.every((c) => c.box.y > 300), 'Khalfoun\'s own drawing is not a change');
});
