// The question comes in: he brings it, catches it, hangs it, drags it. (see ./index.js)
import { SIDE } from '../pose.js';

export const ARRIVE = [
  {
    id: 'arrive_pull_rope', ar: 'يسحب السؤال بالحبل', moment: 'arrive', takes: 'line', demo: { line: '3x+5=20' },
    run(s, { line }) {
      const D = s.D; const from = -D; // it comes in from the reading start
      const l = s.line(line, { show: true, x: -60 }); const w = l.w; const out = from * (600 + w / 2) + 60; s.moveLine(l, { x: out + 0 }, 0); l.x = out;
      const me = -60 + D * (w / 2 + 96); s.c.x.to(s.t, me, 0); s.c.yaw.to(s.t, -D * 0.95, 0);
      const k = D < 0 ? ['L', 'R'] : ['R', 'L'];
      const lead = l.toks[l.toks.length - 1]; const hook = { obj: lead.id, off: [D * (lead.w / 2 + 6), 0, 20] };
      const rope = s.obj('rope', { ends: [{ hand: k[0], off: [0, 0, 0] }, hook] }, [0, 0, 0], { sag: 60, show: false });
      s.look([from * 400, 180, 60]).mood('sly'); s.reach(k[0], { chest: [from * 58, -4, 40] }, { d: 0.26, shape: 'fist' }); s.show(rope, 0.1, { from: 'none' }); s.reach(k[1], { chest: [from * 38, -14, 48] }, { d: 0.22, shape: 'fist' });
      s.stance(2.1); s.mood('effort').effort(0.8); s.wait(0.12);
      // the rope goes tight, nothing moves, then it gives
      rope.c.sag.to(s.t, 1, 0.22, 'in'); s.pose({ lean: D * 0.2, hip: 8 }, 0.3); s.sfx('creak'); s.pose({ lean: D * 0.4, hip: 14 }, 0.34, { e: 'heavy' });
      const pulls = 4; for (let i = 0; i < pulls; i += 1) {
        const x = out + ((-60 - out) * (i + 1)) / pulls; const last = i === pulls - 1; const [a, b] = i % 2 ? [k[1], k[0]] : [k[0], k[1]];
        s.hand[a].p.to(s.t, { chest: [from * 70, 0, 40] }, 0.12, 'out').to(s.t + 0.13, { chest: [from * 6, -30, 52] }, 0.34); s.hand[b].p.to(s.t + 0.06, { chest: [from * 60, -8, 48] }, 0.2);
        s.c.lean.to(s.t, D * 0.24, 0.12).to(s.t + 0.13, D * (last ? 0.5 : 0.42), 0.28); s.moveLine(l, { x }, 0.36, { dt: 0.13, e: last ? 'back' : 'io' }); s.sfx('drag', 0.13);
        s.foot(k[1], 0.02, 0.16, 6); s.wait(0.47);
      }
      s.hide(rope, 0.1); s.effort(0); s.mood('laugh'); s.shape('B', 'open'); s.pose({ lean: D * -0.12, hip: 0 }, 0.16, { e: 'out' }); s.sfx('ding'); for (const [i, q] of l.toks.entries()) s.pop(q, 0.12, 0.3, i * 0.04);
      s.rest('B', 0.35); s.straight(0.3); s.c.bow.bump(s.t, 0.7, 0.16); s.wait(0.1); s.home({ mood: 'happy' }); s.wait(0.3);
    },
  },
  {
    id: 'arrive_catch_drop', ar: 'يلقف السؤال النازل ويثبّته', moment: 'arrive', takes: 'line', demo: { line: '7x−4=24' },
    run(s, { line }) {
      const l = s.line(line, { x: -20 }); const w = l.w; const y0 = l.y; s.moveLine(l, { y: 760 }, 0); s.enter(-20 + s.D * 20);
      s.look('class').wait(0.35); s.sfx('whistle'); s.look([-20, 700, 40]).mood('surprise'); s.wait(0.35);
      s.par(() => s.moveLine(l, { y: 300 }, 0.55, { e: 'in' }), () => { s.wait(0.12); for (const k of ['R', 'L']) s.reach(k, [-20 + SIDE[k] * Math.min(60, w * 0.2), 268, 34], { d: 0.3, shape: 'flat', async: true, stretch: 1.75, fingers: [SIDE[k] * 0.2, 0.8, 0.4], palm: [0, 1, 0] }); s.stance(2); s.wait(0.45); });
      s.sfx('thud'); s.mood('effort').effort(1); s.moveLine(l, { y: 232 }, 0.2, { e: 'out' }); for (const k of ['R', 'L']) s.hand[k].p.to(s.t, [-20 + SIDE[k] * Math.min(60, w * 0.2), 200, 34], 0.2, 'out');
      s.pose({ hip: 30, sq: 0.84 }, 0.2, { e: 'out' }); s.wait(0.42); s.glance({ hold: 0.45, wait: true });
      s.par(() => s.pose({ hip: 0, sq: 1 }, 0.7, { e: 'heavy' }), () => { for (const k of ['R', 'L']) s.hand[k].p.to(s.t, [-20 + SIDE[k] * Math.min(60, w * 0.2), 268, 34], 0.7, 'heavy'); s.moveLine(l, { y: 302 }, 0.7, { e: 'heavy' }); s.wait(0.7); });
      s.moveLine(l, { y: 330 }, 0.16, { e: 'back' }); s.sfx('place'); s.effort(0).mood('proud'); s.rest('B', 0.4); s.wait(0.25); void y0; s.feetHome(); s.c.bow.bump(s.t, 0.5, 0.18); s.wait(0.4);
      s.moveLine(l, { y: 330 }, 0.1); s.look(l); s.wait(0.4); s.home({ mood: 'happy' });
    },
  },
];
