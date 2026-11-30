import test from 'node:test';
import assert from 'node:assert/strict';
import { watchPage } from '../src/main/page-trouble.js';

function fakeWin() {
  const w = { ignored: null, hidden: false, crashedHard: 0, reloads: 0 };
  w.isDestroyed = () => false;
  w.setIgnoreMouseEvents = (v) => { w.ignored = v; };
  w.hide = () => { w.hidden = true; };
  w.webContents = { reload: () => { w.reloads += 1; }, forcefullyCrashRenderer: () => { w.crashedHard += 1; } };
  return w;
}
function clock() {
  const c = { t: 0, timers: [] };
  c.now = () => c.t;
  c.setTimer = (fn, ms) => { const id = { fn, at: c.t + ms }; c.timers.push(id); return id; };
  c.clearTimer = (id) => { c.timers = c.timers.filter((x) => x !== id); };
  c.run = (ms) => { c.t += ms; for (const x of c.timers.filter((y) => y.at <= c.t)) { c.timers = c.timers.filter((y) => y !== x); x.fn(); } };
  return c;
}

test('a crashed page gives the mouse back to the desktop at once, then comes back (review F1)', () => {
  const win = fakeWin(); const c = clock();
  const p = watchPage({ win, log: () => {}, now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer });
  win.ignored = false; // the pointer was over Khalfoun: the window was catching clicks
  p.crashed({ reason: 'crashed' });
  assert.equal(win.ignored, true, 'clicks go to the desktop immediately');
  c.run(1000);
  assert.equal(win.reloads, 1);
});

test('a frozen page frees the mouse, and after 10 s it is restarted (unless it recovers)', () => {
  const win = fakeWin(); const c = clock();
  const p = watchPage({ win, log: () => {}, now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer });
  win.ignored = false;
  p.unresponsive();
  assert.equal(win.ignored, true);
  c.run(5000); p.responsive(); c.run(10000);
  assert.equal(win.crashedHard, 0, 'it came back by itself: left alone');
  p.unresponsive(); c.run(10000);
  assert.equal(win.crashedHard, 1);
  p.crashed({ reason: 'killed' }); c.run(1000); // the forced crash comes back through the crash handler: one reload
  assert.equal(win.reloads, 1);
});

test('crashing again and again: it rests (hidden) and the teacher is told, instead of a crash loop', () => {
  const win = fakeWin(); const c = clock(); const told = [];
  const p = watchPage({ win, log: () => {}, now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer, notify: (t) => told.push(t) });
  for (let i = 0; i < 4; i += 1) { p.crashed({}); c.run(1000); }
  assert.equal(win.reloads, 3);
  assert.equal(win.hidden, true);
  assert.equal(told.length, 1);
});

test('Khalfoun is drawn smoothly when something happens and rests when nothing moves (review F2)', async () => {
  const { frameInterval } = await import('../src/renderer/frame-rate.js');
  const still = { asleep: false, mode: 'idle', playing: false, talking: false, busy: false };
  assert.equal(frameInterval({ ...still, talking: true }), 0);
  assert.equal(frameInterval({ ...still, playing: true }), 0);
  assert.equal(frameInterval({ ...still, busy: true }), 0);
  assert.equal(frameInterval({ ...still, mode: 'walk' }), 0);
  assert.equal(frameInterval(still), 33);
  assert.equal(frameInterval({ ...still, asleep: true, mode: 'sleep' }), 125);
});
