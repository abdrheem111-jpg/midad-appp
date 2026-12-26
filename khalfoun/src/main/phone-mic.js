// The teacher's phone as Khalfoun's wireless microphone. While he turns it on in settings,
// Khalfoun serves one small page on the local network (HTTPS: phones only give a page the
// microphone over a secure connection; the certificate is Khalfoun's own). He opens it by
// scanning a QR code that carries a one-time pairing key; every request must carry that key and
// come from a private-network address. The phone sends only sound: words still go through
// Khalfoun's normal hearing and checks.

import { createServer } from 'node:https';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { join } from 'node:path';

export const PHONE_PORTS = [47823, 47824, 47825, 47826];
const MAX_CHUNK = 64000; // 2 s of 16 kHz 16-bit sound
const MAX_SAY = 1_300_000; // a 40 s push-to-talk recording
const MAX_PHOTO = 9_000_000; // a phone photo, already made smaller on the phone
export const MAX_FRAME = 900 * 1024; // one live camera frame
const LIVE_IDLE_MS = 15000; // the live session ends when no frame came for this long
/** The phone's control buttons (anything else is refused). */
export const PHONE_COMMANDS = ['step_next', 'step_back', 'mute', 'bubble', 'random_student', 'timer_1', 'timer_3', 'timer_5', 'celebrate', 'fireworks', 'clear', 'stop', 'emergency', 'undo', 'fx', 'hide', 'cancel', 'live_pick', 'live_back', 'board_move', 'board_layout'];
export const PHOTO_PURPOSES = ['pick', 'doc', 'grade', 'key', 'problem', 'lesson'];
const isJpegOrPng = (b) => (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47);

/** Private IPv4 addresses (home/school network, a phone's hotspot) of this computer. */
export function lanAddresses(ifaces = networkInterfaces()) {
  const out = [];
  for (const [name, list] of Object.entries(ifaces || {})) {
    if (/vethernet|virtualbox|vmware|hyper-v|wsl|loopback|docker|tailscale|zerotier/i.test(name)) continue;
    for (const a of list || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || !isPrivate(a.address)) continue;
      out.push({ name, address: a.address });
    }
  }
  // A phone hotspot first (iPhone 172.20.10.x, Android 192.168.43.x / 10.x), then the rest.
  const rank = (ip) => (/^172\.20\.10\./.test(ip) ? 0 : /^192\.168\.(43|137)\./.test(ip) ? 1 : /^192\.168\./.test(ip) ? 2 : /^10\./.test(ip) ? 3 : 4);
  return out.sort((a, b) => rank(a.address) - rank(b.address));
}

export function isPrivate(ip) {
  const m = /^(?:::ffff:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(String(ip || ''));
  if (!m) return ip === '::1';
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

/**
 * Khalfoun 3: every request after the page itself is signed with the pairing key
 * (HMAC-SHA256 of «METHOD /path?sorted-query timestamp»), within a minute, and never twice — so
 * a request seen on the network can be neither forged nor replayed.
 */
export function signPhone(key, method, path, query, ts) {
  const q = new URLSearchParams(query);
  q.delete('k'); q.sort();
  return createHmac('sha256', key).update(`${method} ${path}?${q} ${ts}`).digest('base64url');
}

function sameKey(given, key) {
  const a = Buffer.from(String(given || ''));
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Khalfoun's own certificate for the page, kept in userData and renewed when the address changes. */
async function certificate(dir, ips, makeCert) {
  const file = join(dir, 'phone-cert.json');
  try {
    const c = JSON.parse(await readFile(file, 'utf8'));
    if (c.cert && c.key && ips.every((ip) => (c.ips || []).includes(ip))) return c;
  } catch { /* first time */ }
  const pems = makeCert([{ name: 'commonName', value: 'Khalfoun' }], {
    days: 3650, keySize: 2048, algorithm: 'sha256',
    extensions: [{ name: 'subjectAltName', altNames: [{ type: 2, value: 'localhost' }, ...ips.map((ip) => ({ type: 7, ip }))] }],
  });
  const c = { cert: pems.cert, key: pems.private, ips };
  await mkdir(dir, { recursive: true });
  await writeFile(file, JSON.stringify(c));
  return c;
}

/**
 * @param {{dir: string, pagePath: string, makeCert: Function, toQr: (url: string) => Promise<string>,
 *   onAudio: (pcm: Uint8Array, meta: {seq: number}) => void, onSay: (wav: Uint8Array) => void,
 *   onStatus: (s: {connected: boolean, streaming: boolean}) => void, log?: Function, ports?: number[], addresses?: () => {address: string}[]}} deps
 */
export function createPhoneMic(deps) {
  const log = deps.log || (() => {});
  let server = null;
  let key = null;
  let port = null;
  let lastSeen = 0;
  let lastAudio = 0;
  let told = { connected: false, streaming: false };
  let timer = null;

  const status = () => ({ connected: Date.now() - lastSeen < 5000, streaming: Date.now() - lastAudio < 1500 });
  const tell = () => {
    const s = status();
    if (s.connected !== told.connected || s.streaming !== told.streaming) { told = s; deps.onStatus(s); }
  };

  async function body(req, max) {
    const parts = [];
    let n = 0;
    for await (const c of req) {
      n += c.length;
      if (n > max) throw Object.assign(new Error('too big'), { code: 413 });
      parts.push(c);
    }
    return new Uint8Array(Buffer.concat(parts));
  }

  const seenSigs = new Map();
  let live = null; // { token, last, frames } while the phone streams its camera
  let liveClosed = null; // the token of a session Khalfoun closed (its frames get «stop»)
  let pairedIp = null; // the teacher's phone (a photo of the QR on another device does not get in)
  let pairedOn = ''; // the address of this PC it reached
  let phoneSecret = ''; // given to that phone alone, as a cookie of the page: how it is known when its address changes
  let lastIntruder = 0;
  const ipOf = (req) => String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  function samePhone(req) {
    const ip = ipOf(req);
    if (!pairedIp || pairedIp === ip) return true;
    // the teacher's phone may get a new address (a new lease): it shows the secret it was given at the first
    // pairing, and he is told. The QR alone is not enough, however long his phone has been quiet: a pupil may
    // have photographed it. (Another phone of his: «ألغِ ربط الجوالات» makes a new QR.)
    const has = /(?:^|;\s*)kh=([\w-]+)/.exec(String(req.headers.cookie || ''))?.[1];
    if (phoneSecret && sameKey(has, phoneSecret)) {
      log('phone mic: the phone moved to', ip); pairedIp = ip;
      deps.onNewPhone?.(ip);
      return true;
    }
    if (Date.now() - lastIntruder > 30000) { lastIntruder = Date.now(); log('phone mic: another device tried the key:', ip); deps.onIntruder?.(ip); }
    return false;
  }
  function verified(req, url) {
    if (!key) return false;
    if (req.method === 'GET' && url.pathname === '/') {
      if (!sameKey(url.searchParams.get('k'), key)) return false;
      if (!samePhone(req)) return false;
      if (!pairedIp) { pairedIp = ipOf(req); pairedOn = String(req.socket.localAddress || '').replace(/^::ffff:/, ''); phoneSecret = randomBytes(18).toString('base64url'); log('phone mic: paired with', pairedIp); }
      return true;
    }
    const ts = Number(req.headers['x-kh-ts']); const sig = String(req.headers['x-kh-sig'] || '');
    if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 60000 || !sig) return false;
    if (!sameKey(sig, signPhone(key, req.method, url.pathname, url.searchParams, ts))) return false;
    if (seenSigs.has(sig)) return false;
    // remembered until its moment can no longer be accepted (no replay window, however busy)
    seenSigs.set(sig, ts + 61000);
    if (seenSigs.size > 500) { const now = Date.now(); for (const [k2, until] of seenSigs) if (until < now) seenSigs.delete(k2); }
    // one phone: the first one that opened the page with the key; any other device is refused (and Khalfoun says so)
    return samePhone(req);
  }

  async function handle(req, res) {
    const send = (code, text, type = 'text/plain; charset=utf-8') => {
      res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      res.end(text);
    };
    if (!isPrivate(req.socket.remoteAddress)) return send(403, 'forbidden');
    const url = new URL(req.url, 'https://khalfoun');
    // live camera frames: many a second, so they carry the live session's own secret (given by a
    // signed /live/start), checked in constant time; only JPEG pictures, never stored
    if (req.method === 'POST' && url.pathname === '/live/frame') {
      // Khalfoun closed the screen: «stop» (410), so the phone turns its camera off
      if (!live && liveClosed && sameKey(url.searchParams.get('t'), liveClosed)) return send(410, 'closed');
      if (!live || Date.now() - live.last > LIVE_IDLE_MS || !sameKey(url.searchParams.get('t'), live.token)) return send(403, 'forbidden');
      try {
        const jpg = await body(req, MAX_FRAME);
        if (jpg.length < 100 || jpg[0] !== 0xff || jpg[1] !== 0xd8) return send(400, 'not a frame');
        live.last = Date.now(); live.frames += 1; lastSeen = live.last;
        deps.onFrame?.(jpg);
        // while the screen is zoomed on a student, the phone sends sharper pictures
        res.setHeader('x-kh-hires', deps.liveHiRes?.() ? '1' : '0');
        return send(204, '');
      } catch { return send(413, 'too big'); }
    }
    if (!verified(req, url)) return send(403, 'forbidden');
    lastSeen = Date.now();
    try {
      if (req.method === 'GET' && url.pathname === '/') {
        const html = await readFile(deps.pagePath, 'utf8');
        res.writeHead(200, {
          'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
          'set-cookie': `kh=${phoneSecret}; Path=/; Max-Age=86400; Secure; HttpOnly; SameSite=Lax`,
          'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'",
        });
        return res.end(html);
      }
      if (req.method === 'POST' && url.pathname === '/hello') { tell(); return send(200, JSON.stringify({ ok: true, name: 'خلفون', state: deps.getState?.() || {} }), 'application/json'); }
      if (req.method === 'POST' && url.pathname === '/cmd') {
        const name = url.searchParams.get('name');
        if (!PHONE_COMMANDS.includes(name)) return send(400, 'bad command');
        log('phone mic: button', name);
        deps.onCommand?.(name);
        return send(200, JSON.stringify({ ok: true, state: deps.getState?.() || {} }), 'application/json');
      }
      if (req.method === 'POST' && url.pathname === '/whisper') {
        const text = Buffer.from(await body(req, 2000)).toString('utf8').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 300);
        if (!text) return send(400, 'empty');
        log('phone mic: a whispered command', `${text.length} chars`);
        deps.onWhisper?.(text);
        return send(204, '');
      }
      if (req.method === 'POST' && url.pathname === '/live/start') {
        live = { token: randomBytes(18).toString('base64url'), last: Date.now(), frames: 0 };
        liveClosed = null;
        log('phone mic: live camera started');
        deps.onLive?.('start');
        return send(200, JSON.stringify({ ok: true, token: live.token, state: deps.getState?.() || {} }), 'application/json');
      }
      if (req.method === 'POST' && url.pathname === '/live/stop') {
        if (live) log('phone mic: live camera stopped after', live.frames, 'frames');
        live = null;
        deps.onLive?.('stop');
        return send(204, '');
      }
      if (req.method === 'POST' && url.pathname === '/photo') {
        const purpose = url.searchParams.get('purpose');
        if (!PHOTO_PURPOSES.includes(purpose)) return send(400, 'bad purpose');
        const photo = await body(req, MAX_PHOTO);
        if (photo.length < 100 || !isJpegOrPng(photo)) return send(400, 'not a photo');
        log('phone mic: a photo', purpose, `${Math.round(photo.length / 1024)} KB`);
        deps.onPhoto?.(purpose, photo);
        return send(204, '');
      }
      if (req.method === 'POST' && url.pathname === '/audio') {
        const pcm = await body(req, MAX_CHUNK);
        if (pcm.length % 2) return send(400, 'bad audio');
        lastAudio = Date.now();
        tell();
        deps.onAudio(pcm, { seq: Number(url.searchParams.get('seq')) || 0 });
        return send(204, '');
      }
      if (req.method === 'POST' && url.pathname === '/say') {
        const wav = await body(req, MAX_SAY);
        if (wav.length < 44 || String.fromCharCode(...wav.subarray(0, 4)) !== 'RIFF') return send(400, 'bad audio');
        log('phone mic: a push-to-talk command', `${wav.length} bytes`);
        deps.onSay(wav);
        return send(204, '');
      }
      // the teacher's inbox: Khalfoun's suggestions, a grading to approve, a quiz to show (never on the class screen)
      if (req.method === 'POST' && url.pathname === '/inbox') return send(200, JSON.stringify({ ok: true, items: deps.getInbox?.() || [], state: deps.getState?.() || {} }), 'application/json');
      if (req.method === 'POST' && url.pathname === '/inbox/act') {
        const id = url.searchParams.get('id'); const action = url.searchParams.get('action');
        if (!/^[\w-]{1,40}$/.test(id || '') || !/^[a-z_]{1,20}$/.test(action || '')) return send(400, 'bad');
        const ok = deps.onInbox?.(id, action);
        return send(ok === false ? 404 : 200, JSON.stringify({ ok: ok !== false, items: deps.getInbox?.() || [] }), 'application/json');
      }
      // 3.34: what Khalfoun's hands did lately, so the teacher can see it and take the last one back
      if (req.method === 'POST' && url.pathname === '/did') {
        const items = (deps.getDid?.() || []).slice(-15).map((i) => ({ what: String(i.what || '').slice(0, 160), ok: i.ok !== false, undo: !!i.undo, t: Number(i.t) || 0 }));
        return send(200, JSON.stringify({ ok: true, items, now: Date.now() }), 'application/json');
      }
      if (req.method === 'POST' && url.pathname === '/bye') { lastSeen = 0; lastAudio = 0; tell(); return send(204, ''); }
      return send(404, 'not found');
    } catch (err) {
      return send(err.code === 413 ? 413 : 500, 'error');
    }
  }

  return {
    /** Khalfoun closed the live screen: the phone's next frame is told to stop. */
    endLive() {
      if (!live) return;
      log('phone mic: live camera closed on the PC after', live.frames, 'frames');
      liveClosed = live.token; live = null;
    },
    /** Starts serving; returns the address for the QR code. */
    async start() {
      if (server) return this.info();
      const ips = (deps.addresses ? deps.addresses() : lanAddresses()).map((a) => a.address);
      if (!ips.length) return { ok: false, error: 'no_network' };
      const c = await certificate(deps.dir, ips, deps.makeCert);
      key = randomBytes(9).toString('base64url');
      for (const p of deps.ports || PHONE_PORTS) {
        // a broken request never leaves a hanging connection or an unhandled error behind
        const s = createServer({ cert: c.cert, key: c.key }, (req, res) => { handle(req, res).catch((err) => { log('phone mic: bad request', err?.code || err?.message || err); try { if (!res.headersSent) { res.writeHead(400); res.end(); } else res.destroy(); } catch { /* gone */ } }); });
        s.headersTimeout = 10000; s.requestTimeout = 30000; s.maxConnections = 32;
        const ok = await new Promise((resolve) => {
          s.once('error', () => resolve(false));
          s.listen(p, '0.0.0.0', () => resolve(true));
        });
        if (ok) { server = s; port = s.address().port; break; }
      }
      if (!server) return { ok: false, error: 'no_port' };
      timer = setInterval(tell, 1000);
      log('phone mic: serving', ips.join(', '), `port ${port}`);
      return this.info();
    },
    async info() {
      if (!server) return { ok: false, error: 'off' };
      const ips = (deps.addresses ? deps.addresses() : lanAddresses()).map((a) => a.address);
      // this PC is on another network now: the paired phone cannot reach the old address any more, so it pairs again, with a new key
      if (pairedIp && ips.length && !ips.includes(pairedOn)) { log('phone mic: another network, a new pairing'); key = randomBytes(9).toString('base64url'); pairedIp = null; phoneSecret = ''; }
      const urls = ips.map((ip) => `https://${ip}:${port}/?k=${key}`);
      return { ok: true, url: urls[0], urls, qr: urls[0] ? await deps.toQr(urls[0]) : null, port, ...status() };
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
      if (server) { server.close(); server.closeAllConnections?.(); log('phone mic: stopped'); }
      server = null; key = null; port = null; lastSeen = 0; lastAudio = 0; live = null; pairedIp = null; phoneSecret = '';
      tell();
    },
    status,
    get on() { return Boolean(server); },
  };
}
