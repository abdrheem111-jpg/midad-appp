// Khalfoun 3.27 «مئات الحركات»: the verbs, the stage changes they make, the catalogue of ready
// animated explanations, the quality checks, the voice requests and the stage tool.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanDo, schedule, frameOf, applyFrame, combine, atRest, VERBS, IN_PLACE, TOWARD, ARRIVE, DO_LIMITS } from '../src/core/motion-verbs.js';
import { buildStageScene } from '../src/core/stage-script.js';
import { CATALOG, catalogScript, cleanParams, entryById, searchCatalog, galleryScript, catalogSize } from '../src/core/anim-catalog.js';
import { checkScene, busiest, CHECK } from '../src/core/scene-check.js';
import { parseStageRequest } from '../src/core/stage-intents.js';
import { StagePainter } from '../src/renderer/stage.js';
import { khalfounTools } from '../src/main/brain/tools.js';

let seed = 99;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** A tiny stage for cleanDo: two cards, a list with three items and an empty list. */
function stageCtx(added = []) {
  const things = { a: 'card', b: 'card', l: 'list', i1: 'item', i2: 'item', i3: 'item', e: 'list', s: 'flow' };
  const parent = { i1: 'l', i2: 'l', i3: 'l' };
  return {
    has: (id) => id in things, typeOf: (id) => things[id], isItem: (id) => id in parent || things[id] === 'item',
    isContainer: (id) => ['list', 'flow'].includes(things[id]), itemType: (id) => ({ list: 'item', flow: 'step' })[things[id]],
    itemsOf: (id) => Object.keys(parent).filter((k) => parent[k] === id), parentOf: (id) => parent[id] || null, added,
  };
}

test('every verb is known, and a wrong one, a missing thing or a missing target is dropped with a reason', () => {
  assert.equal(VERBS.length, 28);
  const { moves, dropped } = cleanDo([
    { verb: 'zap', id: 'a' }, { verb: 'bounce', id: 'ghost' }, { verb: 'hit', id: 'a' }, { verb: 'hit', id: 'a', to: 'a' },
    { verb: 'enter', id: 'a' }, { verb: 'count', id: 'a' }, { verb: 'move', id: 'i1', to: 's' }, { verb: 'count', id: 'e' },
  ], stageCtx());
  assert.equal(moves.length, 0);
  assert.equal(dropped.length, 8);
  assert.match(dropped.join('|'), /unknown verb zap/);
  assert.match(dropped.join('|'), /ghost is not on the stage/);
  assert.match(dropped.join('|'), /must be added on this beat/);
  assert.match(dropped.join('|'), /cannot hold/);
});

test('a thing that leaves or changes place cannot act again in the same beat', () => {
  const { moves, dropped } = cleanDo([{ verb: 'merge', id: 'a', to: 'b' }, { verb: 'pulse', id: 'a' }, { verb: 'pulse', id: 'b' }], stageCtx());
  assert.deepEqual(moves.map((m) => m.verb), ['merge', 'pulse']);
  assert.match(dropped[0], /a already moves away/);
});

test('moves play one after another; together joins the previous one, never more than three', () => {
  const { moves } = cleanDo([
    { verb: 'bounce', id: 'a' }, { verb: 'shake', id: 'b', together: true },
    { verb: 'spin', id: 'i1' }, { verb: 'spin', id: 'i2', together: true }, { verb: 'spin', id: 'i3', together: true }, { verb: 'nod', id: 'a', together: true },
  ], stageCtx());
  assert.equal(moves[0].t0, 0); assert.equal(moves[1].t0, 0);
  assert.ok(moves[2].t0 > 0 && moves[2].t0 === moves[3].t0 && moves[3].t0 === moves[4].t0);
  assert.ok(moves[5].t0 >= moves[4].t1 - 1e-9, 'the fourth «together» starts a new slot');
  assert.ok(Math.abs(Math.max(...moves.map((m) => m.t1)) - 1) < 1e-9);
  assert.ok(busiest(moves) <= DO_LIMITS.together);
});

test('count and wave become one move per item; arrivals take no motion time', () => {
  const { moves } = cleanDo([{ verb: 'count', id: 'l' }, { verb: 'drop', id: 'a' }], stageCtx(['a']));
  assert.deepEqual(moves.filter((m) => m.group).map((m) => m.id), ['i1', 'i2', 'i3']);
  const drop = moves.find((m) => m.verb === 'drop');
  assert.equal(drop.t0, 0); assert.equal(drop.t1, 1);
  assert.equal(schedule([]).length, 0);
});

test('every verb starts and ends at rest, and stays finite in between', () => {
  const g = { r: { x: 100, y: 100, w: 80, h: 50 }, to: { x: 400, y: 120, w: 80, h: 50 }, F: 40, W: 1000, H: 600, dist: 300 };
  for (const verb of [...IN_PLACE, ...TOWARD, 'swap', 'move', 'enter', 'drop']) {
    const m = { verb, id: 'a', to: 'b', dir: 'left', t0: 0, t1: 1 };
    for (let k = 0; k <= 40; k++) {
      const f = frameOf(m, k / 40, g);
      for (const v of Object.values(f)) assert.ok(Number.isFinite(v), `${verb} at ${k}: ${JSON.stringify(f)}`);
    }
    if (!ARRIVE.includes(verb) && !['swap', 'move'].includes(verb)) assert.ok(atRest(frameOf(m, 1, g)), `${verb} ends at rest: ${JSON.stringify(frameOf(m, 1, g))}`);
    if (!ARRIVE.includes(verb)) assert.ok(atRest(frameOf(m, 0, g)) || ['swap', 'move'].includes(verb), `${verb} starts at rest`);
  }
  const r = applyFrame({ x: 10, y: 10, w: 100, h: 40 }, { dx: 5, dy: -5, s: 2, sx: 1, r: 0, a: 1 });
  assert.deepEqual([r.w, r.h], [200, 80]);
  assert.ok(atRest(combine(null, null)) || combine(null, null) === null);
});

test('swap, move, merge and exit change the stage, and never change an earlier beat', () => {
  const s = buildStageScene({ title: 'ت', subject: 'math', beats: [
    { say: 'قائمتين.', add: [{ type: 'list', id: 'L', slots: 3 }, { type: 'item', id: 'x', in: 'L', text: 'س' }, { type: 'item', id: 'y', in: 'L', text: 'ص' }, { type: 'list', id: 'M', slots: 3 }, { type: 'card', id: 'c', text: 'بطاقة' }] },
    { say: 'نبدل.', do: [{ verb: 'swap', id: 'x', with: 'y' }] },
    { say: 'ننقل.', do: [{ verb: 'move', id: 'x', to: 'M' }] },
    { say: 'ندمج ونطلع.', do: [{ verb: 'merge', id: 'y', into: 'c' }, { verb: 'exit', id: 'c', dir: 'up' }] },
  ] });
  assert.ok(s.ok, JSON.stringify(s.dropped));
  const [b1, b2, b3, b4] = s.beats.map((b) => b.state);
  assert.ok(b1.order.indexOf('x') < b1.order.indexOf('y'));
  assert.ok(b2.order.indexOf('y') < b2.order.indexOf('x'), 'swapped');
  assert.equal(b3.objs.x?.in ?? b3.objs.get?.('x')?.in, 'M');
  assert.equal((b1.objs.x ?? b1.objs.get?.('x')).in, 'L', 'beat 1 untouched');
  assert.ok(!b4.order.includes('y') && !b4.order.includes('c'), 'merged and gone');
  assert.ok(s.beats[3].moves.length === 2 && s.beats[3].motionFrom < 1);
});

test('the catalogue: 30+ templates in every subject, and hundreds of different animations', () => {
  assert.ok(CATALOG.length >= 30);
  const subjects = new Set(CATALOG.map((e) => e.subject));
  for (const s of ['math', 'arabic', 'english', 'science', 'social', 'history', 'geography']) assert.ok(subjects.has(s), s);
  assert.equal(new Set(CATALOG.map((e) => e.id)).size, CATALOG.length, 'unique ids');
  assert.ok(catalogSize() > 1000);
  for (const e of CATALOG) { assert.ok(e.title && e.tags.length >= 3, e.id); assert.equal(entryById(e.id), e); }
});

test('every template, with defaults and with many random parameters, builds and passes every check', () => {
  for (const e of CATALOG) {
    for (let k = 0; k < 25; k++) {
      const p = {};
      if (k) for (const [n, s] of Object.entries(e.params)) {
        if (s.type === 'int') p[n] = s.min + Math.floor(rnd() * (s.max - s.min + 1));
        if (s.type === 'choice') p[n] = s.of[Math.floor(rnd() * s.of.length)];
        if (s.type === 'list') p[n] = [...s.of].sort(() => rnd() - 0.5).slice(0, s.min + Math.floor(rnd() * (s.max - s.min + 1)));
      }
      const script = catalogScript(e.id, p);
      const scene = buildStageScene(script);
      assert.ok(scene.ok, `${e.id} ${JSON.stringify(p)}`);
      assert.equal(scene.beats.length, script.beats.length, `${e.id}: every beat plays`);
      const c = checkScene(scene);
      assert.ok(c.ok, `${e.id} ${JSON.stringify(p)}: ${c.problems.join(' | ')}`);
      assert.ok(scene.beats.some((b) => b.moves?.length), `${e.id}: something moves`);
      assert.ok(script.beats.some((b) => b.ask), `${e.id}: asks the class`);
    }
  }
});

test('wrong parameters take their defaults instead of breaking the scene', () => {
  const croc = entryById('crocodile_compare');
  assert.deepEqual(cleanParams(croc, { a: 'سبعة', b: 1e9 }), { a: 7, b: 4 });
  const route = entryById('oman_map_route');
  assert.deepEqual(cleanParams(route, { stops: ['Atlantis'] }).stops, route.params.stops.default);
  assert.equal(catalogScript('nope', {}), null);
  const same = buildStageScene(catalogScript('crocodile_compare', { a: 5, b: 5 }));
  assert.ok(checkScene(same).ok, 'equal numbers still make a comparison');
  const zoom = catalogScript('zoom_detail', { icon: '<b>', parts: ['', 'جزء'] });
  assert.ok(checkScene(buildStageScene(zoom)).ok);
});

test('the checks catch a scene that is too quick, too long, too busy or names a missing thing', () => {
  assert.equal(checkScene(null).ok, false);
  const busy = { ok: true, dropped: ['bounce: ghost is not on the stage'], beats: [
    { say: 'x', ms: 300, moves: [] },
    { say: 'y', ms: 12000, moves: [0, 1, 2, 3].map((k) => ({ verb: 'spin', id: `i${k}`, t0: 0, t1: 1 })), motionFrom: 0.2 },
  ] };
  const p = checkScene(busy).problems.join('|');
  assert.match(p, /too quick/); assert.match(p, /too long/); assert.match(p, /more than 3/); assert.match(p, /dropped/);
  assert.equal(CHECK.together, 3);
});

test('the painter draws every template at every moment without throwing (calm mode too)', () => {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = new Proxy({ measureText: (t) => ({ width: String(t).length * 9 }), createLinearGradient: () => grad, createRadialGradient: () => grad, getTransform: () => ({ a: 1 }) }, {
    get: (o, k) => (k in o ? o[k] : noop), set: () => true,
  });
  globalThis.document ??= { createElement: () => ({ getContext: () => ctx }) };
  for (const calm of [false, true]) {
    for (const e of CATALOG) {
      const scene = buildStageScene(catalogScript(e.id));
      const le = { ctx, cw: 1100, ch: 680, scene: { ...scene, kind: 'stage' }, i: 0, phase: 'play', t: 0, hits: [], digits: () => 'arabic', calm: () => calm, sparkles: noop, askBadge: noop, last: 0 };
      const painter = new StagePainter(le);
      scene.beats.forEach((b, i) => {
        le.i = i; le.beat = b;
        for (const u of [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1]) { le.t = u * 5; le.hits = []; painter.draw(ctx, u); }
      });
    }
  }
});

test('the teacher asks by voice: «وريني الأنميشنات» and «اشرح … بالحركة»', () => {
  assert.deepEqual(parseStageRequest('وريني الأنميشنات'), { gallery: true });
  assert.deepEqual(parseStageRequest('افتح مكتبة الحركات'), { gallery: true });
  assert.deepEqual(parseStageRequest('اشرح المقارنة بالتمساح بالحركة'), { template: 'crocodile_compare' });
  assert.deepEqual(parseStageRequest('علمهم اللام الشمسية والقمرية بالحركات'), { template: 'sun_moon_letters' });
  assert.deepEqual(parseStageRequest('وضح لهم الأفلاج بالحركة'), { template: 'falaj_flow' });
  assert.deepEqual(parseStageRequest('اشرح دورة الماء'), { lesson: 'water_cycle' }, 'the 3.17 lessons stay as they were');
  assert.equal(parseStageRequest('اشرح الكسور'), null, 'without «بالحركة» Claude explains');
  assert.equal(parseStageRequest('اشرح الفيزياء النووية بالحركة'), null, 'nothing fits: Claude writes it');
  assert.equal(searchCatalog('الرابطة الأيونية')[0].id, 'ionic_transfer');
  assert.equal(searchCatalog('كان وأخواتها')[0].id, 'kana_sisters');
  const g = buildStageScene(galleryScript());
  assert.ok(g.ok && g.beats.length >= 6 && checkScene(g).ok);
});

test('the stage tool plays a template, searches the catalogue and opens the gallery', async () => {
  const ui = [];
  const ctx = { ui: async (kind, p) => { ui.push([kind, p]); return { ok: true }; }, run: async () => ({ ok: true }), sleep: async () => {}, askFirst: () => true };
  const tools = Object.fromEntries(khalfounTools(ctx).map((t) => [t.name, t]));
  const st = tools.stage;
  assert.match(st.description, /template/); assert.match(st.description, /crocodile_compare/); assert.match(st.description, /merge/);
  const found = await st.handler({ op: 'search', text: 'التمساح' });
  assert.match(found.content[0].text, /crocodile_compare/);
  const shown = await st.handler({ template: 'like_terms_merge', params: { a: 4, b: 5, c: 2 } });
  assert.match(shown.content[0].text, /المسرح شغّال/);
  const [, payload] = ui.at(-1);
  assert.equal(payload.op, 'stage'); assert.equal(payload.script.template, 'like_terms_merge');
  assert.match(JSON.stringify(payload.script), /9س/);
  const bad = await st.handler({ template: 'nope' });
  assert.equal(bad.isError, true);
  await st.handler({ op: 'gallery' });
  assert.equal(ui.at(-1)[1].script.title, 'مكتبة الحركات');
});
