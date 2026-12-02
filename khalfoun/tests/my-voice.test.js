// «صوتي»: the teacher's own voice library, the engine on the PC (faked here), and who speaks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, writeFile, mkdir, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sentencesOf, joinWavs, wavPcm, checkReference, createMyVoice, libKey } from '../src/main/voice/my-voice.js';
import { createVoiceRouter } from '../src/main/voice/providers.js';
import { encodeWav } from '../src/renderer/wav.js';

const tone = (sec, rate = 24000, amp = 0.4) => encodeWav(Float32Array.from({ length: Math.round(sec * rate) }, (_, i) => amp * Math.sin(i / 7)), rate);
const tick = () => new Promise((r) => setTimeout(r, 5));

test('my voice: sentences, WAV pieces joined with a pause, and a recording checked before it becomes his voice', () => {
  assert.deepEqual(sentencesOf('تمام يا أستاذ.  فتحت لك الوورد!\nأحسنت'), ['تمام يا أستاذ.', 'فتحت لك الوورد!', 'أحسنت']);
  assert.deepEqual(sentencesOf(' … \n'), []);
  const a = tone(0.5); const b = tone(0.25);
  const j = wavPcm(joinWavs([a, b], 200));
  assert.equal(j.rate, 24000);
  assert.equal(j.pcm.length / 2, 12000 + 4800 + 6000, 'both pieces and a 200 ms pause');
  assert.equal(joinWavs([a, tone(0.2, 16000)]), null, 'different rates are not joined');
  assert.equal(checkReference(tone(30)).ok, true);
  assert.equal(checkReference(tone(3)).error, 'too_short');
  assert.equal(checkReference(tone(20, 24000, 0.001)).error, 'silent');
  assert.equal(checkReference(new Uint8Array(100)).error, 'not_wav');
});

/** A pretend engine: says «ready», then «makes» each sentence as a short WAV in the work folder. */
function fakeEngine(workDir, spawned) {
  return (cmd, args, opts) => {
    const child = new EventEmitter();
    child.pid = 4242;
    child.stdout = new EventEmitter(); child.stdout.setEncoding = () => {};
    child.stderr = new EventEmitter();
    child.kill = () => { child.killed = true; };
    child.stdin = {
      end() {},
      async write(line) {
        const job = JSON.parse(line);
        spawned.jobs.push(job.text);
        await writeFile(join(workDir, `${job.id}.wav`), tone(0.3));
        child.stdout.emit('data', `${JSON.stringify({ id: job.id, ok: true, file: `${job.id}.wav`, audio_s: 0.3, took_s: 40 })}\n`);
      },
    };
    spawned.calls.push({ cmd, args, opts });
    setTimeout(() => child.stdout.emit('data', 'loading…\n{"ready": true, "load_s": 200, "threads": 6}\n'), 1);
    return child;
  };
}

async function setup({ allowed = { run: true } } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'kh-myvoice-'));
  const engineDir = join(dir, 'engine');
  await mkdir(join(engineDir, 'venv', process.platform === 'win32' ? 'Scripts' : 'bin'), { recursive: true });
  await writeFile(join(engineDir, 'venv', process.platform === 'win32' ? 'Scripts\\python.exe' : 'bin/python'), '');
  await writeFile(join(engineDir, 'venv', 'ok.txt'), 'ok');
  const spawned = { calls: [], jobs: [] };
  const dataDir = join(dir, 'data');
  await mkdir(join(dataDir, 'work'), { recursive: true });
  const state = { allowed };
  const mv = createMyVoice({ dataDir, engineDir, workerScript: async () => join(engineDir, 'w.py'), spawnFn: fakeEngine(join(dataDir, 'work'), spawned), allowed: () => state.allowed, setPriority: (pid) => { spawned.priority = pid; } });
  await mv.ready();
  return { mv, spawned, dataDir, state };
}

test('my voice: nothing is spoken in his voice before he records; words asked for are made in the background, then played at once', async () => {
  const { mv, spawned, dataDir } = await setup();
  assert.equal(mv.status().recorded, false);
  assert.equal(await mv.want('أحسنت.'), 0, 'no recording: nothing to make');
  const r = await mv.setReference(tone(30));
  assert.equal(r.ok, true);
  assert.equal(await mv.lookup('أحسنت.'), null, 'not made yet');
  assert.equal(await mv.want('أحسنت. ممتاز يا سالم!'), 2);
  assert.equal(await mv.want('أحسنت.'), 0, 'asked once');
  await mv.tick();
  for (let i = 0; i < 40 && mv.status().queued; i += 1) await tick();
  assert.equal(spawned.calls.length, 1, 'one engine');
  const call = spawned.calls[0];
  assert.deepEqual(call.args.slice(1), ['--ref', join(dataDir, 'ref.wav'), '--out', join(dataDir, 'work')], 'fixed arguments: paths only, never the words');
  assert.ok(!call.args.some((a) => /أحسنت/.test(a)), 'the words go on stdin');
  assert.equal(spawned.priority, 4242, 'the engine runs at low priority');
  assert.deepEqual(spawned.jobs, ['أحسنت.', 'ممتاز يا سالم!']);
  assert.equal(mv.status().library, 2);
  const one = await mv.lookup('أحسنت.');
  assert.ok(wavPcm(one));
  const both = wavPcm(await mv.lookup('أحسنت.\nممتاز يا سالم!'));
  assert.ok(both.pcm.length / 2 > 2 * 0.3 * 24000, 'two sentences joined');
  assert.ok((await readdir(join(dataDir, 'lib'))).includes(`${libKey(r.refId, 'أحسنت.')}.wav`));
  mv.stop();
});

test('my voice: in a lesson (PC busy or on battery) the engine is not started; «جهّز المكتبة الحين» starts it anyway', async () => {
  const { mv, spawned, state } = await setup({ allowed: { run: false, why: 'busy' } });
  await mv.setReference(tone(30));
  await mv.want('صباح الخير يا شباب.');
  await mv.tick();
  assert.equal(spawned.calls.length, 0, 'not while he works');
  await mv.buildNow();
  for (let i = 0; i < 40 && mv.status().queued; i += 1) await tick();
  assert.equal(mv.status().library, 1);
  state.allowed = { run: false, why: 'battery' };
  mv.stop();
});

test('my voice: a new recording is a new voice — the old library is not used for it', async () => {
  const { mv } = await setup();
  await mv.setReference(tone(30));
  await mv.want('أحسنت.');
  await mv.buildNow();
  for (let i = 0; i < 40 && mv.status().queued; i += 1) await tick();
  assert.ok(await mv.lookup('أحسنت.'));
  await mv.setReference(tone(31, 24000, 0.3));
  assert.equal(await mv.lookup('أحسنت.'), null);
  assert.equal(mv.status().queued, 1, 'what he had is made again in the new voice');
  mv.stop();
});

test('who speaks: his voice when the library has the words; a reply that started in another voice stays in it', async () => {
  const lib = new Map([['أحسنت.', tone(0.3)], ['ممتاز!', tone(0.3)]]);
  const wanted = [];
  const mine = { status: () => ({ recorded: true }), lookup: async (t) => lib.get(t) || null, want: async (t) => { wanted.push(t); return 1; } };
  const settings = { myVoice: true, voiceProvider: 'windows' };
  const v = createVoiceRouter({ secrets: { data: {} }, settings: () => settings, mine });
  assert.equal(v.info().mine, true);
  const a = await v.speakTurn('أحسنت.', 1);
  assert.equal(a.ok, true); assert.equal(a.provider, 'mine');
  const b = await v.speakTurn('هذي جملة جديدة.', 2);
  assert.deepEqual([b.ok, b.error], [false, 'use_windows'], 'not in the library and no cloud voice: the Windows voice says it');
  assert.deepEqual(wanted, ['هذي جملة جديدة.'], 'and it is made in his voice for next time');
  const c = await v.speakTurn('ممتاز!', 2);
  assert.equal(c.error, 'use_windows', 'the same reply keeps the voice it started with (even if the library has these words)');
  settings.myVoice = false;
  assert.equal(v.info().mine, false);
  assert.equal((await v.speakTurn('أحسنت.', 3)).error, 'local', 'off: the usual voice');
});

test('the sentence list the library learns: what was heard first, then his own replies, each once, exactly as Khalfoun will say them', async () => {
  const { buildCorpus } = await import('../src/core/voice-corpus.js');
  const { prepareForTTS } = await import('../src/core/voice-text.js');
  const c = buildCorpus({ name: 'شاهر', students: ['سالم', 'أحمد'], extra: ['جملة سمعها في الحصة.'] });
  assert.equal(c[0], 'جملة سمعها في الحصة.', 'what was heard in class comes first');
  assert.equal(new Set(c).size, c.length, 'each sentence once');
  assert.ok(c.includes('أحسنت يا سالم') && c.includes('دورك يا أحمد'));
  assert.ok(c.some((s) => /شاهر/.test(s)), 'his name is in his replies');
  assert.ok(c.every((s) => sentencesOf(s).length === 1 && sentencesOf(s)[0] === s), 'already cut like the library');
  assert.ok(c.includes(prepareForTTS('الجواب ٣٥')), 'numbers read the way the voice reads them');
  assert.ok(!c.some((s) => /\{/.test(s)), 'no template holes left');
  assert.ok(c.length > 1000, `${c.length}`);
});
