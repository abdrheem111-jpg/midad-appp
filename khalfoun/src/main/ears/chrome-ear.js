// Khalfoun 5.16 «أذن كروم»: free hearing with no key. Chrome gives every web page a speech
// recognition service (the Web Speech API); Electron does not have it, but the Chrome already on
// the teacher's computer does. Khalfoun opens his own small page (src/ear/) in that Chrome, out of
// sight and with a profile of its own (nothing of the teacher's Chrome is touched or read), and
// sends it the sound of a sentence while it is being said. The words come back live.
//
//   • the page is served on 127.0.0.1 only, under a secret made for this run;
//   • only sentences go to it, never the silence between them (like Azure's live hearing);
//   • when Chrome is missing, slow to start or its service fails, the next ear is used, and this one
//     is tried again later. When Khalfoun closes, the page closes its Chrome.

import { createServer } from 'node:http';
import { spawn as realSpawn } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const PAGE_DIR = fileURLToPath(new URL('../../ear/', import.meta.url));
const FILES = { 'ear.html': 'text/html; charset=utf-8', 'ear.js': 'text/javascript; charset=utf-8', 'hearing.js': 'text/javascript; charset=utf-8', 'feed-worklet.js': 'text/javascript; charset=utf-8' };
const READY_MS = 20000; // a cold Chrome on a slow laptop
const REST_MS = [20000, 120000, 600000]; // after a failed start, longer each time
const AGAIN_MS = 15000; // its service does not answer (no internet): opening it again costs a second, so it is tried again soon
const BAD = { late: 5 }; // so many failures in a row, else three («late» may be a cough the service was slow to call nothing)

/** Where Chrome is installed, or null. */
export async function findChrome({ env = process.env, platform = process.platform, can = access } = {}) {
  const at = platform === 'win32'
    ? [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).map((d) => join(d, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    : platform === 'darwin' ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'] : ['/usr/bin/google-chrome', '/opt/google/chrome/chrome'];
  for (const p of [env.KHALFOUN_CHROME, ...at]) if (p) { try { await can(p); return p; } catch { /* not there */ } }
  return null;
}

/** How Chrome is opened: no window, a profile of its own, nothing but the page. */
export function chromeArgs({ url, dir }) {
  return ['--headless=new', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync',
    '--disable-default-apps', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', url];
}

/**
 * @param {{dir: string, exe?: string|null, find?: () => Promise<string|null>, spawn?: typeof realSpawn, Server: any,
 *   log?: Function, now?: () => number, readyMs?: number, language?: string, onChange?: () => void}} o
 *   Server: WebSocketServer of the «ws» package
 */
export function createChromeEar(o) {
  const log = o.log || (() => {});
  const now = o.now || (() => Date.now());
  const find = o.find || (() => findChrome());
  let exe = o.exe ?? null; let looked = o.exe !== undefined;
  let http = null; let child = null; let page = null; let ready = null; let ok = false; let stopped = false;
  let restUntil = 0; let starts = 0; let ids = 0; let current = null; let bad = 0;

  const changed = () => o.onChange?.();
  const rest = (why, ms = 0) => {
    if (ms) restUntil = now() + ms; else { restUntil = now() + REST_MS[Math.min(starts, REST_MS.length - 1)]; starts += 1; }
    log('chrome ear rests', why, `${Math.round((restUntil - now()) / 1000)} s`);
  };

  /** Is Chrome on this computer? (looked for once) */
  async function look() {
    if (!looked) { exe = await find().catch(() => null); looked = true; log('chrome ear', exe ? 'Chrome found' : 'no Chrome on this computer'); changed(); }
    return Boolean(exe);
  }

  function close(why) {
    const was = ok;
    ok = false; ready = null;
    const c = current; current = null; c?.fail(why);
    const w = page; const h = http; page = null; http = null;
    try { w?.close(); } catch { /* closed */ }
    try { h?.close(); h?.closeAllConnections?.(); } catch { /* closed */ }
    const p = child; child = null;
    // (the page closes its Chrome when its line drops; this is for a Chrome that is stuck)
    if (p) setTimeout(() => { try { p.kill(); } catch { /* gone */ } }, 1500).unref?.();
    if (was) changed();
  }

  /** Opens the page once; true when it can hear. */
  function start() {
    if (ready) return ready;
    if (stopped || now() < restUntil) return Promise.resolve(false);
    ready = (async () => {
      if (!(await look())) return false;
      const t0 = now();
      const secret = randomBytes(18).toString('hex');
      let onReady; const said = new Promise((r) => { onReady = r; });
      const server = createServer(async (q, s) => {
        const name = q.url?.startsWith(`/${secret}/`) ? q.url.slice(secret.length + 2).split('?')[0] : '';
        if (q.method !== 'GET' || !Object.hasOwn(FILES, name)) { s.writeHead(404).end(); return; }
        try { s.writeHead(200, { 'content-type': FILES[name], 'cache-control': 'no-store' }).end(await readFile(join(PAGE_DIR, name))); } catch { s.writeHead(404).end(); }
      });
      http = server;
      const lines = new o.Server({ noServer: true, maxPayload: 256 * 1024 });
      server.on('upgrade', (q, sock, head) => {
        // only our own page: the secret in the address, and one page at a time
        if (q.url !== `/${secret}/line` || q.headers.origin !== `http://127.0.0.1:${server.address()?.port}` || page) { sock.destroy(); return; }
        lines.handleUpgrade(q, sock, head, (ws) => {
          page = ws;
          ws.on('message', (data, binary) => { if (!binary) onMessage(String(data), onReady); });
          ws.on('close', () => { if (page === ws) { onReady(false); if (!stopped) { rest('its page closed'); close('page_closed'); } } });
          ws.on('error', () => {});
        });
      });
      await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
      child = (o.spawn || realSpawn)(exe, chromeArgs({ url: `http://127.0.0.1:${server.address().port}/${secret}/ear.html`, dir: o.dir }), { stdio: 'ignore', windowsHide: true });
      const mine = child;
      child.on?.('error', (e) => { log('chrome ear could not open Chrome', String(e?.message || e).slice(0, 160)); onReady(false); });
      child.on?.('exit', () => { if (child === mine && !page) onReady(false); });
      const timer = setTimeout(() => onReady(false), o.readyMs ?? READY_MS);
      const good = await said;
      clearTimeout(timer);
      if (!good) { if (http === server) { rest('did not get ready'); close('not_ready'); } return false; }
      ok = true; bad = 0;
      log('chrome ear ready', `${now() - t0} ms`);
      changed();
      return true;
    })().catch((err) => { log('chrome ear failed to start', String(err?.message || err).slice(0, 160)); rest('start failed'); close('start_failed'); return false; });
    return ready;
  }

  function onMessage(text, onReady) {
    let m; try { m = JSON.parse(text); } catch { return; }
    if (m.t === 'ready') { if (!m.ok) log('chrome ear page', String(m.why || '').slice(0, 160)); onReady(Boolean(m.ok)); return; }
    if (!current || m.id !== current.id) return;
    if (m.t === 'words') current.words(String(m.text || '').slice(0, 2000));
    if (m.t === 'last') current.last(String(m.text || '').slice(0, 2000), String(m.error || '').slice(0, 80));
  }

  const send = (x) => { try { page?.send(x); } catch { /* closing */ } };

  /**
   * One sentence, heard while it is said: the same shape as stream-stt.js.
   * @param {{onPartial?: (text: string) => void, language?: string}} [s]
   */
  function session(s = {}) {
    if (!ok || !page) return null;
    if (current) { send(JSON.stringify({ t: 'cancel' })); current.fail('replaced'); }
    const t0 = now(); const id = ids += 1;
    let done = null; let heard = ''; let given = 0; // samples
    let finish; const end = new Promise((r) => { finish = r; });
    const settle = (r) => { if (done) return; done = { ...r, ms: now() - t0, service: 'chrome' }; if (current === me) current = null; finish(done); };
    let came = 0;
    // «network», «service-not-allowed»…: its service does not answer; «timeout»: the page itself does not. A few in a
    // row and it is closed: the next ear is used, and a fresh one is opened soon (a stuck page: at once)
    const failed = (error) => {
      bad += 1; log('chrome ear', error);
      if (bad < (BAD[error] || 3)) return;
      bad = 0; rest(error, error === 'timeout' ? 1000 : AGAIN_MS); close('service');
    };
    const me = {
      id,
      words: (t) => { heard = t; came += 1; if (!done && t) s.onPartial?.(t); },
      last: (t, error) => {
        settle(t ? { ok: true, text: t, ...(error ? { late: true } : {}) } : { ok: false, error: error || 'empty' }); // late: cut short, there may have been more
        if (error && !t) failed(error); else if (t) { bad = 0; starts = 0; }
      },
      fail: (error) => { const first = !done; settle(heard ? { ok: true, text: heard, late: true } : { ok: false, error }); if (first && error === 'timeout') failed(error); },
    };
    current = me;
    send(JSON.stringify({ t: 'start', id, lang: s.language || o.language || 'ar-OM', ...(s.lastMs ? { last: s.lastMs } : {}) }));
    return {
      service: 'chrome',
      /** @param {Float32Array} samples 16 kHz, -1..1 */
      push(samples) { given += samples.length; if (!done) send(Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength)); },
      // Chrome listens at the speed of speech: what was kept while it opened is still to be played
      async end(waitMs = 2200 + Math.max(0, given / 16 - (now() - t0))) {
        if (!done) {
          send(JSON.stringify({ t: 'end', id }));
          // (its page waits longer while words still come: hearing.js)
          let seen = came; let more = 3; let t;
          const out = () => { if (came !== seen && more > 0) { seen = came; more -= 1; t = setTimeout(out, 1000); } else me.fail('timeout'); };
          t = setTimeout(out, waitMs);
          await end; clearTimeout(t);
        }
        return done;
      },
      cancel() { if (done) return; send(JSON.stringify({ t: 'cancel', id })); done = { ok: false, error: 'cancelled' }; if (current === me) current = null; finish(done); },
    };
  }

  return {
    name: 'chrome', live: true, look, start, session,
    /** It can hear right now. */
    get ready() { return ok; },
    /** Chrome is here and it is not resting: it can be counted on. */
    get usable() { return Boolean(exe) && !stopped && (ok || now() >= restUntil); },
    /** The hidden Chrome's own process («سكر المتصفح» leaves it). */
    get pid() { return child?.pid || 0; },
    stop() { stopped = true; close('stopped'); try { child?.kill(); } catch { /* gone */ } },
  };
}
