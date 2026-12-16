// Khalfoun 4.3: the mind on this PC, with a button. llama.cpp's official Windows build (MIT) and
// Google's Gemma 4 E4B model (Apache-2.0, the 4-bit file published by ggml-org), each pinned and
// checked against its SHA-256 before use. It runs on the processor (no graphics card needed),
// listens on 127.0.0.1 only, with a new secret key each time, and Khalfoun stops it when he closes.

import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { cpus } from 'node:os';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { downloadVerified, readZip } from '../setup.js';

const HF = 'https://huggingface.co/ggml-org/gemma-4-E4B-it-GGUF/resolve/8903cb408c7df39cde2ed15fac397e6d7be92951';

export const LOCAL_RUNTIME = {
  version: 'b13361',
  win32: {
    url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13361/llama-b13361-bin-win-cpu-x64.zip',
    sha256: '1f5697de2e5a40aedc7ac3397603e1ff48babf8ee0e9fdabbb48155e68ba30dd',
    size: 27350584,
    exe: 'llama-server.exe',
    // the server and every library it loads (the processor picks its own fastest library)
    keep: (name) => name === 'llama-server.exe' || /\.dll$/i.test(name),
  },
};

export const LOCAL_MODELS = {
  'gemma-4-e4b': {
    label: 'Gemma 4 E4B (سريع، ٤٫٦ جيجا)',
    license: 'Apache-2.0',
    file: 'gemma-4-E4B-it-Q4_0.gguf',
    url: `${HF}/gemma-4-E4B-it-Q4_0.gguf`,
    sha256: 'a555b900214b477d8880e7832e0b8925e139b0159640036b09fe472b6f2097f2',
    size: 4590807392,
    // the small «draft head» that lets it write several words per step (faster on a laptop)
    draft: {
      file: 'mtp-gemma-4-E4B-it-Q4_0.gguf',
      url: `${HF}/mtp-gemma-4-E4B-it-Q4_0.gguf`,
      sha256: 'd19a11e4fd5019967d9296f77f4d3e139c8903909f70c3a9cf009c9af4b9b88d',
      size: 59678240,
    },
    ctx: 8192,
  },
};
export const DEFAULT_LOCAL_MODEL = 'gemma-4-e4b';

export function localDir(userData) { return join(userData, 'local-mind'); }
export function runtimeDir(userData) { return join(localDir(userData), 'llama', LOCAL_RUNTIME.version); }
export function modelPath(userData, id = DEFAULT_LOCAL_MODEL) { return join(localDir(userData), 'models', LOCAL_MODELS[id].file); }

async function size(p) { try { return (await stat(p)).size; } catch { return -1; } }

/** What is on the PC already. */
export async function localInstalled(userData, { platform = process.platform, model = DEFAULT_LOCAL_MODEL, runtime } = {}) {
  const rt = runtime || LOCAL_RUNTIME[platform];
  const m = LOCAL_MODELS[model];
  const program = rt ? (await size(join(runtimeDir(userData), rt.exe))) > 0 : false;
  const brain = m ? (await size(modelPath(userData, model))) === m.size : false;
  return { supported: Boolean(rt), program, model: brain, ready: program && brain };
}

/**
 * Downloads (resuming) and checks what is missing: the program, the model and its draft head.
 * @param {{userData: string, platform?: string, model?: string, fetchFn?: typeof fetch, signal?: AbortSignal,
 *   onProgress?: (p: {step: string, done: number, total: number}) => void, runtime?: object, models?: object}} o
 */
export async function installLocal(o) {
  const platform = o.platform || process.platform;
  const rt = o.runtime || LOCAL_RUNTIME[platform];
  if (!rt) throw new Error('unsupported_platform');
  const models = o.models || LOCAL_MODELS;
  const id = o.model || DEFAULT_LOCAL_MODEL;
  const m = models[id];
  if (!m) throw new Error('unknown_model');
  const rdir = runtimeDir(o.userData);
  const mdir = join(localDir(o.userData), 'models');
  await mkdir(rdir, { recursive: true });
  await mkdir(mdir, { recursive: true });
  const jobs = [];
  if ((await size(join(rdir, rt.exe))) <= 0) jobs.push({ step: 'program', ...rt, dest: join(rdir, 'llama.zip') });
  if ((await size(join(mdir, m.file))) !== m.size) jobs.push({ step: 'model', ...m, dest: join(mdir, m.file) });
  if (m.draft && (await size(join(mdir, m.draft.file))) !== m.draft.size) jobs.push({ step: 'draft', ...m.draft, dest: join(mdir, m.draft.file) });
  const total = jobs.reduce((s, j) => s + (j.size || 0), 0);
  let before = 0;
  for (const job of jobs) {
    await downloadVerified({
      url: job.url, dest: job.dest, sha256: job.sha256, size: job.size, fetchFn: o.fetchFn, signal: o.signal,
      onProgress: (done) => o.onProgress?.({ step: job.step, done: before + done, total }),
    });
    if (job.step === 'program') {
      let wrote = 0;
      const entries = readZip(await readFile(job.dest));
      const base = (e) => e.name.replace(/\\/g, '/').split('/').pop();
      const exe = entries.find((e) => base(e) === rt.exe);
      if (!exe) throw new Error('zip_missing:llama-server');
      for (const entry of entries) {
        const name = base(entry);
        if (!name || name === rt.exe || !rt.keep(name)) continue;
        await writeFile(join(rdir, name), entry.read());
        wrote += 1;
      }
      // the program last, so a half-unpacked folder never counts as installed
      await writeFile(join(rdir, rt.exe), exe.read());
      await rm(job.dest, { force: true });
      if (!wrote) throw new Error('zip_missing:libraries');
    }
    before += job.size || 0;
  }
  o.onProgress?.({ step: 'done', done: total, total });
  return { downloaded: jobs.map((j) => j.step) };
}

/** Removes the program and the model (frees the disk). */
export async function removeLocal(userData) {
  await rm(localDir(userData), { recursive: true, force: true });
}

/** A free port on 127.0.0.1. */
export function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

/** The processor's real cores (llama.cpp is fastest with one thread per core). */
export function threadsFor(list = cpus()) {
  const n = Array.isArray(list) ? list.length : 4;
  return Math.max(2, Math.min(8, Math.round(n / 2) || 2));
}

/** The command line of the server. */
export function serverArgs({ model, draft = null, port, key, ctx = 8192, threads = 4 }) {
  const args = ['-m', model, '--host', '127.0.0.1', '--port', String(port), '--api-key', key,
    '-c', String(ctx), '-t', String(threads), '-np', '1', '--jinja', '--reasoning', 'off',
    '--no-webui', '--no-slots', '-ngl', '0'];
  if (draft) args.push('--spec-draft-model', draft, '--spec-type', 'draft-mtp');
  return args;
}

/**
 * The server on this PC: started when needed, stopped after a while unused (frees the memory).
 */
export class LocalServer {
  /**
   * @param {{exe: () => string, model: () => string, draft?: () => string|null, ctx?: number, spawnFn?: typeof spawn,
   *   fetchFn?: typeof fetch, log?: Function, startMs?: number, idleStopMs?: number, threads?: number}} o
   */
  constructor(o) {
    this.o = o;
    this.spawnFn = o.spawnFn || spawn;
    this.fetchFn = o.fetchFn || fetch;
    this.log = o.log || (() => {});
    this.child = null;
    this.url = null;
    this.key = null;
    this.starting = null;
    this.noDraft = false;
    this.idle = null;
  }

  get running() { return Boolean(this.child && this.url); }

  /** Starts it (once) and waits until the model is loaded. */
  start() {
    this.touch();
    if (this.running) return Promise.resolve({ url: this.url, key: this.key });
    if (!this.starting) this.starting = this.launch().finally(() => { this.starting = null; });
    return this.starting;
  }

  async launch() {
    const draft = this.noDraft ? null : (this.o.draft?.() || null);
    try { return await this.once(draft); } catch (err) {
      if (!draft) throw err;
      this.log('local mind: starting again without the draft head', String(err?.message || err).slice(0, 120));
      this.noDraft = true;
      return this.once(null);
    }
  }

  async once(draft) {
    const port = await freePort();
    const key = randomBytes(24).toString('hex');
    const args = serverArgs({ model: this.o.model(), draft, port, key, ctx: this.o.ctx, threads: this.o.threads ?? threadsFor() });
    const child = this.spawnFn(this.o.exe(), args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let tail = '';
    let exited = null;
    child.stderr?.on('data', (d) => { tail = (tail + String(d)).slice(-2000); });
    child.on('exit', (code) => { exited = code ?? -1; if (this.child === child) { this.child = null; this.url = null; } });
    child.on('error', (err) => { exited = -1; tail += String(err?.message || err); });
    const url = `http://127.0.0.1:${port}`;
    const until = Date.now() + (this.o.startMs ?? 180000);
    while (Date.now() < until) {
      if (exited !== null) throw new Error(`server_exit_${exited}: ${tail.replace(/\s+/g, ' ').slice(-300)}`);
      try {
        const r = await this.fetchFn(`${url}/health`, { headers: { authorization: `Bearer ${key}` } });
        if (r.ok) { this.child = child; this.url = `${url}/v1`; this.key = key; this.log('local mind ready', draft ? 'with draft' : ''); return { url: this.url, key }; }
      } catch { /* still loading */ }
      await new Promise((res) => setTimeout(res, 400));
    }
    try { child.kill(); } catch { /* gone */ }
    throw new Error('server_slow');
  }

  touch() {
    clearTimeout(this.idle);
    const ms = this.o.idleStopMs ?? 30 * 60000;
    if (ms > 0) { this.idle = setTimeout(() => this.stop(), ms); this.idle.unref?.(); }
  }

  stop() {
    clearTimeout(this.idle);
    const c = this.child;
    this.child = null; this.url = null; this.key = null;
    try { c?.kill(); } catch { /* gone */ }
  }
}
