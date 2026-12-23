// 5.2 «صوت Audar الخليجي» (5.7: a normal voice, no longer a trial): Khalfoun speaking with the Audar model on this PC (see
// core/audar-voice.js). One Python engine is kept running while the voice is in use (loading
// takes a while); sentences go to it on stdin as JSON, never on a command line. Audar copies a
// short sample said by Khalfoun's own offline voice, so he still sounds like himself.
// While the engine warms up, or when a sentence is too slow, the router lets his usual offline
// voice say it (voice/providers.js): the lesson never waits.

import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { LOCAL_VOICE_IDS } from './local-voice.js';
import { audarSample, AUDAR_MODEL, AUDAR_REF_TEXT, AUDAR_MAX_CHARS, audarTimeoutMs, speedNote } from '../../core/audar-voice.js';

// 5.7: a lesson has long quiet stretches; reloading the engine takes a while and meanwhile his
// usual voice speaks, so the engine stays loaded for 45 minutes without use (was 10)
const IDLE_STOP_MS = 45 * 60 * 1000;
const MAX_WAITING = 3;

/**
 * @param {{engineDir: string, dataDir: string, workerScript: () => Promise<string>, spawnFn: Function,
 *   makeRef: (voice: string, text: string) => Promise<Uint8Array|null>, log?: Function,
 *   sample?: (file: string) => Promise<Uint8Array|null>,
 *   setPriority?: (pid: number) => void, now?: () => number, exists?: (p: string) => boolean}} d
 */
export function createAudarVoice(d) {
  const log = d.log || (() => {});
  const now = d.now || Date.now;
  const exists = d.exists || existsSync;
  const python = join(d.engineDir, 'venv', process.platform === 'win32' ? 'Scripts\\python.exe' : 'bin/python');
  const model = join(d.engineDir, 'models', 'audar', AUDAR_MODEL.file);
  const workDir = join(d.dataDir, 'work');
  let worker = null; // {child, ready, buf, jobs: Map<id, {resolve, timer}>}
  let jobSeq = 0;
  let lastUse = 0;
  let lastError = '';
  let speed = '';
  let lastLoad = 0;
  let rtf = 0; // 5.7: how fast this PC makes Audar's speech (0: not known yet)

  const installed = () => exists(python) && exists(join(d.engineDir, 'ready.txt')) && exists(model);

  function stop(why) {
    if (!worker) return;
    log('audar voice: engine stopped', why || '');
    for (const j of worker.jobs.values()) { clearTimeout(j.timer); j.resolve({ ok: false, error: 'stopped' }); }
    try { worker.child.stdin.end(); } catch { /* gone */ }
    try { worker.child.kill(); } catch { /* gone */ }
    worker = null;
  }

  async function onMessage(w, m) {
    if (m.ready) { w.ready = true; lastLoad = m.load_s; log('audar voice: engine ready in', m.load_s, 's, threads', m.threads); return; }
    const job = w.jobs.get(m.id);
    const file = m.file ? join(workDir, String(m.file).replace(/[^0-9a-z.]/gi, '')) : '';
    if (!job) { if (file) rm(file, { force: true }).catch(() => {}); return; } // too late: his usual voice said it
    w.jobs.delete(m.id);
    clearTimeout(job.timer);
    lastUse = now();
    if (!m.ok) { lastError = String(m.error || 'failed').slice(0, 160); log('audar voice: failed', lastError); job.resolve({ ok: false, error: lastError }); return; }
    try {
      const audio = new Uint8Array(await readFile(file));
      rm(file, { force: true }).catch(() => {});
      lastError = '';
      speed = speedNote(m.audio_s, m.took_s);
      if (Number(m.audio_s) > 0.5 && Number(m.took_s) >= 0) rtf = rtf ? rtf * 0.7 + 0.3 * (m.took_s / m.audio_s) : m.took_s / m.audio_s; // 5.7: seconds of work per second of speech, smoothed
      log('audar voice: made', `${m.audio_s}s in ${m.took_s}s`);
      job.resolve({ ok: true, audio, audio_s: m.audio_s, took_s: m.took_s });
    } catch (err) { job.resolve({ ok: false, error: String(err?.message || err) }); }
  }

  /** Starts the engine (it loads for a while: speak() says «warming» until then). */
  async function warm() {
    if (worker || !installed()) return Boolean(worker);
    const script = await d.workerScript();
    await mkdir(workDir, { recursive: true }).catch(() => {});
    const child = d.spawnFn(python, [script, '--model', model, '--out', workDir], {
      windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, HF_HOME: join(d.engineDir, 'models', 'hf'), HF_HUB_OFFLINE: '1', PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    });
    const w = { child, ready: false, buf: '', jobs: new Map() };
    worker = w;
    lastUse = now();
    try { d.setPriority?.(child.pid); } catch { /* not allowed */ }
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (s) => {
      if (worker !== w) return;
      w.buf += s;
      let i;
      while ((i = w.buf.indexOf('\n')) >= 0) {
        const line = w.buf.slice(0, i).trim(); w.buf = w.buf.slice(i + 1);
        if (!line.startsWith('{')) continue;
        let m; try { m = JSON.parse(line); } catch { continue; }
        onMessage(w, m).catch(() => {});
      }
    });
    let err = '';
    child.stderr?.on('data', (s) => { err = (err + s).slice(-600); });
    child.on('exit', (code) => {
      if (worker !== w) return;
      if (code) { lastError = `engine stopped (${code}): ${err.split('\n').filter(Boolean).slice(-1)[0] || ''}`.slice(0, 200); log('audar voice:', lastError); }
      stop('exit');
    });
    child.on('error', (e) => { lastError = String(e?.message || e); if (worker === w) stop('error'); });
    log('audar voice: engine starting');
    return true;
  }

  /**
   * The sample Audar copies, kept as a file the engine can read: a human-sounding one that came with
   * Khalfoun (5.17), or a line said once by his offline voice.
   */
  async function reference(voice) {
    const v = /^[a-z0-9]{2,12}$/.test(String(voice)) ? voice : 'boy';
    const file = join(d.dataDir, `ref-${v}.wav`);
    if (exists(file)) return file;
    const ready = audarSample(v);
    const wav = await (ready ? Promise.resolve(d.sample?.(ready.file)) : d.makeRef(v, AUDAR_REF_TEXT)).catch(() => null);
    if (!wav?.length) return null;
    await mkdir(d.dataDir, { recursive: true }).catch(() => {});
    await writeFile(file, wav);
    return file;
  }

  /**
   * One sentence in the Audar voice.
   * @param {string} text prepared for a voice
   * @param {{voice?: string, timeoutMs?: number}} [opts] voice: the sample or the offline voice it copies
   */
  async function speak(text, opts = {}) {
    const line = String(text || '').replace(/\s+/g, ' ').trim();
    if (!line) return { ok: false, error: 'empty' };
    if (!installed()) return { ok: false, error: 'not_installed' };
    if (line.length > AUDAR_MAX_CHARS) return { ok: false, error: 'too_long' };
    if (!worker) { await warm(); return { ok: false, error: 'warming' }; }
    if (!worker.ready) return { ok: false, error: 'warming' };
    if (worker.jobs.size >= MAX_WAITING) return { ok: false, error: 'busy' };
    const ref = await reference(opts.voice);
    if (!ref) return { ok: false, error: 'no_reference' };
    const w = worker;
    if (!w?.ready) return { ok: false, error: 'warming' };
    jobSeq += 1;
    const id = jobSeq;
    lastUse = now();
    return new Promise((resolve) => {
      const timer = setTimeout(() => { if (w.jobs.delete(id)) resolve({ ok: false, error: 'slow' }); }, opts.timeoutMs || audarTimeoutMs(line));
      w.jobs.set(id, { resolve, timer });
      try { w.child.stdin.write(`${JSON.stringify({ id, text: line, ref, ref_text: audarSample(opts.voice)?.text || AUDAR_REF_TEXT })}\n`); } catch (err) {
        w.jobs.delete(id); clearTimeout(timer); resolve({ ok: false, error: String(err?.message || err) });
      }
    });
  }

  /** Called now and then: the engine is closed when nobody has used it for 45 minutes. */
  function tick() {
    if (worker && !worker.jobs.size && now() - lastUse > IDLE_STOP_MS) stop('not used');
  }

  function status() {
    return {
      installed: installed(), working: Boolean(worker), warming: Boolean(worker && !worker.ready), engineReady: Boolean(worker?.ready),
      waiting: worker?.jobs.size || 0, error: lastError, speed, loadS: lastLoad, rtf: Math.round(rtf * 100) / 100,
    };
  }

  /** A new offline voice was chosen: the samples are made again from it. */
  async function forgetReferences() {
    for (const v of LOCAL_VOICE_IDS) await rm(join(d.dataDir, `ref-${v}.wav`), { force: true }).catch(() => {});
  }

  return {
    get ready() { return installed(); },
    installed, warm, speak, tick, status, stop: () => stop('quit'), reference, forgetReferences, paths: { python, model, workDir },
  };
}
