// Khalfoon 5.17 «صوت أونلاين»: a natural Arabic voice with no key. Microsoft Edge gives web pages its
// online natural voices (the documented speechSynthesis API; Electron does not have them, the Edge
// that comes with Windows does). Khalfoon opens his own small page (src/edge/) in that Edge, out of
// sight and with a profile of its own (nothing of the teacher's Edge is touched or read), and gives
// it one piece at a time. The sound comes from Edge; what comes back is when each word is said.
//
//   • the page is served on 127.0.0.1 only, under a secret made for this run;
//   • no Microsoft address is touched here and nothing pretends to be Edge: it is Edge;
//   • Edge missing, no internet, or a piece that does not start in time: «ready» turns false for a
//     while, the usual voices carry on, and it is tried again by itself.

import { createServer } from 'node:http';
import { spawn as realSpawn } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { edgeVoice } from '../../core/edge-voices.js';

const PAGE_DIR = fileURLToPath(new URL('../../edge/', import.meta.url));
const FILES = { 'voice.html': 'text/html; charset=utf-8', 'voice.js': 'text/javascript; charset=utf-8' };
const READY_MS = 15000; // a cold Edge on a slow laptop
const START_MS = 5000; // a piece that has not started by then is given to another voice
const REST_MS = [8000, 30000, 120000, 600000]; // after a failure, longer each time

/** Where Edge is installed, or null. */
export async function findEdge({ env = process.env, platform = process.platform, can = access } = {}) {
  const at = platform === 'win32'
    ? [env['PROGRAMFILES(X86)'], env.PROGRAMFILES, env.LOCALAPPDATA].filter(Boolean).map((d) => join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
    : platform === 'darwin' ? ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'] : ['/usr/bin/microsoft-edge', '/opt/microsoft/msedge/msedge'];
  for (const p of [env.KHALFOUN_EDGE, ...at]) if (p) { try { await can(p); return p; } catch { /* not there */ } }
  return null;
}

/** How Edge is opened: no window, a profile of its own, nothing but the page. */
export function edgeArgs({ url, dir }) {
  return ['--headless=new', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--disable-sync',
    '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', url];
}

/**
 * @param {{dir: string, exe?: string|null, find?: () => Promise<string|null>, spawn?: typeof realSpawn,
 *   onEvent?: (e: object) => void, log?: Function, now?: () => number, readyMs?: number, startMs?: number, extraArgs?: string[]}} o
 *   onEvent: {t: 'ready', ok} | {t: 'start'|'end', id} | {t: 'word', id, i, n} | {t: 'error', id, why}
 */
export function createEdgeVoice(o) {
  const log = o.log || (() => {});
  const now = o.now || (() => Date.now());
  const tell = (e) => { try { o.onEvent?.(e); } catch { /* the page is closing */ } };
  let exe = o.exe ?? null; let looked = o.exe !== undefined;
  let http = null; let child = null; let line = null; let opening = null; let ok = false; let stopped = false;
  let restUntil = 0; let bad = 0; let current = null; let again = null;

  async function look() {
    if (!looked) { exe = await (o.find || findEdge)().catch(() => null); looked = true; log('edge voice', exe ? 'Edge found' : 'no Edge on this computer'); }
    return Boolean(exe);
  }

  function setReady(on) { if (ok === on) return; ok = on; tell({ t: 'ready', ok }); }

  /** Something did not work: the other voices for a while, then it is tried again by itself. */
  function rest(why) {
    const ms = REST_MS[Math.min(bad, REST_MS.length - 1)]; bad += 1;
    restUntil = now() + ms;
    log('edge voice rests', why, `${Math.round(ms / 1000)} s`);
    setReady(false);
    clearTimeout(again);
    again = setTimeout(() => { if (!stopped) start(); }, ms + 50); again.unref?.();
  }

  function shut() {
    const h = http; const p = child; const l = line;
    http = null; child = null; line = null; opening = null;
    try { l?.write(`data: ${JSON.stringify({ t: 'bye' })}\n\n`); l?.end(); } catch { /* closed */ }
    // (the page closes its Edge when it is told to; this is for an Edge that is stuck)
    setTimeout(() => { try { p?.kill(); } catch { /* gone */ } try { h?.close(); h?.closeAllConnections?.(); } catch { /* closed */ } }, l ? 700 : 0).unref?.();
  }

  function settle(e) { // the piece being said is over
    const c = current; if (!c || c.id !== e.id) return false;
    clearTimeout(c.timer); current = null; tell(e);
    return true;
  }

  function onSaid(m) {
    if (m.t === 'ready' || !current || m.id !== current.id) return;
    if (m.t === 'start') { clearTimeout(current.timer); current.started = true; bad = 0; tell({ t: 'start', id: m.id }); } else if (m.t === 'word') tell({ t: 'word', id: m.id, i: Number(m.i) || 0, n: Number(m.n) || 0 });
    else if (m.t === 'end') settle({ t: 'end', id: m.id });
    else if (m.t === 'error') { const why = String(m.why || 'failed').slice(0, 60); settle({ t: 'error', id: m.id, why }); rest(why); }
  }

  /** Opens the page once; true when it can speak. */
  function start() {
    if (opening) return opening;
    if (stopped) return Promise.resolve(false);
    if (now() < restUntil) return Promise.resolve(false);
    if (http && line) { setReady(true); return Promise.resolve(true); } // it only rested: the page is still there
    opening = (async () => {
      if (!(await look())) return false;
      const t0 = now(); const secret = randomBytes(18).toString('hex');
      let onReady; const said = new Promise((r) => { onReady = r; });
      const server = createServer(async (q, s) => {
        const name = q.url?.startsWith(`/${secret}/`) ? q.url.slice(secret.length + 2) : null;
        if (name === null || q.headers.host !== `127.0.0.1:${server.address()?.port}`) { s.writeHead(404).end(); return; }
        if (q.method === 'GET' && Object.hasOwn(FILES, name)) { s.writeHead(200, { 'content-type': FILES[name], 'cache-control': 'no-store' }).end(await readFile(join(PAGE_DIR, name)).catch(() => '')); return; }
        if (q.method === 'GET' && name === 'line' && !line) {
          s.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); s.write(': \n\n');
          line = s;
          q.on('close', () => { if (line !== s) return; line = null; onReady(false); if (stopped || http !== server) return; const c = current; if (c) settle({ t: 'error', id: c.id, why: 'closed' }); shut(); if (ok) rest('its page closed'); });
          return;
        }
        if (q.method === 'POST' && name === 'said') {
          let b = ''; for await (const c of q) { b += c; if (b.length > 4000) break; }
          s.writeHead(204).end();
          let m; try { m = JSON.parse(b); } catch { return; }
          if (m.t === 'ready') { log('edge voice page', m.ok ? `${m.voices} Arabic voices` : 'no online voices'); onReady(Boolean(m.ok)); return; }
          if (http === server) onSaid(m);
          return;
        }
        s.writeHead(404).end();
      });
      http = server;
      await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
      const p = (o.spawn || realSpawn)(exe, [...(o.extraArgs || []), ...edgeArgs({ url: `http://127.0.0.1:${server.address().port}/${secret}/voice.html`, dir: o.dir })], { stdio: 'ignore', windowsHide: true });
      child = p;
      p.on?.('error', (e) => { log('edge voice could not open Edge', String(e?.message || e).slice(0, 160)); onReady(false); });
      const timer = setTimeout(() => onReady(false), o.readyMs ?? READY_MS);
      const good = await said; clearTimeout(timer);
      if (stopped || http !== server) return false;
      opening = null;
      if (!good) { shut(); rest('did not get ready'); return false; }
      log('edge voice ready', `${now() - t0} ms`);
      setReady(true);
      return true;
    })().catch((err) => { log('edge voice failed to start', String(err?.message || err).slice(0, 160)); shut(); rest('start failed'); return false; });
    return opening;
  }

  return {
    look, start,
    /** It can speak right now. */
    get ready() { return ok && Boolean(line); },
    /**
     * Says one piece (replacing the one being said).
     * @param {number} id @param {string} text prepared for a voice @param {{voice?: string, rate?: number, volume?: number}} [s]
     */
    say(id, text, s = {}) {
      const words = String(text || '').trim().slice(0, 3000);
      if (!ok || !line || !words) { tell({ t: 'error', id, why: words ? 'not_ready' : 'empty' }); return false; }
      if (current) { clearTimeout(current.timer); current = null; }
      const v = edgeVoice(s.voice);
      const c = { id, started: false, timer: null };
      c.timer = setTimeout(() => { if (current === c && !c.started) { settle({ t: 'error', id, why: 'late' }); try { line?.write(`data: ${JSON.stringify({ t: 'stop' })}\n\n`); } catch { /* closing */ } rest('a piece did not start in time'); } }, o.startMs ?? START_MS);
      c.timer.unref?.();
      current = c;
      line.write(`data: ${JSON.stringify({ t: 'say', id, text: words, voice: { lang: v.lang, names: v.names }, rate: Math.min(1.6, Math.max(0.6, (Number(s.rate) || 1) * v.rate)), volume: Math.min(1, Math.max(0, Number(s.volume ?? 1))) })}\n\n`);
      return true;
    },
    /** Silence now. */
    hush() { if (current) { clearTimeout(current.timer); current = null; } try { line?.write(`data: ${JSON.stringify({ t: 'stop' })}\n\n`); } catch { /* closed */ } },
    stop() { stopped = true; clearTimeout(again); ok = false; shut(); },
  };
}
