// A new drawing never lands on an older one (the teacher saw old drawings drawn over each other).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, addObject, settle, collides, freeSpot, setLayout, setFlag, getObject } from '../src/core/board-model.js';

const visible = (st) => st.objects.filter((o) => !o.hidden && o.rect);
const noCollisions = (st) => {
  const v = visible(st);
  for (let i = 0; i < v.length; i += 1) for (let j = i + 1; j < v.length; j += 1) if (collides(v[i].rect, v[j].rect)) return `${v[i].id} × ${v[j].id}`;
  return '';
};

test('free board: a drawing on a free place stays exactly where Claude drew it', () => {
  const st = createBoard();
  const a = addObject(st, { kind: 'drawing', home: { x: 0.2, y: 0.2, w: 0.3, h: 0.2 } });
  const b = addObject(st, { kind: 'drawing', home: { x: 0.6, y: 0.5, w: 0.3, h: 0.2 } });
  assert.equal(settle(st, b.id), 'kept');
  assert.deepEqual(b.rect, { x: 0.6, y: 0.5, w: 0.3, h: 0.2 });
  assert.equal(a.moved, false);
});

test('free board: a second drawing at the same place slides to the nearest free place, the first is untouched', () => {
  const st = createBoard();
  const a = addObject(st, { kind: 'drawing', home: { x: 0.4, y: 0.2, w: 0.3, h: 0.2 } });
  const b = addObject(st, { kind: 'drawing', home: { x: 0.42, y: 0.25, w: 0.3, h: 0.2 } });
  assert.equal(settle(st, b.id), 'moved');
  assert.equal(noCollisions(st), '');
  assert.deepEqual(a.rect, { x: 0.4, y: 0.2, w: 0.3, h: 0.2 });
  assert.ok(Math.hypot(b.rect.x - 0.42, b.rect.y - 0.25) < 0.45, 'still near where it was drawn');
});

test('the next question\'s solution, as big as the screen: the older ones shrink into a «previous» column, still readable', () => {
  const st = createBoard();
  const first = addObject(st, { kind: 'steps', home: { x: 0.3, y: 0.15, w: 0.6, h: 0.7 } });
  const big = addObject(st, { kind: 'steps', id: 's2', home: { x: 0.3, y: 0.15, w: 0.6, h: 0.7 } });
  const r = settle(st, big.id);
  assert.ok(['shrunk', 'crowded'].includes(r), r);
  assert.equal(noCollisions(st), '');
  assert.equal(first.hidden, false, 'the previous solution is kept, smaller');
  assert.ok(first.rect.w < 0.3 && first.rect.h < 0.3, JSON.stringify(first.rect));
  assert.ok(first.rect.x < 0.3, 'on the left: the new one is on the right half');
});

test('many drawings: only three stay in the «previous» column; older ones are hidden, never deleted', () => {
  const st = createBoard();
  const ids = [];
  for (let i = 0; i < 6; i += 1) { const o = addObject(st, { kind: 'drawing', home: { x: 0.3, y: 0.15, w: 0.62, h: 0.7 } }); ids.push(o.id); settle(st, o.id); }
  assert.equal(noCollisions(st), '');
  const hidden = st.objects.filter((o) => o.hidden);
  assert.ok(hidden.length >= 2, `${hidden.length} hidden`);
  assert.equal(st.objects.length, 6, 'nothing deleted');
  assert.equal(getObject(st, ids[5]).hidden, false, 'the newest shows');
  assert.ok(st.objects.filter((o) => o.thumb && !o.hidden).length <= 3);
});

test('a pinned drawing and a chosen layout are left alone; Khalfoun\'s corner and the question card are kept clear', () => {
  const st = createBoard();
  const a = addObject(st, { kind: 'drawing', home: { x: 0.4, y: 0.3, w: 0.3, h: 0.2 } });
  setFlag(st, a.id, 'pinned', true);
  const b = addObject(st, { kind: 'drawing', home: { x: 0.4, y: 0.3, w: 0.3, h: 0.2 } });
  settle(st, b.id);
  assert.deepEqual(a.rect, { x: 0.4, y: 0.3, w: 0.3, h: 0.2 }, 'pinned stays');
  assert.equal(noCollisions(st), '');
  const card = { x: 0.6, y: 0.11, w: 0.38, h: 0.3 };
  const spot = freeSpot({ x: 0.62, y: 0.12, w: 0.2, h: 0.1 }, [card]);
  assert.ok(spot && !collides(spot, card));
  const st2 = createBoard(); setLayout(st2, 'three');
  const c = addObject(st2, { kind: 'drawing', home: { x: 0.4, y: 0.3, w: 0.3, h: 0.2 } });
  addObject(st2, { kind: 'drawing', home: { x: 0.4, y: 0.3, w: 0.3, h: 0.2 } });
  assert.equal(settle(st2, c.id), 'kept', 'a layout the teacher chose decides places itself');
});

test('settling is fast enough to do on every drawing (well under a frame)', () => {
  const st = createBoard();
  for (let i = 0; i < 12; i += 1) addObject(st, { kind: 'drawing', home: { x: 0.15 + (i % 4) * 0.2, y: 0.12 + Math.floor(i / 4) * 0.25, w: 0.18, h: 0.2 } });
  const o = addObject(st, { kind: 'drawing', home: { x: 0.5, y: 0.5, w: 0.2, h: 0.15 } });
  // the best of a few: a busy test machine may stop for a moment in the middle of one
  let best = Infinity;
  for (let i = 0; i < 5; i += 1) { const copy = structuredClone(st); const t0 = performance.now(); settle(copy, o.id); best = Math.min(best, performance.now() - t0); }
  assert.ok(best < 12, `${best.toFixed(1)} ms`);
});

test('«رجّع السابق»: a small previous drawing comes back full size, and the one in its way goes to the column', async () => {
  const { focusObject } = await import('../src/core/board-model.js');
  const st = createBoard();
  const first = addObject(st, { kind: 'steps', id: 'old', home: { x: 0.3, y: 0.15, w: 0.6, h: 0.7 } });
  const now = addObject(st, { kind: 'steps', id: 'now', home: { x: 0.3, y: 0.15, w: 0.6, h: 0.7 } });
  settle(st, now.id);
  assert.equal(first.thumb, true);
  focusObject(st, 'old');
  assert.equal(first.thumb, false);
  assert.ok(first.rect.w >= 0.55 && first.rect.h >= 0.6, `full size again (beside the column): ${JSON.stringify(first.rect)}`);
  assert.equal(now.thumb, true, 'the other one is now the small one');
  assert.equal(noCollisions(st), '');
});

test('review fixes: automatic places are not the teacher\'s; thumbnails fit; layouts and a restore keep things right; hidden ones come back', async () => {
  const { serialize, focusObject, MIN_INK_SCALE } = await import('../src/core/board-model.js');
  const st = createBoard();
  const a = addObject(st, { kind: 'steps', id: 'steps', home: { x: 0.15, y: 0.12, w: 0.8, h: 0.75 } });
  const b = addObject(st, { kind: 'drawing', home: { x: 0.15, y: 0.12, w: 0.8, h: 0.75 } });
  settle(st, b.id);
  assert.equal(a.moved, false, 'auto, not «moved»: the next solution is not squeezed into the thumbnail');
  assert.equal(a.thumb, true);
  const s = a.rect.w / a.home.w;
  assert.ok(s >= MIN_INK_SCALE - 1e-6, `never smaller than the ink can be drawn: ${s}`);
  assert.equal(noCollisions(st), '');
  const back = createBoard(serialize(st));
  assert.equal(back.objects.find((o) => o.id === 'steps').thumb, true, 'a restored board keeps its small ones');
  setLayout(st, 'split');
  assert.equal(st.objects.some((o) => o.thumb), false, 'a layout places everything itself');
  setLayout(st, 'free');
  const st2 = createBoard();
  for (let i = 0; i < 6; i += 1) { const o = addObject(st2, { kind: 'drawing', home: { x: 0.3, y: 0.15, w: 0.62, h: 0.7 } }); settle(st2, o.id); }
  const hidden = st2.objects.filter((o) => o.hidden);
  focusObject(st2, hidden[0].id);
  assert.equal(hidden[0].hidden, false, 'a hidden one comes back');
  assert.equal(noCollisions(st2), '');
});
