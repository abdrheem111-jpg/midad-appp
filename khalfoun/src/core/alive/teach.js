// Khalfoun 5.13 «خلفون حي»: what he can do with ANY content. The maths moves (./moves) act on numbers
// and signs; the actions here act on whatever is on the board: a word, a card, a picture, a table, a
// graph, one bar of a chart. An action only needs a box (where the thing stands), so it fits a lesson
// nobody prepared. The things themselves are drawn by the explanation stage (renderer/stage.js); here
// they are «ghosts»: he moves the ghost and the stage draws the real thing where the ghost is.
//
// Each action: {id, kind, energy 1–3, fits(it, T), run(s, T, it)}.
//   kind: enter (brings a thing), mark (circle, underline…), point, ask, gone (takes things away)
// T is the context ./director.js builds: {D, side, home, W, H, items, has(id), ghost(it), stand(p, o), live(id)}.

import { add, sub, scale, len, norm, clamp } from '../arm-ik.js';
import { SIDE } from './pose.js';

const near = (s, x) => (x < s.x ? 'R' : 'L');
const other = { R: 'L', L: 'R' };
const chestY = 122;

// ------------------------------------------------------------------ small shared craft

/** The hand follows a point far away as if an arm (or a stick) led to it. */
const toward = (tip, r = 74, lift = 0) => ({ fn: (t, env) => { const c = env.chest; const q = env.obj(tip.id, t); const d = norm([q[0] - c[0], (q[1] - c[1]) * 0.85 + lift, 40], [1, 0, 0]); return [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + 40]; } });

/** His long pointer: from the hand to a tip that can go anywhere near. One stick lives through a step. */
export function stick(s, T, at, { d = 0.34, head = null, color = '#B5793F' } = {}) {
  const k = near(s, at[0]); if (T.stick && T.stick.k === k) { T.stick.tip.pos.to(s.t, [at[0], at[1], 34], d, 'io', 10); s.look(T.stick.tip); s.t += d; return T.stick; }
  if (T.stick) dropStick(s, T);
  const sx = Math.sign(at[0] - s.x) || 1; const tip = s.obj('none', { w: 4, h: 4 }, [s.x + sx * 120, 210, 40]);
  s.hand[k].stretch.to(s.t, 1.4); s.reach(k, toward(tip), { d: 0.22, shape: 'grip', async: true });
  const pole = s.rope({ hand: k, off: [-sx * 5, -4, 2] }, { obj: tip.id }, { stiff: true, r: 3, color }); s.show(pole, 0.14, { from: 'fade' }); s.sfx('whoosh');
  let cap = null; if (head) { cap = s.prop(head.name || 'x', { obj: tip.id, off: head.off || [0, 0, 0] }, { parts: head.parts, w: 20, h: 20, show: false }); s.show(cap, 0.14); }
  T.stick = { k, tip, pole, cap }; s.look(at); tip.pos.to(s.t + 0.08, [at[0], at[1], 34], d + 0.06, 'io', 12); s.t += d + 0.14; return T.stick;
}
export function dropStick(s, T, d = 0.3) { const q = T.stick; if (!q) return; s.hide([q.pole, ...(q.cap ? [q.cap] : [])], 0.14); s.rest(q.k, d); T.stick = null; }

/** Goes where he can work on a point without standing on what the class reads. */
function goNear(s, T, p, o = {}) { const x = T.stand(s, p, o); const far = Math.abs(x - s.x); if (far > 8) s.walk(x, { v: far > 170 ? 'scurry' : 'go', face: clamp(p[0] - x, -1, 1) * 0.45 }); else s.face(clamp(p[0] - x, -1, 1) * 0.45, 0.25); }
const mid = (it) => [it.x, it.y, 0];
const edgeNear = (s, it) => [it.x + Math.sign(s.x - it.x) * it.w * 0.5, it.y, 0];
/** The thing answers him: a small jump when he taps it. */
function answer(s, T, it, k = 0.07) { const g = T.ghost(it); s.pop(g, k, 0.28); return g; }
const small = (it) => it.w * it.h < 26000; const wide = (it) => it.w > 300;
const written = (it) => ['label', 'title', 'math', 'word', 'line'].includes(it.type);

// ------------------------------------------------------------------ bringing a thing

export const ENTER = [
  {
    id: 'toss_up', ar: 'يرميها على السبورة وتلصق', energy: 2, fits: (it) => it.w < 330 && it.h < 250,
    run(s, T, it) {
      const g = T.ghost(it); const k = near(s, it.x); const sg = Math.sign(it.x - s.x) || 1; const k0 = clamp(52 / Math.max(it.w, it.h), 0.12, 0.6);
      g.c.op.v0 = 0; s.look({ hand: k }).mood('sly'); s.c.lean.to(s.t, -sg * 0.1, 0.2); s.reach(k, { chest: [-sg * 26, -34, 20] }, { d: 0.2, shape: 'hold' });
      g.pos.to(s.t, { hand: k, off: [0, 14, 4] }, 0); g.c.s.to(s.t, k0, 0); g.c.op.to(s.t, 1, 0.05); g.c.k.to(s.t, 1, 0);
      s.reach(k, { chest: [sg * 34, -6, 50] }, { d: 0.18, shape: 'hold' }); s.look(mid(it)); s.c.hip.to(s.t, 8, 0.14); s.c.lean.to(s.t, -sg * 0.16, 0.14); s.reach(k, { chest: [-sg * 10, -40, 46] }, { d: 0.14 });
      const from = s.posOf(g); const T1 = 0.4 + Math.hypot(it.x - from[0], it.y - from[1]) / 2600; const top = Math.max(from[1], it.y) + 70; s.c.hip.to(s.t, -2, 0.1).to(s.t + 0.2, 0, 0.2); s.c.lean.to(s.t, sg * 0.18, 0.12, 'out').to(s.t + 0.36, 0, 0.3); s.hand[k].p.to(s.t, { chest: [sg * 66, 62, 40] }, 0.12, 'in'); s.shape(k, 'spread', 0.08); s.sfx('whoosh', 0.05);
      const t0 = s.t + 0.08; const up = Math.sqrt(Math.max(4, top - from[1])); const dn = Math.sqrt(Math.max(4, top - it.y)); const c = up / (up + dn);
      g.pos.to(t0, [it.x, it.y, 0], T1, 'lin', 0, (u, env) => { void env; const y = u < c ? top - (top - from[1]) * (1 - u / c) ** 2 : top - (top - it.y) * ((u - c) / (1 - c)) ** 2; return [from[0] + (it.x - from[0]) * u, y, 0]; });
      g.c.s.to(t0, 1, T1, 'soft'); g.c.rot.to(t0, -sg * 0.5, T1 * 0.5).to(t0 + T1 * 0.5, 0, T1 * 0.5); s.t = t0 + T1; g.pos.to(s.t, [it.x, it.y, 0], 0); s.sfx('place'); g.c.rot.bump(s.t, 0.45, 0.05, 3); g.c.s.bump(s.t, 0.2, 0.06); s.mood('happy'); s.rest(k, 0.35);
    },
  },
  {
    id: 'pull_rope', ar: 'يسحبها بالحبل', energy: 3, cost: () => 2.4, fits: (it, T) => it.w > 150 && it.h > 60 && T.edgeFree(it),
    run(s, T, it) {
      const g = T.ghost(it); const D = T.D; const off = -D * (T.W / 2 + it.w / 2 + 40); g.pos.r0 = [off, it.y, 0]; g.c.k.v0 = 1;
      const y = clamp(it.y - it.h * 0.3, 70, 190); goNear(s, T, [T.side * T.W * 0.5, y, 0], { min: 0, max: 400, home: true }); const inn = -T.side; // he stands on his own side and pulls toward himself
      s.face(inn * 0.7, 0.2); const B = (r, l) => ({ R: { chest: [r, -14, 48] }, L: { chest: [l, -14, 48] } }); const fw = inn > 0 ? B(30, 58) : B(-58, -30); const bk = inn > 0 ? B(-26, 6) : B(-6, 26);
      const rope = s.rope({ obj: g.id, off: [T.side * it.w * 0.5, clamp(y - it.y, -it.h * 0.45, it.h * 0.45), 4] }, { hands: [0, 0, 0] }, { sag: 26 }); s.show(rope, 0.12, { from: 'fade' }); s.look([inn * T.W * 0.4, y, 40]); s.reach('B', fw, { d: 0.24, shape: 'grip' }); s.stance(1.7, 0.2); s.mood('focus'); s.sfx('grab');
      const N = 3; for (let i = 0; i < N; i += 1) {
        rope.c.sag.to(s.t, 2, 0.12); s.effort(0.65, 0.15); s.mood('effort'); s.c.lean.to(s.t, T.side * 0.26, 0.3); s.c.hip.to(s.t, 9, 0.2); s.reach('B', bk, { d: 0.32, shape: 'grip', e: 'heavy', arc: 0, async: true }); s.sfx('drag');
        const q = off + (it.x - off) * [0.42, 0.8, 1][i]; g.pos.to(s.t + 0.05, [q, it.y, 0], 0.36, i === N - 1 ? 'back' : 'io'); g.c.rot.bump(s.t, 0.4, T.side * 0.03); s.wait(0.38);
        if (i < N - 1) { s.c.lean.to(s.t, -T.side * 0.02, 0.18); rope.c.sag.to(s.t, 22, 0.14); s.reach('B', fw, { d: 0.17, shape: 'grip', arc: 6 }); }
      }
      s.effort(0); s.sfx('place'); s.hide(rope, 0.15); s.feetHome(); s.straight(0.28, { async: true }); s.rest('B', 0.34); s.mood('happy');
    },
  },
  {
    id: 'pull_cord', ar: 'يسحب الخيط وتنزل من فوق', energy: 2, fits: (it, T) => it.y > T.H * 0.42,
    run(s, T, it) {
      const g = T.ghost(it); const k = near(s, it.x); const o = k; const cx = s.x + SIDE[o] * 34; g.pos.r0 = [it.x, T.H + it.h, 0]; g.c.k.v0 = 1;
      const end = s.obj('none', { w: 4, h: 4 }, [cx, 236, 70]); const rope = s.rope([cx, T.H + 40, 60], { obj: end.id }, { sag: 0, r: 2.6 }); const knob = s.prop('x', { obj: end.id }, { parts: [{ t: 'ball', s: [7], c: '#D9583F' }], w: 14, h: 14 }); end.pos.r0 = [cx, T.H + 60, 70]; end.pos.to(s.t, [cx, 236, 70], 0.26, 'back'); s.look(end);
      s.hand[o].stretch.to(s.t, 1.7); s.wait(0.1); s.reach(o, [cx, 236, 74], { d: 0.26, shape: 'grip' }); s.sfx('grab'); end.pos.to(s.t, { hand: o }, 0.04); s.c.sq.to(s.t, 1.06, 0.1).to(s.t + 0.12, 1, 0.2); s.look(mid(it)); s.reach(o, { chest: [SIDE[o] * 36, 8, 40] }, { d: 0.2, e: 'in', shape: 'grip' }); s.sfx('slide');
      g.pos.to(s.t - 0.06, [it.x, it.y, 0], 0.62, 'bounce'); s.wait(0.2); s.sfx('place'); s.shape(o, 'open'); end.pos.to(s.t, [cx, T.H + 80, 70], 0.3, 'in'); s.hide([rope, knob], 0.1, { dt: 0.26 }); g.c.rot.bump(s.t, 0.5, 0.02, 3); s.rest(o, 0.35); s.mood('happy'); s.wait(0.3);
    },
  },
  {
    id: 'push_in', ar: 'يدفّها لين توصل مكانها', energy: 3, cost: (it, s, T) => 1.8 + Math.abs(it.x - T.home) / 300, fits: (it, T) => it.y - it.h / 2 < 150 && it.y + it.h / 2 > 90 && it.w < 420 && T.pathFree(it),
    run(s, T, it) {
      const g = T.ghost(it); const H = T.side; const inn = -H; const edge = (x) => x + H * it.w * 0.5; const y = clamp(it.y, 96, 176); g.c.k.v0 = 1; const x0 = T.home - inn * 40 + inn * (it.w / 2 + 70); g.pos.r0 = [x0, it.y, 0]; g.c.s.v0 = 0; g.c.s.to(s.t, 1, 0.3, 'back'); s.sfx('pop');
      if (Math.abs(s.x - (edge(x0) + H * 62)) > 6) s.walk(edge(x0) + H * 62, { v: 'go', face: inn * 0.9 }); s.look(g); const hold = (dz) => ({ obj: g.id, off: [H * (it.w * 0.5 + 4), y - it.y + dz, 34] });
      s.reach('B', { R: hold(14), L: hold(-12) }, { d: 0.2, shape: 'flat', fingers: [inn * 0.3, 1, 0.1] }); s.mood('effort'); s.effort(0.6, 0.15); s.c.lean.to(s.t, inn * 0.28, 0.24); s.sfx('drag'); const dist = Math.abs(it.x - x0); const T1 = 0.4 + dist / 420;
      g.pos.to(s.t + 0.08, [it.x, it.y, 0], T1, 'io'); s.c.x.to(s.t + 0.08, edge(it.x) + H * 62, T1, 'io'); const n = Math.max(2, Math.round(T1 / 0.26)); for (let i = 0; i < n; i += 1) { s.foot(i % 2 ? 'R' : 'L', (i * T1) / n, T1 / n, 7); s.sfx('step', (i * T1) / n); } s.wait(T1 + 0.08);
      s.sfx('place'); g.c.rot.bump(s.t, 0.4, inn * 0.03, 2); s.effort(0); s.mood('happy'); s.c.lean.to(s.t, -inn * 0.05, 0.2).to(s.t + 0.2, 0, 0.2); s.rest('B', 0.3); s.wait(0.12);
    },
  },
  {
    id: 'carry_in', ar: 'يشيلها فوق راسه ويحطها', energy: 3, cost: (it, s) => 1.6 + Math.abs(it.x - s.x) / 95, fits: (it, T) => it.w < 270 && it.h < 170 && it.y < 300 && T.pathFree(it),
    run(s, T, it) {
      const g = T.ghost(it); const H = T.side; const inn = -H; g.c.k.v0 = 1; g.pos.r0 = { hands: [0, it.h * 0.42 + 6, -6] }; g.c.s.v0 = 0.2; g.c.s.to(s.t, 1, 0.24, 'back'); s.sfx('pop');
      s.hand.R.stretch.to(s.t, 1.5); s.hand.L.stretch.to(s.t, 1.5); const up = (k) => ({ chest: [SIDE[k] * 32, 116, 10] }); s.reach('B', { R: up('R'), L: up('L') }, { d: 0.24, shape: 'flat', palm: [0, 1, 0] }); s.mood('effort'); s.effort(0.5); const x = it.x + H * (it.w / 2 + 70);
      s.walk(x, { v: 'heavy', face: inn * 0.6 }); s.look(mid(it)); g.pos.to(s.t, [it.x, it.y, 0], 0.4, 'heavy', 18); s.c.lean.to(s.t, inn * 0.22, 0.3).to(s.t + 0.42, 0, 0.3); s.reach('B', { R: { chest: [inn * 40 - 16, 20, 56] }, L: { chest: [inn * 40 + 16, 20, 56] } }, { d: 0.4, shape: 'flat', e: 'heavy' }); s.sfx('place'); g.c.sy.bump(s.t, 0.2, -0.06); s.effort(0); s.mood('proud'); s.rest('B', 0.3); s.wait(0.1);
    },
  },
  {
    id: 'write_it', ar: 'يكتبها بقلمه', energy: 2, cost: (it, s) => 1.4 + Math.abs(it.x - s.x) / 300 + clamp(it.w / 300, 0.6, 2), fits: (it) => written(it) && it.y < 292 && it.h < 130 && it.w < 560 && (it.text || '').length < 34,
    run(s, T, it) {
      const g = T.ghost(it); const D = it.ltr ? 1 : -1; g.c.k.v0 = 0; const x0 = it.x - (D * it.w) / 2; const x1 = it.x + (D * it.w) / 2; const y = it.y - Math.min(it.h * 0.16, 14); const ahead = (x) => x + D * 98; // he walks ahead of the pen, so what is written stays in view
      s.walk(ahead(x0), { v: Math.abs(ahead(x0) - s.x) > 170 ? 'scurry' : 'go', face: -D * 0.6 }); const k = near(s, x0); const pen = s.obj('tool', { tool: 'marker', color: it.ink || '#FFF7E3', w: 10, h: 60 }, { hand: k }, { rot: D < 0 ? -0.5 : 0.5 }); s.show(pen, 0.14); s.mood('focus'); s.hand[k].stretch.to(s.t, 1.7); s.hand[k].steady.to(s.t, true);
      s.reach(k, [x0, y, 30], { d: 0.3, shape: 'pen', palm: [0, -0.25, -1] }); s.look({ hand: k }); const n = Math.max(5, Math.round(it.w / 26)); const T1 = clamp(it.w / 300, 0.6, 2); const amp = Math.min(13, it.h * 0.2);
      s.hand[k].p.to(s.t, [x1, y, 30], T1, 'lin', 0, (u) => [x0 + (x1 - x0) * u, y + Math.sin(u * n * Math.PI * 2) * amp * (0.6 + 0.4 * Math.sin(u * 17)), 30]); g.c.k.to(s.t, 1, T1, 'lin'); s.c.x.to(s.t, ahead(x1), T1, 'lin'); const m = Math.max(1, Math.round(T1 / 0.3)); for (let i = 0; i < m; i += 1) { s.foot(i % 2 ? 'R' : 'L', (i * T1) / m, T1 / m, 5); s.sfx('scratch', (i * T1) / m); } s.wait(T1);
      s.hand[k].steady.to(s.t, false); s.hide(pen, 0.14, { dt: 0.1, how: 'shrink' }); s.rest(k, 0.35); s.mood('happy');
    },
  },
  {
    id: 'conduct', ar: 'يرسمها في الهوا وهي تطلع', energy: 1, fits: () => true,
    run(s, T, it) {
      const g = T.ghost(it); g.c.k.v0 = 0; const D = it.ltr ? 1 : -1; const k = near(s, it.x); const tip = s.obj('none', { w: 4, h: 4 }, [it.x - (D * it.w) / 2, it.y + it.h * 0.25, 40]);
      s.look(tip).mood('focus'); s.face(clamp(it.x - s.x, -1, 1) * 0.4, 0.22); s.hand[k].stretch.to(s.t, 1.5); s.reach(k, toward(tip, 86, 20), { d: 0.24, shape: 'open', palm: [0, 0, 1] }); const T1 = clamp(0.5 + Math.max(it.w, it.h) / 620, 0.6, 1.5);
      tip.pos.to(s.t, [it.x + (D * it.w) / 2, it.y - it.h * 0.25, 40], T1, 'io', 0); g.c.k.to(s.t, 1, T1, 'soft'); s.c.lean.to(s.t, clamp(it.x - s.x, -1, 1) * 0.08, 0.3); s.sfx('whoosh'); s.wait(T1); s.rest(k, 0.36); s.mood('happy');
    },
  },
  {
    id: 'snap', ar: 'يطق أصابعه وتطلع', energy: 1, fits: (it) => it.w < 420,
    run(s, T, it) {
      const g = T.ghost(it); g.c.k.v0 = 0; const k = near(s, it.x); const sg = SIDE[k]; s.look(mid(it)); s.reach(k, { chest: [sg * 44, 48, 48] }, { d: 0.2, shape: 'pinch', palm: [-sg, 0, 0.4] }); s.wait(0.05); s.shape(k, 'thumb'); s.hand[k].p.to(s.t, { chest: [sg * 50, 40, 50] }, 0.06); s.sfx('crack'); g.c.k.to(s.t, 1, 0.42, 'soft'); s.sfx('pop', 0.08); s.glance({ hold: 0.3 }); s.wait(0.28); s.rest(k, 0.34);
    },
  },
  {
    id: 'stomp_up', ar: 'يدوس الأرض وتطلع', energy: 2, fits: (it, T) => it.y - it.h / 2 < T.H * 0.34 && !written(it),
    run(s, T, it) {
      const g = T.ghost(it); g.c.k.v0 = ['bars', 'numberline', 'table', 'tree'].includes(it.type) ? 0 : 1; const low = g.c.k.v0 === 1; if (low) g.pos.r0 = [it.x, -it.h, 0]; const k = near(s, it.x); s.look(mid(it)).mood('sly'); s.c.hip.to(s.t, 5, 0.14); s.feet[k].to(s.t, { root: [SIDE[k] * 16, 30, 14] }, 0.2, 'out'); s.pose({ lean: -SIDE[k] * 0.1 }, 0.2); s.feet[k].to(s.t, { root: [SIDE[k] * 16, 0, 6] }, 0.08, 'in'); s.wait(0.08);
      s.sfx('slam'); s.puff(s.x + SIDE[k] * 16); s.c.hip.to(s.t, 14, 0.06, 'out').to(s.t + 0.1, 0, 0.3, 'back'); s.c.lean.to(s.t, 0, 0.2); s.c.cap.to(s.t, 9, 0.08, 'out').to(s.t + 0.1, 0, 0.12, 'in'); if (low) g.pos.to(s.t, [it.x, it.y, 0], 0.5, 'back'); else g.c.k.to(s.t, 1, 0.8, 'out'); s.wait(0.34); s.mood('happy'); s.foot(k, 0, 0.16, 3); s.wait(0.3);
    },
  },
  {
    id: 'blow_up', ar: 'ينفخها وتكبر', energy: 2, fits: (it) => ['icon', 'card'].includes(it.type) && it.w < 260 && it.h < 230,
    run(s, T, it) {
      const g = T.ghost(it); g.c.k.v0 = 1; g.c.s.v0 = 0.04; g.c.op.v0 = 0; const sg = Math.sign(it.x - s.x) || 1; s.face(sg * 0.6, 0.22); s.look(mid(it)); s.c.sq.to(s.t, 1.06, 0.3); s.c.bow.to(s.t, -0.1, 0.3); s.mood('focus'); s.reach('B', { R: { chest: [sg * 22 - 13, 34, 56] }, L: { chest: [sg * 22 + 13, 34, 56] } }, { d: 0.3, shape: 'cup' }); s.mood('surprise');
      g.c.op.to(s.t, 1, 0.08); for (const v of [0.45, 0.76, 1]) { s.c.sq.to(s.t, 0.95, 0.14); s.c.bow.to(s.t, 0.14, 0.14); s.c.lean.to(s.t, sg * 0.12, 0.14); s.sfx('whoosh'); g.c.s.to(s.t, v, 0.26, 'back'); s.wait(0.26); s.c.sq.to(s.t, 1.03, 0.12); s.c.bow.to(s.t, -0.02, 0.12); s.wait(0.1); }
      s.sfx('pop'); s.straight(0.25, { async: true }); s.mood('happy'); s.rest('B', 0.34); s.wait(0.1);
    },
  },
  {
    id: 'crank_up', ar: 'يدوّر الرافعة وتطلع', energy: 3, cost: () => 2.2, fits: (it) => (wide(it) || it.h > 200) && !written(it),
    run(s, T, it) {
      const g = T.ghost(it); g.c.k.v0 = 1; g.pos.r0 = [it.x, -it.h, 0]; const inn = -T.side; const k = near(s, it.x); const cx = s.x + inn * 78; const cy = 112; const R = 24;
      const post = s.prop('post', [cx, 0, 64], { h: cy, show: false }); const wheel = s.prop('x', [cx, cy, 74], { parts: [{ t: 'torus', s: [R, 4], c: '#E3B341' }, { t: 'round', s: [R * 2, 6, 2, 5], c: '#7A4A28' }], w: R * 2, h: R * 2, show: false }); s.show([post, wheel], 0.18); s.face(inn * 0.7, 0.2); s.look(wheel).mood('focus');
      const at = (t0, w) => ({ fn: (t) => { const a = Math.max(0, t - t0) * w; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, 88]; } }); s.reach(k, [cx + R, cy, 88], { d: 0.24, shape: 'grip' }); s.sfx('grab'); const T1 = 1.15; const w = (-inn * Math.PI * 2 * 2) / T1; s.hand[k].p.to(s.t, at(s.t, w), 0.02); wheel.c.rot.to(s.t, w * T1, T1, 'lin'); s.effort(0.5); s.mood('effort');
      for (let i = 0; i < 4; i += 1) { s.c.lean.to(s.t + (i * T1) / 4, inn * (i % 2 ? 0.04 : 0.16), T1 / 4); s.sfx('creak', (i * T1) / 4); } g.pos.to(s.t, [it.x, it.y, 0], T1, 'soft'); s.wait(T1 * 0.55); s.look(mid(it)); s.wait(T1 * 0.45); s.sfx('place'); s.effort(0); s.mood('happy'); s.c.lean.to(s.t, 0, 0.2); s.hide([post, wheel], 0.16, { how: 'shrink' }); s.rest(k, 0.3); s.wait(0.1);
    },
  },
];

/** Ways to call up one item of a bigger picture (a pin, a step, a bar, a branch): the picture stays, the item comes. */
export const CALL = [
  {
    id: 'dart', ar: 'يرميها مثل السهم', energy: 2, fits: () => true,
    run(s, T, it) {
      const g = T.ghost(it); g.c.k.v0 = 0; const k = near(s, it.x); const sg = Math.sign(it.x - s.x) || 1; s.look(mid(it)).mood('focus'); s.face(sg * 0.45, 0.2); const d = s.prop('x', { hand: k, off: [0, 4, 8] }, { parts: [{ t: 'cyl', s: [1.6, 3, 22], c: '#D9583F', r: [0, 0, Math.PI / 2] }, { t: 'cone', s: [3, 9], c: '#E9EDEF', p: [sg * 14, 0, 0], r: [0, 0, -sg * Math.PI / 2] }, { t: 'round', s: [9, 12, 2, 2], c: '#E3B341', p: [-sg * 11, 0, 0] }], w: 26, h: 12, show: false }); s.show(d, 0.1);
      s.reach(k, { chest: [-sg * 4, 44, 44] }, { d: 0.24, shape: 'pinch' }); s.hand[k].p.to(s.t, { chest: [sg * 12, 46, 46] }, 0.13).to(s.t + 0.14, { chest: [-sg * 12, 48, 40] }, 0.12); s.wait(0.27); s.hand[k].p.to(s.t, { chest: [sg * 62, 34, 46] }, 0.09, 'in'); s.shape(k, 'spread', 0.06); s.sfx('whoosh', 0.04); s.c.lean.to(s.t, sg * 0.12, 0.1).to(s.t + 0.3, 0, 0.3);
      const p = [s.x + sg * 60, 160, 50]; const T1 = 0.16 + Math.hypot(it.x - p[0], it.y - p[1]) / 2600; d.pos.to(s.t + 0.07, p, 0).to(s.t + 0.07, [it.x, it.y, 10], T1, 'lin', 26); d.c.rot.to(s.t + 0.07, Math.atan2(it.y - p[1], Math.abs(it.x - p[0])) * sg, 0.02); s.wait(0.07 + T1); s.sfx('tap'); s.hide(d, 0.12, { how: 'shrink' }); g.c.k.to(s.t, 1, 0.4, 'soft'); s.mood('proud'); s.rest(k, 0.34); s.wait(0.2);
    },
  },
  {
    id: 'stick_call', ar: 'يدق مكانها بعصاه وتطلع', energy: 1, fits: () => true,
    run(s, T, it) { const g = T.ghost(it); g.c.k.v0 = 0; goNear(s, T, mid(it), { max: 330 }); const at = [it.x, it.y]; const q = stick(s, T, at); const sg = Math.sign(it.x - s.x) || 1; q.tip.pos.to(s.t, [at[0] - sg * 14, at[1] + 8, 34], 0.1).to(s.t + 0.1, [at[0], at[1], 34], 0.06, 'in'); s.wait(0.16); s.sfx('tap'); g.c.k.to(s.t, 1, 0.45, 'soft'); q.tip.pos.to(s.t + 0.04, [it.x - sg * (it.w * 0.5 + 16), it.y, 34], 0.24); s.wait(0.36); dropStick(s, T); s.mood('happy'); },
  },
  {
    id: 'seed', ar: 'ينقف بذرة وتفتّح', energy: 2, fits: () => true,
    run(s, T, it) {
      const g = T.ghost(it); g.c.k.v0 = 0; const k = near(s, it.x); const sg = Math.sign(it.x - s.x) || 1; const b = s.prop('x', { hand: k, off: [0, 8, 8] }, { parts: [{ t: 'ball', s: [6], c: '#FFC93C' }], w: 12, h: 12, show: false }); s.show(b, 0.1); s.look({ hand: k }).mood('sly'); s.reach(k, { chest: [sg * 26, 24, 56] }, { d: 0.24, shape: 'pinch' }); s.look(mid(it)); s.wait(0.08); s.shape(k, 'spread'); s.hand[k].p.to(s.t, { chest: [sg * 40, 32, 56] }, 0.07, 'in'); s.sfx('pop');
      const p = [s.x + sg * 36, 150, 54]; const T1 = 0.34 + Math.hypot(it.x - p[0], it.y - p[1]) / 2200; b.pos.to(s.t, p, 0).to(s.t, [it.x, it.y, 10], T1, 'soft', 60); s.wait(T1); s.hide(b, 0.08); s.sfx('ding'); g.c.k.to(s.t, 1, 0.5, 'soft'); s.mood('happy'); s.rest(k, 0.34); s.wait(0.24);
    },
  },
  { id: 'whistle', ar: 'يصفّر لها وتجي', energy: 1, fits: () => true, run(s, T, it) { const g = T.ghost(it); g.c.k.v0 = 0; const k = near(s, it.x); s.look('class').mood('sly'); s.reach(k, { head: [SIDE[k] * 8, -20, 46] }, { d: 0.26, shape: 'one', fingers: [-SIDE[k] * 0.7, 0.5, 0] }); s.c.sq.to(s.t, 1.04, 0.12).to(s.t + 0.14, 0.97, 0.2).to(s.t + 0.4, 1, 0.2); s.sfx('whoosh'); s.wait(0.24); s.look(mid(it)); g.c.k.to(s.t, 1, 0.45, 'back'); s.sfx('pop', 0.06); s.wait(0.3); s.mood('happy'); s.rest(k, 0.34); } },
  { id: 'lift_up', ar: 'يرفعها بيدينه من بعيد', energy: 1, fits: () => true, run(s, T, it) { const g = T.ghost(it); g.c.k.v0 = 0; const sg = Math.sign(it.x - s.x) || 1; s.look([it.x, it.y - 40, 0]).mood('focus'); s.face(sg * 0.35, 0.2); s.reach('B', { R: { chest: [sg * 26 - 22, -26, 54] }, L: { chest: [sg * 26 + 22, -26, 54] } }, { d: 0.24, shape: 'open', palm: [0, 1, 0.2] }); s.c.hip.to(s.t, 6, 0.12); s.wait(0.06); s.look(mid(it)); s.reach('B', { R: { chest: [sg * 34 - 24, 30, 54] }, L: { chest: [sg * 34 + 24, 30, 54] } }, { d: 0.5, shape: 'open', palm: [0, 1, 0.2], e: 'heavy', async: true }); s.c.hip.to(s.t + 0.05, 0, 0.35); g.c.k.to(s.t + 0.06, 1, 0.55, 'soft'); s.sfx('whoosh'); s.wait(0.56); s.sfx('place'); s.mood('happy'); s.rest('B', 0.36); } },
  { id: 'clap_in', ar: 'يصفق وتطلع', energy: 1, fits: () => true, run(s, T, it) { const g = T.ghost(it); g.c.k.v0 = 0; s.look(mid(it)); s.reach('B', { R: { chest: [-28, 20, 56] }, L: { chest: [28, 20, 56] } }, { d: 0.2, shape: 'flat' }); s.reach('B', { R: { chest: [-6, 22, 60] }, L: { chest: [6, 22, 60] } }, { d: 0.07, shape: 'flat', e: 'in' }); s.sfx('crack'); g.c.k.to(s.t, 1, 0.42, 'back'); s.wait(0.1); s.rest('B', 0.36); s.wait(0.2); } },
];

// ------------------------------------------------------------------ several small things at once

/** Deals them out like cards, or conducts them one by one: the first carries the action, the rest follow its beat. */
export const MANY = [
  {
    id: 'deal', ar: 'يوزّعهم مثل الورق', energy: 2, fits: (L) => L.every((it) => it.w < 330 && it.h < 170),
    run(s, T, L) {
      const k = near(s, L[0].x); const sg = Math.sign(L[0].x - s.x) || 1; s.mood('sly'); s.reach(other[k], { chest: [sg * 14, -20, 54] }, { d: 0.22, shape: 'cup', async: true }); s.wait(0.12);
      for (const it of L) { const g = T.ghost(it); g.c.op.v0 = 0; s.reach(k, { chest: [sg * 14, -12, 58] }, { d: 0.13, shape: 'pinch', arc: 4 }); s.look(mid(it)); const from = [s.x + sg * 40, 150, 20]; const t0 = s.t + 0.05; const T1 = 0.36 + Math.hypot(it.x - from[0], it.y - from[1]) / 3000; g.pos.to(t0, from, 0).to(t0, [it.x, it.y, 0], T1, 'out', 34); g.c.op.to(t0, 1, 0.05); g.c.k.to(t0, 1, 0); g.c.s.to(t0, 0.2, 0).to(t0, 1, T1, 'soft'); g.c.rot.to(t0, sg * 1.2, 0).to(t0, 0, T1, 'out'); s.hand[k].p.to(s.t, { chest: [sg * 66, 34, 46] }, 0.11, 'in'); s.shape(k, 'flat', 0.06); s.c.lean.to(s.t, sg * 0.12, 0.1).to(s.t + 0.14, 0, 0.16); s.sfx('whoosh'); s.sfx('tap', T1); s.wait(0.24); }
      s.wait(0.14); s.rest('B', 0.34); s.mood('happy');
    },
  },
  {
    id: 'conduct_all', ar: 'يأشّر ويطلعوا واحد واحد', energy: 1, fits: () => true,
    run(s, T, L) {
      const k = near(s, L[0].x); const tip = s.obj('none', { w: 4, h: 4 }, mid(L[0])); s.look(tip); s.hand[k].stretch.to(s.t, 1.5); s.reach(k, toward(tip, 84, 12), { d: 0.24, shape: 'open', palm: [0, 0, 1] });
      for (const it of L) { const g = T.ghost(it); g.c.k.v0 = 0; const late = (it.at || 0) - 0.34 - s.t; if (late > 0.9) { s.rest(k, 0.36); s.look('class'); s.wait(late); s.look(tip); s.reach(k, toward(tip, 84, 12), { d: 0.2, shape: 'open', palm: [0, 0, 1], async: true }); } else if (late > 0) s.wait(late); tip.pos.to(s.t, mid(it), 0.2, 'io', 12); s.c.lean.to(s.t, clamp(it.x - s.x, -1, 1) * 0.08, 0.2); s.wait(0.12); g.c.k.to(s.t, 1, 0.45, 'soft'); s.c.hip.bump(s.t, 0.18, 3); s.sfx('pop'); s.wait(0.3); } s.rest(k, 0.36);
    },
  },
  {
    id: 'tap_all', ar: 'يدق مكان كل واحد بعصاه', energy: 1, fits: (L, T) => L.length < 6 && !T.dense,
    run(s, T, L) { for (const it of L) { const g = T.ghost(it); g.c.k.v0 = 0; const late = (it.at || 0) - 0.5 - s.t; if (late > 0.1) s.wait(late); const sg = Math.sign(it.x - s.x) || 1; const q = stick(s, T, [it.x, it.y], { d: 0.3 }); q.tip.pos.to(s.t, [it.x - sg * 14, it.y + 8, 34], 0.08).to(s.t + 0.09, [it.x, it.y, 34], 0.06, 'in'); s.wait(0.14); s.sfx('tap'); g.c.k.to(s.t, 1, 0.42, 'soft'); s.wait(0.16); } dropStick(s, T); s.mood('happy'); s.wait(0.2); },
  },
  {
    id: 'clap_all', ar: 'كل صفقة يطلع واحد', energy: 1, fits: (L) => L.length < 6,
    run(s, T, L) { s.look('class').mood('sly'); s.reach('B', { R: { chest: [-26, 20, 56] }, L: { chest: [26, 20, 56] } }, { d: 0.22, shape: 'flat' }); for (const it of L) { const g = T.ghost(it); g.c.k.v0 = 0; const late = (it.at || 0) - 0.2 - s.t; if (late > 0.1) s.wait(late); s.look(mid(it)); s.hand.R.p.to(s.t, { chest: [-6, 22, 60] }, 0.08, 'in').to(s.t + 0.1, { chest: [-26, 20, 56] }, 0.14); s.hand.L.p.to(s.t, { chest: [6, 22, 60] }, 0.08, 'in').to(s.t + 0.1, { chest: [26, 20, 56] }, 0.14); s.sfx('crack', 0.08); g.c.k.to(s.t + 0.08, 1, 0.4, 'back'); s.c.hip.bump(s.t, 0.2, 3); s.wait(0.42); } s.rest('B', 0.36); s.mood('happy'); s.wait(0.12); },
  },
  {
    id: 'stomp_all', ar: 'كل دوسة يطلع واحد', energy: 2, fits: (L, T) => L.length < 7 && ['bar', 'dot', 'layer'].includes(L[0].type) && T.calmless,
    run(s, T, L) {
      s.mood('sly'); s.c.hip.to(s.t, 4, 0.14); L.forEach((it, i) => { const g = T.ghost(it); g.c.k.v0 = 0; const k = i % 2 ? 'L' : 'R'; s.look(mid(it)); s.feet[k].to(s.t, { root: [SIDE[k] * 15, 22, 12] }, 0.13, 'out').to(s.t + 0.13, { root: [SIDE[k] * 15, 0, 4] }, 0.06, 'in'); s.c.lean.to(s.t, -SIDE[k] * 0.09, 0.13).to(s.t + 0.15, 0, 0.12); s.wait(0.19); s.sfx('thud'); s.c.hip.bump(s.t, 0.16, 7); g.c.k.to(s.t, 1, 0.5, 'out'); s.wait(0.22); }); s.c.hip.to(s.t, 0, 0.2); s.feetHome(); s.mood('proud'); s.wait(0.2);
    },
  },
];

// ------------------------------------------------------------------ making one thing stand out

export const MARK = {
  /** He draws round it with a pen at the end of his stick. */
  circle(s, T, it) { const m = T.mark(it); goNear(s, T, edgeNear(s, it), { max: T.far || 320 }); const rx = it.w / 2 + 14; const ry = it.h / 2 + 12; const a0 = Math.PI * 0.12; const p = (a) => [it.x + Math.cos(a) * rx, it.y + Math.sin(a) * ry, 34]; const q = stick(s, T, p(a0), { d: 0.28 }); s.mood('focus'); const T1 = clamp((rx + ry) / 300, 0.55, 1.1); q.tip.pos.to(s.t, p(a0 + Math.PI * 2), T1, 'soft', 0, (u) => p(a0 + u * Math.PI * 2)); m.c.k.to(s.t, 1, T1, 'soft'); s.sfx('scratch'); s.wait(T1); dropStick(s, T); s.mood('happy'); },
  underline(s, T, it) { const m = T.mark(it); goNear(s, T, edgeNear(s, it), { max: T.far || 320 }); const D = it.ltr ? 1 : -1; const y = it.y - it.h / 2 - 8; const q = stick(s, T, [it.x - (D * it.w) / 2, y], { d: 0.28 }); const T1 = clamp(it.w / 420, 0.4, 0.95); q.tip.pos.to(s.t, [it.x + (D * it.w) / 2, y, 34], T1, 'soft'); m.c.k.to(s.t, 1, T1, 'soft'); s.sfx('scratch'); s.wait(T1); dropStick(s, T); },
  /** A paint roller on a long handle. */
  highlight(s, T, it) { const m = T.mark(it); goNear(s, T, edgeNear(s, it), { max: T.far || 320 }); const D = it.ltr ? 1 : -1; const q = stick(s, T, [it.x - (D * it.w) / 2, it.y], { d: 0.3, color: '#7A4A28', head: { parts: [{ t: 'cyl', s: [8, 8, clamp(it.h * 0.8, 26, 60)], c: '#FFC93C' }, { t: 'cyl', s: [3, 3, clamp(it.h * 0.8, 26, 60) + 8], c: '#C9D1D6' }] } }); const T1 = clamp(it.w / 420, 0.45, 1); q.tip.pos.to(s.t, [it.x + (D * it.w) / 2, it.y, 34], T1, 'soft'); m.c.k.to(s.t, 1, T1, 'soft'); s.sfx('slide'); s.wait(T1); dropStick(s, T); s.mood('happy'); },
  glow(s, T, it) { const m = T.mark(it); const g = T.ghost(it); s.look(mid(it)).mood('happy'); s.reach('B', { R: { chest: [-30, 24, 56] }, L: { chest: [30, 24, 56] } }, { d: 0.22, shape: 'flat' }); s.reach('B', { R: { chest: [-6, 26, 60] }, L: { chest: [6, 26, 60] } }, { d: 0.07, shape: 'flat', e: 'in' }); s.sfx('crack'); m.c.k.to(s.t, 1, 0.5); s.pop(g, 0.08, 0.4); s.wait(0.12); s.rest('B', 0.36); s.wait(0.2); },
  check(s, T, it) { const m = T.mark(it); const g = T.ghost(it); const k = near(s, it.x); s.look(mid(it)).mood('proud'); s.c.hip.to(s.t, 9, 0.16); s.wait(0.14); s.c.hip.to(s.t, 0, 0.12); s.reach(k, { chest: [SIDE[k] * 50, 58, 40] }, { d: 0.18, shape: 'thumb', fingers: [0, 0.2, 1], palm: [-SIDE[k], 0, 0] }); m.c.k.to(s.t - 0.06, 1, 0.34, 'soft'); s.pop(g, 0.08, 0.3); s.sfx('ding'); s.nod(1); s.glance({ hold: 0.5 }); s.wait(0.5); s.rest(k, 0.34); s.mood('happy'); },
  cross(s, T, it) { const m = T.mark(it); s.look(mid(it)).mood('oops'); s.reach('B', { R: { chest: [22, 34, 58] }, L: { chest: [-22, 30, 50] } }, { d: 0.26, shape: 'flat', fingers: [0, 1, 0.1] }); m.c.k.to(s.t - 0.08, 1, 0.34, 'soft'); s.sfx('knock'); s.shakeHead(2); s.glance({ hold: 0.5 }); s.wait(0.5); s.rest('B', 0.34); s.mood('happy'); },
};

// ------------------------------------------------------------------ talking about one thing

export const POINT = [
  { id: 'stick_tap', ar: 'يدق عليها بعصاه', energy: 1, fits: () => true, run(s, T, it) { goNear(s, T, edgeNear(s, it), { max: 330 }); const e = edgeNear(s, it); const sg = Math.sign(e[0] - s.x) || 1; const at = small(it) ? [it.x - sg * it.w * 0.42, it.y - it.h * 0.3] : [e[0] + sg * Math.min(30, it.w * 0.2), it.y]; const q = stick(s, T, at); for (let i = 0; i < 2; i += 1) { q.tip.pos.to(s.t, [at[0] - sg * 16, at[1] - 4, 34], 0.09).to(s.t + 0.1, [at[0], at[1], 34], 0.07, 'in'); s.sfx('tap', 0.16); s.wait(0.19); if (!i) answer(s, T, it, 0.05); } s.glance({ hold: 0.45 }); s.wait(0.5); dropStick(s, T); } },
  { id: 'open_palm', ar: 'يأشّر عليها بكفه', energy: 1, fits: () => true, run(s, T, it) { const k = near(s, it.x); const sg = SIDE[k]; s.look(mid(it)); s.face(clamp(it.x - s.x, -1, 1) * 0.35, 0.25); const d = norm([it.x - s.x, it.y - chestY, 60]); s.hand[k].stretch.to(s.t, 1.45); s.reach(k, { chest: [d[0] * 78, d[1] * 70 + 8, 44] }, { d: 0.3, wind: 0.1, shape: 'open', palm: [0, 0.5, 1], e: 'back' }); s.c.lean.to(s.t, sg * 0.07, 0.25); s.glance({ hold: 0.6 }); s.wait(0.8); s.rest(k, 0.4); } },
  { id: 'step_and_look', ar: 'يقرّب ويطالعها', energy: 1, fits: (it) => it.y < 330, run(s, T, it) { const e = edgeNear(s, it); goNear(s, T, e, { min: 70, max: 190 }); const sg = Math.sign(e[0] - s.x) || 1; s.look(mid(it)).mood('think'); s.pose({ lean: sg * 0.2, bow: 0.1 }, 0.3); s.reach(near(s, -sg * 1e4 + s.x), { head: [-sg * 14, -26, 46] }, { d: 0.26, shape: 'one', async: true }); s.wait(0.6); s.glance({ hold: 0.4, mood: 'happy' }); s.wait(0.35); s.straight(0.3, { async: true }); s.rest('B', 0.34); } },
  { id: 'knock', ar: 'يدق عليها بيده', energy: 1, fits: (it) => it.y - it.h / 2 < 220 && it.y + it.h / 2 > 80 && it.w > 70, run(s, T, it) { const e = edgeNear(s, it); goNear(s, T, e, { min: 60, max: 110 }); const k = near(s, e[0]); const sg = Math.sign(e[0] - s.x) || 1; const y = clamp(it.y, 90, 210); const at = (dx) => [e[0] + sg * 4 - sg * dx, y, 36]; s.look(e); s.reach(k, at(22), { d: 0.24, shape: 'fist', stretch: 1.6 }); for (let i = 0; i < 2; i += 1) { s.hand[k].p.to(s.t, at(2), 0.07, 'in').to(s.t + 0.08, at(20), 0.1); s.sfx('knock', 0.06); s.wait(0.2); } answer(s, T, it, 0.05); s.glance({ hold: 0.45 }); s.wait(0.4); s.rest(k, 0.34); } },
  { id: 'magnify', ar: 'يكبّرها بالعدسة', energy: 2, fits: (it) => it.y < 330 && it.w < 420, run(s, T, it) { const e = edgeNear(s, it); goNear(s, T, e, { min: 76, max: 160 }); const k = near(s, e[0]); const sg = Math.sign(e[0] - s.x) || 1; const y = clamp(it.y, 120, 252); const lens = s.prop('magnifier', { hand: k, off: [0, 58, 0] }, { w: 60, h: 60, show: false, ch: { s: 0.72 } }); s.show(lens, 0.18); s.hand[k].stretch.to(s.t, 2.1); const q = (dx) => [e[0] + sg * dx, y - 58, 60]; s.look([e[0] + sg * 30, y, 20]).mood('focus'); s.reach(k, q(6), { d: 0.3, shape: 'grip' }); s.pose({ lean: sg * 0.12, bow: 0.08 }, 0.2, { async: true }); s.hand[k].p.to(s.t, q(Math.min(44, it.w * 0.4)), 0.6, 'soft'); s.wait(0.62); answer(s, T, it, 0.06); s.mood('surprise'); s.glance({ hold: 0.4 }); s.wait(0.4); s.mood('happy'); s.hide(lens, 0.16, { how: 'shrink' }); s.straight(0.28, { async: true }); s.rest(k, 0.34); } },
];

/** His hand leads the thing while the stage moves it (a term joins another, an electron moves over). */
export function follow(s, T, id, d) { const tip = s.obj('none', { w: 4, h: 4 }, { fn: (t, env) => { void t; void env; const p = T.live(id); return p ? [p[0], p[1], 34] : [s.x, 200, 34]; } }); const p = T.live(id) || [0, 200]; const k = near(s, p[0]); s.look(tip); s.mood('focus'); s.hand[k].stretch.to(s.t, 1.5); s.reach(k, toward(tip, 88), { d: 0.2, shape: 'open', palm: [0, -0.3, 1] }); s.wait(Math.max(0.2, d - 0.2)); s.rest(k, 0.34); s.mood('happy'); }

// ------------------------------------------------------------------ a question to the class: he asks, then he really waits

export const ASK = [
  { id: 'ear', ar: 'يحط يده ورا أذنه ويسمع', run(s, T) { const k = T.side < 0 ? 'L' : 'R'; const sg = SIDE[k]; s.look('class').mood('ask'); s.face(0, 0.25); s.wait(0.9); s.reach(k, { head: [sg * 46, -4, 16] }, { d: 0.34, shape: 'cup', palm: [-sg * 0.3, 0, 1], fingers: [0, 1, 0.2] }); s.pose({ lean: sg * 0.16, roll: sg * 0.1 }, 0.3); s.wait(2.6); s.nod(1, 0.08); s.wait(1.6); s.rest(k, 0.4); s.straight(0.3); } },
  { id: 'open_arms', ar: 'يفتح يدينه: إيش رايكم؟', run(s) { s.look('class').mood('ask'); s.face(0, 0.25); s.reach('B', { R: { chest: [-66, 0, 46] }, L: { chest: [66, 0, 46] } }, { d: 0.34, shape: 'open', palm: [0, 1, 0.3], e: 'back' }); s.c.roll.to(s.t, 0.08, 0.3); s.wait(1.3); s.rest('B', 0.45); s.wait(0.6); s.reach('L', { head: [10, -40, 50] }, { d: 0.4, shape: 'one' }); s.reach('R', { chest: [18, -22, 50] }, { d: 0.3, shape: 'fist', async: true }); s.wait(2.4); s.rest('B', 0.4); s.c.roll.to(s.t, 0, 0.3); } },
  { id: 'think_with_you', ar: 'يفكر معهم', run(s, T) { const it = T.focus; s.look(it ? mid(it) : 'up').mood('think'); s.reach('L', { head: [14, -36, 50] }, { d: 0.36, shape: 'one' }); s.reach('R', { chest: [16, -20, 50] }, { d: 0.3, shape: 'fist', async: true }); s.pose({ roll: 0.1, lean: 0.04 }, 0.3); s.wait(1.4); s.look('class').mood('ask'); s.wait(1.8); s.look(it ? mid(it) : 'up'); s.wait(0.9); s.look('class'); s.wait(0.8); s.rest('B', 0.4); s.straight(0.3); } },
  { id: 'hand_up', ar: 'يرفع يده: مين يعرف؟', run(s, T) { const k = T.side < 0 ? 'L' : 'R'; const sg = SIDE[k]; s.look('class').mood('ask'); s.face(0, 0.25); s.reach(k, { chest: [sg * 40, 112, 20] }, { d: 0.34, shape: 'open', palm: [0, 0, 1], e: 'back', stretch: 1.5 }); s.c.y.bump(s.t, 0.3, 6); s.wait(0.9); s.hand[k].p.to(s.t, { chest: [sg * 46, 108, 26] }, 0.2).to(s.t + 0.22, { chest: [sg * 36, 112, 20] }, 0.2); s.wait(1.2); s.rest(k, 0.45); s.reach('B', { R: { chest: [-14, -30, 46] }, L: { chest: [14, -30, 46] } }, { d: 0.4, shape: 'relaxed' }); s.c.roll.to(s.t, 0.07, 0.4); s.wait(1.8); s.c.roll.to(s.t, 0, 0.3); s.rest('B', 0.4); } },
  { id: 'pace_think', ar: 'يتمشى ويفكر', run(s, T) { const x0 = s.x; const free = T.over ? [90, 60].find((d) => T.over(x0 - T.side * d) < 1200) : 0; s.mood('think'); s.reach('B', { R: { chest: [-16, -66, -34] }, L: { chest: [16, -66, -34] } }, { d: 0.4, shape: 'relaxed', async: true }); s.look('down'); if (free) s.walk(x0 - T.side * free, { v: 'stroll', face: 0 }); else s.wait(0.9); s.look('class').mood('ask'); s.wait(1.2); if (free) s.walk(x0, { v: 'stroll', face: 0 }); s.look('class'); s.wait(0.8); s.rest('B', 0.4); } },
  { id: 'lean_whisper', ar: 'يميل ويهمس: ها؟', run(s, T) { const k = T.side < 0 ? 'L' : 'R'; const sg = SIDE[k]; s.look('class').mood('sly'); s.pose({ bow: 0.16, lean: sg * 0.08 }, 0.35); s.reach(k, { head: [sg * 26, -26, 40] }, { d: 0.3, shape: 'flat', palm: [-sg, 0, 0], fingers: [0, 1, 0.1] }); s.wait(1.6); s.mood('ask'); s.straight(0.35, { async: true }); s.rest(k, 0.4); s.wait(1.4); s.nod(1, 0.08); s.wait(0.8); } },
  { id: 'hands_behind', ar: 'يحط يدينه ورا ظهره وينتظر', run(s) { s.look('class').mood('ask'); s.face(0, 0.25); s.reach('B', { R: { chest: [-16, -66, -34] }, L: { chest: [16, -66, -34] } }, { d: 0.45, shape: 'relaxed' }); s.wait(0.8); s.c.y.to(s.t, 5, 0.3).to(s.t + 0.6, 0, 0.3); s.wait(1.6); s.c.lean.to(s.t, 0.08, 0.5); s.wait(1.2); s.c.lean.to(s.t, -0.08, 0.6); s.wait(1.2); s.c.lean.to(s.t, 0, 0.4); s.rest('B', 0.4); } },
];

// ------------------------------------------------------------------ clearing the board for the next idea

export const GONE = [
  { id: 'sweep', ar: 'يكنس السبورة', energy: 2, run(s, T, L) { const k = T.side < 0 ? 'L' : 'R'; const inn = -T.side; s.look([0, 120, 60]).mood('focus'); const b = s.prop('broom', { hand: k, off: [0, -66, 6] }, { w: 40, h: 160, show: false, ch: { rot: inn * 0.4 } }); s.show(b, 0.16); s.reach(k, { chest: [inn * 20, -6, 56] }, { d: 0.2, shape: 'grip' }); s.reach(other[k], { chest: [inn * 6, 18, 54] }, { d: 0.12, shape: 'grip' }); for (const it of L) { const g = T.ghost(it); g.pos.to(s.t + 0.06, [it.x + inn * T.W, it.y, 0], 0.5, 'in'); g.c.rot.to(s.t + 0.06, -inn * 0.4, 0.5, 'in'); } s.reach(k, { chest: [inn * 74, -10, 54] }, { d: 0.24, shape: 'grip', e: 'in', arc: 0 }); s.sfx('dust'); s.puff(s.x + inn * 90); s.c.lean.to(s.t, inn * 0.12, 0.12).to(s.t + 0.2, 0, 0.25); s.wait(0.24); s.hide(b, 0.14, { how: 'shrink' }); s.rest('B', 0.3); s.mood('happy'); } },
  { id: 'blow_away', ar: 'ينفخهم ويطيروا', energy: 2, run(s, T, L) { const inn = -T.side; s.face(inn * 0.6, 0.2); s.look([inn * 200, 220, 60]); s.c.sq.to(s.t, 1.06, 0.24); s.c.bow.to(s.t, -0.12, 0.24); s.mood('focus'); s.wait(0.26); s.mood('surprise'); s.c.sq.to(s.t, 0.94, 0.14); s.c.bow.to(s.t, 0.2, 0.14); s.sfx('whoosh'); for (const [i, it] of L.entries()) { const g = T.ghost(it); g.pos.to(s.t + i * 0.04, [it.x + inn * T.W * 0.9, it.y + 160, 0], 0.55, 'in'); g.c.rot.to(s.t + i * 0.04, -inn * 1.4, 0.55, 'in'); g.c.op.to(s.t + 0.3 + i * 0.04, 0, 0.25); } s.wait(0.5); s.straight(0.25, { async: true }); s.mood('happy'); } },
  { id: 'wave_off', ar: 'يمسحهم بيده', energy: 1, run(s, T, L) { const inn = -T.side; const k = inn > 0 ? 'L' : 'R'; s.look([inn * 160, 240, 60]); s.reach(k, { chest: [inn * 60, 66, 46] }, { d: 0.2, shape: 'flat', palm: [0, 0, 1] }); for (const it of L) { const g = T.ghost(it); g.c.op.to(s.t, 0, 0.3); } s.reach(k, { chest: [-inn * 10, 30, 56] }, { d: 0.26, shape: 'flat', arc: 0 }); s.sfx('cloth'); s.rest(k, 0.3); } },
];

// ------------------------------------------------------------------ words his body can say

/** A gesture for a meaning. side: the hand to use when one is enough. Each lasts about a second and ends at rest. */
export const SAY = {
  big(s) { s.reach('B', { R: { chest: [-20, 0, 56] }, L: { chest: [20, 0, 56] } }, { d: 0.18, shape: 'open' }); s.reach('B', { R: { chest: [-80, 26, 40] }, L: { chest: [80, 26, 40] } }, { d: 0.32, shape: 'spread', e: 'back' }); s.c.sq.to(s.t - 0.3, 1.06, 0.3).to(s.t + 0.3, 1, 0.3); s.wait(0.42); s.rest('B', 0.36); },
  small(s) { s.reach('B', { R: { chest: [-14, 16, 60] }, L: { chest: [14, 16, 60] } }, { d: 0.26, shape: 'pinch' }); s.c.hip.to(s.t - 0.2, 7, 0.25); s.reach('B', { R: { chest: [-7, 16, 60] }, L: { chest: [7, 16, 60] } }, { d: 0.2, shape: 'pinch' }); s.wait(0.4); s.c.hip.to(s.t, 0, 0.25); s.rest('B', 0.34); },
  up(s, k) { const g = SIDE[k]; s.reach(k, { chest: [g * 40, -30, 50] }, { d: 0.18, shape: 'flat', palm: [0, 1, 0] }); s.reach(k, { chest: [g * 52, 86, 30] }, { d: 0.42, shape: 'flat', palm: [0, 1, 0], stretch: 1.5 }); s.c.sq.to(s.t - 0.4, 1.05, 0.4).to(s.t + 0.2, 1, 0.3); s.wait(0.3); s.rest(k, 0.36); },
  down(s, k) { const g = SIDE[k]; s.reach(k, { chest: [g * 48, 50, 44] }, { d: 0.22, shape: 'flat', palm: [0, -1, 0] }); s.reach(k, { chest: [g * 48, -44, 46] }, { d: 0.42, shape: 'flat', palm: [0, -1, 0] }); s.c.hip.to(s.t - 0.4, 10, 0.4).to(s.t + 0.2, 0, 0.3); s.wait(0.28); s.rest(k, 0.34); },
  equal(s) { s.reach('B', { R: { chest: [-50, 24, 50] }, L: { chest: [50, -4, 50] } }, { d: 0.24, shape: 'flat', palm: [0, 1, 0] }); s.reach('B', { R: { chest: [-50, 10, 50] }, L: { chest: [50, 10, 50] } }, { d: 0.26, shape: 'flat', palm: [0, 1, 0] }); s.nod(1, 0.08); s.wait(0.45); s.rest('B', 0.34); },
  gather(s) { s.reach('B', { R: { chest: [-76, 6, 48] }, L: { chest: [76, 6, 48] } }, { d: 0.24, shape: 'open' }); s.reach('B', { R: { chest: [-12, 0, 60] }, L: { chest: [12, 0, 60] } }, { d: 0.3, shape: 'cup', e: 'in' }); s.sfx('grab'); s.wait(0.36); s.rest('B', 0.34); },
  take(s, k) { const g = SIDE[k]; s.reach(k, { chest: [g * 34, 10, 60] }, { d: 0.2, shape: 'open' }); s.shape(k, 'fist'); s.wait(0.08); s.reach(k, { chest: [g * 78, -10, 20] }, { d: 0.26, shape: 'fist', e: 'in' }); s.shape(k, 'spread'); s.wait(0.24); s.rest(k, 0.34); },
  times(s, k) { const g = SIDE[k]; for (let i = 0; i < 3; i += 1) { s.reach(k, { chest: [g * (14 + i * 22), 24 + i * 8, 54] }, { d: 0.13, shape: 'flat', arc: 14, fingers: [0, 0.6, 1] }); s.wait(0.06); } s.wait(0.2); s.rest(k, 0.34); },
  cut(s) { s.reach('L', { chest: [6, -10, 58] }, { d: 0.2, shape: 'flat', palm: [0, 1, 0], async: true }); s.reach('R', { chest: [-4, 40, 58] }, { d: 0.22, shape: 'flat', fingers: [0, 0.2, 1] }); s.hand.R.p.to(s.t, { chest: [-4, 0, 58] }, 0.09, 'in'); s.sfx('crack', 0.07); s.wait(0.12); s.reach('B', { R: { chest: [-46, 0, 54] }, L: { chest: [46, 0, 54] } }, { d: 0.22, shape: 'flat' }); s.wait(0.24); s.rest('B', 0.34); },
  circle(s, k) { const g = SIDE[k]; const c = [g * 44, 40]; const t0 = s.t + 0.2; s.reach(k, { chest: [c[0], c[1] + 26, 52] }, { d: 0.2, shape: 'point', fingers: [0, 0.5, 1] }); s.hand[k].p.to(t0, { chest: [c[0], c[1] + 26, 52] }, 0.6, 'soft', 0, (u, env) => add(env.chest, [c[0] + Math.sin(u * Math.PI * 2) * 26, c[1] + Math.cos(u * Math.PI * 2) * 26, 52])); s.t = t0 + 0.6; s.wait(0.16); s.rest(k, 0.34); },
  angle(s) { s.reach('B', { R: { chest: [10, -10, 56] }, L: { chest: [70, -10, 46] } }, { d: 0.26, shape: 'flat', fingers: [1, 0, 0.1] }); s.hand.R.fingers.to(s.t, null); s.reach('R', { chest: [16, 62, 54] }, { d: 0.3, shape: 'flat', fingers: [0, 1, 0] }); s.wait(0.42); s.rest('B', 0.34); },
  parallel(s) { s.reach('B', { R: { chest: [-24, 26, 56] }, L: { chest: [24, 26, 56] } }, { d: 0.26, shape: 'flat', fingers: [0, 1, 0] }); s.reach('B', { R: { chest: [-24, 52, 56] }, L: { chest: [24, 52, 56] } }, { d: 0.3, shape: 'flat', fingers: [0, 1, 0] }); s.wait(0.36); s.rest('B', 0.34); },
  line(s, k) { const g = SIDE[k]; s.reach(k, { chest: [-g * 24, 30, 58] }, { d: 0.22, shape: 'flat' }); s.reach(k, { chest: [g * 80, 30, 36] }, { d: 0.36, shape: 'flat', arc: 0 }); s.wait(0.22); s.rest(k, 0.34); },
  tri(s) { s.reach('B', { R: { chest: [-9, 86, 34] }, L: { chest: [9, 86, 34] } }, { d: 0.32, shape: 'flat', fingers: [0, 1, 0], stretch: 1.5 }); s.hand.R.fingers.to(s.t - 0.1, [0.6, 0.8, 0]); s.hand.L.fingers.to(s.t - 0.1, [-0.6, 0.8, 0]); s.wait(0.5); s.rest('B', 0.36); },
  frame(s) { s.reach('B', { R: { chest: [-40, 60, 52] }, L: { chest: [40, 60, 52] } }, { d: 0.22, shape: 'point' }); s.reach('B', { R: { chest: [-40, 4, 54] }, L: { chest: [40, 4, 54] } }, { d: 0.24, shape: 'point', arc: 0 }); s.reach('B', { R: { chest: [-8, 4, 58] }, L: { chest: [8, 4, 58] } }, { d: 0.18, shape: 'point', arc: 0 }); s.wait(0.18); s.rest('B', 0.34); },
  think(s) { s.mood('think').look('up'); s.reach('L', { head: [14, -36, 50] }, { d: 0.28, shape: 'one' }); s.wait(0.6); s.look('class').mood('happy'); s.rest('L', 0.34); },
  watch(s, k) { const g = SIDE[k]; s.look('class'); s.reach(k, { head: [g * 16, 0, 54] }, { d: 0.24, shape: 'two', fingers: [-g * 0.4, 0.2, -1] }); s.wait(0.2); s.reach(k, { chest: [g * 60, 50, 46] }, { d: 0.24, shape: 'open', palm: [0, 0.4, 1] }); s.wait(0.36); s.rest(k, 0.34); },
  idea(s, k) { const g = SIDE[k]; s.look('class').mood('happy'); s.c.sq.to(s.t, 1.05, 0.2).to(s.t + 0.5, 1, 0.3); s.reach(k, { chest: [g * 46, 66, 46] }, { d: 0.26, shape: 'one', fingers: [0, 1, 0.1], e: 'back' }); s.wait(0.5); s.rest(k, 0.36); },
  no(s, k) { const g = SIDE[k]; s.mood('oops'); s.reach(k, { chest: [g * 34, 34, 58] }, { d: 0.2, shape: 'flat', fingers: [0, 1, 0.1], palm: [0, 0, 1] }); for (let i = 0; i < 2; i += 1) { s.hand[k].p.to(s.t, { chest: [g * 14, 34, 60] }, 0.12).to(s.t + 0.12, { chest: [g * 48, 34, 56] }, 0.12); s.wait(0.24); } s.rest(k, 0.32); s.mood('happy'); },
  yes(s, k) { const g = SIDE[k]; s.mood('proud'); s.reach(k, { chest: [g * 48, 40, 50] }, { d: 0.24, shape: 'thumb', palm: [-g, 0, 0], fingers: [0, 0.1, 1], e: 'back' }); s.nod(1); s.wait(0.46); s.rest(k, 0.34); s.mood('happy'); },
  next(s) { const r = (a) => ({ R: { chest: [Math.cos(a) * 12 - 10, 6 + Math.sin(a) * 14, 58] }, L: { chest: [Math.cos(a + Math.PI) * 12 + 10, 6 + Math.sin(a + Math.PI) * 14, 58] } }); s.reach('B', r(0), { d: 0.2, shape: 'relaxed' }); for (let i = 1; i <= 6; i += 1) s.reach('B', r(-i * 1.05), { d: 0.09, arc: 0, e: 'lin' }); s.rest('B', 0.32); },
  long(s) { s.reach('B', { R: { chest: [-8, 14, 58] }, L: { chest: [8, 14, 58] } }, { d: 0.2, shape: 'pinch' }); s.reach('B', { R: { chest: [-84, 14, 40] }, L: { chest: [84, 14, 40] } }, { d: 0.46, shape: 'pinch', arc: 0 }); s.wait(0.3); s.rest('B', 0.34); },
  fast(s, k) { const g = SIDE[k]; s.reach(k, { chest: [-g * 30, 10, 58] }, { d: 0.18, shape: 'flat' }); s.reach(k, { chest: [g * 88, 26, 30] }, { d: 0.13, shape: 'flat', e: 'in', arc: 0 }); s.sfx('whoosh', -0.1); s.wait(0.24); s.rest(k, 0.34); },
  heavy(s) { s.mood('effort'); s.effort(0.6); s.reach('B', { R: { chest: [-26, -40, 54] }, L: { chest: [26, -40, 54] } }, { d: 0.24, shape: 'cup', palm: [0, 1, 0] }); s.c.hip.to(s.t, 9, 0.2); s.reach('B', { R: { chest: [-26, -18, 54] }, L: { chest: [26, -18, 54] } }, { d: 0.4, shape: 'cup', e: 'heavy', palm: [0, 1, 0] }); s.effort(0); s.c.hip.to(s.t, 0, 0.25); s.mood('happy'); s.rest('B', 0.34); },
  hot(s, k) { const g = SIDE[k]; s.mood('worry'); for (let i = 0; i < 3; i += 1) s.reach(k, { head: [g * (30 + (i % 2) * 16), -8, 40] }, { d: 0.13, shape: 'flat', fingers: [0, 1, 0], palm: [-g, 0, 0] }); s.rest(k, 0.34); s.mood('happy'); },
  cold(s) { s.mood('worry'); s.reach('B', { R: { chest: [24, 4, 46] }, L: { chest: [-24, 0, 40] } }, { d: 0.24, shape: 'flat' }); s.c.twist.bump(s.t, 0.6, 0.07, 9); s.c.hip.to(s.t, 6, 0.2); s.wait(0.6); s.c.hip.to(s.t, 0, 0.2); s.rest('B', 0.34); s.mood('happy'); },
  water(s, k) { const g = SIDE[k]; s.reach(k, { chest: [-g * 20, 26, 58] }, { d: 0.2, shape: 'flat', palm: [0, -1, 0] }); for (let i = 1; i <= 3; i += 1) s.reach(k, { chest: [g * (i * 26 - 20), 26 + (i % 2 ? 14 : -8), 54] }, { d: 0.18, shape: 'flat', arc: 0, palm: [0, -1, 0] }); s.rest(k, 0.34); },
  hear(s, k) { const g = SIDE[k]; s.look('class'); s.reach(k, { head: [g * 46, -4, 16] }, { d: 0.26, shape: 'cup', palm: [-g * 0.3, 0, 1], fingers: [0, 1, 0.2] }); s.c.lean.to(s.t, g * 0.1, 0.2).to(s.t + 0.5, 0, 0.3); s.wait(0.5); s.rest(k, 0.34); },
  count(s, k, n = 1) { const g = SIDE[k]; s.look('class'); s.reach(k, { chest: [g * 44, 52, 52] }, { d: 0.26, shape: ['one', 'one', 'two', 'three', 'four', 'five'][clamp(n, 1, 5)], fingers: [0, 1, 0.1], palm: [0, 0, 1], e: 'back' }); s.wait(0.55); s.rest(k, 0.34); },
  heart(s, k) { const g = SIDE[k]; void g; s.look('class').mood('happy'); s.reach(k, { chest: [-SIDE[k] * -6, 10, 36] }, { d: 0.28, shape: 'flat' }); s.c.bow.to(s.t, 0.1, 0.2).to(s.t + 0.4, 0, 0.3); s.wait(0.5); s.rest(k, 0.34); },
};
export const ACTIONS = Object.freeze([...ENTER, ...MANY, ...POINT, ...ASK, ...GONE].map((a) => a.id).concat(Object.keys(MARK).map((k) => `mark_${k}`), Object.keys(SAY).map((k) => `say_${k}`)));
export { goNear, near, sub, scale, len };

// ------------------------------------------------------------------ just talking: small, near the body, never over the board

const open1 = (s, k, x, y, d, hold) => { const sg = SIDE[k]; s.reach(k, { chest: [sg * x, y, 50] }, { d, shape: 'open', palm: [0, 0.8, 0.6], e: 'back' }); s.c.hip.bump(s.t - 0.1, 0.24, 2.4); s.wait(hold); s.rest(k, 0.42); };
export const TALK = [
  (s, k) => { s.look('class'); open1(s, k, 46, 2, 0.26, 0.4); },
  (s, k, T) => { if (T.focus) s.look([T.focus.x, T.focus.y, 10]); open1(s, k === 'R' ? 'L' : 'R', 44, 6, 0.26, 0.42); s.look('class'); },
  (s) => { s.look('class'); s.reach('B', { R: { chest: [-34, -8, 54] }, L: { chest: [34, -8, 54] } }, { d: 0.28, shape: 'open', palm: [0, 0.9, 0.5], e: 'back' }); s.nod(1, 0.07); s.wait(0.36); s.rest('B', 0.42); },
  (s, k) => { const sg = SIDE[k]; s.look('class'); s.c.lean.to(s.t, sg * 0.05, 0.3).to(s.t + 0.8, 0, 0.4); s.reach(k, { chest: [sg * 38, 22, 54] }, { d: 0.26, shape: 'pinch' }); for (let i = 0; i < 2; i += 1) { s.hand[k].p.to(s.t, { chest: [sg * 40, 12, 58] }, 0.12).to(s.t + 0.13, { chest: [sg * 38, 22, 54] }, 0.15); s.wait(0.28); } s.rest(k, 0.4); },
  (s) => { s.look('class'); s.nod(1, 0.09); s.c.roll.to(s.t, 0.07, 0.25).to(s.t + 0.7, 0, 0.35); s.wait(0.5); },
];
