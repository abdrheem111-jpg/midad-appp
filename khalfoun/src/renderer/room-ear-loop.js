// 3.38 «أذن الصف» in the window: gathers the microphone's sound (already at 16 kHz from the wake
// listener) into one-second pieces, asks the PC's small model what the sounds are, and lets the
// RoomEar rules decide what Khalfoun does. Only while the teacher turned it on; the sound itself
// never leaves the computer and is not kept.

import { RoomEar, mapTags } from '../core/room-ear.js';

/**
 * @param {{tag: (s: Float32Array) => Promise<{ok: boolean, events?: object[]}>, enabled: () => boolean,
 *   act: (a: object) => void, now?: () => number, random?: () => number}} d
 */
export function createRoomEarLoop(d) {
  const now = d.now || (() => Date.now());
  const policy = new RoomEar({ random: d.random });
  let buf = new Float32Array(16000);
  let fill = 0;
  let busy = false;

  async function second(samples) {
    const at = now();
    const t = policy.tick(at);
    if (t) d.act(t);
    if (busy) return;
    busy = true;
    try {
      const r = await d.tag(samples);
      if (r?.ok) {
        const a = policy.hear(mapTags(r.events), now());
        if (a) d.act(a);
      }
    } catch { /* the ear is optional */ } finally { busy = false; }
  }

  return {
    policy,
    /** Sound from the microphone at 16 kHz (any length). */
    push(samples) {
      if (!d.enabled()) { fill = 0; return; }
      let i = 0;
      while (i < samples.length) {
        const n = Math.min(samples.length - i, buf.length - fill);
        buf.set(samples.subarray(i, i + n), fill);
        fill += n; i += n;
        if (fill === buf.length) { const full = buf; buf = new Float32Array(16000); fill = 0; second(full); }
      }
    },
  };
}
