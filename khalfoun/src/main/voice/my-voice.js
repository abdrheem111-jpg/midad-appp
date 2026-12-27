// «صوتي»: Khalfoun speaking in the teacher's own voice, made on this PC (Chatterbox, CPU).
// Making one sentence takes about a minute on a laptop, so nothing is made during the lesson:
//   - a library of sentences in his voice (lib/<key>.wav) is played at once when it has the words;
//   - words it does not have yet are said by his usual voice now and made in his voice later,
//     in the background (low priority, when the PC is idle and on power), so next time it is his.
// The voice and the recordings never leave the computer. Sentences go to the worker on stdin,
// never on a command line.

import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const LINE_MAX = 300;
const QUEUE_MAX = 3000;

/** A sentence as the library knows it (spaces evened out). */
export const lineOf = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/**
 * Cuts prepared speech into the sentences the library is made of (the page may send several
 * sentences or paragraphs in one request: each is looked up on its own).
 */
export function sentencesOf(text) {
  return String(text || '').split(/(?<=[.!?؟…])\s+|\n+/).map(lineOf).filter((s) => s && /[\p{L}\p{N}]/u.test(s)).map((s) => s.slice(0, LINE_MAX));
}

export const libKey = (refId, line) => createHash('sha256').update(`mine\u0000${refId}\u0000${lineOf(line)}`).digest('hex').slice(0, 40);

/** The 16-bit mono PCM of a WAV file (null if it is not one). */
export function wavPcm(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (b.length < 44 || String.fromCharCode(...b.slice(0, 4)) !== 'RIFF' || String.fromCharCode(...b.slice(8, 12)) !== 'WAVE') return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 12; let rate = 0; let bits = 0; let ch = 0;
  while (p + 8 <= b.length) {
    const id = String.fromCharCode(...b.slice(p, p + 4)); const size = v.getUint32(p + 4, true);
    if (id === 'fmt ') { ch = v.getUint16(p + 10, true); rate = v.getUint32(p + 12, true); bits = v.getUint16(p + 22, true); }
    if (id === 'data') return bits === 16 && ch === 1 ? { rate, pcm: b.slice(p + 8, Math.min(b.length, p + 8 + size)) } : null;
    p += 8 + size + (size % 2);
  }
  return null;
}

/** Several WAV pieces (same rate) into one, with a short natural pause between sentences. */
export function joinWavs(list, gapMs = 220) {
  const parts = list.map(wavPcm);
  if (!parts.length || parts.some((x) => !x) || parts.some((x) => x.rate !== parts[0].rate)) return null;
  const rate = parts[0].rate;
  const gap = new Uint8Array(Math.round((rate * gapMs) / 1000) * 2);
  const total = parts.reduce((n, x, i) => n + x.pcm.length + (i ? gap.length : 0), 0);
  const out = new Uint8Array(44 + total);
  const v = new DataView(out.buffer);
  const str = (o, s) => { for (let i = 0; i < s.length; i += 1) out[o + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + total, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, total, true);
  let o = 44;
  parts.forEach((x, i) => { if (i) o += gap.length; out.set(x.pcm, o); o += x.pcm.length; });
  return out;
}

/** A recording good enough to be his voice: a real WAV, long enough, not silent. */
export function checkReference(bytes) {
  const w = wavPcm(bytes);
  if (!w) return { ok: false, error: 'not_wav' };
  const n = w.pcm.length / 2;
  const seconds = n / w.rate;
  if (seconds < 8) return { ok: false, error: 'too_short', seconds };
  if (seconds > 120) return { ok: false, error: 'too_long', seconds };
  const v = new DataView(w.pcm.buffer, w.pcm.byteOffset, w.pcm.byteLength);
  let peak = 0;
  for (let i = 0; i < n; i += 4) peak = Math.max(peak, Math.abs(v.getInt16(i * 2, true)));
  if (peak < 800) return { ok: false, error: 'silent', seconds };
  return { ok: true, seconds: Math.round(seconds * 10) / 10, peak: Math.round((peak / 32768) * 100) / 100 };
}

/**
 * @param {{dataDir: string, engineDir: string, workerScript: () => Promise<string>, spawnFn: Function,
 *   allowed: () => {run: boolean, why?: string}, log?: Function, setPriority?: (pid: number) => void, now?: () => number}} d
 */
export function createMyVoice(d) {
  const log = d.log || (() => {});
  const now = d.now || Date.now;
  const libDir = join(d.dataDir, 'lib');
  const refFile = join(d.dataDir, 'ref.wav');
  const queueFile = join(d.dataDir, 'queue.json');
  const python = join(d.engineDir, 'venv', process.platform === 'win32' ? 'Scripts\\python.exe' : 'bin/python');
  let refId = '';
  let queue = []; // [{t: line, p: priority}] higher p first
  let done = []; // the sentences made (so a new recording can make them again)
  let known = new Set(); // library keys on disk
  let worker = null; // {child, busy: job|null, ready, buf, jobs}
  let lastWork = 0;
  let made = 0;
  let lastError = '';
  let saving = null;
  let forced = false;
  let jobSeq = 0;

  const installed = () => existsSync(python) && existsSync(join(d.engineDir, 'venv', 'ok.txt'));

  async function load() {
    await mkdir(libDir, { recursive: true }).catch(() => {});
    try { refId = createHash('sha256').update(await readFile(refFile)).digest('hex').slice(0, 12); } catch { refId = ''; }
    try { known = new Set((await readdir(libDir)).filter((n) => /^[a-f0-9]{40}\.wav$/.test(n)).map((n) => n.slice(0, 40))); } catch { known = new Set(); }
    try {
      const q = JSON.parse(await readFile(queueFile, 'utf8'));
      queue = q.refId === refId && Array.isArray(q.items) ? q.items.filter((x) => typeof x?.t === 'string').slice(0, QUEUE_MAX) : [];
      done = Array.isArray(q.done) ? q.done.filter((x) => typeof x === 'string').slice(-QUEUE_MAX) : [];
    } catch { queue = []; done = []; }
  }
  const ready = load();

  function save() {
    if (saving) return saving;
    saving = (async () => {
      await new Promise((r) => setTimeout(r, 300));
      saving = null;
      await writeFile(queueFile, JSON.stringify({ refId, items: queue, done: done.slice(-QUEUE_MAX) })).catch(() => {});
    })();
    return saving;
  }

  const has = (line) => refId && known.has(libKey(refId, line));

  /** The words in his voice when every sentence is in the library, else null. */
  async function lookup(text) {
    await ready;
    if (!refId) return null;
    const lines = sentencesOf(text);
    if (!lines.length || !lines.every(has)) return null;
    const files = [];
    for (const l of lines) {
      try { files.push(new Uint8Array(await readFile(join(libDir, `${libKey(refId, l)}.wav`)))); } catch { known.delete(libKey(refId, l)); return null; }
    }
    return files.length === 1 ? files[0] : joinWavs(files);
  }

  /** Asks for words in his voice (made later). p: 2 heard in class, 1 the library list. */
  async function want(text, p = 2) {
    await ready;
    if (!refId) return 0;
    let added = 0;
    for (const t of sentencesOf(text)) {
      if (has(t)) continue;
      const i = queue.findIndex((x) => x.t === t);
      if (i >= 0) { if (queue[i].p < p) queue[i].p = p; continue; }
      if (queue.length >= QUEUE_MAX) break;
      queue.push({ t, p }); added += 1;
    }
    queue.sort((a, b) => b.p - a.p);
    if (added) save();
    return added;
  }

  function stopWorker(why) {
    if (!worker) return;
    log('my voice: worker stopped', why || '');
    try { worker.child.stdin.end(); } catch { /* gone */ }
    try { worker.child.kill(); } catch { /* gone */ }
    worker = null;
  }

  function next() {
    if (!worker?.ready || worker.busy) return;
    const ok = forced || d.allowed().run;
    const job = ok && queue[0];
    if (!job) return;
    jobSeq += 1;
    worker.busy = { id: jobSeq, t: job.t, at: now() };
    worker.child.stdin.write(`${JSON.stringify({ id: jobSeq, text: job.t })}\n`);
  }

  async function onMessage(m) {
    if (m.ready) { worker.ready = true; log('my voice: engine ready in', m.load_s, 's, threads', m.threads); next(); return; }
    const job = worker?.busy;
    if (!job || m.id !== job.id) return;
    worker.busy = null;
    lastWork = now();
    const at = queue.findIndex((x) => x.t === job.t);
    if (m.ok) {
      const key = libKey(refId, job.t);
      try {
        await rename(join(d.dataDir, 'work', m.file), join(libDir, `${key}.wav`));
        known.add(key); made += 1; done.push(job.t);
        log('my voice: made', `«${job.t.slice(0, 40)}»`, `${m.audio_s}s in ${m.took_s}s`, `(${queue.length - 1} left)`);
      } catch (err) { lastError = String(err?.message || err); }
      if (at >= 0) queue.splice(at, 1);
    } else {
      lastError = m.error || 'failed';
      log('my voice: failed', `«${job.t.slice(0, 40)}»`, lastError);
      if (at >= 0) queue.splice(at, 1); // a sentence it cannot say is not tried forever
    }
    save();
    if (!queue.length) forced = false;
    next();
  }

  async function startWorker() {
    if (worker || !installed() || !refId) return false;
    const script = await d.workerScript();
    await mkdir(join(d.dataDir, 'work'), { recursive: true }).catch(() => {});
    const child = d.spawnFn(python, [script, '--ref', refFile, '--out', join(d.dataDir, 'work')], {
      windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, HF_HOME: join(d.engineDir, 'models'), PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', HF_HUB_OFFLINE: existsSync(join(d.engineDir, 'models')) ? '1' : '0' },
    });
    worker = { child, ready: false, busy: null, buf: '' };
    lastWork = now();
    try { d.setPriority?.(child.pid); } catch { /* not allowed */ }
    child.stdin?.on?.('error', () => {}); // (it ended while something was being written: the exit handler answers)
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (s) => {
      if (!worker || worker.child !== child) return;
      worker.buf += s;
      let i;
      while ((i = worker.buf.indexOf('\n')) >= 0) {
        const line = worker.buf.slice(0, i).trim(); worker.buf = worker.buf.slice(i + 1);
        if (!line.startsWith('{')) continue;
        try { onMessage(JSON.parse(line)); } catch { /* not ours */ }
      }
    });
    let err = '';
    child.stderr?.on('data', (s) => { err = (err + s).slice(-600); });
    child.on('exit', (code) => {
      if (worker?.child === child) {
        if (code) { lastError = `engine stopped (${code}): ${err.split('\n').filter(Boolean).slice(-1)[0] || ''}`.slice(0, 200); log('my voice:', lastError); }
        worker = null;
      }
    });
    child.on('error', (e) => { lastError = String(e?.message || e); if (worker?.child === child) worker = null; });
    log('my voice: engine starting', `(${queue.length} sentences to make)`);
    return true;
  }

  /** Called every half minute: starts, feeds or stops the engine. */
  async function tick() {
    await ready;
    const allow = forced || d.allowed().run;
    if (worker) {
      if (worker.busy && now() - worker.busy.at > 6 * 60 * 1000) { lastError = 'too slow'; stopWorker('a sentence took too long'); return; }
      if (!queue.length && !worker.busy && now() - lastWork > 3 * 60 * 1000) stopWorker('nothing left');
      else if (!allow && !worker.busy && now() - lastWork > 10 * 60 * 1000) stopWorker('paused');
      else next();
      return;
    }
    if (allow && queue.length) await startWorker();
  }

  /** «جهّز المكتبة الحين»: works now, even if he is using the computer (still at low priority). */
  async function buildNow() { forced = true; await tick(); return status(); }

  /** A new recording of his voice: the old library was another voice, so it starts again. */
  async function setReference(bytes) {
    const c = checkReference(bytes);
    if (!c.ok) return c;
    stopWorker('new voice');
    await mkdir(d.dataDir, { recursive: true }).catch(() => {});
    await writeFile(refFile, bytes);
    await rm(libDir, { recursive: true, force: true }).catch(() => {});
    const keep = [...new Set([...done, ...queue.map((x) => x.t)])];
    await load();
    queue = keep.map((t) => ({ t, p: 1 })).slice(0, QUEUE_MAX);
    done = [];
    save();
    log('my voice: new recording', `${c.seconds}s`);
    return { ...c, refId };
  }

  /** A recording made outside Khalfoun (the first test, in Downloads). */
  async function importReference(path) {
    try { return await setReference(new Uint8Array(await readFile(path))); } catch { return { ok: false, error: 'missing' }; }
  }

  function status() {
    return {
      installed: installed(), recorded: Boolean(refId), library: known.size, queued: queue.length,
      working: Boolean(worker), making: worker?.busy ? worker.busy.t.slice(0, 60) : '', engineReady: Boolean(worker?.ready),
      made, forced, error: lastError, allowed: d.allowed(),
    };
  }

  /** The recording itself (to play it back in settings). */
  async function reference() { try { return new Uint8Array(await readFile(refFile)); } catch { return null; } }

  return { lookup, want, tick, buildNow, setReference, importReference, status, reference, stop: () => stopWorker('quit'), ready: () => ready, has, paths: { python, refFile, libDir } };
}

/** Copies the worker next to the engine (Python cannot read inside the app's archive). */
export async function placeWorker(fromFile, engineDir, name = 'khalfoun_my_voice.py') {
  const to = join(engineDir, name);
  await mkdir(engineDir, { recursive: true });
  const src = await readFile(fromFile);
  let same = false;
  try { same = (await stat(to)).size === src.length && Buffer.compare(await readFile(to), src) === 0; } catch { same = false; }
  if (!same) await writeFile(to, src);
  return to;
}

