// 3.20 explaining on the page itself: steps by item id are planned on the real boxes; notes go
// in free margins (never over the page's text, Khalfoun or each other); arrows reach their target.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planOnScreen, findTarget, placeNote, noteSize, roughEllipsePath, arrowPath } from '../src/core/on-screen-plan.js';
import { buildScreenState, restoreNames } from '../src/core/screen-state.js';
import { overlapRatio } from '../src/core/screen-text.js';
import { TEXTBOOK_OCR, TEXTBOOK_FIGURE } from './fixtures/screen-pages.js';

const state = () => { const s = buildScreenState({ ocr: TEXTBOOK_OCR, figures: [TEXTBOOK_FIGURE] }); s.items.forEach((i) => { i.ob = { ...i.box }; }); return s; };

test('targets: by id, by the teacher\'s words, or by a few words of the text', () => {
  const s = state();
  assert.equal(findTarget(s, 'q2').id, 'q2');
  assert.equal(findTarget(s, 'السؤال الثالث').id, 'q3');
  assert.equal(findTarget(s, 'الشكل').id, 'f1');
  assert.equal(findTarget(s, 'الطول ٨ سم').kind, 'paragraph');
  assert.equal(findTarget(s, 'q9'), null);
});

test('a full explanation: circle the exercise, underline the givens with a note, an arrow to the figure, numbers', () => {
  const s = state();
  const keep = [{ x: 40, y: 560, w: 200, h: 200 }]; // Khalfoun and his bubble
  const { ops, missing } = planOnScreen([
    { op: 'circle', target: 'q3', say: 'شوفوا السؤال الثالث' },
    { op: 'underline', target: 'p2', text: 'المعطيات: الطول والعرض', say: 'هذي المعطيات' },
    { op: 'arrow', target: 'f1', text: 'هذا المستطيل', say: 'وهذا الشكل' },
    { op: 'number', target: 'm1' }, { op: 'number', target: 'm2' },
    { op: 'circle', target: 'q42' },
  ], s, { keepClear: keep, view: { w: 1366, h: 768 } });
  assert.deepEqual(missing, ['q42']);
  assert.deepEqual(ops.map((o) => o.op), ['circle', 'underline', 'arrow', 'number', 'number']);
  assert.ok(ops[0].path.startsWith('M'));
  assert.deepEqual(ops[0].rect, s.items.find((i) => i.id === 'q3').ob);
  const notes = ops.filter((o) => o.note).map((o) => o.note);
  assert.equal(notes.length, 2);
  for (const n of notes) {
    for (const it of s.items.filter((i) => !i.in)) assert.ok(overlapRatio(n, it.ob) < 0.05, `note over ${it.id}: ${JSON.stringify(n)}`);
    assert.ok(overlapRatio(n, keep[0]) < 0.05, 'note over Khalfoun');
    assert.ok(n.x >= 0 && n.y >= 0 && n.x + n.w <= 1366 && n.y + n.h <= 768);
  }
  assert.ok(overlapRatio(notes[0], notes[1]) < 0.02, 'notes over each other');
  const a = ops[2].arrow;
  const f = s.items.find((i) => i.id === 'f1').ob;
  assert.ok(a.to.x >= f.x - 5 && a.to.x <= f.x + f.w + 5 && a.to.y >= f.y - 5 && a.to.y <= f.y + f.h + 5, 'the arrow reaches the figure');
  assert.deepEqual(ops.slice(3).map((o) => o.num), [1, 2]);
  assert.ok(ops.every((o) => o.ms >= 1100 && o.ms <= 7000));
});

test('notes are rewritten on the PC (students\' names come back) and connect needs both ends', () => {
  const s = state();
  const { ops } = planOnScreen([{ op: 'note', target: 'q1', text: 'طالب 1 حلها صح' }, { op: 'connect', target: 'm1', to: 'q2' }, { op: 'connect', target: 'm1', to: 'zz' }], s, { rewrite: (t) => restoreNames(t, ['مريم']) });
  assert.equal(ops[0].text, 'مريم حلها صح');
  assert.equal(ops[1].toId, 'q2');
  assert.equal(ops.length, 2);
});

test('placeNote: left margin first on an Arabic page, the other side when it is taken, inside the screen', () => {
  const r = { x: 600, y: 300, w: 300, h: 40 };
  const size = noteSize('المعطيات');
  const n1 = placeNote(r, size, []);
  assert.ok(n1.x + n1.w <= r.x, 'left of the box');
  const n2 = placeNote(r, size, [{ x: 0, y: 250, w: 600, h: 140 }]);
  assert.ok(n2.x >= r.x + r.w, 'right when the left is taken');
  const edge = placeNote({ x: 2, y: 2, w: 100, h: 20 }, size, [], { w: 800, h: 600 });
  assert.ok(edge.x >= 0 && edge.y >= 0);
  assert.ok(noteSize('سطر قصير').w < noteSize('سطر أطول بكثير من الأول ويحتاج مساحة أكبر').w);
});

test('hand-drawn shapes: the ellipse stays around the box, the arrow ends on its edge', () => {
  const r = { x: 100, y: 100, w: 200, h: 50 };
  const nums = roughEllipsePath(r, 3).match(/-?\d+\.\d/g).map(Number);
  const xs = nums.filter((_, i) => i % 2 === 0);
  assert.ok(Math.min(...xs) < r.x && Math.max(...xs) > r.x + r.w, 'the ellipse goes around');
  const a = arrowPath({ x: 20, y: 20 }, r);
  assert.ok(Math.abs(a.to.x - 96) < 1 && Math.abs(a.to.y - 96) < 1);
});
