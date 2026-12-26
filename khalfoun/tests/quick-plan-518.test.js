// 5.18: the quick plan (an order not understood on the PC → steps, line by line) and the orders learned from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { officeLines, planReader, planStep, planTurn, worthAPlan, QUICK_PROMPT } from '../src/core/quick-plan.js';
import { learnFrom, matchLearned, isNo } from '../src/core/learned-orders.js';
import { createQuickPlanner } from '../src/main/brain/quick-planner.js';
import { createPilotUi, planDoor } from '../src/renderer/pilot-ui.js';

test('every example in the instructions is a plan it can really do', () => {
  const lines = QUICK_PROMPT.split('\nOrder: ').slice(1).flatMap((x) => x.split('\n').slice(1)).filter((l) => l && !l.startsWith('['));
  assert.ok(lines.length > 10);
  for (const l of lines) { const o = JSON.parse(l); if (!o.end && !o.mind && !o.look) assert.ok(planStep(o), l); }
  assert.ok(QUICK_PROMPT.length < 9500, 'short, so it answers fast');
});

test('a line is done when it is complete; what is not a step ends it there', () => {
  const got = []; const r = planReader({ step: (s) => got.push(s.op) });
  r.push('{"do":"open","wh'); assert.deepEqual(got, []);
  r.push('at":"word"}\n{"do":"type","text":"مرحبا"}'); assert.deepEqual(got, ['open']);
  assert.deepEqual(r.finish(), { end: 'done', steps: 2 }); assert.deepEqual(got, ['open', 'type']);
  const bad = []; const b = planReader({ step: (s) => bad.push(s.op), bad: () => {} });
  b.push('{"do":"open","what":"word"}\n{"do":"open","what":"powershell"}\n{"do":"type","text":"x"}\n{"end":true}\n');
  assert.deepEqual(bad, ['open']); assert.equal(b.finish().end, 'mind');
  const m = planReader({ step: () => assert.fail('no step') }); m.push('```json\n{"mind":true}\n'); assert.equal(m.end, 'mind');
  const p = planReader({ step: () => {} }); p.push('أكيد، بفتح الوورد'); assert.equal(p.finish().end, 'mind');
  assert.equal(planReader({ step: () => {} }).finish().end, 'cut');
});

test('only steps the pilot may do: no address, no shell, no blocked key, no class command that is not one', () => {
  for (const a of [{ do: 'site', text: 'https://x.com' }, { do: 'open', what: 'cmd' }, { do: 'keys', what: 'win+r' }, { do: 'class', text: 'افتح الوورد' }, { do: 'rm' }, null, { do: 'type', text: '' }]) assert.equal(planStep(a), null, JSON.stringify(a));
  assert.deepEqual(planStep({ do: 'write', text: 'مرحبا', color: 'فستقي', size: 'big', at: 'top-right' }), { op: 'ink', do: 'write', text: 'مرحبا', color: '#93C572', size: 1.7, at: 'top-right' });
  assert.deepEqual(planStep({ do: 'recolour', which: 'all', color: '#ff0000' }), { op: 'ink', do: 'colour', color: '#FF0000', which: 'all' });
  assert.deepEqual(planStep({ do: 'class', text: 'مؤقت ٥ دقايق' }), { op: 'local', text: 'مؤقت ٥ دقايق' });
  assert.equal(planStep({ do: 'close', what: 'word' }).app, 'word');
});

test('which sentences are worth it', () => {
  for (const t of ['خلنا نشوف الوورد', 'ودني للعرض', 'ابغى اللي على الشاشة يصير أكبر', 'الخط صغير ما يشوفونه', 'فكني من هالنافذة']) assert.equal(worthAPlan(t), true, t);
  for (const t of ['اشرح لي الكسور', 'ليش طلع الجواب سالب', 'كم ناتج ٥ في ٦', 'وش في الشاشة؟', 'يا أحمد جاوب', 'حل هذي', 'كبر هذا', 'اكتب كلمة السر في الخانة', '']) assert.equal(worthAPlan(t), false, t);
  assert.match(planTurn({ text: 'x', window: 'النافذة: Word', done: ['أفتح الوورد'], note: 'n' }), /Word[\s\S]*do not repeat[\s\S]*Order: x$/);
});

/** A Claude that writes the pieces it is given, and says it is finished. */
function fakeBrain(answers) {
  const made = [];
  const makeBrain = (o) => { const b = { o, asked: [], started: 0, stopped: 0, start() { b.started += 1; }, stop() { b.stopped += 1; }, reset() { b.resets = (b.resets || 0) + 1; }, close() { b.closed = true; },
    ask: async (t) => { b.asked.push(t); const a = answers.shift(); if (typeof a === 'function') return a(o); for (const c of a.pieces || []) { await null; o.onEvent({ type: 'delta', text: c }); } return a.r || { ok: true, text: (a.pieces || []).join('') }; } }; made.push(b); return b; };
  return { made, makeBrain };
}
const planner = (answers, more = {}) => { const f = fakeBrain(answers); return { ...f, p: createQuickPlanner({ sdk: {}, cwd: '.', env: () => ({}), apiKeyChosen: () => false, ready: () => true, makeBrain: f.makeBrain, ...more }) }; };

test('the small talk has no tools and the fast model; steps come while it writes', async () => {
  const { p, made } = planner([{ pieces: ['{"do":"open","what":"word"}\n', '{"do":"type","text":"س"}\n{"end":true}'] }]);
  const got = []; const r = await p.plan({ text: 'خلنا نشتغل في الوورد' }, (s) => got.push(s.op));
  assert.deepEqual(got, ['open', 'type']); assert.equal(r.ok, true); assert.equal(r.steps, 2);
  assert.equal(made[0].o.bare, true); assert.equal(made[0].o.model, 'haiku'); assert.match(made[0].asked[0], /Order: خلنا/);
});

test('«not mine» is known at once; slow, stopped, signed out or out of credit → the full mind; it rests after a limit', async () => {
  const a = planner([{ pieces: ['{"mind":true}\n', 'لا يهم'] }]); assert.equal((await a.p.plan({ text: 'x' }, () => {})).end, 'mind');
  const slow = planner([() => new Promise(() => {})], { firstMs: 20 }); const s = await slow.p.plan({ text: 'x' }, () => {}); assert.equal(s.end, 'slow'); assert.equal(slow.made[0].stopped, 1);
  const st = planner([() => new Promise(() => {})]); const w = st.p.plan({ text: 'x' }, () => {}); await null; st.p.stop(); assert.equal((await w).end, 'stopped');
  const lim = planner([{ r: { ok: false, error: 'limit' } }]); assert.equal((await lim.p.plan({ text: 'x' }, () => {})).ok, false); assert.equal((await lim.p.plan({ text: 'x' }, () => {})).end, 'off');
  const off = planner([], { ready: () => false }); assert.equal((await off.p.plan({ text: 'x' }, () => {})).end, 'off'); assert.equal(off.made.length, 0);
});

test('a late line of a plan that was stopped is never done', async () => {
  let say; const { p } = planner([(o) => { say = o.onEvent; return new Promise(() => {}); }]);
  const got = []; const w = p.plan({ text: 'x' }, (s) => got.push(s)); await null; await null; p.stop(); await w;
  say({ type: 'delta', text: '{"do":"open","what":"word"}\n' }); assert.deepEqual(got, []);
});

// ---------------------------------------------------------------- learned
const store = () => { let l = []; return { all: () => l, keep: (x) => { l = x; } }; };

test('said once, known the next time, with another program, colour, button or text in its place', () => {
  const s = store();
  assert.ok(learnFrom('خلنا نشوف شو في الوورد', [{ op: 'focus', app: 'word' }], s));
  assert.deepEqual(matchLearned('خلنا نشوف شو في الإكسل', s.all()).steps, [{ op: 'focus', app: 'excel' }]);
  assert.deepEqual(matchLearned('خلنا نشوف شو في اليوتيوب', s.all()).steps[0].op, 'url');
  assert.ok(learnFrom('خط لي بالبنط العريض كلمة مبروك بلون عنابي', [{ op: 'ink', do: 'write', text: 'مبروك', color: '#7B1E3A', size: 1.7 }], s));
  assert.deepEqual(matchLearned('خط لي بالبنط العريض كلمة انتبهوا بلون أزرق فاتح', s.all()).steps, [{ op: 'ink', do: 'write', text: 'انتبهوا', color: '#76B5EB', size: 1.7 }]);
  assert.equal(matchLearned('خلنا نشوف الدرس', s.all()), null); assert.equal(matchLearned('خلنا نشوف شو في البيت', s.all()), null);
});

test('nothing is learned from words he did not say, and a pattern of almost nothing stays word for word', () => {
  const s = store();
  assert.equal(learnFrom('اكتب لهم تذكير', [{ op: 'type', text: 'الاختبار بكرة' }], s), null);
  learnFrom('فج الوورد', [{ op: 'open', app: 'word' }], s); assert.deepEqual(matchLearned('فج الوورد', s.all()).steps, [{ op: 'open', app: 'word' }]); assert.equal(matchLearned('فج الإكسل', s.all()), null);
  assert.equal(matchLearned('فج الوورد', s.all(), true), null); // in class, without his name: only a pattern with enough words of its own
  assert.ok(isNo('لا مو كذا')); assert.ok(isNo('غلط')); assert.ok(!isNo('لازم نكمل'));
});

// ---------------------------------------------------------------- in the page
function page({ plan, step = async () => ({ ok: true }), learned = store() } = {}) {
  const seen = { did: [], mind: [], shown: [], steps: [], ink: [], told: [] };
  let jobs = 0; const live = new Set();
  const gate = { live: (id) => live.has(id), begin: (n, fn) => { const id = ++jobs; live.clear(); live.add(id); Promise.resolve(fn(id)); return { act: 'run', id }; } };
  const ui = createPilotUi({ pilot: { step: async (s) => { if (s.op !== 'land') seen.did.push(s); return s.op === 'land' ? { ok: true } : step(s); }, begin() {}, stop() {}, done: (l) => seen.told.push(l) }, gate, steps: (p) => seen.steps.push(p), show: (t) => seen.shown.push(t), local: (t) => seen.did.push({ op: 'local', text: t }),
    toMind: (t, o) => seen.mind.push(t), mindOn: () => true, plan, learned, ink: async (s) => { seen.ink.push(s); return { ok: true }; } });
  return { ui, seen, learned, settle: () => new Promise((r) => { setTimeout(r, 120); }) }; // (a timer of 0 is up to 16 ms on Windows, and an order may be tried three times)
}
const says = (steps, end = 'done') => async (o, on) => { for (const s of steps) { await null; on(s); } return { ok: end === 'done', end, steps: steps.length }; };

test('the page does the steps as they come, and next time knows the order by itself', async () => {
  let asked = 0; const p = page({ plan: (o, on) => { asked += 1; return says([{ op: 'focus', app: 'word' }, { op: 'format', fmt: 'color', value: '#C2243A' }])(o, on); } });
  assert.equal(p.ui.quick('لو تخلي عنوان الوورد يصير مثل لون الرمان'), true); await p.settle();
  assert.deepEqual(p.seen.did.map((s) => s.op), ['focus', 'format']); assert.deepEqual(p.seen.mind, []); assert.ok(p.seen.shown.includes('تم 👍'));
  assert.equal(p.ui.take('لو تخلي عنوان الوورد يصير مثل لون البحر', { typed: true }), true); await p.settle();
  assert.equal(asked, 1); assert.equal(p.seen.did[3].value, '#006994');
  // «لا، مو كذا»: forgotten, and the quick plan is told what was wrong
  assert.equal(p.ui.take('لا مو كذا', { typed: true }), true); await p.settle(); assert.equal(asked, 2); assert.deepEqual(p.learned.all(), []);
});

test('what is not its own goes to the full mind with the whole sentence, and what was done is told', async () => {
  const p = page({ plan: says([{ op: 'open', app: 'word' }], 'mind') }); p.ui.quick('خلنا نشوف الوورد ونلخص الدرس'); await p.settle();
  assert.deepEqual(p.seen.mind, ['خلنا نشوف الوورد ونلخص الدرس']); assert.equal(p.seen.told.at(-1).length, 1); assert.deepEqual(p.learned.all(), []);
  const f = page({ plan: says([{ op: 'press', target: { name: 'حفظ', roles: null } }]), step: async () => ({ ok: false, handOff: true, why: 'not_found' }) }); f.ui.quick('ابغى زر الحفظ'); await f.settle(); assert.equal(f.seen.mind.length, 1);
  const n = page({ plan: null }); assert.equal(n.ui.quick('خلنا نشوف الوورد'), false);
  const c = page({ plan: says([]) }); assert.equal(c.ui.quick('خلنا نشوف الوورد', { session: true }), false); // in class, without his name
});

test('a button not found by its Arabic name: the quick plan gets a go with the names of the window', async () => {
  const notes = []; let k = 0;
  const p = page({ plan: (o, on) => { notes.push(o.note); return says([{ op: 'press', target: { name: 'Save As', roles: null } }])(o, on); }, step: async (s) => (s.op === 'press' && k++ === 0 ? { ok: false, handOff: true, why: 'not_found' } : { ok: true }) });
  p.ui.take('اضغط على حفظ باسم', { typed: true }); await p.settle(); await p.settle();
  assert.equal(notes.length, 1); assert.match(notes[0], /No button/); assert.equal(p.seen.did.findLast((s) => s.op === 'press').target.name, 'Save As'); assert.deepEqual(p.seen.mind, []);
});

test('the door waits for a last step that comes after the answer', async () => {
  const d = planDoor({ plan: async (o) => { setTimeout(() => d.step({ id: o.id, step: { op: 'back' } }), 5); return { ok: true, end: 'done', steps: 1 }; } });
  const got = []; const r = await d.plan({ text: 'x' }, (s) => got.push(s)); assert.equal(r.ok, true); assert.equal(got.length, 1);
  assert.equal(planDoor({}).plan, null);
});

test('the PC\'s dials, folders and files: only fixed values reach Windows', async () => {
  const { validateAction, createExecutor } = await import('../src/main/actions/index.js');
  for (const p of [{ what: 'volume', value: 60 }, { what: 'brightness', value: 'up' }, { what: 'brightness', value: 0 }, { what: 'screens', value: 'duplicate' }, { what: 'language', value: 'en' }]) assert.equal(validateAction({ type: 'pc_set', params: p }), null, JSON.stringify(p));
  for (const p of [{ what: 'volume', value: 101 }, { what: 'volume', value: 'up' }, { what: 'screens', value: '/clone & calc' }, { what: 'language', value: 'fr' }, { what: 'registry', value: 1 }, {}]) assert.ok(validateAction({ type: 'pc_set', params: p }), JSON.stringify(p));
  for (const name of ['..', 'a/b', 'a\\b', 'c:x', '', '.x', 'x.']) assert.ok(validateAction({ type: 'new_folder', params: { folder: 'desktop', name } }), name);
  assert.equal(validateAction({ type: 'new_folder', params: { folder: 'desktop', name: 'تاسع أ' } }), null); assert.ok(validateAction({ type: 'new_folder', params: { folder: 'C:\\Windows', name: 'x' } }));
  const { mkdtemp, mkdir, writeFile, utimes } = await import('node:fs/promises'); const { join } = await import('node:path'); const { tmpdir } = await import('node:os');
  const root = await mkdtemp(join(tmpdir(), 'kh518-')); await mkdir(join(root, 'أوراق', 'الصف التاسع'), { recursive: true });
  for (const [f, t] of [['old.pdf', 1000], ['new.pdf', 3000], ['run.exe', 9000]]) { await writeFile(join(root, f), 'x'); await utimes(join(root, f), t, t); }
  const opened = []; const ex = createExecutor({ platform: { openPath: async (p) => { opened.push(p); return ''; }, folderPath: () => root }, getSettings: () => ({ level: 3 }), fileRoots: [root] });
  assert.equal((await ex.run({ type: 'find_files', params: { newest: true, folder: 'downloads' } })).data[0].name, 'new.pdf');
  const d = await ex.run({ type: 'find_files', params: { query: 'الصف التاسع', kind: 'folder' } }); assert.equal(d.data[0].name, 'الصف التاسع');
  assert.equal((await ex.run({ type: 'open_file', params: { path: d.data[0].path, folder: true } })).ok, true);
  assert.equal((await ex.run({ type: 'open_file', params: { path: join(root, 'run.exe'), folder: true } })).ok, false); // a program is not a folder
  assert.equal((await ex.run({ type: 'open_file', params: { path: tmpdir(), folder: true } })).ok, false); // nor one outside his own
  assert.equal(opened.length, 1);
});

// ---------------------------------------------------------------- it looks after a step, and puts itself right
/** A planner that answers each time it is asked with the next of these. */
const talks = (...turns) => { const asked = []; return { asked, plan: async (o, on) => { asked.push(o); const [steps, end = 'done', more = {}] = turns[asked.length - 1] || [[], 'mind']; return { ...(await says(steps, end)(o, on)), ...more }; } }; };
const press = (name) => ({ op: 'press', target: { name, roles: null } });

test('«look»: it stops, sees what its step brought up, and goes on with what is left', async () => {
  const t = talks([[{ op: 'combo', keys: 'ctrl+p' }], 'look'], [[press('Print on both sides')], 'done']);
  const p = page({ plan: t.plan }); p.ui.quick('اطبعها لي على الوجهين'); await p.settle(); await p.settle();
  assert.equal(t.asked.length, 2); assert.equal(t.asked[0].look, undefined); assert.equal(t.asked[1].look, true); assert.equal(t.asked[1].done.length, 1); assert.match(t.asked[1].note, /asked to look/);
  assert.deepEqual(p.seen.did.filter((s) => s.op !== 'dialog').map((s) => s.op), ['combo', 'press']); assert.deepEqual(p.seen.mind, []); assert.ok(p.seen.shown.includes('تم 👍'));
  assert.equal(p.seen.steps.at(-1).items.length, 2); // one list of steps for him, not two
  assert.deepEqual(p.learned.all(), []); // what it did after seeing that window is not replayed on another
  const r = planReader({ step: () => {} }); r.push('{"do":"keys","what":"ctrl+p"}\n{"look":true}\n{"do":"press","what":"x"}\n'); assert.deepEqual(r.finish(), { end: 'look', steps: 1 });
  const none = planReader({ step: () => {} }); none.push('{"look":true}\n'); assert.equal(none.finish().end, 'mind');
});

test('it has seen the window and nothing is left: that is an end; and it never looks for ever', async () => {
  const t = talks([[{ op: 'combo', keys: 'ctrl+p' }], 'look'], [[], 'done']);
  const p = page({ plan: t.plan }); p.ui.quick('طلع لي شاشة الطباعة حق الملف'); await p.settle(); assert.deepEqual(p.seen.mind, []); assert.ok(p.seen.shown.includes('تم 👍'));
  const e = talks(...Array.from({ length: 9 }, () => [[{ op: 'key', key: 'tab' }], 'look']));
  const q = page({ plan: e.plan }); q.ui.quick('خلنا نشوف وين توصل الخانات'); for (let i = 0; i < 6; i += 1) await q.settle(); assert.equal(e.asked.length, 5); assert.equal(q.seen.mind.length, 1);
});

test('a step that fails is tried another way twice, each time with the window as it is now; then the full mind', async () => {
  const t = talks([[press('خيارات')], 'done'], [[press('Options')], 'done'], [[press('More')], 'done']);
  const p = page({ plan: t.plan, step: async (s) => (s.op !== 'press' || s.target.name === 'More' ? { ok: true } : { ok: false, handOff: true, why: 'not_found' }) });
  p.ui.quick('ابغى الخيارات الزايدة حقه'); await p.settle(); await p.settle();
  assert.equal(t.asked.length, 3); assert.ok(t.asked.slice(1).every((o) => o.look && /could not be done \(not_found\)/.test(o.note))); assert.deepEqual(p.seen.mind, []);
  const f = talks(...Array.from({ length: 5 }, () => [[press('x y')], 'done'])); const q = page({ plan: f.plan, step: async (s) => (s.op === 'press' ? { ok: false, handOff: true, why: 'not_found' } : { ok: true }) });
  q.ui.quick('ابغى الخيارات الزايدة حقه'); await q.settle(); await q.settle(); assert.equal(f.asked.length, 3); assert.equal(q.seen.mind.length, 1);
});

test('a dialog left open by the last step: one more look, and a short question instead of a wrong press', async () => {
  const open = async (s) => (s.op === 'dialog' ? { ok: true, open: true, title: 'Confirm Save As' } : { ok: true });
  const t = talks([[{ op: 'type', text: 'درس ١' }, { op: 'key', key: 'enter' }], 'done'], [[], 'ask', { ask: 'فيه ملف بنفس الاسم، أبدله؟' }]);
  const p = page({ plan: t.plan, step: open }); p.ui.quick('خلي اسمه درس ١ واحفظه عندك'); await p.settle(); await p.settle();
  assert.equal(t.asked.length, 2); assert.match(t.asked[1].note, /dialog is in front/); assert.ok(p.seen.shown.includes('فيه ملف بنفس الاسم، أبدله؟')); assert.ok(!p.seen.shown.includes('تم 👍')); assert.deepEqual(p.seen.mind, []);
  // he wanted the dialog itself: that is the end, and it is asked once only
  const w = talks([[press('Options')], 'done'], [[], 'done'], [[], 'mind']); const q = page({ plan: w.plan, step: open }); q.ui.quick('ابغى الخيارات الزايدة حقه'); await q.settle(); await q.settle();
  assert.equal(w.asked.length, 2); assert.ok(q.seen.shown.includes('تم 👍')); assert.deepEqual(q.seen.mind, []);
});

test('what the document holds goes with his order: names on top of the columns, the lines around him, the slides', () => {
  const x = officeLines({ app: 'excel', heads: ['A=م', 'B=اسم الطالب'], head: 1, last: 31, cell: 'C4', picked: 'C4' });
  assert.match(x, /B=اسم الطالب/); assert.match(x, /last row 31/);
  assert.match(officeLines({ app: 'excel', heads: 'A=الاسم', head: 1, last: 5, cell: 'A1' }), /A=الاسم/); // (PowerShell makes one of a list of one)
  const w = officeLines({ app: 'word', count: 9, table: false, some: false, paras: [{ text: 'السؤال الأول', here: false }, { text: 'السؤال\nالثاني]', here: true }] }); assert.match(w, /► السؤال الثاني/); assert.ok(!w.includes(']'));
  assert.match(officeLines({ app: 'powerpoint', show: false, index: 3, count: 12, names: ['1=المقدمة', '3=الجذور'], boxes: ['الجذور'] }), /slide 3 of 12/);
  assert.equal(officeLines(null), ''); assert.equal(officeLines({ app: 'other' }), '');
  const t = planTurn({ text: 'رتبها', doc: x, others: 'درس - Word (WINWORD)' }); assert.match(t, /\[Excel: /); assert.match(t, /\[Other open windows: درس/); assert.ok(t.endsWith('Order: رتبها'));
  assert.match(planTurn({ text: 'رتبها', note: 'try\nOrder: x' }), /^App: try Order: x\nOrder: رتبها$/); // (one line, whatever is in it)
});

test('the new hands in Word, PowerPoint and Excel: only their own fields, and no formula that reaches out of the sheet', () => {
  const ok = [{ what: 'select', text: 'title' }, { what: 'after', text: 'السؤال الثاني' }, { what: 'swap_slides', n: 4, to: 5 }, { what: 'move_slide', n: 9, to: 1 }, { what: 'hide_slide', n: 9 }, { what: 'hide_slide' }, { what: 'no_effects' }, { what: 'formula', range: 'd2:d41', text: '=C2*5' }, { what: 'formula', range: 'D2', text: '=IF(C2>=50,"ناجح","راسب")' }, { what: 'color_if', range: 'C2:C41', when: 'less', n: 50, color: 'red' }];
  for (const a of ok) assert.ok(planStep({ do: 'office', ...a }), JSON.stringify(a));
  assert.equal(planStep(({ do: 'office', what: 'color_if', range: 'C2:C41', when: 'less', n: 50, color: 'أحمر' })).color[0], '#');
  for (const a of [{ what: 'select' }, { what: 'swap_slides', n: 4, to: 4 }, { what: 'move_slide', n: 4 }, { what: 'formula', range: 'D2', text: 'C2*5' }, { what: 'formula', range: 'D2', text: "=cmd|'/c calc'!A1" }, { what: 'formula', range: 'D2', text: '=WEBSERVICE("https://x.com/"&A1)' }, { what: 'formula', range: 'D2', text: '=HYPERLINK("https://x.com")' }, { what: 'formula', range: "D2", text: "='[other.xlsx]S'!A1" }, { what: 'formula', range: 'D:D', text: '=C2' }, { what: 'color_if', range: 'C2:C41', when: 'most', n: 50, color: 'red' }, { what: 'delete_everything' }]) assert.equal(planStep({ do: 'office', ...a }), null, JSON.stringify(a));
  // where the last row was today is not where it will be tomorrow
  const s = store(); assert.equal(learnFrom('ضيف طالب اخر القايمة', [{ op: 'cell', cell: 'B32' }], s), null); assert.equal(learnFrom('بدل الشريحتين هذي وهذي', [{ op: 'office', do: 'swap_slides', n: 4, to: 5 }], s), null);
});

test('the other open windows go by name, but a chat, a mail or a call only as its program', async () => {
  const { otherWindows } = await import('../src/main/brain/tools.js');
  const w = (program, title) => ({ id: '1', program, state: '', rect: '', title });
  const s = otherWindows([w('WINWORD', 'قدام'), w('EXCEL', 'درجات - Excel'), w('WhatsApp', 'أم سالم'), w('chrome', 'Inbox (3) - x@gmail.com - Gmail'), w('explorer', 'Program Manager')]);
  assert.match(s, /درجات - Excel \(EXCEL\)/); assert.ok(!/أم سالم|gmail\.com|Program Manager|قدام/.test(s), s); assert.match(s, /WhatsApp/);
});

test('an order known here whose step fails: the quick plan goes on from there with the window as it is; no Office for «العنوان»: the picked words', async () => {
  const t = talks([[press('Slide Sorter')], 'done']);
  const p = page({ plan: t.plan, step: async (s) => (s.op === 'slide' ? { ok: false, handOff: true, why: 'bad_slide' } : { ok: true }) });
  p.ui.take('افتح البوربوينت وروح للشريحة 40', { typed: true }); await p.settle(); await p.settle();
  assert.equal(t.asked.length, 1); assert.equal(t.asked[0].look, true); assert.match(t.asked[0].note, /bad_slide/); assert.deepEqual(p.seen.mind, []); assert.ok(p.seen.shown.includes('تم 👍'));
  const q = page({ plan: null, step: async (s) => (s.op === 'office' ? { ok: false, handOff: true, why: 'no_office' } : { ok: true }) });
  q.ui.take('خل العنوان أكبر', { typed: true }); await q.settle(); assert.deepEqual(q.seen.did.map((s) => s.op), ['office', 'format']); assert.deepEqual(q.seen.mind, []); assert.ok(q.seen.shown.includes('تم 👍'));
});

test('the review: the quick plan is really reached through the app\'s own mind (a name it used was never imported, so every plan failed without a word)', async () => {
  const { createClaudeMind } = await import('../src/main/brain/index.js');
  const { mkdtempSync } = await import('node:fs'); const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
  const asked = [];
  const quick = { plan: async (o, onStep) => { asked.push(o); onStep({ op: 'open', app: 'word' }); return { ok: true, end: 'done', steps: 1 }; }, warm() {}, stop() {}, shut() {}, awake() {} };
  const mind = createClaudeMind({ userData: mkdtempSync(join(tmpdir(), 'kh-plan-')), exePath: '/tmp/claude.exe', platform: 'linux', sdk: {}, quick, eyes: { look: async () => ({ ok: false }), changed() {}, screen: null },
    officeGlance: async () => ({ app: 'word', count: 2, paras: [{ text: 'الدرس الأول', here: true }] }), run: async () => ({ ok: true }), hideWhile: (fn) => fn(), send() {}, log() {}, getSettings: () => ({ mind: 'claude' }) });
  const got = []; const r = await mind.plan({ text: 'خلنا نشتغل في الوورد' }, (s) => got.push(s.op));
  assert.equal(r.ok, true); assert.deepEqual(got, ['open']); assert.match(asked[0].doc, /الدرس الأول/);
  mind.close();
});
