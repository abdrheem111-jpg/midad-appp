// Khalfoun 3.33 «يفهم هذا»: «هذا» from the moment it was said (pen and finger first), a pen
// circle / line / arrow as the strongest pointing, and «اللي قلته قبل شوي» from Khalfoun's words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PointerTrail, momentOf } from '../src/core/pointer-trail.js';
import { strokeShape } from '../src/core/stroke-shape.js';
import { SaidRefs, pointsAtSaid } from '../src/core/said-refs.js';
import { parseDeixis, resolveDeixis } from '../src/core/deixis.js';
import { buildScreenState } from '../src/core/screen-state.js';
import { TEXTBOOK_OCR, TEXTBOOK_FIGURE } from './fixtures/screen-pages.js';

const page = () => buildScreenState({ ocr: TEXTBOOK_OCR, figures: [TEXTBOOK_FIGURE] });
const NOW = 2_000_000;

test('«هذا» is roughly when it was said, by its place among the words', () => {
  const at = momentOf('حل هذي المعادلة لو سمحت', 10_000, 2000);
  assert.ok(at > 8000 && at < 9200, String(at));
  assert.equal(momentOf('افتح الكتاب', 10_000, 2000), 10_000);
});

test('the pointer trail: where he rested around the moment, the pen before the mouse', () => {
  const tr = new PointerTrail();
  for (let t = 0; t <= 1000; t += 50) tr.add(300, 300, 'mouse', NOW - 3000 + t);
  for (let t = 0; t <= 700; t += 50) tr.add(1050, 225, 'pen', NOW - 1200 + t, true);
  for (let t = 0; t <= 400; t += 50) tr.add(100, 700, 'mouse', NOW + t); // he moved away while talking on
  const p = tr.at(NOW - 900);
  assert.equal(p.type, 'pen');
  assert.equal(p.x, 1050);
  // the old points go after 10 seconds
  tr.add(0, 0, 'mouse', NOW + 20_000);
  assert.equal(tr.points.length, 1);
});

test('«هذي المعادلة» said while the pen rested on the first one, though the mouse is now elsewhere', () => {
  const s = page();
  const tr = new PointerTrail();
  for (let t = 0; t <= 800; t += 50) tr.add(1060, 226, 'pen', NOW - 1500 + t, true);
  const r = resolveDeixis(parseDeixis('هذي المعادلة'), s, { cursor: tr.at(NOW - 1200), now: NOW });
  assert.equal(r.item.text, '٢س + ٣ = ١١');
});

test('pen shapes: a circle around, a line under, an arrow at, and a scribble', () => {
  const circle = Array.from({ length: 40 }, (_, i) => [1065 + 95 * Math.cos((i / 39) * 2 * Math.PI), 227 + 22 * Math.sin((i / 39) * 2 * Math.PI)]);
  assert.equal(strokeShape(circle).shape, 'circle');
  const under = Array.from({ length: 20 }, (_, i) => [990 + i * 8, 330]);
  const u = strokeShape(under);
  assert.equal(u.shape, 'underline');
  assert.ok(u.box.y < 330 && u.box.y + u.box.h <= 330);
  const shaft = Array.from({ length: 20 }, (_, i) => [600 + i * 15, 400]);
  const head = [[870, 390], [880, 385], [885, 400], [880, 412], [872, 408]];
  const a = strokeShape([...shaft, ...head]);
  assert.equal(a.shape, 'arrow');
  assert.ok(a.box.x > 880, 'the box is ahead of the tip');
  assert.equal(strokeShape([[0, 0], [1, 1], [2, 2]]), null);
});

test('a circle drawn with the pen beats the mouse resting elsewhere', () => {
  const s = page();
  const circle = Array.from({ length: 40 }, (_, i) => [1065 + 95 * Math.cos((i / 39) * 2 * Math.PI), 327 + 22 * Math.sin((i / 39) * 2 * Math.PI)]);
  const ink = { ...strokeShape(circle), at: NOW - 2000 };
  const r = resolveDeixis(parseDeixis('اشرح هذي'), s, { ink, cursor: { x: 300, y: 450, dwellMs: 900, at: NOW }, now: NOW });
  assert.equal(r.item.id, 'm2');
  assert.ok(r.via.includes('ink'));
});

test('«اللي قلته قبل شوي»: the newest item Khalfoun named; «الثاني اللي ذكرته» by order', () => {
  const s = page();
  const said = new SaidRefs();
  assert.equal(pointsAtSaid('اشرح اللي قلته قبل شوي مرة ثانية'), true);
  assert.equal(pointsAtSaid('افتح الكتاب'), false);
  said.heard('نبدأ بالسؤال ١، وبعدين السؤال ٢.', s.items, NOW - 60_000);
  said.heard('شوفوا السؤال ٣ والشكل المجاور', s.items, NOW - 10_000);
  assert.equal(said.resolve('اشرح اللي قلته قبل شوي', NOW).id, 'q3');
  said.heard('حلينا السؤال ١ والسؤال ٢', s.items, NOW - 5000);
  assert.equal(said.resolve('ارجع للثاني اللي ذكرته', NOW).id, 'q2');
  assert.equal(said.resolve('اللي شرحته', NOW + 20 * 60_000), null, 'too long ago');
});
