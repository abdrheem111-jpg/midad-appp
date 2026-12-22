// The movement IS the idea: his body makes the maths. (see ./index.js)
import { SIDE } from '../pose.js';
export const TOPIC = [
  {
    id: 'top_angle_arms', ar: 'يفتح ذراعه ويسوي زاوية', moment: 'topic', takes: 'angles in degrees', demo: { angles: [45, 90, 135] },
    run(s, { angles }) {
      s.c.x.to(0, 0, 0); const O = [58, 126, 6]; const R = 178; const pt = (d, r = R) => [O[0] + Math.cos((d * Math.PI) / 180) * r, O[1] + Math.sin((d * Math.PI) / 180) * r, 6];
      s.look('class').mood('happy'); s.wait(0.2); const at = { a: 0 }; const hand = (d) => { const p = pt(d, 84); return [p[0], p[1], 44]; };
      s.reach('B', { R: hand(2), L: hand(0) }, { d: 0.36, shape: 'flat', stretch: 1.7 }); const ends = (k) => ({ fn: (t, env) => { const g = env.grip(k); const d = [g[0] - O[0], g[1] - O[1]]; const L = Math.hypot(...d) || 1; return [O[0] + (d[0] / L) * R, O[1] + (d[1] / L) * R, 6]; } });
      const r1 = s.rope(O, ends('L'), { stiff: true, r: 4, color: '#FFF7E3' }); const r2 = s.rope(O, ends('R'), { stiff: true, r: 4, color: '#FFC93C' }); void r1; void r2; let lab = null; let arcs = null; s.sfx('pop'); s.wait(0.25);
      for (const a of angles) {
        const from = at.a; const T = 0.45 + Math.abs(a - from) / 220; s.look({ hand: 'R' }); s.mood('focus'); s.hand.R.p.to(s.t, hand(a), T, 'io', 0, (u) => hand(from + (a - from) * u)); s.c.lean.to(s.t, a > 90 ? -0.1 : 0.04, T); if (lab) s.hide(lab, 0.1); if (arcs) s.hide(arcs, 0.15); s.sfx('slide'); s.wait(T);
        arcs = s.obj('ink', { pts: Array.from({ length: 31 }, (_, i) => { const d = ((a * i) / 30) * (Math.PI / 180); return [O[0] + Math.cos(d) * 74, O[1] + Math.sin(d) * 74]; }), width: 6, color: a === 90 ? '#7BE3B0' : '#FF8A73' }, [0, 0, 8], { k: 0 }); arcs.c.k.to(s.t, 1, 0.3); const m = pt(a / 2, 238); lab = s.text(`${a}°`, [m[0], m[1], 0], { size: 74, color: a === 90 ? 'mint' : 'chalk', show: false }); s.show(lab, 0.25); s.sfx('ding'); at.a = a; s.look('class').mood(a === 90 ? 'proud' : 'happy'); s.wait(0.75);
      }
      void SIDE; s.wait(0.3);
    },
  },
  {
    id: 'top_coffee_on_curve', ar: 'يمشي على المنحنى والصينية تميل', moment: 'topic', takes: 'a curve with a maximum', demo: { a: -0.0021, h: 260 },
    run(s, { a, h }) {
      const D = s.D; void D; const f = (x) => h * 0.86 + a * x * x; const X = 300; const pts = Array.from({ length: 61 }, (_, i) => { const x = -X + (i * 2 * X) / 60; return [x, f(x)]; }); s.obj('ink', { pts, width: 9, color: '#8FD3FF' }, [0, -4, 20], { k: 1 });
      s.c.x.to(0, -X, 0); s.c.ground.to(0, f(-X), 0); const tray = s.prop('tray', { hands: [0, 10, 0] }, { w: 130 }); const cup = s.prop('cup', { hands: [0, 14, 0] }, { c: '#D9583F', w: 30 }); s.hand.R.p.to(0, { chest: [-26, -38, 64] }, 0); s.hand.L.p.to(0, { chest: [26, -38, 64] }, 0); s.shape('B', 'cup'); for (const k of ['R', 'L']) s.hand[k].palm.to(0, [0, 1, 0]);
      const slope = (x) => Math.atan(2 * a * x); const tilt = (x0, x1, T) => { for (let i = 1; i <= 16; i += 1) { const x = x0 + ((x1 - x0) * i) / 16; for (const o of [tray, cup]) o.c.rot.to(s.t + (T * (i - 1)) / 16, slope(x), T / 16, 'lin'); } }; for (const o of [tray, cup]) o.c.rot.v0 = slope(-X);
      const label = (t, x, c) => { const q = s.text(t, [x, f(x) + 330 > 560 ? 540 : f(x) + 300, 0], { size: 50, color: c, show: false }); s.show(q, 0.2); return q; }; void label; s.mood('worry'); s.look({ hands: [0, 20, 0] }); const T = X / 118; tilt(-X, 0, T); s.walkOn(f, 0); s.sfx('ding'); s.look('class').mood('proud'); s.face(0, 0.25);
      const flat = s.obj('ink', { pts: [[-120, f(0)], [120, f(0)]], width: 5, color: '#7BE3B0', dash: true }, [0, -2, 24], { k: 0 }); flat.c.k.to(s.t, 1, 0.35); s.burst([0, f(0) + 130], { r: 90, color: '#7BE3B0' }); s.wait(0.9); s.look({ hands: [0, 20, 0] }).mood('worry'); tilt(0, X, T); s.walkOn(f, X); s.look('class').mood('happy'); s.wait(0.4);
    },
  },
];
