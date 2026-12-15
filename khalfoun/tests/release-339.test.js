import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { VoiceGate, cosine, meanVector, pieces, pcm16ToFloat, OWNER_THRESHOLD, LOCK_MS, FRESH_MS } from '../src/core/voice-print.js';
import { createVoicePrint, VOICE_PRINT_MODEL } from '../src/main/voice/voice-print-model.js';
import { OMANI_BENCH, benchNormalize, editDistance, sentenceErrors, benchBoard, boardText } from '../src/core/ear-bench.js';
import { createEarBench } from '../src/main/voice/ear-bench-run.js';
import { khalfounTools } from '../src/main/brain/tools.js';

const TEACHER = [1, 0, 0, 0];
const STUDENT = [0, 1, 0, 0];
const near = (v) => v.map((x, i) => x + (i === 2 ? 0.2 : 0));

/** A 16 kHz mono 16-bit WAV of `seconds`, loud enough not to count as silence. */
function wav(seconds, rate = 16000) {
  const n = Math.round(seconds * rate);
  const b = new Uint8Array(44 + n * 2);
  const v = new DataView(b.buffer);
  const s = (o, t) => { for (let i = 0; i < t.length; i += 1) b[o + i] = t.charCodeAt(i); };
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVE'); s(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i += 1) v.setInt16(44 + i * 2, Math.round(Math.sin(i / 7) * 8000), true);
  return b;
}

test('3.39: the voice maths: cosine, the mean print, and only spoken pieces are used', () => {
  assert.equal(cosine([1, 0], [1, 0]), 1);
  assert.equal(cosine([1, 0], [0, 1]), 0);
  assert.equal(cosine([], [1]), 0);
  const m = meanVector([[2, 0], [0, 2]]);
  assert.ok(Math.abs(cosine(m, [1, 1]) - 1) < 1e-9);
  const f = pcm16ToFloat(new Uint8Array(new Int16Array([32767, -32768, 0]).buffer));
  assert.ok(f[0] > 0.99 && f[1] === -1 && f[2] === 0);
  const rate = 16000;
  const s = new Float32Array(rate * 12);
  for (let i = 0; i < rate * 8; i += 1) s[i] = Math.sin(i / 5) * 0.3; // 8 s of voice, then 4 s of silence
  assert.equal(pieces(s, rate, 4, 8).length, 2, 'the silent last piece is skipped');
  assert.equal(pieces(s, rate, 4, 1).length, 1);
});

test('3.39: a sensitive step is refused only when the last spoken command was another voice', () => {
  const g = new VoiceGate();
  assert.deepEqual(g.allowSensitive(0), { ok: true }, 'off: nothing changes');
  g.setOwner(TEACHER);
  g.ownerOn = true;
  assert.ok(g.allowSensitive(0).ok, 'nothing said yet');
  g.heard(near(TEACHER), 1000);
  assert.ok(g.last.ownerScore >= OWNER_THRESHOLD);
  assert.ok(g.allowSensitive(2000).ok, 'his own voice');
  g.heard(STUDENT, 3000);
  const no = g.allowSensitive(4000);
  assert.equal(no.ok, false);
  assert.match(no.say, /بصوتك/);
  assert.ok(g.allowSensitive(3000 + FRESH_MS + 1).ok, 'only the last minute counts');
  g.heard(STUDENT, 10000);
  g.typed(11000);
  assert.ok(g.allowSensitive(12000).ok, 'a typed command (keyboard, his phone) is his');
  g.unknown(13000);
  assert.equal(g.allowSensitive(14000).ok, false, 'a voice that could not be read is not taken as his');
  const back = new VoiceGate(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(back.owner, TEACHER);
  assert.equal(back.ownerOn, true);
  back.forget();
  assert.equal(back.owner, null);
  assert.ok(back.allowSensitive(14000).ok);
});

test('3.39: the caller lock follows the voice that said «يا خلفون» and lets it lapse', () => {
  const g = new VoiceGate({ lockOn: true });
  assert.equal(g.heard(STUDENT, 0).caller, null, 'no lock before a call');
  g.called(TEACHER, 1000);
  assert.equal(g.heard(near(TEACHER), 2000).caller, true);
  assert.equal(g.heard(STUDENT, 3000).caller, false, 'a student in the session is not a command');
  assert.equal(g.heard(near(TEACHER), 2000 + LOCK_MS - 1).caller, true, 'his sentences keep the lock alive');
  assert.equal(g.heard(STUDENT, 3000 + 3 * LOCK_MS).caller, null, 'the lock lapses');
  assert.equal(g.heard(STUDENT, 1).owner, null, 'no print: whose voice is not judged');
});

test('3.39: the speaker model is pinned; enroll makes a print from his recording; notes need the model', async () => {
  assert.match(VOICE_PRINT_MODEL.url, /^https:\/\/github\.com\/k2-fsa\/sherpa-onnx\/releases\/download\/speaker-recongition-models\//);
  assert.match(VOICE_PRINT_MODEL.sha256, /^[0-9a-f]{64}$/);
  assert.match(VOICE_PRINT_MODEL.license, /Apache-2\.0/);
  const dir = await mkdtemp(join(tmpdir(), 'kh339-'));
  let saved = null;
  const store = { read: async () => ({}), write: async (d) => { saved = d; } };
  let reply = (m) => ({ id: m.id, ok: true, vectors: m.pieces.map(() => TEACHER) });
  const posted = [];
  const fake = () => { const w = new EventEmitter(); w.postMessage = (m) => { posted.push(m); setImmediate(() => w.emit('message', reply(m))); }; w.terminate = () => {}; return w; };
  let now = 1000;
  const vp = createVoicePrint({ dir, store, makeWorker: fake, now: () => now });
  assert.equal((await vp.enroll(wav(10))).error, 'not_installed');
  assert.equal((await vp.status()).enrolled, false);
  await writeFile(join(dir, VOICE_PRINT_MODEL.file), 'x');
  assert.equal((await vp.enroll(wav(2))).error, 'too_short', 'a print needs at least two pieces of his voice');
  assert.equal((await vp.enroll(new Uint8Array(10))).error, 'not_wav');
  const e = await vp.enroll(wav(10));
  assert.ok(e.ok);
  assert.equal(e.pieces, 2);
  assert.deepEqual(saved.owner, TEACHER, 'only numbers are kept, never the recording');
  // off: a sentence is not even sent to the model
  posted.length = 0;
  assert.deepEqual(await vp.note(wav(2)), { ok: true, owner: null, caller: null });
  assert.equal(posted.length, 0);
  await vp.settings({ ownerOn: true, lockOn: true });
  assert.equal(saved.ownerOn, true);
  const mine = await vp.note(wav(2));
  assert.equal(mine.owner, true);
  assert.ok(vp.wake(), 'his call locks to his voice');
  reply = (m) => ({ id: m.id, ok: true, vectors: m.pieces.map(() => STUDENT) });
  now = 2000;
  const other = await vp.note(wav(2));
  assert.equal(other.owner, false);
  assert.equal(other.caller, false);
  assert.equal(vp.allowSensitive(now).ok, false);
  vp.typed(now);
  assert.ok(vp.allowSensitive(now).ok);
  // a spoken command whose sentence was never checked counts as an unknown voice
  now += 60000;
  vp.spoken(now);
  assert.equal(vp.allowSensitive(now).ok, false);
  await vp.settings({ forget: true });
  assert.equal(saved.owner, null);
  assert.equal(saved.ownerOn, false);
  vp.close();
});

test('3.39: a risky press asked in a voice that is not the teacher\'s is refused before it is asked or pressed', async () => {
  const ran = [];
  const list = ['0\tButton\tإرسال\t10,10,60,24\t', '1\tButton\tحفظ\t80,10,60,24\t'].join('\n');
  let voice = { ok: false, say: 'هالأمر حساس، وما ينفذ إلا بصوتك أنت يا أستاذ (أو اكتبه من جهازك).' };
  const asked = [];
  const ctx = {
    run: async (a) => { ran.push(a.type); return a.type === 'ui_list' ? { ok: true, data: list } : { ok: true }; },
    look: async () => ({}), find: async () => ({}), sleep: async () => {},
    screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1, height: 1 }) },
    ui: async (k, p) => { if (k === 'ask') { asked.push(p.question); return { answer: 'yes' }; } return {}; },
    voiceOk: () => voice,
  };
  const t = Object.fromEntries(khalfounTools(ctx).map((x) => [x.name, x]));
  const no = await t.ui_press.handler({ name: 'إرسال' });
  assert.ok(no.isError);
  assert.match(no.content[0].text, /بصوتك/);
  assert.ok(!ran.includes('ui_do'), 'nothing pressed');
  assert.equal(asked.length, 0, 'and the class is not asked to approve it');
  assert.equal((await t.ui_press.handler({ name: 'حفظ' })).content[0].text, 'ضغطته.', 'an ordinary button is not held back');
  const steps = await t.do_steps.handler({ steps: [{ tool: 'ui_press', args: { name: 'إرسال' } }] });
  assert.match(JSON.stringify(steps), /بصوتك/, 'nor through a plan of steps');
  voice = { ok: true };
  assert.equal((await t.ui_press.handler({ name: 'إرسال' })).content[0].text, 'ضغطته.');
  assert.equal(asked.length, 1, 'his own voice still gets the safe-class question');
});

test('3.39: the Omani listening test: 60 of our own sentences, Arabic made comparable, word and letter errors', () => {
  assert.equal(OMANI_BENCH.length, 60);
  assert.equal(new Set(OMANI_BENCH).size, 60);
  assert.equal(benchNormalize('أَحْسَنْتَ يا سالِم!'), 'احسنت يا سالم');
  assert.equal(benchNormalize('مدرسة إلى ٢٥'), 'مدرسه الي 25');
  assert.equal(editDistance('كتب'.split(''), 'كتاب'.split('')), 1);
  assert.equal(editDistance([], ['a', 'b']), 2);
  assert.deepEqual(sentenceErrors('افتح الملف الحين', 'إفتح الملف'), { wordErr: 1, words: 3, charErr: 5, chars: 14 });
});

test('3.39: the board ranks the engines by word errors and names the sentences each got most wrong', () => {
  const s = ['افتح الملف', 'كبر الشاشة', 'شغل المؤقت'];
  const rows = benchBoard([
    { engine: 'A', n: 1, text: 'افتح الملف', ms: 1000 },
    { engine: 'A', n: 2, text: 'كبر الشاشه', ms: 1000 },
    { engine: 'A', n: 3, text: 'شغل المؤقت', ms: 1000 },
    { engine: 'B', n: 1, text: 'افتح', ms: 3000 },
    { engine: 'B', n: 2, error: 'timeout' },
    { engine: 'B', n: 3, text: 'شغل المؤقت' },
    { engine: 'B', n: 9, text: 'out of range' },
  ], s);
  assert.deepEqual(rows.map((r) => r.engine), ['A', 'B']);
  assert.equal(rows[0].wer, 0, 'ة and ه are the same letter for the test');
  assert.equal(rows[1].wer, 50);
  assert.equal(rows[1].failed, 1);
  assert.equal(rows[1].done, 3);
  assert.deepEqual(rows[1].worst.map((w) => w.n), [2, 1]);
  assert.match(boardText(rows), /^١\. A: أخطاء الكلمات ٠٪/);
  assert.match(boardText([]), /سجّل/);
});

test('3.39: the listening test keeps his clips on the PC, runs every engine, and forgets on request', async () => {
  const dir = join(await mkdtemp(join(tmpdir(), 'kh339b-')), 'ear-bench');
  const heard = [];
  const bench = createEarBench({ dir, engines: () => ({ Good: async () => { heard.push('g'); return { ok: true, text: OMANI_BENCH[heard.length - 1] || '', ms: 10 }; }, Bad: async () => { throw new Error('offline'); } }) });
  assert.equal((await bench.run()).error, 'nothing_recorded');
  assert.equal((await bench.save(0, wav(1))).error, 'bad_number');
  assert.equal((await bench.save(61, wav(1))).error, 'bad_number');
  assert.equal((await bench.save(1, new Uint8Array(100))).error, 'not_wav');
  assert.ok((await bench.save(1, wav(1))).ok);
  assert.ok((await bench.save(2, wav(1))).ok);
  assert.deepEqual(await bench.recorded(), [1, 2]);
  const r = await bench.run();
  assert.ok(r.ok);
  assert.equal(r.sentences, 2);
  assert.deepEqual(r.rows.map((x) => [x.engine, x.wer, x.failed]), [['Good', 0, 0], ['Bad', 100, 2]]);
  assert.ok((await readdir(dir)).includes('results.json'));
  await bench.forget();
  assert.deepEqual(await bench.recorded(), []);
  const none = createEarBench({ dir, engines: () => ({}) });
  await none.save(1, wav(1));
  assert.equal((await none.run()).error, 'no_engine');
});
