// 5.2 «صوت Audar الخليجي (تجربة)»: the Gulf voice made on this PC (engine faked here), his free
// Hugging Face token, the install script, and who speaks when Audar is warming up or slow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  AUDAR_MODEL, AUDAR_REF_TEXT, HF_PAGES, HF_STEPS, catchHfToken, audarTimeoutMs, speedNote, audarStatusText, INSTALL_ERRORS,
} from '../src/core/audar-voice.js';
import { createAudarVoice } from '../src/main/voice/audar-voice.js';
import { createVoiceRouter, PROVIDERS } from '../src/main/voice/providers.js';
import { CloudSecrets, DEFAULT_CLOUD } from '../src/main/secrets.js';
import { CHUNK_MAX } from '../src/core/voice-text.js';
import { MODELS, OUTBOUND } from '../src/core/approval-record.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => readFile(join(ROOT, p), 'utf8');
const TOKEN = `hf_${'Ab1'.repeat(12)}`;

test('5.2: Audar is pinned to its open model, decoder and licences', () => {
  assert.equal(AUDAR_MODEL.repo, 'audarai/Audar-TTS-V1-Flash');
  assert.match(AUDAR_MODEL.file, /\.gguf$/);
  assert.equal(AUDAR_MODEL.codec, 'neuphonic/neucodec');
  assert.ok(MODELS.some((m) => m.name.includes('Audar') && /AudarAI Open License/.test(m.license)));
  assert.ok(MODELS.some((m) => m.name.includes('NeuCodec') && /Apache-2\.0/.test(m.license)));
  assert.ok(OUTBOUND.some((o) => o.host.includes('abetlen.github.io')), 'the llama.cpp wheel address is in the record');
  assert.ok(PROVIDERS.includes('audar'));
  assert.ok(CHUNK_MAX.audar > 0 && CHUNK_MAX.audar <= 260, 'short pieces: the first one is heard soon');
  assert.ok(AUDAR_REF_TEXT.includes('خلفون'));
});

test('5.2: his free token is caught from the clipboard, never from what was there before', () => {
  assert.equal(catchHfToken(`here: ${TOKEN} ok`, ''), TOKEN);
  assert.equal(catchHfToken(TOKEN, TOKEN), null, 'the same clipboard as before the button is not a new token');
  assert.equal(catchHfToken('hf_short', ''), null);
  assert.equal(catchHfToken('sk-ant-something-else-long-enough-xxxxxxxx', ''), null);
  assert.match(HF_PAGES.terms, /^https:\/\/huggingface\.co\/neuphonic\/neucodec$/);
  assert.match(HF_PAGES.token, /^https:\/\/huggingface\.co\/settings\/tokens/);
  assert.ok(HF_STEPS.some((s) => s.includes('وافقت')), 'agreeing to the terms is his own step, said plainly');
});

test('5.2: the token is kept encrypted, checked, and only its presence reaches the page', async () => {
  let saved = null;
  const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(`enc:${s}`), decryptString: (b) => String(b).replace(/^enc:/, '') };
  const s = await new CloudSecrets({ read: async () => saved || DEFAULT_CLOUD, write: async (d) => { saved = structuredClone(d); } }, safe).load();
  assert.equal(s.status().hf, false);
  assert.equal(await s.update({ hfToken: 'not a token' }), 'bad_hf_token');
  assert.equal(await s.update({ hfToken: TOKEN }), null);
  assert.equal(s.hfToken, TOKEN);
  assert.equal(s.status().hf, true);
  assert.ok(!JSON.stringify(s.status()).includes(TOKEN), 'the page learns only that there is one');
  assert.ok(!JSON.stringify(saved).includes(TOKEN), 'saved encrypted');
  assert.equal(await s.update({ hfToken: '' }), null);
  assert.equal(s.status().hf, false);
});

test('5.2: speed and status lines in plain Omani', () => {
  assert.match(speedNote(4, 2), /سريع/);
  assert.match(speedNote(4, 5), /مقبول/);
  assert.match(speedNote(2, 6), /بطيء/);
  assert.equal(speedNote(0, 1), '');
  assert.ok(audarTimeoutMs('كلمة') >= 20000 && audarTimeoutMs('ك'.repeat(2000)) <= 90000);
  assert.match(audarStatusText({ installed: false, hf: false }), /Hugging Face/);
  assert.match(audarStatusText({ installed: false, hf: true }), /ركّب/);
  assert.match(audarStatusText({ installing: true, step: 'codec' }), /مفكك/);
  assert.match(audarStatusText({ installed: false, error: 'codec' }), /شروط NeuCodec/);
  assert.match(audarStatusText({ installed: true, speed: speedNote(4, 2) }), /جاهز/);
  assert.match(audarStatusText({ unsupported: true }), /ويندوز/);
  assert.ok(INSTALL_ERRORS.no_python && INSTALL_ERRORS.packages);
});

/** A pretend Python engine: says ready, then answers each sentence by writing a small WAV. */
function fakeEngine(workDir, seen, { ok = true, answer = true } = {}) {
  return (cmd, args, opts) => {
    const child = new EventEmitter();
    child.pid = 4242;
    child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.stdin = new PassThrough();
    child.kill = () => {};
    seen.spawns.push({ cmd, args, env: opts.env });
    let buf = '';
    child.stdin.on('data', async (b) => {
      buf += String(b);
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const job = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
        seen.jobs.push(job);
        if (!answer) continue;
        if (!ok) { child.stdout.write(`${JSON.stringify({ id: job.id, ok: false, error: 'boom' })}\n`); continue; }
        await writeFile(join(workDir, `${job.id}.wav`), Buffer.from('RIFFxxxxWAVEaudar'));
        child.stdout.write(`${JSON.stringify({ id: job.id, ok: true, file: `${job.id}.wav`, audio_s: 2, took_s: 1.5 })}\n`);
      }
    });
    setImmediate(() => child.stdout.write('loading...\n{"ready": true, "load_s": 3.1, "threads": 6}\n'));
    return child;
  };
}

async function setup(opts = {}) {
  const base = await mkdtemp(join(tmpdir(), 'k520-'));
  const seen = { spawns: [], jobs: [], refs: [] };
  const dataDir = join(base, 'data');
  const av = createAudarVoice({
    engineDir: join(base, 'engine'), dataDir,
    workerScript: async () => join(base, 'worker.py'),
    spawnFn: fakeEngine(join(dataDir, 'work'), seen, opts),
    makeRef: async (v, text) => { seen.refs.push({ v, text }); return opts.noRef ? null : new Uint8Array([82, 73, 70, 70, 1, 2, 3]); },
    exists: (p) => (opts.installed === false ? false : /python|ready\.txt|\.gguf$/i.test(p) || existsSync(p)),
  });
  return { av, seen, dataDir };
}

const until = async (fn, ms = 2000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 10)); } };

test('5.2: the engine warms up first, then speaks a sentence copying his offline voice', async () => {
  const { av, seen, dataDir } = await setup();
  assert.equal(av.ready, true);
  const first = await av.speak('هلا يا شباب', { voice: 'man' });
  assert.deepEqual(first, { ok: false, error: 'warming' }, 'his usual voice says the first one while Audar loads');
  assert.equal(seen.spawns.length, 1);
  const sp = seen.spawns[0];
  assert.ok(sp.args.includes('--model') && sp.args.some((a) => a.endsWith(AUDAR_MODEL.file)));
  assert.equal(sp.env.HF_HUB_OFFLINE, '1', 'once installed it never goes online');
  assert.ok(!sp.args.some((a) => a.includes('هلا')), 'his words never go on a command line');
  await until(() => av.status().engineReady);
  const r = await av.speak('ثلاثة زائد أربعة يساوي سبعة', { voice: 'man' });
  assert.equal(r.ok, true);
  assert.equal(new TextDecoder().decode(r.audio).slice(0, 4), 'RIFF');
  assert.equal(seen.jobs[0].text, 'ثلاثة زائد أربعة يساوي سبعة');
  assert.equal(seen.jobs[0].ref_text, AUDAR_REF_TEXT);
  assert.equal(seen.jobs[0].ref, join(dataDir, 'ref-man.wav'), 'the sample is his chosen offline voice');
  assert.deepEqual(seen.refs, [{ v: 'man', text: AUDAR_REF_TEXT }]);
  await av.speak('جملة ثانية', { voice: 'man' });
  assert.equal(seen.refs.length, 1, 'the sample is made once');
  assert.match(av.status().speed, /سريع/);
  assert.equal(existsSync(join(dataDir, 'work', '1.wav')), false, 'the piece is tidied away');
  av.stop();
});

test('5.2: a slow or failing sentence gives up, so the lesson never waits', async () => {
  const slow = await setup({ answer: false });
  await slow.av.warm();
  await until(() => slow.av.status().engineReady);
  assert.deepEqual(await slow.av.speak('جملة', { timeoutMs: 50 }), { ok: false, error: 'slow' });
  slow.av.stop();
  const bad = await setup({ ok: false });
  await bad.av.warm();
  await until(() => bad.av.status().engineReady);
  const r = await bad.av.speak('جملة');
  assert.equal(r.ok, false);
  assert.equal(bad.av.status().error, 'boom');
  bad.av.stop();
  const notYet = await setup({ installed: false });
  assert.equal(notYet.av.ready, false);
  assert.deepEqual(await notYet.av.speak('جملة'), { ok: false, error: 'not_installed' });
  assert.equal(notYet.seen.spawns.length, 0);
  const noRef = await setup({ noRef: true });
  await noRef.av.warm();
  await until(() => noRef.av.status().engineReady);
  assert.deepEqual(await noRef.av.speak('جملة'), { ok: false, error: 'no_reference' }, 'no offline voice yet: nothing to copy');
  noRef.av.stop();
});

function router({ audar, offline = true, use = {}, provider = 'audar' } = {}) {
  const said = [];
  const local = { ready: offline, speak: async (text, o) => { said.push({ by: 'offline', text, voice: o.voice }); return { ok: true, audio: new Uint8Array([1]) }; } };
  const r = createVoiceRouter({
    secrets: { data: { use: { voice: true, ...use } }, azure: null, eleven: null },
    settings: () => ({ voiceProvider: provider, offlineVoice: 'woman', audarSample: 'woman' }), local, audar,
  });
  return { r, said };
}

test('5.2: chosen as his voice, Audar speaks; warming or slow, his offline voice says it', async () => {
  const calls = [];
  const audar = { ready: true, speak: async (text, o) => { calls.push({ text, voice: o.voice }); return calls.length === 1 ? { ok: false, error: 'warming' } : { ok: true, audio: new Uint8Array([9]) }; } };
  const { r, said } = router({ audar });
  assert.equal(r.provider(), 'audar');
  assert.equal(r.voiceFor('audar'), 'woman', 'Audar copies the voice he chose for it (5.17: a human-sounding sample when he chose none)');
  const a = await r.speak('هلا');
  assert.equal(a.ok, true);
  assert.equal(a.provider, 'offline');
  assert.equal(a.fellBack, 'audar');
  assert.equal(said.length, 1);
  const b = await r.speak('هلا مرة ثانية');
  assert.equal(b.provider, 'audar');
  assert.deepEqual(b.audio, new Uint8Array([9]));
  assert.ok(r.candidates().some((c) => c.provider === 'audar'), 'it is in the blind voice test too');
});

test('5.2: not installed means his usual voice; the cloud switch does not touch a voice made on this PC', async () => {
  const off = router({ audar: { ready: false, speak: async () => ({ ok: false }) } });
  assert.equal(off.r.provider(), 'offline');
  const cloudOff = router({ audar: { ready: true, speak: async () => ({ ok: true, audio: new Uint8Array([1]) }) }, use: { voice: false } });
  assert.equal(cloudOff.r.provider(), 'audar');
  const auto = router({ audar: { ready: true, speak: async () => ({ ok: true, audio: new Uint8Array([1]) }) }, provider: 'auto' });
  assert.equal(auto.r.provider(), 'offline', 'a trial voice is never picked for him');
});

test('5.2: the install keeps his token out of the command line and pins the packages that work', async () => {
  const ps = await src('src/main/voice/audar-setup.ps1');
  const main = await src('src/main/main.js');
  assert.match(main, /env: \{ \.\.\.process\.env, HF_TOKEN: token \}/, 'the token goes in the environment');
  assert.ok(!/'-Token'|\$Token/.test(ps), 'never as an argument');
  assert.ok(!/Out-File[^\n]*HF_TOKEN|HF_TOKEN[^\n]*Out-File/.test(ps), 'never written to a file');
  assert.match(ps, /torchao==0\.13\.0/, 'newer torchao breaks NeuCodec');
  assert.match(ps, /neucodec==0\.0\.6/);
  assert.match(ps, /--only-binary llama-cpp-python/, 'a ready-made wheel: no compiler on his laptop');
  assert.match(ps, /FAIL codec/);
  assert.match(main, /if \(!token\) return \{ ok: false, error: 'no_token' \}/);
  const html = await src('src/renderer/index.html');
  assert.match(html, /<option value="audar">Audar خليجي \(أقرب لصوت إنسان\)/, "5.17: from its cloud with his key, or on his PC");
  assert.match(html, /id="audar-row"/);
  const pre = await src('src/main/preload.cjs');
  assert.match(pre, /audarVoice: \{/);
});

test('5.2: the worker builds Audar\'s prompt and reads its sound codes exactly', { skip: spawnSync('python3', ['--version']).status !== 0 && 'no python here' }, () => {
  const code = [
    'import sys, json',
    `sys.path.insert(0, ${JSON.stringify(join(ROOT, 'src', 'main', 'voice'))})`,
    'import audar_worker as w',
    'p = w.build_prompt([5, 17], "مرحبا", "هلا")',
    'c = w.parse_codes("<|speech_1|><|speech_22|>x<|speech_333|><|TARGET_CODES_END|><|speech_9|>")',
    'class L:',
    '  def generate(self, tokens, **k):',
    '    yield from [7, 8, 9, 99, 7]',
    '  def token_eos(self): return 2',
    '  def detokenize(self, ids, special=False):',
    '    return {7: b"<|speech_40|>", 8: b"x", 9: b"<|speech_41|>"}[ids[0]] if special else b""',
    'g = w.generate_codes(L(), [1], 99)',
    'print(json.dumps({"p": p, "c": c, "g": g, "t": w.clean_text("a\\n<|speech_3|> b")}))',
  ].join('\n');
  const r = spawnSync('python3', ['-I', '-c', code], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.p, 'user: Convert the text to speech:<|REF_TEXT_START|>مرحبا<|REF_TEXT_END|><|REF_SPEECH_START|><|speech_5|><|speech_17|><|REF_SPEECH_END|><|TARGET_TEXT_START|>هلا<|TARGET_TEXT_END|>\nassistant:<|TARGET_CODES_START|>');
  assert.deepEqual(out.c, [1, 22, 333], 'codes after the end mark are ignored');
  assert.deepEqual(out.g, [40, 41], 'codes read in their special form, up to the end mark');
  assert.equal(out.t, 'a b', 'his words cannot carry the prompt\'s own marks');
});
