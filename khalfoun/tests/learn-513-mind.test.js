// 5.13 «يتعلم من استعمالك», through the mind itself (main/brain/index.js) with a stand-in for Claude's
// program: what he learned is answered here and never reaches Claude, and what must reach Claude does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClaudeMind } from '../src/main/brain/index.js';
import { createLearner, counted, QUIET_MS } from '../src/main/learn/learner.js';
import { screenMap, PICTURE_MAX } from '../src/main/brain/eyes.js';
import { LESSON_ANSWERS } from '../src/core/lesson-answers.js';

const Q = 'خلفون ليش ما نقسم على صفر'; const A = '[happy] لأن القسمة توزيع، وما نقدر نوزع على لا أحد.';
const MIN = 60000;

function world({ reply = () => 'تم', review = null, data = {}, others = [], math = null, ui = null, bank = [] } = {}) {
  const W = { clock: Date.parse('2026-12-27T05:00:00Z'), claude: [], events: [], shown: [], saved: null, reviews: [], pushed: null, logs: [] };
  const sdk = {
    tool: (name, description, schema, handler) => ({ name, description, schema, handler }),
    createSdkMcpServer: (o) => ({ type: 'sdk', name: o.name, tools: o.tools }),
    query({ prompt, options }) {
      if (typeof prompt === 'string') { // one-shot
        return (async function* one() { yield { type: 'result', subtype: 'success', is_error: false, result: '' }; }());
      }
      const it = prompt[Symbol.asyncIterator](); const tools = options.mcpServers?.khalfoun?.tools || [];
      async function* run() {
        yield { type: 'system', subtype: 'init', session_id: 's', model: 'x' };
        for (;;) {
          const { value, done } = await it.next(); if (done) return;
          const t = typeof value.message.content === 'string' ? value.message.content : value.message.content.at(-1).text;
          W.claude.push(t); const r = reply(t);
          if (r.tool) { yield { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'u', name: `mcp__khalfoun__${r.tool[0]}`, input: r.tool[1] }] } }; await tools.find((x) => x.name === r.tool[0]).handler(r.tool[1]); }
          const say = typeof r === 'string' ? r : r.say;
          yield { type: 'assistant', message: { content: [{ type: 'text', text: say }] } };
          yield { type: 'result', subtype: 'success', is_error: false, result: say };
        }
      }
      const g = run(); g.interrupt = async () => {}; g.close = () => {}; return g;
    },
  };
  const eyes = { look: async () => ({ ok: false }), find: async () => ({ ok: true, boxes: [] }), changed() {}, screen: screenMap({ bounds: { x: 0, y: 0, width: 1280, height: 720 }, workArea: { x: 0, y: 0 }, scaleFactor: 1 }, PICTURE_MAX, Infinity) };
  let mind = null;
  W.learner = createLearner({ store: { read: async () => data, write: async (x) => { W.saved = JSON.parse(JSON.stringify(x)); } }, now: () => W.clock, log: (...a) => W.logs.push(a.join(' ')),
    oneShot: async (s, p) => { W.reviews.push(p); return review ? review(p) : null; }, math, bank, cloud: { push: (x) => { W.pushed = JSON.parse(JSON.stringify(x)); }, pull: async () => others } });
  mind = createClaudeMind({ userData: '/tmp/kh-learn', exePath: '/tmp/claude.exe', platform: 'linux', sdk, eyes, learner: () => W.learner, run: async () => ({ ok: true }), hideWhile: (fn) => fn(), log: (...a) => W.logs.push(a.join(' ')),
    send: (ch, e) => { if (ch === 'mind:event') W.events.push(e); else if (e?.id) { W.shown.push([e.kind, e.payload]); setImmediate(() => mind.uiReply(e.id, ui ? ui(e) : { ok: true, beats: 5 })); } }, getSettings: () => ({ level: 3, mind: 'claude' }) });
  W.mind = mind; W.ask = async (t, ctx = {}) => { const r = await mind.ask(t, { via: 'voice', turn: 7, period: 'رياضيات تاسع ١', ...ctx }); await new Promise((ok) => { setTimeout(ok, 5); }); return r; };
  W.said = () => W.events.filter((e) => e.type === 'text').at(-1)?.text;
  return W;
}

test('the second section asks the same thing in other words and Claude is not asked', async () => {
  const W = world({ reply: () => A });
  await W.ask(Q); assert.equal(W.claude.length, 1);
  W.clock += 60 * MIN; const r = await W.ask('الطالب يسأل ليش ما ينفع نقسم على الصفر');
  assert.equal(r.self, 'answer'); assert.equal(W.claude.length, 1); assert.match(r.say, /القسمة توزيع/); assert.equal(W.events.at(-1).turn, 7);
  W.mind.close();
});
test('«لا غلط» right after it: forgotten, and Claude is told to correct it', async () => {
  const W = world({ reply: (t) => (/والمعلم يقول غلط/.test(t) ? '[sorry] صح عليك، خلنا نصلحها.' : A) });
  await W.ask(Q); W.clock += 60 * MIN; await W.ask(Q); W.clock += 5000; await W.ask('لا غلط');
  assert.equal(W.claude.length, 2); assert.match(W.claude.at(-1), /والمعلم يقول غلط/); W.clock += 60 * MIN;
  await W.ask(Q); assert.equal(W.claude.length, 3); W.mind.close();
});
test('an explanation Claude drew once is drawn again at once for the next section', async () => {
  const W = world({ reply: () => ({ tool: ['live_explain', { kind: 'triangle', data: { mode: 'pyth', a: 6, b: 8 } }], say: '[proud] شوفوا كيف المربعين الصغار ملوا الكبير.' }) });
  await W.ask('خلفون وضح لهم ليش مربع الوتر في فيثاغورس يساوي مجموع المربعين'); const n = W.shown.length; assert.ok(n >= 1);
  W.clock += 60 * MIN; const r = await W.ask('خلفون وضح لهم ليش مربع الوتر في فيثاغورس يساوي مجموع المربعين');
  assert.equal(r.self, 'show'); assert.equal(W.claude.length, 1); assert.equal(W.shown.length, n * 2); assert.match(W.said(), /ملوا الكبير/); W.mind.close();
});
test('a drawing wish he is sure of starts with the teacher\'s own numbers, without Claude', async () => {
  const W = world(); const r = await W.ask('خلفون ارسم حل المتباينه س اصغر من 3 على خط الاعداد');
  assert.equal(r.self, 'show'); assert.equal(W.claude.length, 0); const live = W.shown.find(([k]) => k === 'live'); assert.deepEqual([live[1].kind, live[1].data.at, live[1].data.op], ['graph', 3, '<']); W.mind.close();
});
test('a show that fails is handed to Claude', async () => {
  const W = world({ ui: () => ({ ok: false, error: 'closed' }) }); await W.ask('خلفون ارسم حل المتباينه س اصغر من 3 على خط الاعداد'); assert.equal(W.claude.length, 1); W.mind.close();
});
test('a sum he knows is done here with his move', async () => {
  const W = world(); const r = await W.ask('خلفون احسب الميل بين النقطتين 2 و 3 و 5 و 9'); assert.equal(r.self, 'sum'); assert.match(r.say, /الميل 2/); assert.equal(W.claude.length, 0);
  assert.equal(W.shown.find(([k]) => k === 'body_math')[1].move, 'point'); W.mind.close();
});
test('in class, a question said without his name may be for the pupils: he never answers it by himself', async () => {
  const W = world({ reply: () => A }); await W.ask(Q); W.clock += 60 * MIN;
  await W.ask('ليش ما نقسم على صفر', { session: true }); assert.equal(W.claude.length, 2);
  await W.ask('شكرا', { session: true }); assert.equal(W.claude.length, 3); W.mind.close();
});
test('what he answered by himself is told to Claude with the next sentence, once', async () => {
  const W = world({ reply: () => A }); await W.ask(Q); W.clock += 60 * MIN; await W.ask(Q); await W.ask('طيب وليش كذا'); assert.match(W.claude.at(-1), /جاوبت بنفسي قبل شوي/); await W.ask('طيب وبعدين'); assert.doesNotMatch(W.claude.at(-1), /جاوبت بنفسي/); W.mind.close();
});
test('Claude gets the way, the scene and the move that fit, in one line', async () => {
  const W = world(); await W.ask('خلفون كيف نثبت ان الوتر اطول ضلع في المثلث القايم'); assert.match(W.claude[0], /الأنسب لهالسؤال: .*live_explain triangle/); W.mind.close();
});
test('the quick plan is not asked about a question; an order for the computer still is', async () => {
  const W = world(); await W.learner.load();
  for (const t of [Q, 'خلفون ارسم لهم المستقيم ص يساوي 2 س زائد 3', 'صباح الخير يا خلفون', 'خلفون 3 س زائد 4 يساوي 10 كم س', 'مثلث قائم ضلعينه 3 و 4 كم الوتر']) assert.equal(W.learner.skipsPlan(t), true, t);
  for (const t of ['خلفون افتح الباوربوينت', 'خلفون ارسم مثلث في الباوربوينت', 'كبر الخط', 'حط جدول ثلاث صفوف', 'روح للشريحه الثالثه', 'كيف اطلع من ملء الشاشه', 'سكر النافذه']) assert.equal(W.learner.skipsPlan(t), false, t);
  W.mind.close();
});
test('the second look runs only in the quiet, proves the sums, and teaches him other words', async () => {
  const W = world({ reply: () => A, math: { solve: async (task, e) => ({ ok: true, answer: String(eval(e.replace(/\^/g, '**'))) }) },
    review: (p) => { const items = JSON.parse(p.slice(p.indexOf('['), p.lastIndexOf(']\n\nرد') + 1)); return JSON.stringify({ items: items.map((x) => ({ id: x.id, ok: true, same: null, ways: ['ايش يمنعنا نقسم على صفر'], again: [], checks: ['6/2 = 3'] })) }); } });
  await W.ask(Q); assert.equal(await W.learner.review(), null); // he has just spoken
  W.clock += QUIET_MS + 1; assert.equal(await W.learner.review(), null); // one new answer waits for more
  W.clock += 13 * 60 * MIN; const r = await W.learner.review(); assert.equal(r.ok, 1); assert.equal(W.reviews.length, 1);
  W.clock += MIN * 2; const n = W.claude.length; await W.ask('خلفون ايش يمنعنا نقسم على صفر'); assert.equal(W.claude.length, n); W.mind.close();
});
test('a sum the engine finds wrong takes its answer away', async () => {
  const W = world({ reply: () => A, math: { solve: async () => ({ ok: true, answer: '1' }) }, review: (p) => JSON.stringify({ items: [{ id: /"id": "([^"]+)"/.exec(p)[1], ok: true, same: null, ways: [], again: [], checks: ['6/2 = 4'] }] }) });
  await W.ask(Q); W.clock += 13 * 60 * MIN; await W.learner.review({ force: true }); const n = W.claude.length; await W.ask(Q); assert.equal(W.claude.length, n + 1); W.mind.close();
});
test('no pupil\'s name goes to the file or to OneDrive', async () => {
  const W = world({ reply: () => '[happy] أحسنت يا مازن، لأن القسمة توزيع وما نقدر نوزع على لا أحد.' }); const students = ['مازن البلوشي', 'سالم الحارثي'];
  await W.ask('خلفون مازن يسأل ليش ما نقسم على صفر', { students }); await W.ask('خلفون سالم ليش غلط في ميل المستقيم', { students }); await W.ask('شكرا يا خلفون', { students }); await W.learner.flush();
  const all = JSON.stringify([W.saved, W.pushed]); assert.ok(!/مازن|سالم|البلوشي|الحارثي/.test(all), all.slice(0, 400)); assert.equal(W.saved.answers.entries.length, 1); W.mind.close();
});
test('what his other PC learned is known here', async () => {
  const W = world({ reply: () => A }); await W.ask(Q); await W.learner.flush(); const other = W.pushed; W.mind.close();
  const V = world({ others: [other] }); const r = await V.ask(Q); assert.equal(r.self, 'answer'); assert.equal(V.claude.length, 0); V.mind.close();
});
test('«كم تعلمت» tells the truth in numbers', async () => {
  const W = world({ reply: () => A }); assert.match((await W.ask('خلفون كم تعلمت مني')).say, /البداية/); await W.ask(Q); for (let i = 0; i < 6; i += 1) { W.clock += 60 * MIN; await W.ask(Q); }
  const r = await W.ask('خلفون كم تعلمت'); assert.match(r.say, /تعلمت جواب واحد\./); assert.match(r.say, /رديت بروحي ٦ مرات من ٧/); W.mind.close();
});
test('his own answer is taken in his own words', async () => {
  const W = world(); await W.ask('خلفون إذا سألوك ليش ما نقسم على صفر قول: جربوا تقسموا كيكة على ولا واحد'); const r = await W.ask(Q); assert.match(r.say, /كيكة على ولا واحد/); assert.equal(W.claude.length, 0); W.mind.close();
});

test('the known questions of grade 9–10 are answered on the first day, and «ارسمها لهم» after one shows the scene that fits it', async () => {
  const W = world({ bank: LESSON_ANSWERS });
  const r = await W.ask('خلفون الطالب يسأل ليش نقلب الإشارة لما نقسم على سالب'); assert.equal(r.self, 'answer'); assert.equal(W.claude.length, 0); assert.match(r.say, /انقلب|يقلب/);
  W.clock += 20000; const d = await W.ask('ارسمها لهم'); assert.equal(d.self, 'show'); assert.equal(W.claude.length, 0); assert.match(JSON.stringify(W.shown), /inequality_flip_negative/);
  assert.match(W.learner.howMuch(), /بعدني في البداية/); // (what came with him is not what he learned)
  W.clock += 10 * MIN; await W.ask('خلفون ارسمها لهم'); assert.equal(W.claude.length, 1); W.mind.close(); // (nothing just said to draw: Claude's)
});
test('in class «ارسمها» without his name is for the pupils', async () => {
  const W = world({ bank: LESSON_ANSWERS }); await W.ask('خلفون ايش هو الميل', { session: true }); W.clock += 9000;
  const r = await W.ask('ارسمها', { session: true }); assert.notEqual(r.self, 'show'); W.mind.close();
});
test('after Claude answered a question, «وريهم بالرسم» is shown at once too', async () => {
  const W = world({ reply: () => '[happy] لأن الخط الواقف ما يمشي يمين.' }); await W.ask('خلفون ايش هو الميل'); W.clock += 9000;
  const r = await W.ask('وريهم بالرسم'); assert.equal(r.self, 'show'); assert.equal(W.claude.length, 1); assert.equal(W.shown.at(-1)[1].kind, 'graph'); W.mind.close();
});
test('a scene asked for by what is seen in it starts without the quick plan and without Claude', async () => {
  const W = world(); assert.equal(W.learner.skipsPlan('خلفون قص الدائرة شرايح ورصهم مستطيل'), true);
  const r = await W.ask('خلفون قص الدائرة شرايح ورصهم مستطيل'); assert.equal(r.self, 'show'); assert.equal(W.claude.length, 0); assert.equal(W.shown.at(-1)[1].kind, 'circle'); W.mind.close();
});

test('a lesson\'s plan that did not work goes down, the one that worked comes first', async () => {
  const W = world(); await W.learner.load(); const plans = [{ way: 'picture' }, { way: 'table' }, { way: 'story' }];
  assert.deepEqual(W.learner.rank('om9-1-2-4', plans), plans);
  for (let i = 0; i < 3; i += 1) { W.learner.result({ lesson: 'om9-1-2-4', way: 'picture' }, false); W.learner.result({ lesson: 'om9-1-2-4', way: 'table' }, true); }
  assert.deepEqual(W.learner.rank('om9-1-2-4', plans).map((p) => p.way), ['table', 'picture', 'story']); assert.deepEqual(W.learner.rank('om9-1-2-5', plans), plans); W.mind.close();
});
test('the volume of a cylinder: the answer is said and the solid turns on its card', async () => {
  const W = world(); const r = await W.ask('خلفون أسطوانة نصف قطرها 3 وارتفاعها 10 كم حجمها'); assert.equal(r.self, 'sum'); assert.match(r.say, /90/); assert.equal(W.claude.length, 0); assert.match(JSON.stringify(W.shown), /cylinder/); W.mind.close();
});
test('his numbers are said as people say them', () => {
  const w = ['جواب واحد', 'جوابين', 'أجوبة', 'جواب']; assert.deepEqual([1, 2, 3, 10, 11, 103, 120].map((n) => counted(n, w)), ['جواب واحد', 'جوابين', '٣ أجوبة', '١٠ أجوبة', '١١ جواب', '١٠٣ أجوبة', '١٢٠ جواب']);
});
