import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomEar, mapTags, PROTECT_LINES } from '../src/core/room-ear.js';
import { PhraseBank, SUGGESTED, isClassQuestion, waitTimeMs, lessonSurprise, exitTicket, tallyVotes, fistToFive } from '../src/core/spontaneous.js';
import { ClassBook } from '../src/core/class-book.js';
import { createRoomEarLoop } from '../src/renderer/room-ear-loop.js';
import { createRoomEar, oneSecond, ROOM_EAR_MODEL } from '../src/main/voice/room-ear-model.js';
import { khalfounTools } from '../src/main/brain/tools.js';
import { EventEmitter } from 'node:events';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ears = (o) => ({ laugh: 0, applause: 0, chatter: 0, speech: 0, silence: 0, ...o });

test('3.38: the model\'s AudioSet labels map to laugh, applause, chatter, speech and silence', () => {
  const s = mapTags([{ name: 'Giggle', prob: 0.6 }, { name: 'Laughter', prob: 0.4 }, { name: 'Clapping', prob: 0.2 }, { name: 'Hubbub, speech noise, speech babble', prob: 0.5 }, { name: 'Cat', prob: 0.9 }]);
  assert.deepEqual(s, { laugh: 0.6, applause: 0.2, chatter: 0.5, speech: 0, silence: 0 });
  assert.deepEqual(mapTags(null), ears({}));
});

test('3.38: he laughs along a beat after the class laughs at his joke, and never after a wrong answer', () => {
  const ear = new RoomEar({ random: () => 0.5 });
  ear.joke(1000);
  const a = ear.hear(ears({ laugh: 0.7 }), 2500);
  assert.deepEqual(a, { do: 'laugh', delayMs: 450 });
  assert.equal(ear.hear(ears({ laugh: 0.7 }), 3000), null, 'one laugh per joke');
  // laughing right after a student's wrong answer: protect, never laugh
  ear.joke(10000);
  ear.wrong(10500);
  const p = ear.hear(ears({ laugh: 0.8 }), 11000);
  assert.equal(p.do, 'protect');
  assert.ok(PROTECT_LINES.includes(p.say));
  // a laugh with no joke is not his to join
  const quiet = new RoomEar();
  assert.equal(quiet.hear(ears({ laugh: 0.9 }), 5000), null);
  // in a serious moment he doesn't laugh or bow
  const s = new RoomEar();
  s.setSerious(true);
  s.joke(0);
  assert.equal(s.hear(ears({ laugh: 0.9 }), 1000), null);
  assert.equal(s.hear(ears({ applause: 0.9 }), 2000), null);
});

test('3.38: two jokes nobody laughed at → he jokes less for the lesson; clapping gets a bow; long chatter a gentle line, not too often', () => {
  const ear = new RoomEar({ random: () => 0 });
  ear.joke(0);
  assert.equal(ear.tick(3000), null, 'still inside the window');
  assert.equal(ear.tick(5000), null, 'first miss');
  ear.joke(10000);
  assert.deepEqual(ear.tick(15000), { do: 'less_humor' });
  assert.equal(ear.lessHumor, true);
  ear.lesson();
  assert.equal(ear.lessHumor, false);
  assert.deepEqual(ear.hear(ears({ applause: 0.6 }), 20000), { do: 'bow' });
  let said = null;
  for (let t = 30000; t <= 45000; t += 1000) said = ear.hear(ears({ chatter: 0.7 }), t) || said;
  assert.equal(said?.do, 'settle');
  let again = null;
  for (let t = 46000; t <= 70000; t += 1000) again = ear.hear(ears({ chatter: 0.7 }), t) || again;
  assert.equal(again, null, 'not again within two minutes');
});

test('3.38: the window gathers one second of sound before it asks the model, and only while turned on', async () => {
  let on = false; const tagged = []; const acts = [];
  const loop = createRoomEarLoop({ enabled: () => on, now: () => 2000, random: () => 0, tag: async (s) => { tagged.push(s.length); return { ok: true, events: [{ name: 'Laughter', prob: 0.9 }] }; }, act: (a) => acts.push(a) });
  loop.push(new Float32Array(20000));
  assert.equal(tagged.length, 0);
  on = true;
  loop.policy.joke(1000);
  for (let i = 0; i < 12; i++) loop.push(new Float32Array(1360)); // about 85 ms batches
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(tagged, [16000]);
  assert.equal(acts[0]?.do, 'laugh');
});

test('3.38: the room ear model is pinned, sends exactly one second, and says not installed before the download', async () => {
  assert.match(ROOM_EAR_MODEL.url, /^https:\/\/github\.com\/k2-fsa\/sherpa-onnx\/releases\/download\/audio-tagging-models\//);
  assert.match(ROOM_EAR_MODEL.sha256, /^[0-9a-f]{64}$/);
  assert.equal(oneSecond(new Float32Array(100)), null);
  assert.equal(oneSecond(new Float32Array(40000)).length, 16000);
  const dir = await mkdtemp(join(tmpdir(), 'kh338-'));
  const posted = [];
  const fake = () => { const w = new EventEmitter(); w.postMessage = (m) => { posted.push(m); setImmediate(() => w.emit('message', { id: m.id, ok: true, events: [{ name: 'Applause', prob: 0.8 }] })); }; w.terminate = () => {}; return w; };
  const ear = createRoomEar({ dir, makeWorker: fake });
  assert.equal((await ear.tag(new Float32Array(16000))).error, 'not_installed');
  await mkdir(join(dir, ROOM_EAR_MODEL.id), { recursive: true });
  for (const f of ROOM_EAR_MODEL.files) await writeFile(join(dir, ROOM_EAR_MODEL.id, f), 'x');
  await ear.check();
  const r = await ear.tag(new Float32Array(24000));
  assert.ok(r.ok);
  assert.equal(r.events[0].name, 'Applause');
  assert.equal(posted[0].samples.length, 16000);
  ear.close();
});

test('3.38: the phrase bank says only what the teacher approved', () => {
  const bank = new PhraseBank();
  assert.equal(bank.pick('praise'), null, 'our suggestions are never said before he approves');
  assert.deepEqual(bank.suggestions('praise'), SUGGESTED.praise);
  assert.ok(bank.approve('praise', 'كفو!').ok);
  assert.ok(!bank.approve('praise', 'زوروا https://x.com').ok);
  assert.ok(!bank.approve('magic', 'هلا').ok);
  assert.equal(bank.pick('praise'), 'كفو!');
  assert.ok(!bank.suggestions('praise').includes('كفو!'));
  bank.approve('praise', 'شغل نظيف.');
  assert.equal(bank.pick('praise', ['كفو!']), 'شغل نظيف.');
  assert.ok(bank.drop('كفو!'));
  assert.ok(!bank.suggestions('praise').includes('كفو!'), 'a dropped line is not suggested again');
  const back = new PhraseBank(JSON.parse(JSON.stringify(bank)));
  assert.deepEqual(back.approved.praise, ['شغل نظيف.']);
});

test('3.38: wait time after a question to the class: 3 s for a fact, 5 s for «ليش/كيف», more for young classes', () => {
  assert.ok(isClassQuestion('كم يساوي ٣ × ٤؟'));
  assert.ok(!isClassQuestion('تبغاني أكمل؟'));
  assert.ok(!isClassQuestion('هذا الجواب.'));
  assert.equal(waitTimeMs('كم يساوي ٣ × ٤؟'), 3000);
  assert.equal(waitTimeMs('ليش نقلب الإشارة؟'), 5000);
  assert.equal(waitTimeMs('كم يساوي ٣ × ٤؟', { grade: 2 }), 4000);
  assert.equal(waitTimeMs('كيف عرفت؟', { grade: 2 }), 5000);
});

test('3.38: every surprise carries the lesson, and the assessment kit turns hands and fingers into a percent', () => {
  for (let seed = 1; seed <= 40; seed++) {
    for (const kind of ['equation', 'fractions', 'percent', 'other']) {
      const s = lessonSurprise(kind, seed);
      assert.ok(['mistake', 'speed', 'mystery'].includes(s.kind));
      assert.ok(s.answer !== undefined && s.answer !== '', `${kind} ${seed}`);
    }
  }
  const t = exitTicket('fractions', 3);
  assert.deepEqual(t.map((q) => q.level), ['سهل', 'متوسط', 'متقدم']);
  const v = tallyVotes({ a: 3, ب: 12, 'ج': 2, d: 1 }, 'ب');
  assert.equal(v.total, 18);
  assert.equal(v.percent, 67);
  assert.match(v.say, /^٦٧٪ اختاروا ب/);
  const wrongMost = tallyVotes(['أ', 'أ', 'ب'], 'ب');
  assert.match(wrongMost.say, /أكثرهم اختاروا أ: نشوف ليش/);
  const f = fistToFive([5, 4, 2, 1, 5]);
  assert.equal(f.lost, 2);
  assert.equal(f.percent, 68);
  assert.ok(!fistToFive([9]).ok);
});

test('3.38: class lore keeps no student names, numbers or links', () => {
  const book = new ClassBook();
  assert.match(book.lore('تاسع ٢', { nickname: 'النسور', dance: 'رقصة المعادلة' }).say, /لقبهم «النسور»/);
  assert.ok(!book.lore('تاسع ٢', { joke: 'أحمد دايم ينسى القلم' }, ['أحمد']).ok);
  assert.ok(!book.lore('تاسع ٢', { joke: 'كلموا 99887766' }).ok);
  assert.match(book.line('تاسع ٢'), /لقبهم: النسور/);
});

test('3.38: the phrases and class_check tools: approve, vote into the gauge, a fist-to-five', async () => {
  let saved = 0;
  const classes = { book: new ClassBook(), cal: undefined, current: () => 'ثامن ١', save: async () => { saved += 1; } };
  const ctx = { classes, run: async () => ({ ok: true }), look: async () => ({}), find: async () => ({}), sleep: async () => {}, screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1, height: 1 }) }, ui: async () => ({}) };
  const t = Object.fromEntries(khalfounTools(ctx).map((x) => [x.name, x]));
  assert.match((await t.phrases.handler({ op: 'approve', kind: 'praise', text: 'كفو!' })).content[0].text, /اعتمدت «كفو!»/);
  assert.match((await t.phrases.handler({ op: 'list', kind: 'praise' })).content[0].text, /معتمدة \(كفو!\)/);
  assert.match((await t.class_check.handler({ op: 'vote', votes: 'أ٣ ب١٢ ج٢ د١', right: 'ب' })).content[0].text, /٦٧٪ اختاروا ب .*مقياس فهم ثامن ١: ٦٧٪/);
  assert.match((await t.class_check.handler({ op: 'fist', fingers: '٥ ٥ ٤ ٢' })).content[0].text, /المعدل ٤ من ٥/);
  assert.ok((await t.class_check.handler({ op: 'vote', votes: 'وايد' })).isError);
  assert.match((await t.class_check.handler({ op: 'exit_ticket', kind: 'percent', seed: 2 })).content[0].text, /^بطاقة الخروج:\n1\. \(سهل\)/);
  assert.match((await t.class_check.handler({ op: 'wait', question: 'ليش؟' })).content[0].text, /انتظر 5 ثواني/);
  assert.equal(saved, 3);
});
