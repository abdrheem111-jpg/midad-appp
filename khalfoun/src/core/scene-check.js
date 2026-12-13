// Khalfoun 3.27: the stage's automatic quality checks. Every built scene (a catalogue template, or a
// scene Claude wrote) passes these before the class sees it: nothing it names is missing, no beat is
// too quick to follow or too long to hold attention, and no more than three things move at once, so
// the eye always knows where to look. Pure; used by the «stage» tool's reply and by the tests.

import { ARRIVE } from './motion-verbs.js';

export const CHECK = { minMs: 600, maxMs: 9000, together: 3, minMoveMs: 200 };

/** How many moves overlap at the busiest moment of a beat (a swap's partner counts with its leader). */
export function busiest(moves = []) {
  const own = timed(moves);
  let most = 0;
  for (const m of own) {
    const mid = (m.t0 + m.t1) / 2;
    const now = own.filter((o) => o.t0 <= mid && o.t1 > mid);
    // a count/wave over a group reads as ONE movement
    most = Math.max(most, new Set(now.map((o) => (o.group ? `g:${o.group}` : `m:${own.indexOf(o)}`))).size);
  }
  return most;
}

/** Moves that take time in the beat's motion window (arrivals play with the thing's appearance). */
const timed = (moves) => moves.filter((m) => !m.partner && !ARRIVE.includes(m.verb));

/**
 * The problems of a built scene (core/stage-script.js buildStageScene), in plain words.
 * @returns {{ok: boolean, problems: string[]}}
 */
export function checkScene(scene) {
  const problems = [];
  if (!scene || !scene.ok || !Array.isArray(scene.beats) || !scene.beats.length) return { ok: false, problems: ['empty scene'] };
  for (const d of scene.dropped || []) problems.push(`dropped: ${d}`);
  scene.beats.forEach((b, i) => {
    const n = i + 1;
    if (!(b.ms >= CHECK.minMs)) problems.push(`beat ${n}: too quick (${b.ms} ms)`);
    if (!(b.ms <= CHECK.maxMs)) problems.push(`beat ${n}: too long (${b.ms} ms)`);
    const moves = b.moves || [];
    if (busiest(moves) > CHECK.together) problems.push(`beat ${n}: more than ${CHECK.together} things move at once`);
    const motion = b.ms * (1 - (b.motionFrom ?? 1));
    for (const m of timed(moves)) {
      if (!(m.t0 >= 0 && m.t1 <= 1 + 1e-9 && m.t1 > m.t0)) problems.push(`beat ${n}: ${m.verb} has a bad window`);
      else if (motion * (m.t1 - m.t0) < CHECK.minMoveMs) problems.push(`beat ${n}: ${m.verb} is too quick to see`);
    }
    if (!String(b.say || '').trim()) problems.push(`beat ${n}: says nothing`);
  });
  return { ok: problems.length === 0, problems };
}
