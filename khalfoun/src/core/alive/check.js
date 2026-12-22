// Khalfoun 5.13 «خلفون حي»: plays a move with no screen and measures what the eye would mind:
// hands that float off the thing they hold, a body that jumps, numbers left hidden behind him,
// something still stuck in his hand, a move that is too long. Used by tests/alive-stage-513.test.js.
import { Act, createPlayer } from './act.js';
import { play } from './moves/index.js';

/** @returns {{id, end, problems: string[], gap, texts: string[]}} */
export function checkMove(id, { box, dir = 'rtl', digits = 'arabic', c = null, maxSeconds = 13 } = {}) {
  const s = new Act({ box, dir, digits }); const problems = []; if (!play(s, id, c)) return { id, end: 0, problems: ['unknown move'], gap: 0, texts: [] };
  const P = createPlayer(s); const dt = 1 / 30; const end = s.end; let gap = 0; let bad = 0; let prev = null; let last = null;
  for (let t = 0; t < end + 0.3; t += dt) {
    const r = P.step(dt); const f = r.frame; const nums = [...f.head.c, ...f.grip.R, ...f.grip.L, ...f.root, ...r.things.flatMap((q) => q.p)];
    if (!nums.every(Number.isFinite)) { problems.push(`not a number at ${t.toFixed(2)}s`); break; }
    let g = 0; for (const k of ['R', 'L']) if (!r.goal.hand(k, f.env).idle) g = Math.max(g, f.gap[k]); gap = Math.max(gap, g); bad = g > 16 ? bad + dt : 0; if (bad > 0.2) { problems.push(`his hand cannot reach what it holds or points at (${Math.round(g)} units off at ${t.toFixed(2)}s)`); bad = -99; }
    if (prev) { const j = Math.hypot(f.root[0] - prev.root[0], f.root[1] - prev.root[1]); if (j > 46) problems.push(`he jumps ${Math.round(j)} units in one frame at ${t.toFixed(2)}s`); }
    prev = f; last = r;
  }
  if (end > maxSeconds) problems.push(`too long: ${end.toFixed(1)}s`); if (end < 0.5) problems.push('nothing happens');
  const texts = [];
  if (last) {
    const f = last.frame; const z = f.root[2]; const h = f.head.c;
    for (const q of last.things) {
      if (!['text', 'card'].includes(q.kind) || q.op < 0.3 || q.s < 0.2) continue; texts.push(q.o.src);
      if (Math.abs(q.p[0]) > 575 || q.p[1] > 640 || q.p[1] < -20) problems.push(`«${q.o.src}» ends off the stage`);
      const w = q.o.w * q.s; const hh = q.o.h * q.s; const over = (x0, x1, y0, y1) => Math.max(0, Math.min(x1, q.p[0] + w / 2) - Math.max(x0, q.p[0] - w / 2)) * Math.max(0, Math.min(y1, q.p[1] + hh / 2) - Math.max(y0, q.p[1] - hh / 2));
      const a = z > q.p[2] ? over(h[0] - 44, h[0] + 44, h[1] - 46, h[1] + 62) + over(f.root[0] - 36, f.root[0] + 36, f.root[1], h[1] - 46) : 0; if (a > w * hh * 0.14) problems.push(`he ends in front of «${q.o.src}»`);
    }
    const held = [...s.objs.values()].filter((o) => o.grip && last.things.some((q) => q.id === o.id) && !['tool'].includes(o.kind)); if (held.length && !s.keepsHold) problems.push(`still holding ${held.map((o) => o.o.src || o.o.name || o.kind).join(', ')}`);
  }
  return { id, end, problems, gap: Math.round(gap), texts };
}
