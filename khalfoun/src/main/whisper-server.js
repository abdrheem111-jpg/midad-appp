// Khalfoun 3.32 «يرد في لمحة»: whisper.cpp's own server (whisper-server, MIT, in the same
// v1.8.2 download as whisper-cli) stays running with the speech model in memory, so a sentence
// is not spent loading the model from the disk every time. Only on this computer (127.0.0.1).
// When it is missing or fails, stt.js uses whisper-cli exactly as before.

import { spawn as realSpawn } from 'node:child_process';
import { access } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const NAMES = ['whisper-server.exe', 'whisper-server'];

/** The server program next to whisper-cli, if the download has it. */
export async function findServer(bin) {
  if (!bin) return null;
  for (const n of NAMES) {
    const p = join(dirname(bin), n);
    try { await access(p); return p; } catch { /* not there */ }
  }
  return null;
}

/** The arguments the server starts with (one model, Arabic, this computer only). */
export function serverArgs({ model, port, threads = 4 }) {
  return ['-m', model, '-l', 'ar', '--host', '127.0.0.1', '--port', String(port), '-t', String(threads), '-nt'];
}

/**
 * @param {{program: string, model: string, port?: number, threads?: number, spawn?: typeof realSpawn,
 *   fetch?: typeof fetch, log?: (...a: any[]) => void, readyMs?: number}} o
 */
export function createWhisperServer(o) {
  const spawn = o.spawn || realSpawn;
  const doFetch = o.fetch || globalThis.fetch;
  const log = o.log || (() => {});
  const port = o.port || 18000 + Math.floor(Math.random() * 1000);
  const base = `http://127.0.0.1:${port}`;
  let child = null;
  let ready = null;
  let failed = false;

  function start() {
    if (ready) return ready;
    ready = (async () => {
      child = spawn(o.program, serverArgs({ model: o.model, port, threads: o.threads }), { windowsHide: true, stdio: 'ignore' });
      child.on?.('exit', (code) => { log('whisper-server stopped', code); child = null; ready = null; });
      child.on?.('error', (e) => { log('whisper-server failed', String(e?.message || e)); failed = true; });
      const until = Date.now() + (o.readyMs ?? 60000);
      while (Date.now() < until && !failed) {
        try { const r = await doFetch(`${base}/`, { signal: AbortSignal.timeout(1000) }); if (r.ok) { log('whisper-server ready', port); return true; } } catch { /* still loading the model */ }
        await new Promise((res) => setTimeout(res, 250));
      }
      failed = true;
      return false;
    })();
    return ready;
  }

  /**
   * @param {Uint8Array} wav
   * @param {{prompt?: string, timeoutMs?: number}} [opts]
   * @returns {Promise<string>} the text, or throws (the caller falls back to whisper-cli)
   */
  async function transcribe(wav, opts = {}) {
    if (failed) throw new Error('whisper-server unavailable');
    if (!(await start())) throw new Error('whisper-server did not start');
    const form = new FormData();
    form.append('file', new Blob([wav], { type: 'audio/wav' }), 'speech.wav');
    form.append('response_format', 'json');
    form.append('temperature', '0');
    if (opts.prompt) form.append('prompt', opts.prompt);
    const r = await doFetch(`${base}/inference`, { method: 'POST', body: form, signal: AbortSignal.timeout(opts.timeoutMs || 30000) });
    if (!r.ok) throw new Error(`whisper-server ${r.status}`);
    const j = await r.json();
    return String(j?.text ?? '');
  }

  function stop() {
    try { child?.kill(); } catch { /* already gone */ }
    child = null; ready = null;
  }

  return { start, transcribe, stop, get failed() { return failed; }, port };
}
