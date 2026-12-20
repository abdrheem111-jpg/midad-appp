// 5.9: a drawing finds its own empty place: when the brain's coordinates would cover the page's
// text, a question or Khalfoun's earlier drawings, the whole drawing moves (same size and shape)
// to the nearest empty space, beside what it belongs to when it names one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sketchBox, placeSketch, shiftSketch } from '../src/core/free-space.js';
import { khalfounTools } from '../src/main/brain/tools.js';
import { PICTURE_MAX, screenMap } from '../src/main/brain/eyes.js';

const VIEW = { w: 1366, h: 768 };
const overlaps = (a, b) => Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) && Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y);
const pageState = () => ({
  rtl: true,
  items: [
    { id: 't1', kind: 'title', text: 'الوحدة الثالثة', box: { x: 900, y: 30, w: 380, h: 50 } },
    { id: 'q3', kind: 'exercise', n: 3, text: 'مثلث قائم أضلاعه ٣ و٤', box: { x: 760, y: 140, w: 560, h: 90 } },
    { id: 'p4', kind: 'paragraph', text: 'تمرين ٤ …', box: { x: 760, y: 420, w: 560, h: 200 } },
  ],
});
// a right triangle drawn right over exercise 3
const TRIANGLE = [
  { type: 'polygon', points: [[800, 150], [800, 330], [1040, 330]], labels: ['أ', 'ب', 'ج'] },
  { type: 'angle', x: 800, y: 330, from: 0, to: 90, right: true, r: 20 },
  { type: 'text', x: 780, y: 240, text: '٣', size: 30 },
];

test('the box a drawing takes', () => {
  const b = sketchBox(TRIANGLE);
  assert.ok(b.x <= 780 - 10 && b.x >= 700, `x ${b.x}`);
  assert.equal(b.y, 150);
  assert.ok(Math.abs(b.x + b.w - 1040) <= 1);
  assert.ok(b.y + b.h >= 330);
  assert.deepEqual(sketchBox([{ type: 'line', x1: 10, y1: 20, x2: 110, y2: 60 }]), { x: 10, y: 20, w: 100, h: 40 });
  assert.equal(sketchBox([{ type: 'line', x1: 'a' }]), null);
  assert.equal(sketchBox([]), null);
});

test('a drawing over the page moves, whole, to empty space; a clear one stays put', () => {
  const s = pageState();
  const p = placeSketch({ view: VIEW, items: TRIANGLE, state: s });
  assert.equal(p.moved, true);
  for (const it of s.items) assert.ok(!overlaps(p.box, it.box), `over ${it.id}`);
  const moved = shiftSketch(TRIANGLE, p.dx, p.dy);
  // same shape: the legs keep their lengths
  const [a, b, c] = moved[0].points;
  assert.equal(b[1] - a[1], 180);
  assert.equal(c[0] - b[0], 240);
  assert.deepEqual([moved[1].x - TRIANGLE[1].x, moved[2].y - TRIANGLE[2].y], [p.dx, p.dy]);
  assert.equal(moved[0].labels.length, 3);
  // already in a clear place: left as drawn
  const clear = [{ type: 'circle', x: 200, y: 600, r: 60 }];
  assert.deepEqual(placeSketch({ view: VIEW, items: clear, state: s }), { dx: 0, dy: 0, moved: false, box: { x: 140, y: 540, w: 120, h: 120 }, covered: 0, side: 'as-is' });
  // over Khalfoun's own earlier drawing: it moves too
  const own = [{ x: 140, y: 540, w: 120, h: 120 }];
  assert.equal(placeSketch({ view: VIEW, items: clear, state: s, own }).moved, true);
  // bigger than the screen: nothing to do
  const huge = [{ type: 'rect', x: 0, y: 0, w: 1400, h: 700 }];
  assert.equal(placeSketch({ view: VIEW, items: huge, state: s }).moved, false);
});

test('with near, the drawing goes beside what it belongs to (left of it on an Arabic page)', () => {
  const s = pageState();
  const small = [{ type: 'polygon', points: [[100, 600], [100, 700], [200, 700]] }];
  const p = placeSketch({ view: VIEW, items: small, state: s, near: 'q3' });
  assert.equal(p.side, 'left');
  const q = s.items[1].box;
  assert.ok(p.box.x + p.box.w <= q.x + 14);
  assert.ok(Math.abs(p.box.y - q.y) < 120, 'level with the question');
});

function toolsWith(over = {}) {
  const ui = [];
  const map = screenMap({ bounds: { x: 0, y: 0, width: 1366, height: 768 }, workArea: { x: 0, y: 0 }, scaleFactor: 1 }, PICTURE_MAX, Infinity);
  const ctx = {
    screen: { ...map },
    ui: async (kind, p) => { ui.push([kind, p]); return over.ui ? over.ui(kind, p) : { ok: true, items: [] }; },
    screenState: over.screenState === null ? undefined : async () => ({ ok: true, state: pageState() }),
    sleep: async () => {},
  };
  return { tools: Object.fromEntries(khalfounTools(ctx).map((t) => [t.name, t])), ui, map };
}

test('screen_draw moves a drawing off the page\'s text and says so; fixed keeps the teacher\'s place', async () => {
  const { tools, ui, map } = toolsWith();
  const r = await tools.screen_draw.handler({ items: TRIANGLE });
  assert.match(r.content[0].text, /حركته لمكان فاضي/);
  const sk = ui.find(([k, p]) => k === 'ink' && p.op === 'sketch')[1];
  const q = map.boxToOverlay(pageState().items[1].box);
  const poly = sk.shapes.find((x) => x.type === 'polygon');
  const xs = poly.points.map((pt) => pt.x ?? pt[0]);
  assert.ok(Math.max(...xs) <= q.x + 2, 'the triangle no longer sits on the exercise');
  // «ارسم هنا»: exactly where the teacher pointed
  const { tools: t2, ui: ui2 } = toolsWith();
  const r2 = await t2.screen_draw.handler({ items: TRIANGLE, fixed: true });
  assert.doesNotMatch(r2.content[0].text, /حركته/);
  const poly2 = ui2.find(([k, p]) => k === 'ink' && p.op === 'sketch')[1].shapes.find((x) => x.type === 'polygon');
  assert.ok(Math.max(...poly2.points.map((pt) => pt.x ?? pt[0])) > q.x);
  // no screen reading available: drawn as given
  const { tools: t3 } = toolsWith({ screenState: null });
  assert.doesNotMatch((await t3.screen_draw.handler({ items: TRIANGLE })).content[0].text, /حركته/);
});
