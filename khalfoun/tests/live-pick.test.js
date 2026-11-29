import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:https';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import selfsigned from 'selfsigned';
import { trackFaces, zoomView, fullView, blendView, followChosen, sourceRect } from '../src/core/live-track.js';
let lastTs = 0;
import { createPhoneMic, signPhone, PHONE_COMMANDS, MAX_FRAME } from '../src/main/phone-mic.js';
import { ANIMATIONS } from '../src/renderer/animations.js';
import { SENSITIVITY } from '../src/core/faces.js';

test('live track: a still face keeps its id and its ring does not jump', () => {
  let t = trackFaces([], [{ x: 100, y: 100, w: 40, h: 50 }, { x: 400, y: 120, w: 42, h: 52 }], { now: 0 });
  const [id1, id2] = t.map((f) => f.id);
  assert.notEqual(id1, id2);
  t = trackFaces(t, [{ x: 404, y: 118, w: 42, h: 52 }, { x: 104, y: 102, w: 40, h: 50 }], { now: 250 });
  const a = t.find((f) => f.id === id1); const b = t.find((f) => f.id === id2);
  assert.ok(a.x > 100 && a.x < 104, 'smoothed, not jumped');
  assert.ok(Math.abs(b.x - 402) < 3);
  // a turned head (missed once) is kept for a moment, then dropped
  t = trackFaces(t, [{ x: 104, y: 102, w: 40, h: 50 }], { now: 500 });
  assert.equal(t.length, 2);
  t = trackFaces(t, [{ x: 104, y: 102, w: 40, h: 50 }], { now: 2000 });
  assert.equal(t.length, 1);
  // a new student gets a new id
  t = trackFaces(t, [{ x: 104, y: 102, w: 40, h: 50 }, { x: 700, y: 300, w: 40, h: 50 }], { now: 2200 });
  assert.equal(t.length, 2);
  assert.equal(new Set(t.map((f) => f.id)).size, 2);
  assert.ok(t.some((f) => f.id === id1 && f.x < 200));
  assert.ok(!t.some((f) => f.id === id2), 'a lost face\'s id is never given to a new face');
});

test('live track: the zoom keeps the face on the screen, the right shape, inside the picture', () => {
  const v = zoomView({ x: 900, y: 40, w: 60, h: 70 }, 960, 540, 1.6);
  assert.ok(Math.abs(v.w / v.h - 1.6) < 1e-9);
  assert.ok(v.x >= 0 && v.y >= 0 && v.x + v.w <= 960 + 1e-9 && v.y + v.h <= 540 + 1e-9);
  assert.ok(v.x <= 900 && v.x + v.w >= 960, 'the face is in the view');
  assert.ok(v.w < 960 / 2, 'it is really zoomed in');
  // a tiny far face is not blown up past a sensible size
  assert.ok(zoomView({ x: 10, y: 10, w: 8, h: 9 }, 960, 540, 1.6).w >= 960 * 0.16 - 1e-9);
});

test('live track: the whole class is shown with nobody cut off (a phone held upright too)', () => {
  for (const [fw, fh] of [[960, 540], [540, 960], [800, 800]]) {
    const v = fullView(fw, fh, 1.6);
    assert.ok(Math.abs(v.w / v.h - 1.6) < 1e-9);
    assert.ok(v.x <= 0 && v.y <= 0 && v.x + v.w >= fw - 1e-9 && v.y + v.h >= fh - 1e-9, `${fw}x${fh} fits`);
    const r = sourceRect(v, fw, fh, 1600, 1000);
    assert.equal(r.sw, fw); assert.equal(r.sh, fh);
    assert.ok(r.dx >= -1e-9 && r.dy >= -1e-9 && r.dx + r.dw <= 1600 + 1e-6 && r.dy + r.dh <= 1000 + 1e-6);
  }
  assert.equal(sourceRect({ x: 2000, y: 0, w: 10, h: 10 }, 960, 540, 100, 100), null);
});

test('live track: the move from the class to the face is smooth, and the chosen face is followed', () => {
  const a = { x: 0, y: 0, w: 960, h: 600 }; const b = { x: 400, y: 100, w: 200, h: 125 };
  assert.deepEqual(blendView(a, b, 0), a);
  assert.deepEqual(blendView(a, b, 1), b);
  const mid = blendView(a, b, 0.5);
  assert.ok(Math.abs(mid.x - 200) < 1e-9);
  assert.ok(blendView(a, b, 0.1).x < 40, 'starts gently');
  const tracked = [{ id: 1, x: 100, y: 100, w: 40, h: 50 }, { id: 2, x: 420, y: 110, w: 40, h: 50 }];
  assert.equal(followChosen(tracked, { x: 410, y: 105, w: 40, h: 50 }).id, 2);
  assert.equal(followChosen(tracked, { x: 800, y: 400, w: 40, h: 50 }), null);
  assert.equal(followChosen(tracked, null), null);
});

test('live pick: the hold-up move exists and the live face check is the quick one', () => {
  assert.ok(ANIMATIONS.hold_up, 'Khalfoun can hold the screen above his head');
  assert.equal(ANIMATIONS.hold_up.loop, true);
  assert.ok(SENSITIVITY.live.grid <= SENSITIVITY.normal.grid);
  for (const c of ['live_pick', 'live_back']) assert.ok(PHONE_COMMANDS.includes(c), c);
});

function call(url, { method = 'POST', body, sign = true } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url); const k = u.searchParams.get('k'); u.searchParams.delete('k');
    const headers = {};
    if (sign && k) { const ts = (lastTs = Math.max(Date.now(), lastTs + 1)); headers['x-kh-ts'] = String(ts); headers['x-kh-sig'] = signPhone(k, method, u.pathname, u.searchParams, ts); }
    const req = request(u.toString(), { method, rejectUnauthorized: false, headers }, (res) => {
      const parts = []; res.on('data', (c) => parts.push(c));
      res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(parts).toString('utf8') }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}
const jpeg = (n = 2000) => { const b = Buffer.alloc(n, 7); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; return b; };

test('phone live camera: frames need the live session secret, only JPEG, and never more than one frame size', async () => {
  const got = { frames: [], live: [] };
  let hires = false;
  const mic = createPhoneMic({
    dir: await mkdtemp(join(tmpdir(), 'kh-live-')),
    pagePath: new URL('../src/phone/index.html', import.meta.url),
    makeCert: (a, o) => selfsigned.generate(a, o),
    toQr: async (u) => u,
    onFrame: (b) => got.frames.push(b.length),
    onLive: (k) => got.live.push(k),
    liveHiRes: () => hires,
    addresses: () => [{ address: '127.0.0.1' }],
    ports: [0],
  });
  const info = await mic.start();
  try {
    const base = info.url.split('?')[0];
    const key = new URL(info.url).searchParams.get('k');
    // no session yet: no frames
    assert.equal((await call(`${base}live/frame?t=anything`, { body: jpeg(), sign: false })).status, 403);
    // starting needs the signed pairing key
    assert.equal((await call(`${base}live/start?k=wrong`, {})).status, 403);
    const st = await call(`${base}live/start?k=${key}`);
    assert.equal(st.status, 200);
    const { token } = JSON.parse(st.text);
    assert.match(token, /^[\w-]{20,}$/);
    assert.deepEqual(got.live, ['start']);
    // a wrong secret, a non-picture, a too-big frame: refused
    assert.equal((await call(`${base}live/frame?t=${token}x`, { body: jpeg(), sign: false })).status, 403);
    assert.equal((await call(`${base}live/frame?t=${token}`, { body: Buffer.alloc(2000, 1), sign: false })).status, 400);
    assert.notEqual((await call(`${base}live/frame?t=${token}`, { body: jpeg(MAX_FRAME + 10), sign: false }).catch(() => ({ status: 0 }))).status, 204);
    // the right one: straight to Khalfoun
    assert.equal((await call(`${base}live/frame?t=${token}`, { body: jpeg(3000), sign: false })).status, 204);
    assert.equal((await call(`${base}live/frame?t=${token}`, { body: jpeg(4000), sign: false })).status, 204);
    assert.deepEqual(got.frames.slice(0, 2), [3000, 4000]);
    // sharper frames while zoomed in
    hires = true;
    const hr = await new Promise((resolve) => { const u = new URL(`${base}live/frame?t=${token}`); const q = request(u, { method: 'POST', rejectUnauthorized: false }, (r) => { r.resume(); resolve(r.headers['x-kh-hires']); }); q.end(jpeg()); });
    assert.equal(hr, '1');
    hires = false;
    // the phone's live buttons
    assert.ok([200, 204].includes((await call(`${base}cmd?k=${key}&name=live_pick`)).status));
    // stopped: the secret no longer works
    assert.equal((await call(`${base}live/stop?k=${key}`)).status, 204);
    assert.deepEqual(got.live, ['start', 'stop']);
    assert.equal((await call(`${base}live/frame?t=${token}`, { body: jpeg(), sign: false })).status, 403);
    // closed on the PC: the phone's next frame is told «stop» (410) so it turns its camera off
    const st2 = JSON.parse((await call(`${base}live/start?k=${key}`)).text);
    mic.endLive();
    assert.equal((await call(`${base}live/frame?t=${st2.token}`, { body: jpeg(), sign: false })).status, 410);
    assert.equal((await call(`${base}live/frame?t=wrong`, { body: jpeg(), sign: false })).status, 403);
  } finally { mic.stop(); }
});

test('phone page: the live camera button and its loop are there', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../src/phone/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="live-go"/);
  assert.match(html, /facingMode/);
  assert.match(html, /\/live\/frame\?t=/);
  assert.match(html, /visibilitychange/);
});

test('face blur: each face is covered with a margin, inside the picture (class photos sent to the brain)', async () => {
  const { coverBoxes } = await import('../src/renderer/face-blur.js');
  const b = coverBoxes([{ x: 100, y: 50, w: 40, h: 50 }, { x: 0, y: 0, w: 30, h: 30 }, { x: 620, y: 460, w: 30, h: 30 }], 640, 480);
  assert.deepEqual(b[0], { x: 86, y: 32, w: 68, h: 86 });
  assert.equal(b[1].x, 0); assert.equal(b[1].y, 0);
  assert.ok(b[2].x + b[2].w <= 640 && b[2].y + b[2].h <= 480);
});
