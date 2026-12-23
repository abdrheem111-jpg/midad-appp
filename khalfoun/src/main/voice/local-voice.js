// 3.25 «صوت خلفون المحلي»: a natural Arabic voice that runs on the teacher's own PC, with no
// internet and no key, in place of the old robotic Windows voice. The engine is sherpa-onnx
// (Apache-2.0, k2-fsa/sherpa-onnx) and the voice is Supertonic 3 (OpenRAIL-M, Supertone Inc.),
// which reads Arabic letters directly: no espeak, no GPL piece. Tested on classroom sentences:
// Whisper heard 98% of the words back, at about a third of real time on two CPU threads.
//
// The model (~129 MB) is downloaded once, checksum-pinned, from the engine's own GitHub release
// into userData/voices, and unpacked with the system's tar (Windows 10 and later have one).
// Speech is made in a worker thread so the window never waits. Khalfoun is a boy, so a man's voice
// is made a little slower and played a little faster: higher and younger, the same length.

import { join } from 'node:path';
import { mkdir, rm, stat, rename } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { constants, setPriority } from 'node:os';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { downloadVerified } from '../setup.js';
import { pcmToWav } from './providers.js';

export const LOCAL_MODEL = {
  id: 'supertonic-3-ar',
  folder: 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2',
  sha256: '82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427',
  size: 128774318,
  files: ['duration_predictor.int8.onnx', 'text_encoder.int8.onnx', 'vector_estimator.int8.onnx', 'vocoder.int8.onnx', 'tts.json', 'unicode_indexer.bin', 'voice.bin', 'LICENSE'],
};

/** The voices offered (Supertonic's ten; sids 5–9 are men). 6 is the clearest boy once raised. */
export const LOCAL_VOICES = [
  { id: 'boy', label: 'خلفون (ولد) ★', sid: 6, pitch: 1.12 },
  { id: 'boy2', label: 'ولد ثاني', sid: 5, pitch: 1.12 },
  // 5.3: measured on this engine, «boy» is a deep man's voice (about 93 Hz) raised to about 104 Hz:
  // still a man's pitch, with the flattest tune of the ten. A woman's voice raised the same way
  // lands at about 213 Hz, a child's range, with more movement in the tune and the same clarity
  // (Whisper read back 98.4% of the letters for both). Offered, not forced: the teacher chooses.
  { id: 'kid', label: 'ولد صغير (أحيا) ✨', sid: 0, pitch: 1.12 },
  { id: 'man', label: 'رجّال هادي', sid: 6, pitch: 1 },
  { id: 'woman', label: 'معلمة', sid: 0, pitch: 1 },
  { id: 'girl', label: 'بنت', sid: 3, pitch: 1.08 },
];
export const LOCAL_VOICE_IDS = LOCAL_VOICES.map((v) => v.id);

/**
 * 5.3: a prepared line made ready for this engine (Supertonic reads characters one by one):
 * marks it has no sound for become the pause they mean («؛» and «…» a comma), a line break
 * without a stop gets one (else two lines run together in one breath), and a lone «و» is joined
 * to its word as Arabic is written («واحد و سبعة» → «واحد وسبعة»: read alone it can come out «waw»).
 * @param {string} text
 */
export function engineText(text) {
  return String(text || '')
    .replace(/[؛;]/g, '،')
    .replace(/\s*…+\s*|\s*\.{3,}\s*/g, '، ')
    .replace(/([.!?؟،,:])?[ \t]*\n+[ \t]*/g, (m, p) => (p ? `${p} ` : '. '))
    .replace(/(^|[\s،,])و\s+(?=[ء-ي])/g, '$1و')
    .replace(/([،,])\s*([.!?؟])/g, '$2')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
    .replace(/[،,]$/, '.');
}

/** How fast he speaks for a feeling and the teacher's rate setting (Azure-style −25…+15 %). */
export function localSpeed({ feeling = '', rate = -5 } = {}) {
  const lively = { excited: 1.08, happy: 1.03, proud: 1.03, laughing: 1.06, surprised: 1.05 };
  const slow = { calm: 0.95, sad: 0.9, sorry: 0.94, tired: 0.9, thinking: 0.96, focused: 0.97 };
  const f = lively[feeling] || slow[feeling] || 1;
  const r = 1 + Math.max(-25, Math.min(15, Number(rate) || 0)) / 100;
  return Math.round(f * r * 1000) / 1000;
}

/** Float samples (−1…1) → 16-bit PCM bytes. */
export function floatToPcm16(samples) {
  const out = new Uint8Array(samples.length * 2);
  const v = new DataView(out.buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return out;
}

/**
 * 5.3: how loud the speech itself is: the RMS of the 20 ms frames that carry voice (above a quarter
 * of the loudest frame), not of the whole piece. A piece with pauses inside («خلنا نشوف، الحين،
 * بعدين») used to count its pauses and was pushed louder than its neighbours; a short «نعم.» came
 * out quieter. Measured on the engine: the level from piece to piece now varies less.
 */
export function speechRms(samples, sampleRate) {
  const n = samples.length;
  if (!n) return 0;
  const w = Math.max(1, Math.round(sampleRate * 0.02));
  const frames = [];
  for (let i = 0; i < n; i += w) {
    let e = 0; const end = Math.min(n, i + w);
    for (let j = i; j < end; j++) e += samples[j] * samples[j];
    frames.push(e / (end - i));
  }
  const loudest = Math.max(...frames);
  const voiced = frames.filter((e) => e >= loudest / 16); // within 12 dB of the loudest frame
  return Math.sqrt(voiced.reduce((a, b) => a + b, 0) / voiced.length);
}

/**
 * Quiet ends trimmed (a voice that starts late sounds like a stutter between sentences), a 6 ms
 * fade at each end (no click), and the level brought to the same loudness every time.
 */
export function tidySamples(samples, sampleRate, { floor = 0.01, keepMs = 60, target = 0.155 } = {}) {
  const n = samples.length;
  if (!n) return samples;
  let a = 0; while (a < n && Math.abs(samples[a]) < floor) a++;
  let b = n - 1; while (b > a && Math.abs(samples[b]) < floor) b--;
  if (a >= b) return new Float32Array(0);
  const keep = Math.round((sampleRate * keepMs) / 1000);
  a = Math.max(0, a - keep); b = Math.min(n - 1, b + keep);
  const out = Float32Array.from(samples.subarray(a, b + 1));
  const rms = speechRms(out, sampleRate);
  let peak = 0; for (const s of out) peak = Math.max(peak, Math.abs(s));
  const gain = rms > 0 ? Math.min(target / rms, 0.95 / Math.max(peak, 1e-6), 4) : 1;
  const fade = Math.min(Math.round(sampleRate * 0.006), Math.floor(out.length / 2));
  for (let i = 0; i < out.length; i++) {
    let g = gain;
    if (i < fade) g *= i / fade;
    else if (i >= out.length - fade) g *= (out.length - 1 - i) / fade;
    out[i] *= g;
  }
  return out;
}

/** A worker cannot start from inside app.asar: the installer keeps it (and the engine) unpacked beside it. */
export function workerPath(p) {
  return String(p).replace(/([\\/])app\.asar([\\/])/, '$1app.asar.unpacked$2');
}

const exists = async (p) => { try { await stat(p); return true; } catch { return false; } };

/** The system's tar (bsdtar on Windows 10+, GNU tar elsewhere) unpacks the .tar.bz2. */
export function untar(file, dir, platform = process.platform, spawnFn = spawn) {
  const exe = platform === 'win32' ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  return new Promise((resolve, reject) => {
    let err = '';
    let child;
    try { child = spawnFn(exe, ['-xjf', file, '-C', dir], { windowsHide: true }); } catch (e) { reject(e); return; }
    try { setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* as it is */ } // ten seconds of hard work, and he may be typing to him meanwhile
    child.stderr?.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`untar_${code}: ${String(err).slice(0, 200)}`))));
  });
}

/**
 * @param {{dir: string, log?: Function, fetchFn?: typeof fetch, settings?: () => object,
 *   makeWorker?: (data: object) => {postMessage: Function, on: Function, terminate: Function},
 *   untarFn?: (file: string, dir: string) => Promise<void>, threads?: number}} d
 */
export function createLocalVoice(d) {
  const log = d.log || (() => {});
  const model = d.model || LOCAL_MODEL;
  const modelDir = join(d.dir, model.folder);
  let installing = null;
  let progress = 0;
  let ready = null; // true / false after the first check
  let worker = null;
  let nextId = 1;
  const waiting = new Map();
  let lastError = '';

  async function check() {
    for (const f of model.files) if (!(await exists(join(modelDir, f)))) { ready = false; return false; }
    ready = true;
    return true;
  }

  function status() {
    return { installed: ready === true, installing: Boolean(installing), progress, error: lastError, sizeMB: Math.round(model.size / 1e6) };
  }

  /** Downloads and unpacks the voice (once; a second call joins the first). */
  function install({ onProgress } = {}) {
    if (installing) return installing;
    installing = (async () => {
      try {
        if (await check()) return { ok: true };
        await mkdir(d.dir, { recursive: true });
        const tarFile = join(d.dir, `${model.id}.tar.bz2`);
        lastError = '';
        await downloadVerified({ url: model.url, dest: tarFile, sha256: model.sha256, size: model.size, fetchFn: d.fetchFn,
          onProgress: (got, total) => { progress = total ? got / total : 0; onProgress?.(progress); } });
        const tmp = join(d.dir, `${model.id}.unpack`);
        await rm(tmp, { recursive: true, force: true });
        await mkdir(tmp, { recursive: true });
        await (d.untarFn || untar)(tarFile, tmp);
        await rm(modelDir, { recursive: true, force: true });
        await rename(join(tmp, model.folder), modelDir);
        await rm(tmp, { recursive: true, force: true });
        await rm(tarFile, { force: true });
        if (!(await check())) throw new Error('files_missing');
        log('local voice installed', model.id);
        return { ok: true };
      } catch (err) {
        lastError = String(err?.message || err).slice(0, 160);
        log('local voice install failed', lastError);
        return { ok: false, error: lastError };
      } finally {
        installing = null;
      }
    })();
    return installing;
  }

  function startWorker() {
    if (worker) return worker;
    const data = { dir: modelDir, threads: d.threads || 0 }; // 0: the worker picks (CPUs − 1, at most 4)
    worker = d.makeWorker
      ? d.makeWorker(data)
      : new Worker(workerPath(fileURLToPath(new URL('./local-voice-worker.cjs', import.meta.url))), { workerData: data });
    worker.on('message', (m) => {
      const w = waiting.get(m.id);
      if (!w) return;
      waiting.delete(m.id);
      clearTimeout(w.timer);
      w.resolve(m);
    });
    const fail = (why) => {
      log('local voice worker stopped', why);
      for (const [, w] of waiting) { clearTimeout(w.timer); w.resolve({ ok: false, error: 'worker' }); }
      waiting.clear();
      worker = null;
    };
    worker.on('error', (e) => fail(String(e?.message || e).slice(0, 160)));
    worker.on('exit', (code) => { if (worker) fail(`exit ${code}`); });
    return worker;
  }

  /**
   * One sentence in the local voice, as a WAV.
   * @param {string} text prepared for a voice (core/voice-text.js)
   * @param {{voice?: string, feeling?: string, rate?: number, timeoutMs?: number}} [o]
   */
  async function speak(text, o = {}) {
    const line = String(text || '').trim();
    if (!line) return { ok: false, error: 'empty' };
    if (ready === null) await check();
    if (!ready) return { ok: false, error: 'not_installed' };
    const v = LOCAL_VOICES.find((x) => x.id === o.voice) || LOCAL_VOICES[0];
    const speed = localSpeed({ feeling: o.feeling, rate: o.rate });
    const w = startWorker();
    const id = nextId++;
    const res = await new Promise((resolve) => {
      const timer = setTimeout(() => { waiting.delete(id); resolve({ ok: false, error: 'timeout' }); }, o.timeoutMs || 20000);
      waiting.set(id, { resolve, timer });
      // the pitch trick: slower by the raise, then played faster by it (same length, younger voice)
      w.postMessage({ id, text: engineText(line), sid: v.sid, speed: speed / v.pitch, steps: 8 });
    });
    if (!res.ok) return { ok: false, error: res.error || 'failed' };
    const tidy = tidySamples(res.samples, res.sampleRate);
    if (!tidy.length) return { ok: false, error: 'silent' };
    const rate = Math.round(res.sampleRate * v.pitch);
    return { ok: true, audio: pcmToWav(floatToPcm16(tidy), rate), format: 'wav', provider: 'offline', voice: v.id, ms: res.ms };
  }

  /** Loads the model ahead of the first sentence (a short warm-up line). */
  async function warm() {
    if (!(await check())) return false;
    const r = await speak('هلا', { timeoutMs: 60000 });
    return r.ok;
  }

  function close() {
    const w = worker;
    worker = null;
    for (const [, x] of waiting) { clearTimeout(x.timer); x.resolve({ ok: false, error: 'closed' }); }
    waiting.clear();
    try { w?.terminate(); } catch { /* gone */ }
  }

  return { status, check, install, speak, warm, close, get ready() { return ready === true; } };
}
