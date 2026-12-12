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
