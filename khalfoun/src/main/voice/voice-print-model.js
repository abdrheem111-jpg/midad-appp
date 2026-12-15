// 3.39 «بصمة صوتك» and «قفل على صوت المنادي» in main: the speaker model (about 30 MB,
// checksum-pinned, from the engine's own GitHub release, downloaded once when the teacher turns
// one of them on), the worker that runs it, and the teacher's voice print in
// userData/voice-print.json (numbers only, never a recording).

import { join } from 'node:path';
import { mkdir, stat } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { downloadVerified } from '../setup.js';
import { workerPath } from './local-voice.js';
import { wavPcm } from './my-voice.js';
import { VoiceGate, meanVector, pcm16ToFloat, pieces } from '../../core/voice-print.js';

export const VOICE_PRINT_MODEL = {
  id: 'campplus-sv-16k',
  file: '3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx',
  sha256: '98daf9bcf1c8abf3db374fec4c27a5eda7c58705bb3f180d057b085a72a88bb5',
  size: 29596979,
  license: 'Apache-2.0 (CAM++, modelscope/3D-Speaker; exported by k2-fsa/sherpa-onnx)',
};

const exists = async (p) => { try { await stat(p); return true; } catch { return false; } };

/** A WAV → float samples and its rate, or null. */
export function wavFloat(bytes) {
  const w = wavPcm(bytes);
  return w ? { samples: pcm16ToFloat(w.pcm), rate: w.rate } : null;
}

/**
 * @param {{dir: string, store: {read: Function, write: Function}, log?: Function, fetchFn?: Function, makeWorker?: Function, now?: () => number}} d
 */
export function createVoicePrint(d) {
  const log = d.log || (() => {});
  const now = d.now || Date.now;
  const model = VOICE_PRINT_MODEL;
  const file = join(d.dir, model.file);
  const gate = new VoiceGate();
  const loaded = d.store.read().then((data) => { Object.assign(gate, new VoiceGate(data || {})); }).catch(() => {});
  let installing = null;
  let lastVec = null; // the last sentence's voice, for «هذا اللي ناداني»
  let lastError = '';
  let worker = null;
  let nextId = 1;
  const waiting = new Map();

  const save = async () => { await loaded; await d.store.write(gate.toJSON()); };
  const installed = () => exists(file);

  function install() {
    if (installing) return installing;
    installing = (async () => {
      try {
        if (await installed()) return { ok: true };
        await mkdir(d.dir, { recursive: true });
        lastError = '';
        await downloadVerified({ url: model.url, dest: file, sha256: model.sha256, size: model.size, fetchFn: d.fetchFn });
        log('voice print model installed');
        return { ok: true };
      } catch (err) {
        lastError = String(err?.message || err).slice(0, 160);
        log('voice print install failed', lastError);
        return { ok: false, error: lastError };
      } finally { installing = null; }
    })();
    return installing;
  }

  function startWorker() {
    if (worker) return worker;
    worker = d.makeWorker
      ? d.makeWorker({ model: file })
      : new Worker(workerPath(fileURLToPath(new URL('./voice-print-worker.cjs', import.meta.url))), { workerData: { model: file } });
    worker.on('message', (m) => { const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); clearTimeout(w.timer); w.resolve(m); });
    const fail = (why) => { log('voice print worker stopped', why); for (const [, w] of waiting) { clearTimeout(w.timer); w.resolve({ ok: false, error: 'worker' }); } waiting.clear(); worker = null; };
    worker.on('error', (e) => fail(String(e?.message || e).slice(0, 160)));
    worker.on('exit', (code) => { if (worker) fail(`exit ${code}`); });
    return worker;
  }

  async function vectors(list, rate) {
    if (!(await installed())) return { ok: false, error: 'not_installed' };
    const w = startWorker();
    const id = nextId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => { waiting.delete(id); resolve({ ok: false, error: 'timeout' }); }, 15000);
      waiting.set(id, { resolve, timer });
      w.postMessage({ id, pieces: list.map((p) => Float32Array.from(p)), rate });
    });
  }

  /** His voice print, from his own recording (the one in «صوتي»). */
  async function enroll(wavBytes) {
    await loaded;
    const f = wavFloat(wavBytes);
    if (!f) return { ok: false, error: 'not_wav' };
    const list = pieces(f.samples, f.rate, 4, 8);
    if (list.length < 2) return { ok: false, error: 'too_short' };
    const r = await vectors(list, f.rate);
    if (!r.ok || r.vectors.length < 2) return { ok: false, error: r.error || 'too_short' };
    gate.setOwner(meanVector(r.vectors));
    await save();
    log('voice print enrolled', `${r.vectors.length} pieces`);
    return { ok: true, pieces: r.vectors.length };
  }

  /** A spoken sentence (WAV): whose voice? wake true: it is the «يا خلفون» sentence → lock to it. */
  async function note(wavBytes, { wake = false } = {}) {
    await loaded;
    if (!gate.ownerOn && !gate.lockOn) return { ok: true, owner: null, caller: null };
    const f = wavFloat(wavBytes);
    const at = now();
    const r = f && f.samples.length >= f.rate * 0.8 ? await vectors([f.samples], f.rate) : { ok: false };
    const vec = r.ok ? r.vectors[0] : null;
    if (!vec) { lastVec = null; gate.unknown(at); return { ok: false, owner: gate.last.owner, caller: null }; }
    lastVec = vec;
    const h = gate.heard(vec, at);
    if (wake) gate.called(vec, at);
    return { ok: true, ...h };
  }

  /** The last noted sentence held his name: lock to that voice. */
  function wake() { if (lastVec) gate.called(lastVec, now()); return Boolean(lastVec); }

  /** A spoken command reached the mind: if no sentence was checked in the last half minute, it is unknown. */
  function spoken(at = now()) { if (!gate.last || at - gate.last.at > 30000 || gate.last.via !== 'voice') gate.unknown(at); }

  async function settings(patch = {}) {
    await loaded;
    if ('ownerOn' in patch) gate.ownerOn = patch.ownerOn === true && Boolean(gate.owner);
    if ('lockOn' in patch) gate.lockOn = patch.lockOn === true;
    if (patch.forget) gate.forget();
    await save();
    return status();
  }

  async function status() {
    await loaded;
    return { installed: await installed(), installing: Boolean(installing), error: lastError, enrolled: Boolean(gate.owner), ownerOn: gate.ownerOn, lockOn: gate.lockOn, sizeMB: Math.round(model.size / 1e6) };
  }

  function close() { const w = worker; worker = null; for (const [, x] of waiting) { clearTimeout(x.timer); x.resolve({ ok: false, error: 'closed' }); } waiting.clear(); try { w?.terminate(); } catch { /* gone */ } }

  return { install, enroll, note, wake, spoken, settings, status, close, gate, typed: (at = now()) => gate.typed(at), allowSensitive: (at = now()) => gate.allowSensitive(at) };
}
