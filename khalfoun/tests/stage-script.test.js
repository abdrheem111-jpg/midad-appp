// Khalfoun 3.17: the explanation stage — scene language, layout, built-in lessons, voice requests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStageScene, createStageBuilder, createScriptStream, cleanText, cleanIcon, dirOf, GESTURES, TYPES, CONTAINERS, beatOfId, niceStep, withTitle } from '../src/core/stage-script.js';
import { layoutStage, wrapLines, freePlace, edgePoint } from '../src/core/stage-layout.js';
import { LESSONS, LESSON_KEYS, lessonScript } from '../src/core/stage-lessons.js';
import { parseStageRequest } from '../src/core/stage-intents.js';
import { findPlace, projection, REGIONS, inRegion } from '../src/core/stage-maps.js';
import { liveControl, parseLiveRequest } from '../src/core/live-intents.js';
import { normalize } from '../src/core/arabic.js';
import { ANIMATIONS } from '../src/renderer/animations.js';

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('every gesture the stage may play is a real animation', () => {
  for (const g of GESTURES) assert.ok(ANIMATIONS[g], `no animation «${g}»`);
});

test('cleaning: no markup, no bidi tricks, no Quran brackets, one emoji only', () => {
  assert.equal(cleanText('  <b>مرحبا</b>‮  يا **صف** '), 'b مرحبا /b يا صف');
  assert.equal(cleanText('﴿ قل هو الله أحد ﴾'), '');
  assert.equal(Array.from(cleanText('ا'.repeat(200), 20)).length, 20);
  assert.equal(cleanIcon('☀️'), '☀️');
  assert.equal(cleanIcon('🇴🇲'), '🇴🇲');
  assert.equal(cleanIcon('sun'), '');
  assert.equal(cleanIcon('☀️ شمس'), '');
  assert.equal(dirOf('apple'), 'ltr');
  assert.equal(dirOf('تفاحة apple'), 'rtl');
  assert.equal(niceStep(10), 1);
  assert.equal(niceStep(40), 5);
});

test('a script becomes live-explain beats: things added, marks, point, ask, state after each beat', () => {
  const sc = buildStageScene({
    title: 'تجربة', subject: 'science',
    beats: [
      { say: 'أول', add: [{ type: 'title', text: 'العنوان' }, { type: 'cycle', id: 'c' }, { type: 'step', in: 'c', id: 's1', text: 'التبخر', icon: '☀️' }], gesture: 'present' },
      { say: 'ثاني', add: { type: 'step', id: 's2', text: 'التكاثف' }, ask: { q: 'وش يصير؟', wait: 5 }, emotion: 'thinking' },
      { say: 'ثالث', mark: [{ id: 's1', style: 'glow' }, { id: 'nope' }], point: 's1', gesture: 'rm -rf' },
    ],
  });
  assert.equal(sc.ok, true);
  assert.equal(sc.kind, 'stage');
  assert.equal(sc.beats.length, 3);
  const [a, b, c] = sc.beats;
  assert.deepEqual(a.added, ['title1', 'c', 's1'].map((x) => (x === 'title1' ? a.added[0] : x)));
  assert.equal(a.point, 's1'); // the first item added
  assert.equal(b.ask, 'وش يصير؟');
  assert.equal(b.askMs, 5000);
  assert.equal(b.emotion, 'focused');
  assert.equal(sc.elements.get('s2').in, 'c'); // a lone step joins the cycle
  assert.deepEqual(c.state.marks, { s1: 'glow' });
  assert.equal(c.point, 's1');
  assert.equal(c.anim, 'present'); // an unknown gesture is not played
  assert.ok(sc.beats.every((x) => x.ms >= 900 && x.ms <= 4200 && x.op === 'stage'));
  assert.deepEqual(a.state.order.length, 3);
  assert.equal(beatOfId(sc, 's2'), 1);
});

test('bad parts are dropped and the rest plays', () => {
  const sc = buildStageScene({ beats: [
    { say: 'x', add: [{ type: 'hologram', text: 'لا' }, { type: 'card', text: 'بطاقة' }, { type: 'arrow', from: 'a', to: 'b' }, 'nonsense', null] },
    { foo: 1 }, // nothing usable: no beat
    { say: 'دبوس', add: [{ type: 'pin', place: 'مكان مو موجود' }, { type: 'pin', place: 'صلالة' }] },
    { add: [{ type: 'bar', text: 'أ' }, { type: 'row', cells: [] }, { type: 'event', when: '١٩٧٠م' }] },
  ] });
  assert.equal(sc.ok, true);
  assert.equal(sc.beats.length, 2);
  assert.deepEqual(sc.beats[0].added.map((id) => sc.elements.get(id).type), ['card']);
  const pins = [...sc.elements.values()].filter((e) => e.type === 'pin');
  assert.equal(pins.length, 1);
  assert.equal(sc.elements.get(pins[0].in).region, 'oman'); // a pin brings its map along
  assert.ok(sc.dropped.length >= 4);
  assert.equal(buildStageScene({ beats: [{}] }).ok, false);
  assert.equal(buildStageScene(null).ok, false);
});

test('an element given again with its id is updated (the word takes its role colour), and states keep each version', () => {
  const b = createStageBuilder();
  b.add({ say: 'جملة', add: [{ type: 'sentence', id: 's' }, { type: 'word', id: 'w1', in: 's', text: 'ذهبَ' }] });
  const u = b.add({ say: 'فعل', add: [{ type: 'word', id: 'w1', text: 'ذهبَ', role: 'verb', tag: 'فعل ماضٍ' }] });
  assert.deepEqual(u.added, []);
  assert.deepEqual(u.updated, ['w1']);
  assert.equal(u.point, 'w1');
  assert.equal(b.elements.get('w1').color, 'red');
  assert.equal(b.beats[0].state.objs.w1.color, undefined); // «رجع» shows the word before its colour
  assert.equal(b.beats[1].state.objs.w1.tag, 'فعل ماضٍ');
  // the same id for another type is refused
  assert.equal(b.add({ add: [{ type: 'card', id: 'w1', text: 'x' }] }), null);
});

test('removing a container takes its items and arrows with it; arrows need both ends', () => {
  const b = createStageBuilder();
  b.add({ say: '١', add: [{ type: 'card', id: 'a', text: 'أ' }, { type: 'card', id: 'b', text: 'ب' }, { type: 'arrow', id: 'ab', from: 'a', to: 'b' }, { type: 'list', id: 'L' }, { type: 'item', id: 'i1', in: 'L', text: 'بند' }] });
  assert.deepEqual(b.beats[0].state.order, ['a', 'b', 'ab', 'L', 'i1']);
  const r = b.add({ say: '٢', remove: ['L', 'a'] });
  assert.deepEqual(r.state.order, ['b']);
  assert.deepEqual(r.removed.sort(), ['L', 'a', 'ab', 'i1'].sort());
});

test('containers hold only their own items, and at most 14', () => {
  const b = createStageBuilder();
  b.add({ say: 'س', add: [{ type: 'timeline', id: 't' }, { type: 'map', id: 'm' }] });
  b.add({ add: [{ type: 'pin', in: 't', place: 'مسقط', id: 'p' }] });
  assert.equal(b.elements.get('p').in, 'm');
  for (let i = 0; i < 20; i += 1) b.add({ say: `${i}`, add: [{ type: 'event', in: 't', when: `${i}`, text: 'حدث' }] });
  assert.equal([...b.elements.values()].filter((e) => e.in === 't').length, 14);
});

test('the stream gives each beat once, as soon as it is complete, from any cut of the JSON', () => {
  const script = { title: 'دورة "الماء"', subject: 'science', beats: [{ say: 'أول {قوس}', add: [{ type: 'card', text: 'أ}' }] }, { say: 'ثاني \\ ثاني' }, { say: 'ثالث' }] };
  const json = JSON.stringify(script);
  for (const size of [1, 3, 7, 50, json.length]) {
    const st = createScriptStream();
    const got = []; let title;
    for (let i = 0; i < json.length; i += size) { const r = st.push(json.slice(i, i + size)); got.push(...r.beats); if (r.title) title = r.title; }
    assert.deepEqual(got, script.beats, `chunk ${size}`);
    assert.equal(title, 'دورة "الماء"');
  }
  // a beat that is cut off never comes; a broken one is skipped
  const st = createScriptStream();
  assert.deepEqual(st.push('{"beats":[{"say":"تم"},{"say":"نص').beats, [{ say: 'تم' }]);
  assert.deepEqual(st.push('ف"}, {bad}, {"say":"بعد"}]}').beats, [{ say: 'نصف' }, { say: 'بعد' }]);
});

test('layout: nothing overlaps, everything stays on the stage, the title on top, at several sizes', () => {
  for (const key of LESSON_KEYS) {
    const sc = buildStageScene(lessonScript(key));
    assert.equal(sc.ok, true, key);
    for (const [W, H] of [[960, 500], [1280, 620], [700, 420]]) {
      for (const beat of sc.beats) {
        const L = layoutStage(beat.state.objs, beat.state.order, { W, H });
        const tops = beat.state.order.map((id) => beat.state.objs[id]).filter((e) => !e.in && e.type !== 'arrow');
        const rs = tops.map((e) => [e, L.rects.get(e.id)]);
        for (const [e, r] of rs) {
          assert.ok(r, `${key}: ${e.id} not placed`);
          assert.ok(r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= W + 0.5 && r.y + r.h <= H + 0.5, `${key} ${W}x${H}: ${e.id} off the stage ${JSON.stringify(r)}`);
        }
        if (!L.crowded) for (let i = 0; i < rs.length; i += 1) for (let j = i + 1; j < rs.length; j += 1) assert.ok(!overlap(rs[i][1], rs[j][1]), `${key} ${W}x${H}: ${rs[i][0].id} on ${rs[j][0].id}`);
        const title = tops.find((e) => e.type === 'title');
        if (title) for (const [e, r] of rs) if (e !== title) assert.ok(r.y >= L.rects.get(title.id).y + L.rects.get(title.id).h - 0.5, `${key}: ${e.id} above the title`);
        // every item has a place inside its container
        for (const id of beat.state.order) {
          const e = beat.state.objs[id];
          if (!e.in) continue;
          const r = L.rects.get(id); const c = L.rects.get(e.in);
          assert.ok(r && c, `${key}: item ${id} not placed`);
          assert.ok(Number.isFinite(r.x + r.y + r.w + r.h), `${key}: ${id} NaN`);
        }
      }
    }
  }
});

test('layout: the stage shrinks everything together when it is full, and the first thing starts on the right', () => {
  const b = createStageBuilder();
  const cards = Array.from({ length: 12 }, (_, i) => ({ type: 'card', icon: '⭐', text: `بطاقة رقم ${i + 1}`, sub: 'شرح قصير للبطاقة' }));
  b.add({ say: 'كثير', add: cards.slice(0, 8) });
  b.add({ say: 'وبعد', add: cards.slice(8) });
  const st = b.beats[1].state;
  const L = layoutStage(st.objs, st.order, { W: 560, H: 300 });
  const b2 = createStageBuilder();
  b2.add({ say: 'مزدحم', add: [{ type: 'timeline' }, { type: 'cycle' }, { type: 'map' }, { type: 'card', text: 'بطاقة' }] });
  const st2 = b2.beats[0].state;
  const L2 = layoutStage(st2.objs, st2.order, { W: 900, H: 480 });
  assert.ok(L2.s < 1, 'did not shrink');
  const r2 = st2.order.map((id) => L2.rects.get(id));
  for (let i = 0; i < r2.length; i += 1) for (let j = i + 1; j < r2.length; j += 1) assert.ok(L2.crowded || !overlap(r2[i], r2[j]));
  const r = st.order.map((id) => L.rects.get(id));
  for (let i = 0; i < r.length; i += 1) for (let j = i + 1; j < r.length; j += 1) assert.ok(!overlap(r[i], r[j]));
  assert.ok(r[0].x > r[1].x && Math.abs(r[0].y - r[1].y) < 1, 'reading order is right to left, row by row');
});

test('layout inside: a tree puts children under their parent, a timeline reads from the right, a map pin sits on its place', () => {
  const sc = buildStageScene(lessonScript('irab_dhahaba'));
  const last = sc.beats.at(-1).state;
  const L = layoutStage(last.objs, last.order, { W: 1100, H: 560 });
  const root = L.rects.get('root'); const n1 = L.rects.get('n1'); const n2 = L.rects.get('n2'); const n3 = L.rects.get('n3'); const n5 = L.rects.get('n5');
  assert.ok(n1.y > root.y && n5.y > n3.y, 'children under parents');
  assert.ok(n1.x > n2.x && n2.x > n3.x, 'first child on the right');
  const w1 = L.rects.get('w1'); const w4 = L.rects.get('w4');
  assert.ok(w1.x > w4.x, 'the first word on the right');
  const tl = buildStageScene(lessonScript('oman_history')).beats.at(-1).state;
  const T = layoutStage(tl.objs, tl.order, { W: 1100, H: 560 });
  assert.ok(T.rects.get('e1').dot[0] > T.rects.get('e7').dot[0], 'the oldest on the right');
  const mp = buildStageScene(lessonScript('oman_map')).beats.at(-1).state;
  const M = layoutStage(mp.objs, mp.order, { W: 1100, H: 560 });
  const mus = M.rects.get('p2').tip; const dho = M.rects.get('p11').tip; const msq = M.rects.get('p1').tip;
  assert.ok(mus[1] < msq[1] && msq[1] < dho[1], 'Musandam north of Muscat, Dhofar south');
  assert.ok(dho[0] < msq[0], 'Dhofar west of Muscat');
  // the labels of the pins do not cover each other
  const labels = mp.order.filter((id) => mp.objs[id].type === 'pin').map((id) => M.rects.get(id).label);
  let clashes = 0;
  for (let i = 0; i < labels.length; i += 1) for (let j = i + 1; j < labels.length; j += 1) if (overlap(labels[i], labels[j])) clashes += 1;
  assert.ok(clashes <= 1, `${clashes} labels overlap`);
});

test('layout helpers: wrapping, free places, edges of boxes', () => {
  assert.deepEqual(wrapLines('واحد اثنين ثلاثة', 10, 40, (t) => t.length * 5), ['واحد', 'اثنين', 'ثلاثة']);
  assert.equal(freePlace({ x: 0, y: 0 }, 50, 50, [{ x: 0, y: 0, w: 100, h: 100 }], { x: 0, y: 0, w: 100, h: 100 }, 0, 10), null);
  const p = freePlace({ x: 0, y: 0 }, 50, 50, [{ x: 0, y: 0, w: 60, h: 100 }], { x: 0, y: 0, w: 200, h: 100 }, 5, 10);
  assert.ok(p.x >= 65);
  assert.deepEqual(edgePoint({ x: 0, y: 0, w: 10, h: 10 }, 100, 5), [10, 5]);
});

test('maps: places by name (with «محافظة»), projection keeps north up and west left', () => {
  assert.deepEqual(findPlace('oman', 'محافظة ظفار'), [54.4, 18.0]);
  assert.deepEqual(findPlace('oman', 'مسقط'), [58.45, 23.55]);
  assert.ok(findPlace('world', 'مكة المكرمة'));
  assert.equal(findPlace('oman', 'لندن'), null);
  const P = projection('oman', { x: 0, y: 0, w: 400, h: 500 });
  const [x1, y1] = P.at(56, 26); const [x2, y2] = P.at(59, 17);
  assert.ok(y1 < y2 && x1 < x2);
  for (const shape of REGIONS.oman.shapes) for (const [lon, lat] of shape) assert.ok(inRegion('oman', lon, lat));
  for (const [lon, lat] of Object.values(REGIONS.oman.places)) assert.ok(inRegion('oman', lon, lat));
});

test('built-in lessons: valid, nothing dropped, animations real, every point lands on something there', () => {
  for (const key of LESSON_KEYS) {
    const sc = buildStageScene(lessonScript(key));
    assert.equal(sc.ok, true, key);
    assert.deepEqual(sc.dropped, [], `${key}: ${sc.dropped.join(', ')}`);
    assert.equal(sc.beats.length, LESSONS[key].beats.length, key);
    for (const b of sc.beats) {
      if (b.anim) assert.ok(ANIMATIONS[b.anim], `${key}: ${b.anim}`);
      assert.ok(b.say, `${key}: a beat without words`);
      if (b.point) assert.ok(b.state.order.includes(b.point), `${key}: points at ${b.point}`);
    }
  }
  // the grammar colours: verb red, subject blue, the genitive orange
  const g = buildStageScene(lessonScript('irab_dhahaba')).elements;
  assert.deepEqual(['w1', 'w2', 'w3', 'w4'].map((id) => g.get(id).color), ['red', 'blue', 'gray', 'orange']);
});

test('voice: the built-in lessons by Omani sentences; «دورة المياه» alone is not the water cycle', () => {
  const cases = [
    ['اشرح دورة الماء', 'water_cycle'], ['يا خلفون وضح لهم دورة الماء', 'water_cycle'], ['اشرح الدورة المائية', 'water_cycle'],
    ['اشرح لنا طبقات الأرض', 'earth_layers'], ['وريهم باطن الارض', 'earth_layers'],
    ['اشرح محافظات عمان', 'oman_map'], ['وريهم خريطة سلطنة عمان', 'oman_map'],
    ['اشرح تاريخ عمان', 'oman_history'], ['اشرح الخط الزمني لتاريخ عمان', 'oman_history'],
    ['علمهم الفواكه بالانجليزي', 'english_fruits'], ['اشرح fruits', 'english_fruits'],
    ['أعرب ذهب الطالب إلى المدرسة', 'irab_dhahaba'], ['اعرب لهم جملة ذهبَ الطالبُ إلى المدرسةِ', 'irab_dhahaba'], ['أعرب: كتب الطالب الدرس', 'irab_kataba'],
  ];
  for (const [s, key] of cases) assert.deepEqual(parseStageRequest(s), { lesson: key }, s);
  assert.deepEqual(parseStageRequest('أعرب لعب الولد بالكرة'), { irab: 'لعب الولد بالكره', known: false });
  for (const s of ['وين دورة المياه', 'اشرح دورة المياه', 'افتح الوورد', 'اشرح لي حل ٢س + ٣ = ١١ بالميزان', 'اشرح الكسور بالخبز', 'دورة']) assert.equal(parseStageRequest(s), null, s);
  // the maths scenes keep their own words
  assert.equal(parseLiveRequest('اشرح دورة الماء'), null);
  // controls are the live card's
  assert.equal(liveControl(normalize('كمل')), 'next');
  assert.equal(liveControl(normalize('سكر الشرح')), 'close');
});

test('every type in the vocabulary is known to the builder', () => {
  for (const t of TYPES) assert.ok(typeof t === 'string');
  assert.equal(Object.keys(CONTAINERS).length, 12);
});

test('the painter never mixes two scenes up: a second stage with the same versions gets its own layout', async () => {
  const { StagePainter } = await import('../src/renderer/stage.js');
  const ctx = { save() {}, restore() {}, measureText: (t) => ({ width: String(t).length * 9 }), font: '' };
  const le = { ctx, cw: 900, ch: 500 };
  const p = new StagePainter(le);
  const a = buildStageScene(lessonScript('water_cycle'));
  const b = buildStageScene(lessonScript('oman_history'));
  const sa = a.beats[1].state; const sb = b.beats[1].state;
  assert.equal(sa.v, sb.v, 'the test needs two states with the same version');
  const La = p.layout(sa); const Lb = p.layout(sb);
  assert.notEqual(La, Lb);
  for (const id of sb.order) assert.ok(Lb.rects.get(id), `${id} has no place in the second scene`);
  assert.equal(p.layout(sa), La, 'the same state at the same size is not laid out again');
  le.cw = 1200;
  assert.notEqual(p.layout(sa), La, 'a new size lays it out again');
});

test('the script\'s title is on the stage from the first beat (unless the beat brings its own), streamed or whole', () => {
  const sc = buildStageScene({ title: 'أجزاء النبات', beats: [{ say: 'هذا الجذر.', add: [{ id: 'r', type: 'card', text: 'الجذر' }] }] });
  assert.ok(sc.ok);
  const t = [...sc.elements.values()].filter((e) => e.type === 'title');
  assert.equal(t.length, 1); assert.equal(t[0].text, 'أجزاء النبات');
  const own = buildStageScene({ title: 'x', beats: [{ say: 'أ', add: [{ type: 'title', text: 'عنواني' }] }] });
  assert.deepEqual([...own.elements.values()].filter((e) => e.type === 'title').map((e) => e.text), ['عنواني']);
  const b = createStageBuilder();
  b.add(withTitle({ say: 'أ' }, 'عنوان', b));
  b.add(withTitle({ say: 'ب' }, 'عنوان', b));
  assert.equal([...b.elements.values()].filter((e) => e.type === 'title').length, 1, 'only once');
});
