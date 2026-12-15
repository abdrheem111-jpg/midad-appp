// 3.38 «أذن الصف»: the small sound-naming model on the teacher's PC. Downloaded once when he turns
// the class ear on (about 29 MB, checksum-pinned, from the engine's own GitHub release), unpacked
// into userData/ear-room, and run in a worker thread. The window sends one second of the room at a
// time; only the names of the sounds come back. Nothing heard is kept.

import { join } from 'node:path';
import { mkdir, rm, stat, rename } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { downloadVerified } from '../setup.js';
import { untar, workerPath } from './local-voice.js';

export const ROOM_EAR_MODEL = {
  id: 'ced-tiny-audio-tagging',
  folder: 'sherpa-onnx-ced-tiny-audio-tagging-2024-04-19',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/audio-tagging-models/sherpa-onnx-ced-tiny-audio-tagging-2024-04-19.tar.bz2',
  sha256: '84baf315b57d61aa69480c4fee878dab54cbc7be3e877db334e65d8b087e23c3',
  size: 28531989,
  files: ['model.int8.onnx', 'class_labels_indices.csv'],
  license: 'Apache-2.0 (CED, RicherMans/CED; converted by k2-fsa/sherpa-onnx)',
};

const exists = async (p) => { try { await stat(p); return true; } catch { return false; } };

/** One second at 16 kHz is all a tag needs; longer input is cut, shorter is refused. */
export function oneSecond(samples) {
  const s = samples instanceof Float32Array ? samples : Float32Array.from(samples || []);
  if (s.length < 8000) return null;
  return s.length > 16000 ? s.subarray(s.length - 16000) : s;
}

/**
 * @param {{dir: string, log?: Function, fetchFn?: Function, makeWorker?: Function, untarFn?: Function}} d
 */
export function createRoomEar(d) {
  const log = d.log || (() => {});
  const model = ROOM_EAR_MODEL;
  const modelDir = join(d.dir, model.id);
  let ready = null;
  let installing = null;
  let progress = 0;
  let lastError = '';
  let worker = null;
  let nextId = 1;
  const waiting = new Map();

  async function check() {
    for (const f of model.files) if (!(await exists(join(modelDir, f)))) { ready = false; return false; }
    ready = true;
    return true;
  }

  function status() { return { installed: ready === true, installing: Boolean(installing), progress, error: lastError, sizeMB: Math.round(model.size / 1e6) }; }

  function install() {
    if (installing) return installing;
    installing = (async () => {
      try {
        if (await check()) return { ok: true };
        await mkdir(d.dir, { recursive: true });
        const tarFile = join(d.dir, `${model.id}.tar.bz2`);
        lastError = '';
        await downloadVerified({ url: model.url, dest: tarFile, sha256: model.sha256, size: model.size, fetchFn: d.fetchFn,
          onProgress: (got, total) => { progress = total ? got / total : 0; } });
        const tmp = join(d.dir, `${model.id}.unpack`);
        await rm(tmp, { recursive: true, force: true });
        await mkdir(tmp, { recursive: true });
        await (d.untarFn || untar)(tarFile, tmp);
        await rm(modelDir, { recursive: true, force: true });
        await rename(join(tmp, model.folder), modelDir);
        await rm(tmp, { recursive: true, force: true });
        await rm(tarFile, { force: true });
        if (!(await check())) throw new Error('files_missing');
        log('room ear installed', model.id);
        return { ok: true };
      } catch (err) {
        lastError = String(err?.message || err).slice(0, 160);
        log('room ear install failed', lastError);
        return { ok: false, error: lastError };
      } finally {
        installing = null;
      }
    })();
    return installing;
  }

  function startWorker() {
    if (worker) return worker;
    const data = { dir: modelDir };
    worker = d.makeWorker
      ? d.makeWorker(data)
      : new Worker(workerPath(fileURLToPath(new URL('./room-ear-worker.cjs', import.meta.url))), { workerData: data });
    worker.on('message', (m) => {
      const w = waiting.get(m.id);
      if (!w) return;
      waiting.delete(m.id);
      clearTimeout(w.timer);
      w.resolve(m);
    });
    const fail = (why) => {
      log('room ear worker stopped', why);
      for (const [, w] of waiting) { clearTimeout(w.timer); w.resolve({ ok: false, error: 'worker' }); }
      waiting.clear();
      worker = null;
    };
    worker.on('error', (e) => fail(String(e?.message || e).slice(0, 160)));
    worker.on('exit', (code) => { if (worker) fail(`exit ${code}`); });
    return worker;
  }

  /** The sounds in one second of the room: {ok, events: [{name, prob}]}. One at a time: a busy ear skips. */
  async function tag(samples) {
    const s = oneSecond(samples);
    if (!s) return { ok: false, error: 'short' };
    if (ready === null) await check();
    if (!ready) return { ok: false, error: 'not_installed' };
    if (waiting.size) return { ok: false, error: 'busy' };
    const w = startWorker();
    const id = nextId++;
    const copy = Float32Array.from(s);
    return new Promise((resolve) => {
      const timer = setTimeout(() => { waiting.delete(id); resolve({ ok: false, error: 'timeout' }); }, 5000);
      waiting.set(id, { resolve, timer });
      w.postMessage({ id, samples: copy }, [copy.buffer]);
    });
  }

  function close() {
    const w = worker;
    worker = null;
    for (const [, x] of waiting) { clearTimeout(x.timer); x.resolve({ ok: false, error: 'closed' }); }
    waiting.clear();
    try { w?.terminate(); } catch { /* gone */ }
  }

  return { status, install, check, tag, close, model };
}
