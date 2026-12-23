// 5.18: the clocks of the three roads, the plan asked for before the sentence is closed, and «اختبر سرعتك».
import test from 'node:test';
import assert from 'node:assert/strict';
import { runSpeedTest, wantsSpeedTest, HERE, ASKED } from '../src/renderer/speed-test.js';
import { parseOrder } from '../src/core/pilot.js';
import { LatencyMeter } from '../src/core/latency.js';

test('«اختبر سرعتك» is heard in the ways he may say it, and nothing else is', () => {
  for (const t of ['اختبر سرعتك', 'خلفون اختبر سرعتك', 'يا خلفون قيس سرعتك', 'سوي اختبار السرعة', 'افحص سرعة الأوامر']) assert.ok(wantsSpeedTest(t), t);
  for (const t of ['سرعة السيارة ستين', 'اختبر الطلاب', 'قيس الزاوية', 'اختبار الرياضيات بكرة']) assert.ok(!wantsSpeedTest(t), t);
});

test('every order of the test is understood here alone, and leaves nothing behind but a closed Notepad', () => {
  for (const s of HERE) { const o = parseOrder(s, { named: true, recent: true }); assert.ok(o && !o.rest && o.steps.length === 1, s); }
  assert.equal(parseOrder(HERE.at(-1), { named: true }).steps[0].op, 'close'); assert.equal(ASKED.length, 3);
});

test('the test times the three roads, says them in one bubble and writes them in the log', async () => {
  let clock = 0; const said = []; const notes = []; const did = [];
  const out = await runSpeedTest({
    now: () => clock, step: async (s) => { did.push(s.op); clock += 120; return { ok: true }; },
    plan: async (o, on) => { clock += 1400; on({ op: 'key' }); clock += 600; return { end: 'done', steps: 1 }; }, ask: async () => 5200,
    show: (t) => said.push(t), note: (l) => notes.push(l),
  });
  assert.equal(out.here.length, HERE.length); assert.ok(out.here.every((x) => x.ok)); assert.deepEqual(out.plan[0], { first: 1400, all: 2000 }); assert.equal(out.full, 5200);
  assert.match(said.at(-1), /١٫٤ ث/); assert.match(said.at(-1), /٥٫٢ ث/); assert.ok(notes.some((l) => /^speedtest: plan first 1400 ms/.test(l))); assert.equal(did.at(-1), 'close');
});

test('what does not work is named, never hidden; with no Claude only the first road is timed', async () => {
  const said = []; const r = await runSpeedTest({ step: async (s) => (s.op === 'open' ? { ok: false, why: 'no_app' } : { ok: true }), plan: null, ask: null, show: (t) => said.push(t), note: () => {} });
  assert.equal(r.here[0].ok, false); assert.match(said.at(-1), /ما زبط: «افتح المفكرة»/); assert.doesNotMatch(said.at(-1), /يحتاج تفكير/);
});

test('the numbers of each road are kept apart', () => {
  const m = new LatencyMeter(); for (const k of ['pilot', 'pilot_all', 'plan', 'mind_act']) assert.ok(m.note(k, 900), k);
  assert.equal(m.lines().length, m.report().length);
});

// ---------------------------------------------------------------- in the page
const { createPilotUi, GUESS_MS, planDoor } = await import('../src/renderer/pilot-ui.js');
function page({ plan, step = async () => ({ ok: true }) }) {
  const seen = { did: [], mind: [], shown: [], notes: [] }; let jobs = 0; const live = new Set(); let list = [];
  const gate = { live: (id) => live.has(id), begin: (n, fn) => { const id = ++jobs; live.clear(); live.add(id); Promise.resolve(fn(id)); return { act: 'run', id }; } };
  const ui = createPilotUi({ pilot: { step: async (s) => { if (s.op !== 'land') seen.did.push(s); return s.op === 'land' ? { ok: true } : step(s); }, begin() {}, stop() {}, done() {} }, gate, steps() {}, show: (t) => seen.shown.push(t), local() {}, note: (l) => seen.notes.push(l),
    toMind: (t) => seen.mind.push(t), mindOn: () => true, plan, learned: { all: () => list, keep: (l) => { list = l; } } });
  return { ui, seen, learned: () => list, settle: (ms = 30) => new Promise((r) => { setTimeout(r, ms); }) };
}
const says = (steps, more = {}) => async (o, on) => { for (const s of steps) { await null; on(s); } return { ok: true, end: 'done', steps: steps.length, ...more }; };

test('a new kind of order: Claude is asked while he finishes his sentence, and what it wrote is used at once', async () => {
  const asked = []; const p = page({ plan: (o, on) => { asked.push(o.text); return says([{ op: 'focus', app: 'word' }, { op: 'key', key: 'zoom_in' }])(o, on); } });
  const said = 'لو تخلي الوورد يبين حق اللي قاعدين ورا'; p.ui.words(said, true); await p.settle(GUESS_MS + 80);
  assert.deepEqual(asked, [said]); assert.deepEqual(p.seen.did, []); // asked, and nothing is done before he is finished
  assert.equal(p.ui.quick(said), true); await p.settle(); assert.equal(asked.length, 1); assert.deepEqual(p.seen.did.map((s) => s.op), ['focus', 'key']);
  assert.ok(p.seen.notes.some((l) => /^speed: quick plan \(asked early\), first step \d+ ms, all \d+ ms, 2 steps/.test(l)), p.seen.notes.join('\n'));
});

test('he went on talking: what was written for half the sentence is not done; without his name, or left hanging, nothing is asked', async () => {
  const asked = []; const p = page({ plan: (o, on) => { asked.push(o.text); return says([{ op: 'key', key: /بس/.test(o.text) ? 'zoom_out' : 'zoom_in' }])(o, on); } });
  p.ui.words('لو تخلي الوورد يبين حق اللي قاعدين ورا', true); await p.settle(GUESS_MS + 80);
  p.ui.quick('لو تخلي الوورد يبين حق اللي قاعدين ورا بس أصغر'); await p.settle(); assert.deepEqual(p.seen.did, [{ op: 'key', key: 'zoom_out' }]); assert.equal(asked.length, 2);
  const q = page({ plan: (o, on) => { asked.push('!'); return says([])(o, on); } });
  q.ui.words('لو تخلي الوورد يبين حق اللي قاعدين ورا', false); await q.settle(GUESS_MS + 80); q.ui.words('ودني على الملف اللي كنت فيه في', true); await q.settle(GUESS_MS + 80); q.ui.words('كم ناتج سبعة في ثمانية', true); await q.settle(GUESS_MS + 80);
  q.ui.words('العيال ورا ما يشوفوا قرب الصفحة', true); await q.settle(GUESS_MS + 80); // (understood here)
  assert.ok(!asked.includes('!'));
});

test('an order done here writes how long it took; an order that needs one thing from him asks it, and his answer goes on', async () => {
  const turns = []; const p = page({ plan: (o, on) => { turns.push(o); return turns.length === 1 ? says([], { end: 'ask', ask: 'أي ملف تقصد: الدرجات ولا الخطة؟' })(o, on) : says([{ op: 'file', query: 'الخطة' }])(o, on); } });
  p.ui.take('كبر الصفحة', { typed: true }); await p.settle(); assert.ok(p.seen.notes.some((l) => /^speed: here, first step \d+ ms, all \d+ ms, 1 steps «كبر الصفحة»/.test(l)), p.seen.notes.join('\n'));
  p.ui.quick('طلع لي الملف اللي سويته أمس'); await p.settle(); assert.ok(p.seen.shown.some((t) => /الدرجات ولا الخطة/.test(t))); assert.deepEqual(p.seen.mind, []);
  assert.equal(p.ui.take('الخطة', { typed: true }), true); await p.settle();
  assert.match(turns[1].note, /He answers: «الخطة»/); assert.equal(p.seen.did.at(-1).query, 'الخطة');
});

test('«لا، قصدي …»: what he meant is done, and the same words are right next time', async () => {
  const p = page({ plan: null }); const odd = 'خلي الصفحة أوضح للي ورا';
  p.ui.take(odd, { typed: true }); await p.settle(); const first = p.seen.did.length;
  if (first) {
    assert.equal(p.ui.take('لا قصدي ملي الشاشة', { typed: true }) || p.ui.take('لا قصدي كبر النافذة', { typed: true }), true); await p.settle();
    const meant = p.seen.did.at(-1); assert.ok(p.seen.did.length > first); assert.equal(p.learned().length, 1);
    p.ui.take(odd, { typed: true }); await p.settle(); assert.deepEqual(p.seen.did.at(-1), meant);
  } else assert.fail('the first words were not understood at all');
});

test('a step that did not work: another way is asked for once, and only then the full mind', async () => {
  const notes = []; const p = page({ plan: (o, on) => { notes.push(o.note); return says([{ op: 'press', target: { name: notes.length === 1 ? 'مشاركة' : 'Share', roles: null } }])(o, on); }, step: async (s) => (s.target?.name === 'Share' ? { ok: true } : { ok: false, handOff: true, why: 'not_found' }) });
  p.ui.quick('ابغى أشارك هالشي مع الإدارة'); await p.settle(60); assert.equal(notes.length, 2); assert.ok(notes[1].length > 10); assert.deepEqual(p.seen.mind, []);
  const bad = page({ plan: says([{ op: 'press', target: { name: 'مشاركة', roles: null } }]), step: async () => ({ ok: false, handOff: true, why: 'not_found' }) });
  bad.ui.quick('ابغى أشارك هالشي مع الإدارة'); await bad.settle(80); assert.equal(bad.seen.mind.length, 1);
});
