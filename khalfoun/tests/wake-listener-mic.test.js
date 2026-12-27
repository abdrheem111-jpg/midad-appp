import test from 'node:test';
import assert from 'node:assert/strict';
import { WakeListener } from '../src/renderer/wake-listener.js';

/** A microphone whose track can be ended, as when a headset is switched off mid-lesson. */
function fakeMic() {
  const tracks = [];
  let opened = 0;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: {
    mediaDevices: {
      getUserMedia: async () => {
        opened += 1;
        const t = new EventTarget();
        t.stop = () => {};
        tracks.push(t);
        return { getAudioTracks: () => [t], getTracks: () => [t] };
      },
    },
  } });
  globalThis.AudioContext = class { constructor() { this.sampleRate = 48000; this.audioWorklet = { addModule: async () => {} }; } createMediaStreamSource() { return { connect() {}, disconnect() {} }; } close() { return Promise.resolve(); } };
  globalThis.AudioWorkletNode = class { constructor() { this.port = {}; } };
  return { tracks, opened: () => opened };
}

test('the microphone ending mid-lesson is noticed: listening stops and the retry path is told', async () => {
  const mic = fakeMic();
  const errors = [];
  const w = new WakeListener({ onSentence() {}, onError: (e) => errors.push(e.message) });
  await w.start();
  assert.equal(w.active, true);
  mic.tracks[0].dispatchEvent(new Event('ended'));
  assert.equal(w.active, false);
  assert.deepEqual(errors, ['mic_ended']);
  // listening again opens a fresh microphone
  await w.start();
  assert.equal(w.active, true);
  assert.equal(mic.opened(), 2);
  // the old track ending later changes nothing
  mic.tracks[0].dispatchEvent(new Event('ended'));
  assert.equal(w.active, true);
  assert.equal(errors.length, 1);
  w.stop();
});

test('stopping on purpose is not reported as a lost microphone', async () => {
  const mic = fakeMic();
  const errors = [];
  const w = new WakeListener({ onSentence() {}, onError: (e) => errors.push(e.message) });
  await w.start();
  w.stop();
  mic.tracks[0].dispatchEvent(new Event('ended'));
  assert.deepEqual(errors, []);
});

// ---------------------------------------------------------------- the review of 5.12: never two microphones
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/**
 * A stricter browser: the microphone needs `gum` ms to open and the worklet's module `mod` ms, a node can only be
 * made where the module has loaded, and every open microphone feeds every node that listens to it.
 */
function slowBrowser({ gum, mod }) {
  const nodes = []; const streams = [];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: { mediaDevices: { getUserMedia: async () => {
    await wait(gum);
    const t = new EventTarget(); const s = { live: true, getAudioTracks: () => [t], getTracks: () => [t] };
    t.stop = () => { s.live = false; }; streams.push(s);
    return s;
  } } } });
  globalThis.AudioContext = class {
    constructor() { this.sampleRate = 16000; this.open = true; this.audioWorklet = { addModule: async () => { await wait(mod); this.mod = true; } }; }
    createMediaStreamSource(s) { if (!s) throw new Error('no stream'); return { s, c: this, connect(n) { n.src = this; }, disconnect() { this.off = true; } }; }
    close() { this.open = false; return Promise.resolve(); }
  };
  globalThis.AudioWorkletNode = class { constructor(ctx) { if (!ctx?.mod) throw new Error('node name not defined'); this.port = {}; nodes.push(this); } };
  const room = (f) => { for (const n of nodes) if (n.src && !n.src.off && n.src.s.live && n.src.c.open && n.port.onmessage) n.port.onmessage({ data: f.slice(0) }); };
  /** He speaks for 1600 ms, then is quiet. */
  const say = async () => {
    for (let i = 0; i < 50; i += 1) { room(new Float32Array(512).fill(0.1)); await null; }
    for (let i = 0; i < 40; i += 1) { room(new Float32Array(512)); await null; }
    await wait(20);
  };
  return { say, live: () => streams.filter((s) => s.live).length };
}

for (const [gum, mod, gaps] of [[60, 5, [20]], [60, 30, [10]], [60, 30, [70]], [80, 10, [30, 30]], [40, 10, [100]], [100, 20, [10, 60, 20]]]) {
  test(`device changes ${gaps.join('+')} ms apart (the microphone opens in ${gum} ms): one microphone, every sentence once`, async () => {
    const b = slowBrowser({ gum, mod });
    const heard = []; const errors = [];
    const w = new WakeListener({ onSentence: (_w, _ms, _h, info) => heard.push(info.voicedMs), onError: (e) => errors.push(e.message) });
    w.setVoiceModel({ prob: async (f) => (Math.hypot(...f) > 0.5 ? 0.95 : 0.02), reset() {} });
    await w.start();
    const change = () => { if (w.active) { w.stop(); w.start(); } }; // overlay.js: devicechange, the choice of a microphone, resume
    change();
    for (const g of gaps) { await wait(g); change(); }
    await wait(gum * 2 + mod * 2 + 40);
    assert.equal(b.live(), 1, 'one microphone is open');
    await b.say();
    assert.deepEqual(heard.splice(0), [1600], 'the sentence is heard once, each piece once');
    assert.deepEqual(errors, [], 'an opening that was given up is not a failure');
    w.stop();
    assert.equal(b.live(), 0, 'switched off: no microphone stays open');
  });
}

test('switched off while the microphone is still opening: it closes as soon as it opens', async () => {
  const b = slowBrowser({ gum: 30, mod: 10 });
  const w = new WakeListener({ onSentence() {} });
  w.start(); await wait(5); w.stop(); await wait(60);
  assert.equal(b.live(), 0);
  assert.equal(w.active, false);
});

test('EARS-15: a recording ends by itself when the sound stops coming', async () => {
  const { Recorder } = await import('../src/renderer/recorder.js');
  slowBrowser({ gum: 1, mod: 1 });
  const r = new Recorder(); let over = false;
  r.record(null, { maxMs: 300, afterMs: 200 }).then(() => { over = true; });
  await wait(100); assert.equal(over, false); await wait(800); assert.equal(over, true); assert.equal(r.active, false);
});

test('EARS-15: the button pressed twice while the voice model is still being made ready: one recording, and no «the microphone does not work»', async () => {
  // the page's own listen(), with the real recorder (the model needs a moment to be made: buttonVad)
  const { Recorder } = await import('../src/renderer/recorder.js'); const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/renderer/overlay.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const code = /^(?:let micOpening[^\n]*\n)?async function listen\(\) \{\n[\s\S]*?\n\}\n/m.exec(src)[0];
  slowBrowser({ gum: 20, mod: 1 });
  const cl = { add() {}, remove() {} }; const events = []; const recorder = new Recorder(); let made = 0;
  const env = { recorder, mind: { hush() {} }, cardTalkedOver() {}, cardHeardOut() {}, voiceOut: { stop() {} }, voiceAvailable: true, els: { command: { hidden: false }, mic: { classList: cl }, micLevel: { style: { setProperty() {} } } }, openCommand() {}, handle: (e) => events.push(e), brain: { event: (n) => n }, phoneLive: () => false,
    wake: { active: false }, buttonVad: async () => { made += 1; await wait(50); return null; }, cloudHearsNow: () => false, liveEar: { now: null, drop() {}, begin() {} }, sounds: { cue() {} }, bridge: {}, useCommandWav: async () => {}, console: { warn() {} } };
  const listen = new Function(...Object.keys(env), `${code}; return listen;`)(...Object.values(env));
  listen(); await wait(10); listen(); await wait(120);
  assert.deepEqual([made, recorder.active, events], [1, true, ['listening']]);
  listen(); await wait(20); assert.equal(recorder.active, false, 'the next press ends it');
});
