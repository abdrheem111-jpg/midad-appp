// 5.13 «يعرف يستخدم الاستراتيجيات والحركات»: the kind of question picks the way, the scene and the move.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rightWay, wayLine, RIGHT_WAYS, WayMemory } from '../src/core/right-way.js';
import { wayById } from '../src/core/explain-ways.js';
import { SCENE_KINDS, buildScene } from '../src/core/live-scenes.js';
import { entryById } from '../src/core/anim-catalog.js';
import { MOVES } from '../src/core/alive/moves/index.js';
import { SOLID_KINDS } from '../src/core/solid3d.js';
import { lessonById, searchLessons } from '../src/core/maths-lessons.js';

test('every rule names a real way, a scene that builds and a move he knows', () => {
  const moves = new Set(MOVES.map((m) => m.id));
  for (const r of RIGHT_WAYS) {
    assert.ok(wayById(r.way), `${r.id}: way ${r.way}`);
    if (r.act) assert.ok(moves.has(r.act), `${r.id}: act ${r.act}`);
    const s = r.step; if (!s) continue;
    if (s.name === 'live_explain') { assert.ok(SCENE_KINDS.includes(s.input.kind), r.id); assert.equal(buildScene(s.input.kind, s.input.data, {}).ok, true, `${r.id}: the scene builds`); }
    else if (s.name === 'stage') assert.ok(entryById(s.input.template), r.id);
    else if (s.name === 'maths_lesson') assert.ok(searchLessons({ text: s.input.text }).length, r.id);
    else if (s.name === 'solid_3d') assert.ok(SOLID_KINDS.includes(s.input.solid), r.id);
    else assert.fail(`${r.id}: ${s.name}`);
  }
});

const PICKS = [
  ['خلفون ليش نقلب الاشاره اذا قسمنا على سالب', 'example'],
  ['ليش ما نقسم على صفر', 'story'],
  ['كيف نحسب الوتر بفيثاغورس', 'picture'],
  ['ايش الفرق بين المحيط والمساحة', 'compare'],
  ['خلفون اشرح لهم كيف نجيب ميل المستقيم من نقطتين', 'picture'],
  ['كيف نحل نظام معادلتين بالحذف', 'steps'],
  ['كيف اعرف اني حليت المعادله صح', 'reverse'],
];
for (const [t, way] of PICKS) test(`«${t}» → ${way}`, () => { assert.equal(rightWay(t)?.way, way); });

test('his own numbers go into the scene', () => {
  assert.deepEqual(rightWay('خلفون مثل حل المتباينه س اصغر من او يساوي سالب 2 على خط الاعداد').step.input.data, { mode: 'ray', at: -2, op: '<=' });
  const line = rightWay('ارسم لهم المستقيم ص يساوي 2 س زائد 3'); assert.deepEqual(line.step.input.data, { mode: 'line', m: 2, c: 3 });
  assert.equal(rightWay('اشرح لهم حل المعادله 2 س زائد 3 يساوي 11').step.input.equation, '2x+3=11');
});
test('a wish he knows can start at once; one with a condition he did not understand waits for the mind', () => {
  assert.equal(rightWay('خلفون اشرح مساحه الدائره من وين طلعت بالرسم').sure, true);
  assert.equal(rightWay('ارسم مساحة الدائرة وقارنها بمزرعة جدي').sure, false);
  for (const t of ['خلفون ارسم حل المتباينه س اصغر من 3 على خط الاعداد', 'ارسم لهم المستقيم ص يساوي 2 س زائد 3', 'اشرح لهم حل المعادله 2 س زائد 3 يساوي 11', 'خلفون اشرح فيثاغورس من البدايه بالرسم']) assert.equal(rightWay(t).sure, true, t);
});
test('what is not maths has no way', () => { for (const t of ['افتح الباوربوينت', 'صباح الخير', 'كم الساعة']) assert.equal(rightWay(t), null); });

test('after two misses with a way he takes another for that question, on every PC', () => {
  const m = new WayMemory({}, { now: () => 5 }); const q = 'ليش ما نقسم على صفر'; const first = rightWay(q).way;
  m.note(q, first, false); m.note(q, first, false);
  const next = rightWay(q, { rank: m }); assert.notEqual(next.way, first); assert.equal(next.learned, true);
  const other = new WayMemory(); other.merge(m.toJSON()); assert.equal(rightWay(q, { rank: other }).way, next.way);
});
test('a way that worked for a question his rules do not know is used the next time', () => {
  const m = new WayMemory({}, { now: () => 5 }); const q = 'ايش هي المصفوفه الصفريه'; m.note(q, 'table', true);
  assert.equal(rightWay(q, { rank: m }).way, 'table');
});
test('the line for the mind is one short line', () => {
  const l = wayLine(rightWay('ليش نقلب الاشاره اذا قسمنا على سالب')); assert.ok(l.length < 260); assert.match(l, /^\[/); assert.ok(!l.includes('\n'));
});
test('a wish that names one of his own scenes by what is seen in it starts that scene', () => {
  const see = (t) => { const w = rightWay(t); return w?.sure ? `${w.step.input.kind}:${w.step.input.data?.mode || ''}` : '-'; };
  for (const [t, want] of [
    ['خلفون ارسم مثلث قائم وارسم مربع على كل ضلع', 'triangle:pyth'], ['ورهم كيف المربعين الصغار يملوا المربع الكبير', 'triangle:pyth'], ['ارسم لهم مربعات على أضلاع المثلث', 'triangle:pyth'], ['خلفون عيد شرح فيثاغورس بالمربعات', 'triangle:pyth'],
    ['قص الدائرة شرايح ورصهم مستطيل', 'circle:area'], ['خلفون قسم الدايرة قطع وخلها تصير مستطيل', 'circle:area'],
    ['لف حبل على الدائرة وشوف كم قطر يطلع', 'circle:circumference'], ['خلفون دحرج عجلة وبين المحيط', 'circle:circumference'], ['سو لنا حركة تاير يلف لفة وحدة ويرسم محيطه', 'circle:circumference'],
    ['ارسم سلم مسنود على جدار', 'triangle:pyth'], ['ارسم المنحنى وبين وين يقطع محور السينات', 'graph:quad'], ['حرك زاوية القطاع وخلهم يشوفوا القوس يكبر', 'circle:arc'],
    ['ارسم لنا درج وبين عليه الارتفاع والمسافة الأفقية عشان يفهمون الميل', 'graph:line'], ['خلفون ارسم جبل وبين عليه الميل', 'graph:line'], ['خلفون ارسم مثلث قائم وسم الأضلاع المقابل والمجاور والوتر بألوان مختلفة', 'triangle:trig'], ['ارسم لهم السلم والجدار والأرض', 'triangle:pyth'],
    ['وضح لنا بميزان كيف المتوسط يكون نقطة التوازن بين القيم', 'meanbeam:'], ['ارسم مثلثين متشابهين وكبر واحد منهم', 'transform:'], ['ارسم مثلث وكبره مرتين', 'transform:'],
  ]) assert.equal(see(t), want, t);
  const quad = rightWay('خلفون ارسم لنا منحنى س تربيع ناقص 4س زائد 3 وبين للشباب وين يقطع محور السينات'); assert.equal(quad.sure, true); assert.deepEqual(quad.step.input.data, { mode: 'quad', a: 1, b: -4, c: 3 });
  assert.deepEqual(rightWay('ارسم الدالة سالب س تربيع زائد 2').step.input.data, { mode: 'quad', a: -1, b: 0, c: 2 });
  assert.deepEqual(rightWay('خلفون افتح لنا الأسطوانة وخلها تنبسط مستطيل ودائرتين عشان يفهمون القانون').step, { name: 'solid_3d', input: { op: 'show', solid: 'cylinder', animate: 'unfold' } });
  assert.deepEqual(rightWay('خلفون اعرض لنا أسطوانة ثلاثية الأبعاد ولففها عشان يشوفونها من كل جهة').step, { name: 'solid_3d', input: { op: 'show', solid: 'cylinder', animate: 'spin' } });
  for (const t of ['ارسم س تربيع وبعدين غير المعامل وخلهم يشوفون كيف يتغير الشكل', 'افتح الأسطوانة', 'ارسم منحنى س تربيع زائد 1 وس تربيع زائد 3', 'خلفون قسم الصف مجموعات', 'ارسم مربع وقص منه قطعة', 'ارسم سلم طوله 7 على جدار ارتفاعه 5', 'افتح ملف الدائرة وقسم الصفحة مستطيلات', 'ليش الدائرة ما فيها أضلاع', 'ارسم دائرة نق 4 وقصها 8 شرايح']) assert.equal(see(t), '-', t);
});
test('his own numbers and shapes in what he wants to see', () => {
  const step = (t) => { const w = rightWay(t); return w?.sure ? w.step.input : null; };
  assert.deepEqual(step('خلفون كبر لهم المثلث بمعامل 3 من نقطة الأصل وورهم الصورة')?.data.t, { kind: 'dilate', k: 3 });
  assert.deepEqual(step('خلفون ورهم متتالية تتضاعف 3 و 6 و 12 و 24 في جدول')?.data, { mode: 'geo', a: 3, r: 2, n: 5 });
  assert.deepEqual(step('سو لهم جدول للمتتالية 5 و 8 و 11')?.data, { mode: 'arith', a: 5, d: 3, n: 5 });
  assert.equal(step('اشرح لهم حل 2س زائد 3 يساوي 11 بالميزان')?.kind, 'balance'); assert.equal(step('اشرح لهم حل 2س زائد 3 يساوي 11')?.kind, 'equation');
  assert.equal(step('ورهم متتالية 3 و 6 و 11 في جدول'), null); // (neither adds nor multiplies)
  assert.deepEqual(step('خلفون لف لهم المنشور الثلاثي وافتحه عشان يشوفوا الشبكة مالته'), { op: 'show', solid: 'triangular_prism', animate: 'unfold' });
  assert.equal(step('خلفون ورهم القطاع كأنه شريحة بيتزا وكيف الزاوية من 360 تعطينا طول القوس')?.data.mode ?? 'arc', 'arc');
  assert.equal(step('خلفون خل العجلة تدور دورة وحدة عشان يشوفوا المحيط كم قطر يساوي')?.data.mode, 'circumference');
});
test('his own word is the way, and which tool to use when is seen side by side', () => {
  for (const [t, way] of [['خلفون خبرهم قصة عن واحد من نزوى يحسب بعد الشمس', 'story'], ['خلفون قارن لهم بين طريقتين في تبسيط جذر 48', 'compare'], ['خلفون باغي طالبين يطلعوا قدام ويمثلوا مستقيمين متعامدين', 'act'], ['متى نستخدم القانون العام', 'compare'], ['ايش يعني عدد غير نسبي', 'compare'], ['كيف نرجع السعر الأصلي بعد الخصم', 'reverse']]) assert.equal(rightWay(t)?.way, way, t);
  assert.equal(rightWay('متى نستخدم القانون العام').step, null);
});
test('what they did, a plain shape to draw, and posts to show start no scene by themselves', () => {
  for (const t of ['شرحنا الكسور', 'شرحنا الزوايا', 'ارسم مربع', 'ارسم دائرة', 'اعرض المنشورات', 'اشرح لهم الفرق بين المعادلة والمتباينة']) assert.notEqual(rightWay(t)?.sure, true, t);
  assert.equal(rightWay('اشرح لهم الفرق بين المحيط والمساحة')?.sure, true);
});
