// The movement IS the idea, third set: ratio, adding integers, triangles, the circle, area, slope. (see ./index.js)
import { SIDE } from '../pose.js';
import { INKS } from '../act.js';

// Number lines and graphs grow to the screen's right, as in the Omani books; written lines follow s.D.
const AX = 1;
const WOOD = '#B5793F'; const DARK = '#7A4A28'; const STEEL = '#C9D1D6'; const GOLD = '#E3B341'; const ORANGE = '#F2A65A'; const BLUE = '#5EC2C9';
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const neg = (v) => String(Math.round(v * 100) / 100).replace('-', '−');

/** These moves need the whole board: whatever an earlier move left there fades out. */
const fresh = (s) => { const old = [...s.objs.values()].filter((o) => o.show.at(s.t)); if (s.t > 0 && old.length) s.hide(old, 0.25); s.now = null; };
/** A drawn line: k 1 is there already, k 0 is still to be drawn with grow(). */
const ink = (s, pts, color = 'chalk', { w = 6, z = 0, k = 1, dash = false } = {}) => s.obj('ink', { pts, width: w, color: INKS[color] || color, dash, w: 10, h: 10 }, [0, 0, z], { k });
const grow = (s, o, d = 0.3, e = 'soft') => { o.c.k.to(s.t, 1, d, e); return o; };
const label = (s, src, at, size = 56, color = 'chalk') => s.text(src, at, { size, color, show: false });
/** A long arm toward something far: the finger points, the hand does not have to get there. */
const aim = (s, k, p, { d = 0.3, far = 92 } = {}) => {
  const c = [s.x, 128 + s.at('ground')]; const v = [p[0] - c[0], p[1] - c[1]]; const L = Math.hypot(...v) || 1; const f = [v[0] / L, v[1] / L];
  s.reach(k, [c[0] + SIDE[k] * 12 + f[0] * far, c[1] + f[1] * far, 84], { d, shape: 'point', e: 'back', fingers: [f[0], f[1], 0.05], async: true });
};
/** A number line on the floor under his feet. Gives X(v) and the numbers n[v]. */
const floorLine = (s, { from, to, u, size = 38 }) => {
  const X = (v) => AX * (v - (from + to) / 2) * u; const n = {}; ink(s, [[X(from) - AX * 22, -4], [X(to) + AX * 22, -4]], 'chalk', { w: 5, z: 60 });
  for (let v = from; v <= to; v += 1) { ink(s, [[X(v), -12], [X(v), 5]], v ? 'chalk' : 'sun', { w: v ? 4.4 : 6, z: 60 }); n[v] = s.text(neg(v), [X(v), -20, 60], { size }); }
  return { X, n };
};
/** «less than» between two written things: the wide side is toward the bigger one whichever way the line runs. */
const less = () => '<'; const more = () => '>'; // written the usual way: the line turns them when it runs right to left

export const TOPIC3 = [
  {
    id: 'two_hands_ratio', ar: 'يرفع يدينه بالنسبة', moment: 'topic', topic: 'ratio: constant ratio, growing gap', grades: '6-8', takes: 'a ratio p:q with p < q and three multipliers', demo: { p: 1, q: 2, k: [3, 5, 7] },
    run(s, { p, q, k }) {
      fresh(s); const D = s.D; const u = Math.min(16, 226 / (q * k[2])); const Y0 = 18; const X = 112; const Y = (v) => Y0 + v * u; const a = D < 0 ? 'L' : 'R'; const b = D < 0 ? 'R' : 'L'; const xa = -D * X; const xb = D * X; const H = (q * k[2] + 0.6) * u;
      for (const x of [xa, xb]) s.prop('pole', [x, Y0, 56], { w: 20, h: H, parts: [{ t: 'cyl', s: [4, 4, H], p: [0, H / 2, 0], c: WOOD }, { t: 'cyl', s: [20, 23, 9], p: [0, -9, 0], c: DARK }, ...seq(q * k[2] + 1, (i) => ({ t: 'box', s: [i % 5 ? 13 : 21, 2.4, 5], p: [0, i * u, 3], c: '#FFF7E3', line: 0 }))] });
      const main = s.line([String(p), ':', String(q)], { x: 0, y: 448, size: 92, color: 'sun' });
      // a thread runs from the first hand to the point that is p/q of the way up the second pole: it is level only while the ratio holds
      const bead = s.prop('bead', { fn: (t, env) => [xb, Y0 + ((env.grip(b)[1] - Y0) * p) / q, 64] }, { parts: [{ t: 'ball', s: [8], c: GOLD }], w: 16, h: 16 }); const ends = [{ hand: a, off: [0, 0, 4] }, bead]; const good = s.rope(...ends, { sag: 0, r: 2.6, color: INKS.mint }); const bad = s.rope(...ends, { sag: 0, r: 2.6, color: INKS.coral, show: false });
      const gx = xb + D * 82; const gap = s.rope({ fn: (t, env) => [gx, env.grip(a)[1], 56] }, { fn: (t, env) => [gx, env.grip(b)[1], 56] }, { stiff: true, r: 4.5, color: INKS.sky }); void gap;
      const tag = {}; const at = { [a]: { hand: a, off: [-D * 42, 4, 8] }, [b]: { hand: b, off: [D * 44, 4, 8] }, g: { fn: (t, env) => [gx + D * 30, (env.grip(a)[1] + env.grip(b)[1]) / 2, 56] } };
      const put = (w, v, c = 'chalk', dt = 0) => { if (tag[w]?.src === String(v)) { s.color(tag[w], c, dt); return; } if (tag[w]) s.hide(tag[w], 0.03, { dt }); tag[w] = s.text(v, at[w], { size: w === 'g' ? 46 : 60, color: c, show: false }); s.show(tag[w], 0.14, { dt }); };
      const lift = (va, vb, d, e = 'io') => { s.hand[a].p.to(s.t, [xa, Y(va), 72], d, e); s.hand[b].p.to(s.t, [xb, Y(vb), 72], d, e); put(a, va, 'chalk', d * 0.7); put(b, vb, 'chalk', d * 0.7); put('g', vb - va, 'sky', d * 0.7); s.wait(d); };
      const row = []; const pair = (i, va, vb, c) => { const l = s.line([String(va), ':', String(vb)], { x: D * (i - 1) * 190, y: 352, size: 66, color: c, show: false }); s.show(l, 0.22); row.push(l); return l; };
      s.enter(0); const [A0, B0] = [p * k[0], q * k[0]]; s.reach('B', { [a]: [xa, Y(A0), 72], [b]: [xb, Y(B0), 72] }, { d: s.t ? 0.35 : 0.01, shape: 'grip', stretch: 1.95 }); put(a, A0); put(b, B0); put('g', B0 - A0, 'sky');
      s.look(main).mood('happy'); s.wait(0.35); s.look(bead); pair(0, A0, B0, 'mint'); s.sfx('ding'); s.wait(0.5);
      // the slip: the same number of steps for both hands
      const [A1, B1, W1] = [p * k[1], q * k[1], q * k[0] + p * (k[1] - k[0])]; s.look('class').mood('sly'); s.pose({ hip: 5 }, 0.14); s.pose({ hip: 0 }, 0.3, { async: true }); s.sfx('slide'); lift(A1, W1, 0.42, 'back'); s.hide(good, 0.03); s.show(bad, 0.05, { from: 'fade' }); s.sfx('trip'); const w = pair(1, A1, W1, 'coral'); s.mood('oops');
      s.look({ hand: a }); s.wait(0.32); s.look({ hand: b }); s.wait(0.3); s.look(bead).mood('think'); s.pop(bead, 0.6, 0.4); const mid = label(s, neg((W1 * p) / q), [xb - D * 30, Y((W1 * p) / q) - 4, 70], 40, 'coral'); s.show(mid, 0.2); s.c.roll.to(s.t, -D * 0.16, 0.2); s.wait(0.6); s.c.roll.to(s.t, 0, 0.2);
      // only the second hand goes on, until the thread is level again
      s.hide(mid, 0.1); s.look({ hand: b }).mood('focus'); lift(A1, B1, 0.45, 'heavy'); s.hide(bad, 0.03); s.show(good, 0.05, { from: 'fade' }); s.sfx('ding'); s.hide(w, 0.12); row.pop(); pair(1, A1, B1, 'mint'); s.mood('happy'); s.wait(0.35);
      // one unit of the ratio at a time: the second hand always travels q while the first travels p
      s.stance(1.35, 0.2); for (let j = k[1] + 1; j <= k[2]; j += 1) { const last = j === k[2]; s.look({ hand: b }); if (last) { s.c.y.to(s.t, 11, 0.4); s.c.footR.to(s.t, 0.42, 0.3); s.c.footL.to(s.t, 0.42, 0.3); s.pose({ lean: D * 0.1, sq: 1.05 }, 0.4, { async: true }); s.mood('effort'); } lift(p * j, q * j, 0.42); s.sfx('tap'); s.wait(0.06); }
      pair(2, p * k[2], q * k[2], 'mint'); s.sfx('ding'); s.wait(0.3); s.look('class').mood('laugh'); s.wait(0.55);
      s.hide([...Object.values(tag), good, gap, bead], 0.16); s.c.y.to(s.t, 0, 0.2); s.c.footR.to(s.t, 0, 0.2); s.c.footL.to(s.t, 0, 0.2); s.feetHome(); s.rest('B', 0.4); s.straight(0.3, { async: true }); s.wait(0.25); s.look(main); for (const l of [main, ...row]) { s.pop(l, 0.2, 0.3); s.sfx('tap'); s.wait(0.13); } s.home({ mood: 'proud' });
    },
  },
  {
    id: 'walk_forward_back_add', ar: 'يمشي قدّام ويرجع ورا', moment: 'topic', topic: 'integers: add', grades: '6-8', takes: 'a + b (b positive) and c + d (d negative), all small', demo: { a: -3, b: 5, c: 4, d: -6 },
    run(s, { a, b, c, d }) {
      fresh(s); const vs = [a, a + b, c, c + d]; const from = Math.min(...vs) - 2; const to = Math.max(...vs) + 1; const u = Math.min(84, 1010 / (to - from)); const { X, n } = floorLine(s, { from, to, u }); const pm = (v) => (v < 0 ? `(${neg(v)})` : String(v));
      const mk = (p, q, y) => { const l = s.line([neg(p), '+', pm(q), '=', neg(p + q)], { x: 0, y, size: 84, show: false }); return l; }; const l1 = mk(a, b, 420); const l2 = mk(c, d, 326);
      // one step for each 1; the arrow on the floor grows under him
      const go = (p, q, col, y) => { const T = Math.abs(q) * (q > 0 ? 0.31 : 0.4); const e = X(p + q); const sg = Math.sign(q) * AX; const tr = ink(s, [[X(p), y], [e - sg * 8, y]], col, { w: 8, z: 104, k: 0 }); s.color(n[p], 'sun'); s.pop(n[p], 0.3, 0.3); grow(s, tr, T, 'lin'); seq(Math.abs(q), (i) => s.pop(n[p + Math.sign(q) * (i + 1)], 0.35, 0.24, ((i + 0.9) * T) / Math.abs(q))); s.walkOn(() => 0, e, { v: (Math.abs(q) * u) / T, face: q > 0 ? 0.85 : -0.85 }); grow(s, ink(s, [[e - sg * 26, y + 14], [e - sg * 5, y], [e - sg * 26, y - 14]], col, { w: 8, z: 104, k: 0 }), 0.15); s.color(n[p + q], col); s.sfx('tap'); };
      const done = (l) => { s.look(l); s.show(l.toks.slice(3), 0.22); s.color(l.toks[4], 'mint'); s.sfx('ding'); };
      s.enter(X(a), { face: 0 }); s.look(l1); s.show(l1.toks.slice(0, 3), 0.2); s.wait(0.4);
      // the plus sign has one job: toes toward the positive side
      const plus = l1.toks[1]; s.color(plus, 'sun'); s.pop(plus, 0.4, 0.4); s.sfx('ding'); s.wait(0.2); s.face(AX * 0.85, 0.3); s.look([X(a + 3), 20, 100]).mood('happy'); s.wait(0.4);
      if (a < 0 && a + b > 0) s.aside(-a * 0.31 - 0.2, () => s.c.y.bump(s.t, 0.28, 13)); for (const k of ['R', 'L']) s.reach(k, { chest: [AX * (k === 'R' ? 26 : 44), -26, 44] }, { d: 0.25, shape: 'fist', async: true }); go(a, b, 'mint', 18); s.rest('B', 0.25); s.wait(0.12); done(l1); s.mood('proud'); s.wait(0.5);
      // a new start; the sign is plus again, so he still faces the positive side
      s.look([X(c), 10, 100]); s.walk(X(c), { v: 'scurry', face: AX * 0.85, keepLook: true }); s.color(n[c], 'sun'); s.look(l2); s.show(l2.toks.slice(0, 3), 0.2); s.color(l2.toks[1], 'sun'); s.wait(0.35); s.color(l2.toks[2], 'coral'); s.pop(l2.toks[2], 0.25, 0.4); s.mood('surprise'); s.wait(0.3);
      s.look([s.x - AX * 220, 70, 20]).mood('worry'); s.pose({ twist: -AX * 0.3 }, 0.25); s.wait(0.2);
      const f = AX > 0 ? 'R' : 'L'; s.feet[f].to(s.t, [s.x - AX * u * 0.6, 8, 50], 0.18).to(s.t + 0.2, [s.x - AX * u * 0.75, 1, 50], 0.1).to(s.t + 0.34, { root: [SIDE[f] * 13, 0, 0] }, 0.16, 'io', 6); s.sfx('tip', 0.28); // the heel feels for the ground first
      s.reach('B', { R: { chest: [-66, 22, 20] }, L: { chest: [66, 22, 20] } }, { d: 0.3, shape: 'spread', async: true }); s.wait(0.46); s.c.lean.bump(s.t, Math.abs(d) * 0.4, 0.09, 0.9); s.mood('focus'); go(c, d, 'coral', 40); s.pose({ twist: 0 }, 0.2, { async: true }); s.rest('B', 0.35); s.wait(0.15); done(l2); s.mood('laugh'); s.wait(0.4); s.now = l2; s.home({ mood: 'proud' }); s.wait(0.3);
    },
  },
  {
    id: 'arms_that_cannot_meet', ar: 'يحاول يلاقي العودين', moment: 'topic', topic: 'triangles: the triangle inequality', grades: '7-9', takes: 'a base c, rods a and b too short for it, and a longer a2 that works (whole numbers)', demo: { c: 8, a: 3, b: 4, a2: 5 },
    run(s, { c, a, b, a2 }) {
      fresh(s); const D = s.D; const u = Math.min(46, 372 / c); const Y = 48; const yr = Y + 14; const half = (c * u) / 2; const xA = -D * half; const xB = D * half; const RA = Math.PI / 180; const kA = D < 0 ? 'L' : 'R'; const kB = D < 0 ? 'R' : 'L';
      s.prop('base', [0, Y, 6], { w: c * u, h: 14, parts: seq(c, (i) => ({ t: 'round', s: [u - 1.5, 13, 3, 24], p: [(i - (c - 1) / 2) * u, 0, 0], c: i % 2 ? '#C98F52' : WOOD })) }); for (const x of [-half + 22, half - 22]) s.prop('block', [x, (Y - 7) / 2, 0], { w: 18, h: Y - 7, d: 20, c: DARK }); s.text(c, [0, Y - 27, 24], { size: 46 });
      // rigid rods marked in ones and hinged at the ends of the base; his hands follow the tips, the rods never follow his strength
      const rod = (n, x, col, th, show = true) => { const g = x < 0 ? 1 : -1; const o = s.prop('rod', [x, yr, 6], { w: 20, h: 20, show, parts: [...seq(n, (i) => ({ t: 'round', s: [u - 1.5, 12, 4, 14], p: [(i + 0.5) * u, 0, 0], c: i % 2 ? col : '#FFF6E2' })), { t: 'cyl', s: [9, 9, 20], r: [Math.PI / 2, 0, 0], c: STEEL }] }); const ang = (q) => (g > 0 ? q : Math.PI - q); o.c.rot.v0 = ang(th * RA); o.turn = (q, d, e = 'io', dt = 0) => o.c.rot.to(s.t + dt, ang(q * RA), d, e);
        const on = (r, up = 0, z = 9) => ({ fn: (t, env) => { const p = env.obj(o.id, t); const q = o.c.rot.at(t); return [p[0] + Math.cos(q) * r - g * Math.sin(q) * up, p[1] + Math.sin(q) * r + g * Math.cos(q) * up, p[2] + z]; } }); o.tip = on(Math.min(n * u - 6, 232)); o.num = s.text(n, on((n * u) / 2, 32, 4), { size: 46, show }); return o; };
      const A = rod(a, xA, ORANGE, 66); const B = rod(b, xB, BLUE, 54); s.enter(0, { depth: 'behind' }); s.c.z.to(s.t, -44, s.t ? 0.4 : 0); s.reach('B', { [kA]: A.tip, [kB]: B.tip }, { d: s.t ? 0.35 : 0.01, shape: 'pinch', stretch: 1.95 }); s.look('class').mood('happy'); s.wait(0.45);
      // down and together: the nearest the tips can ever get is flat on the base
      s.look([0, Y + 60, 0]).mood('focus'); A.turn(24, 0.55); B.turn(20, 0.55); s.sfx('creak'); s.wait(0.65); s.mood('effort').effort(0.8); s.pose({ hip: 12, sq: 0.95 }, 0.4, { async: true }); A.turn(0, 0.5, 'heavy'); B.turn(0, 0.5, 'heavy'); s.wait(0.5); s.sfx('knock'); s.wait(0.2);
      const rest = c - a - b; const gx = xA + D * (a + rest / 2) * u; const hole = s.prop('hole', [gx, Y + 0.5, 8], { w: rest * u, h: 15, show: false, parts: [{ t: 'round', s: [rest * u - 2, 15, 3, 25], c: '#FF8A73' }] }); s.show(hole, 0.22); s.sfx('trip'); s.effort(0).mood('worry');
      const reachIn = (k, x) => s.reach(k, [x, yr + 14, 24], { d: 0.2, shape: 'point', fingers: [Math.sign(gx - x) || 1, -0.25, 0.2], async: true }); reachIn(kA, gx - D * (rest * u) * 0.34); reachIn(kB, gx + D * (rest * u) * 0.34); s.look(hole); s.wait(0.24); for (let i = 0; i < 3; i += 1) { for (const [k, g] of [[kA, D], [kB, -D]]) s.hand[k].p.to(s.t, [gx - g * rest * u * 0.2, yr + 16, 24], 0.09).to(s.t + 0.1, [gx - g * rest * u * 0.36, yr + 13, 24], 0.09); s.wait(0.2); }
      const l1 = s.line([String(a), '+', String(b), less(s), String(c)], { x: 0, y: 330, size: 88, show: false }); s.show(l1, 0.24); s.color(l1.toks[3], 'coral'); s.look('class').mood('oops'); s.c.roll.to(s.t, 0.14, 0.2); s.wait(0.75); s.c.roll.to(s.t, 0, 0.2);
      // the short rod goes under the table and a longer one comes up
      s.look(A).mood('sly'); s.reach(kA, A.tip, { d: 0.16, shape: 'pinch' }); s.moveLine(l1, { y: 420, k: 0.8 }, 0.35); s.hide(A.num, 0.1); s.hide(hole, 0.15); s.pose({ hip: 36, bow: 0.35 }, 0.32, { async: true }); A.turn(40, 0.3); A.pos.to(s.t, [xA, -10, -24], 0.3); s.hide(A, 0.06, { dt: 0.28 }); s.sfx('drag'); s.wait(0.34);
      const C = rod(a2, xA, '#7BE3B0', 40, false); C.pos.r0 = [xA, -10, -24]; s.show(C, 0.06, { from: 'fade' }); s.hand[kA].p.to(s.t, C.tip, 0.05); s.wait(0.08); C.pos.to(s.t, [xA, yr, 6], 0.32); C.turn(58, 0.34); s.pose({ hip: 0, bow: 0, sq: 1 }, 0.34, { async: true }); s.reach(kB, B.tip, { d: 0.28, shape: 'pinch', async: true }); s.wait(0.32); s.sfx('place'); s.show(C.num, 0.2); B.turn(62, 0.35); s.mood('happy'); s.look(C.num); s.wait(0.4);
      const deg = (p, q) => Math.acos((p * p + c * c - q * q) / (2 * p * c)) / RA; const [tA, tB] = [deg(a2, b), deg(b, a2)]; const top = [xA + D * Math.cos(tA * RA) * a2 * u, yr + Math.sin(tA * RA) * a2 * u]; s.look([...top, 0]).mood('focus'); C.turn(tA, 0.6); B.turn(tB, 0.6); s.wait(0.6);
      const pin = s.prop('pin', [...top, 14], { w: 18, h: 18, show: false, parts: [{ t: 'ball', s: [9], c: GOLD }] }); s.show(pin, 0.2); s.sfx('ding'); s.burst(top, { r: 60 }); s.mood('surprise'); s.wait(0.22);
      // he lets go very slowly: it stands by itself
      for (const [k, g] of [['R', -1], ['L', 1]]) { s.reach(k, [top[0] + g * 62, top[1] + 26, 0], { d: 0.45, shape: 'open', async: true }); } s.wait(0.6); const l2 = s.line([String(a2), '+', String(b), more(s), String(c)], { x: 0, y: 330, size: 88, show: false }); s.show(l2, 0.24); s.color(l2.toks[3], 'mint'); s.look('class').mood('laugh'); s.wait(0.35);
      s.rest('B', 0.3); s.mood('sly'); s.walk(D * (half + 74), { face: -D * 0.4 }); s.look(pin).mood('proud'); s.wait(0.35); s.home({ mood: 'proud' }); s.wait(0.2);
    },
  },
  {
    id: 'roll_out_the_wheel', ar: 'يدحرج العجلة ويقيس', moment: 'topic', topic: 'circle: circumference', grades: '6-8', takes: 'nothing: true for every circle (π ≈ 3.14)', demo: { left: '0.14', pi: '3.14' },
    run(s, { left, pi }) {
      fresh(s); const R = 84; const d = 2 * R; const C = Math.PI * d; const x0 = -300; const x1 = x0 + C; const back = R + 32; const T = 2;
      const w = s.prop('wheel', [x0, R, 60], { w: d, h: d, parts: [{ t: 'torus', s: [R - 6, 6], c: WOOD }, { t: 'round', s: [9, d - 14, 3, 6], c: GOLD }, { t: 'round', s: [d - 14, 5, 2, 5], c: DARK }, { t: 'cyl', s: [12, 12, 14], r: [Math.PI / 2, 0, 0], c: DARK }, { t: 'ball', s: [9], p: [0, -R + 5, 5], c: '#FF8A73' }] });
      const dot = { fn: (t, env) => { const p = env.obj(w.id, t); const a = w.c.rot.at(t); return [p[0] + Math.sin(a) * (R - 5), p[1] - Math.cos(a) * (R - 5), 70]; } };
      s.enter(x0 - back, { face: 0.7 }); s.look(dot).mood('sly'); s.wait(0.3); s.reach('L', { obj: w.id, off: [-58, 60, 6] }, { d: 0.28, shape: 'flat', fingers: [0.6, 0.5, 0.3] }); s.pose({ lean: -0.12, hip: 6 }, 0.2); s.pose({ lean: 0.16, hip: 0 }, 0.12, { async: true });
      // no slipping: the way it goes and the way it turns grow by the same amount on every frame
      const line = ink(s, [[x0, 3], [x1, 3]], 'coral', { w: 8, z: 92, k: 0 }); w.pos.to(s.t, [x1, R, 60], T, 'lin'); w.c.rot.to(s.t, -2 * Math.PI, T, 'lin'); grow(s, line, T, 'lin'); s.sfx('slide'); s.mood('happy'); s.c.roll.to(s.t, -0.26, T * 0.28).to(s.t + T * 0.28, 0.1, T * 0.24).to(s.t + T * 0.52, 0.3, T * 0.24).to(s.t + T * 0.76, 0, T * 0.24); s.c.bow.to(s.t + T * 0.55, 0.3, T * 0.4);
      s.walkOn(() => 0, x1 - back, { v: C / T, face: 0.85 }); s.t -= 0.02; s.feet.L.to(s.t, [x1 - 40, 7, 84], 0.14, 'out', 12); s.sfx('knock', 0.1); s.puff(x1, 0, { s: 0.7 }); s.look(dot).mood('surprise'); s.pose({ lean: 0.1, bow: 0.2 }, 0.2); s.wait(0.25); s.foot('L', 0, 0.2);
      // its own diameter falls out of the wheel and lies down along the line, then turns over, end on end
      s.look([x1, R, 90]).mood('sly'); const stick = s.prop('stick', [x1, R, 96], { w: d, h: 14, show: false, parts: [{ t: 'round', s: [11, d, 4, 10], c: GOLD }] }); s.show(stick, 0.2); s.sfx('pop'); s.reach('L', { obj: stick.id, off: [0, 0, 8] }, { d: 0.24, shape: 'grip', stretch: 1.8 });
      const over = (px, f0, D, e) => { const f1 = Math.PI; stick.pos.to(s.t, [px - R, 12, 96], D, e, 0, (u) => { const f = f0 + (f1 - f0) * u; return [px + Math.cos(f) * R, 12 + Math.sin(f) * R , 96]; }); stick.c.rot.to(s.t, f0 - Math.PI / 2, 0).to(s.t, f1 - Math.PI / 2, D, e); };
      const lay = (i) => { const m = x1 - (i + 0.5) * d; const o = s.prop('piece', [m, 12, 90], { w: d, h: 12, show: false, parts: [{ t: 'round', s: [d - 3, 11, 4, 8], c: i % 2 ? BLUE : ORANGE }] }); s.show(o, 0.01, { from: 'none' }); s.pop(o, 0.06, 0.2); s.sfx('knock'); const n = label(s, i + 1, [m, -19, 96], 46, 'sun'); s.show(n, 0.2); };
      s.look(stick).mood('focus'); over(x1, Math.PI / 2, 0.36, 'in'); s.pose({ hip: 16, bow: 0.42, lean: 0 }, 0.36, { async: true }); s.c.x.to(s.t, x1 - R - 8, 0.36); s.foot('R', 0.05, 0.2); s.foot('L', 0.2, 0.2); s.wait(0.36); lay(0); s.wait(0.12);
      for (const i of [1, 2]) { s.par(() => { s.pose({ hip: 4, bow: 0.2 }, 0.3, { async: true }); s.walk(x1 - (i + 0.5) * d - 6, { v: 'scurry', keepLook: true, face: -0.3 }); }, () => { s.wait(0.05); over(x1 - i * d, 0, 0.66, 'soft'); s.wait(0.66); }); s.pose({ hip: 14, bow: 0.4 }, 0.12, { async: true }); lay(i); }
      s.hide(stick, 0.08); s.rest('L', 0.3); const gx = x0 + (C - 3 * d) / 2; const g = C - 3 * d; s.look([gx, 10, 90]).mood('surprise'); s.reach('R', [gx, 30, 100], { d: 0.26, shape: 'pinch', stretch: 1.8, fingers: [-0.3, -1, 0.1] }); const bit = s.prop('bit', [gx, 12, 92], { w: g, h: 12, show: false, parts: [{ t: 'round', s: [g - 2, 12, 3, 9], c: '#7BE3B0' }] }); s.show(bit, 0.24); s.sfx('pop'); s.show(label(s, left, [gx - 14, -19, 96], 38, 'mint'), 0.22); s.wait(0.2);
      s.straight(0.26, { async: true }); s.reach('R', { head: [-46, -6, 50] }, { d: 0.26, shape: 'pinch', fingers: [0, 1, 0.2] }); s.look({ hand: 'R' }).mood('sly'); s.say('3 مرات وشوي!', { d: 1 }); s.wait(0.55); s.look('class'); s.wait(0.4); s.rest('R', 0.3);
      const f = s.line(s.D < 0 ? ['المحيط', '=', 'π', '×', 'القطر'] : ['C', '=', 'π', '×', 'd'], { x: -20, y: 400, size: 84, show: false }); s.show(f, 0.24); s.color(f.toks[2], 'sun'); s.color(f.toks[0], 'coral'); s.sfx('ding'); s.walk(x0 - 88, { face: 0.4, keepLook: true }); s.look(f).mood('happy'); s.t -= 0.5; const a = s.line(['π', '≈', pi], { x: -20, y: 306, size: 60, show: false }); s.show(a, 0.22); s.color(a.toks, 'sun'); s.now = f; s.wait(0.75); s.home({ mood: 'proud' }); s.wait(0.25);
    },
  },
  {
    id: 'lean_the_board_stack', ar: 'يميّل رصة الألواح', moment: 'topic', topic: 'area: a parallelogram keeps base times height', grades: '6-8', takes: 'a rectangle w by h (h boards of w), a push of `by`, and the slanted side it makes (by, h, side: a right triangle)', demo: { w: 6, h: 4, by: 3, side: 5 },
    run(s, { w, h, by, side }) {
      fresh(s); const P = s.D; const u = Math.min(35, 140 / h); const W = w * u; const H = h * u; const M = by * u; const xb = (-P * M) / 2; const m = 6; const N = h * m; const t1 = u / m; const cs = [ORANGE, BLUE, '#FFC93C', '#E79AB5', '#8FD3FF', '#FF8A73'];
      const sheets = seq(N, (j) => s.prop('sheet', [xb, (j + 0.5) * t1, 0], { w: W, h: t1, parts: [{ t: 'box', s: [W, t1 - 0.5, 40], c: cs[Math.floor(j / m) % cs.length], line: 0 }, ...seq(w - 1, (i) => ({ t: 'box', s: [1.6, t1, 1], p: [(i + 1 - w / 2) * u, 0, 20.4], c: '#2a3b40', line: 0 })), ...(j % m ? [] : [{ t: 'box', s: [W, 1.5, 1], p: [0, -t1 / 2, 20.6], c: '#2a3b40', line: 0 }])] }));
      const l = s.line([String(w), '×', String(h), '=', String(w * h)], { x: 0, y: 330, size: 88 }); s.text(w, [xb, -19, 40], { size: 46 }); const h0 = s.text(h, [xb - P * (W / 2 + 30), H / 2, 10], { size: 46 }); const k = P < 0 ? 'R' : 'L'; const o = k === 'R' ? 'L' : 'R'; const top = sheets[N - 1];
      s.enter(xb - P * 34, { depth: 'behind' }); const hold = (q) => ({ obj: top.id, off: [-P * 34 + SIDE[q] * 40, 9, 8] }); s.look(l).mood('happy'); for (let i = 0; i < 2; i += 1) { s.reach('B', { R: { obj: top.id, off: [-P * 34 - 40, 9 + (i ? 26 : 0), 8] }, L: { obj: top.id, off: [-P * 34 + 40, 9 + (i ? 26 : 0), 8] } }, { d: i ? 0.13 : 0.28, shape: 'flat', palm: [0, -1, 0], fingers: [0, 0, 1], stretch: 1.6 }); } s.reach('B', { R: hold('R'), L: hold('L') }, { d: 0.1, shape: 'flat', e: 'in' }); s.sfx('knock'); s.look('class'); s.wait(0.25);
      // the boards slide on each other: the bottom one stays, each one above goes a little further
      s.look(top).mood('effort').effort(0.9); s.stance(1.7, 0.2, { lead: -P * 20 }); s.pose({ lean: P * 0.2, hip: 10 }, 0.35); s.sfx('creak'); s.wait(0.18); s.effort(0).mood('surprise'); const T = 0.42; sheets.forEach((q, j) => q.pos.to(s.t, [xb + (P * M * Math.floor(j / m)) / (h - 1), (j + 0.5) * t1, 0], T, 'io')); s.sfx('slide'); s.c.x.to(s.t + 0.03, xb - P * 34 + P * M, T); s.foot(k, 0.02, 0.2); s.foot(o, 0.18, 0.24); s.pose({ lean: P * 0.34 }, T * 0.8);
      const xt = xb + P * (M + W / 2); const xe = xb + (P * W) / 2; s.reach(k, [xt + P * 6, H - 24, 18], { d: 0.16, shape: 'hold', palm: [-P, 0, 0], stretch: 1.9 }); s.sfx('grab'); s.pose({ lean: -P * 0.12, hip: 14 }, 0.18, { e: 'out' }); s.wait(0.12); s.mood('oops'); s.look('class'); s.hide(h0, 0.15); s.wait(0.4); s.straight(0.25, { async: true });
      // thinner and thinner sheets: the steps on the edge become a straight side
      s.look([xt - (P * M) / 2, H / 2, 20]).mood('sly'); s.shape(k, 'thumb'); s.hand[k].p.to(s.t, [xe + P * M * 0.42 + P * 14, H * 0.42, 22], 0.55, 'soft'); sheets.forEach((q, j) => q.pos.to(s.t + ((N - 1 - j) / N) * 0.5, [xb + (P * M * j) / (N - 1), (j + 0.5) * t1, 0], 0.12, 'back')); for (let i = 0; i < 5; i += 1) s.sfx('cloth', i * 0.11); s.pose({ hip: 14, lean: P * 0.12 }, 0.5); s.wait(0.14); s.pose({ hip: 0, lean: 0 }, 0.25, { async: true });
      // straight down is still the old height; along the slope is longer, and it does not count
      s.reach(k, [xt + P * 2, H + 8, 24], { d: 0.3, shape: 'pinch', stretch: 1.9 }); s.mood('focus'); const lead = s.prop('lead', [xt, H - 16, 24], { w: 18, h: 24, parts: [{ t: 'cone', s: [9, 22], r: [Math.PI, 0, 0], c: STEEL }], show: false }); const cord = s.rope([xt, H + 4, 24], lead, { sag: 0, r: 2, color: '#FFF6E2', show: false }); s.show([lead, cord], 0.08, { from: 'fade' }); s.look(lead); s.move(lead, { y: 12 }, 0.34, { e: 'in' }); s.wait(0.34); s.sfx('tap'); const n4 = label(s, h, [xt + P * 30, H / 2, 24], 56, 'mint'); s.show(n4, 0.22); s.color(l.toks[2], 'mint'); s.pop([n4, l.toks[2]], 0.3, 0.4, 0.2); s.sfx('ding', 0.2); s.wait(0.55);
      const tape = grow(s, ink(s, [[xe + P * 3, 2], [xt + P * 3, H]], 'coral', { w: 6, z: 26, k: 0 }), 0.4); void tape; s.sfx('drag'); s.look([xe + (P * M) / 2, H / 2, 20]); s.wait(0.36); const n5 = label(s, side, [xe + P * M * 0.68, H * 0.3, 28], 44, 'coral'); s.show(n5, 0.2); s.mood('think'); s.wait(0.35); s.look('class'); s.shakeHead(2); s.color([n5, tape], 'dim', 0.25); s.wait(0.5); s.rest('B', 0.35);
      let q0 = null; s.mood('happy'); for (let i = 0; i < h; i += 1) { const p = [xb + (P * M * (i + 0.5)) / h, (i + 0.5) * u - 2, 26]; const q = label(s, w * (i + 1), p, 36); s.look(p); s.c.nod.bump(s.t, 0.18, 0.14); s.show(q, 0.16); s.sfx('tap'); if (i === h - 1) q0 = q; s.wait(0.24); }
      s.color([q0, l.toks[4]], 'mint'); s.pop([q0, l.toks[4]], 0.25, 0.4); s.sfx('ding'); s.look(l).mood('proud'); s.wait(0.3); s.home({ mood: 'proud' }); s.wait(0.25);
    },
  },
  {
    id: 'one_across_then_climb', ar: 'يخطي واحد ويطلع الميل', moment: 'topic', topic: 'functions: slope is the rise for each 1 across', grades: '8-10', takes: 'y = mx + b, m a whole number 2 to 3, b ≥ 1', demo: { m: 2, b: 1 },
    run(s, { m, b }) {
      fresh(s); const ux = 112; const uy = 88 / m; const X = (v) => -176 + v * ux; const Y = (v) => v * uy; const f = (x) => m * x + b; const hi = f(2.55);
      const bar = (x0, y0, x1, y1, w, c) => ({ t: 'box', s: [x1 - x0 + w, y1 - y0 + w, 1], p: [(x0 + x1) / 2, (y0 + y1) / 2, 0], c, flat: true, line: 0 }); // thin boxes: a grid drawn as ink is thousands of dots
      s.prop('grid', [0, 0, -6], { parts: [...seq(Math.floor(hi + 0.4), (i) => bar(X(0), Y(i + 1), X(2.7), Y(i + 1), 2, '#4d7f80')), ...[1, 2].map((v) => bar(X(v), 0, X(v), Y(hi), 2, '#4d7f80')), bar(X(-0.5), 0, X(2.8), 0, 5, INKS.chalk), bar(X(0), -6, X(0), Y(hi) + 14, 5, INKS.chalk)] });
      for (const v of [0, 1, 2]) s.text(String(v), [X(v) + (v ? 0 : 14), -20, 0], { size: 36 }); for (let v = 0; v <= 2; v += 1) s.text(String(f(v)), [X(0) - 60, Y(f(v)), 0], { size: 36 }); ink(s, [[X(-0.4), Y(f(-0.4))], [X(2.55), Y(hi)]], 'sun', { w: 8, z: -2 });
      const eq = s.line(['y', '=', String(m), 'x', '+', String(b)], { x: X(0) - 190, y: 424, size: 84 }); for (const q of eq.toks.slice(3)) q.pos.r0[0] -= s.D * 12; const M = eq.toks[2]; const g0 = Y(b); s.prop('block', [X(0), g0 / 2 - 2, 60], { w: 50, h: g0 - 4, d: 46, c: DARK });
      s.c.ground.to(s.t, g0, s.t ? 0.3 : 0); s.enter(X(0), { face: 0.75 }); const pt = (v) => { const o = s.prop('point', [X(v), Y(f(v)), 96], { w: 16, h: 16, show: false, parts: [{ t: 'ball', s: [8], c: '#7BE3B0' }] }); s.show(o, 0.22); s.sfx('ding'); }; pt(0); s.look([X(1), Y(f(1)), 0]).mood('happy'); s.wait(0.35);
      // too far: no plank under the toe, so back to exactly 1
      s.mood('sly'); s.look([X(1.4), g0, 90]); s.feet.L.to(s.t, [X(1.32), g0 - 4, 70], 0.3, 'io', 26); s.c.x.to(s.t + 0.05, X(0.34), 0.3); s.pose({ lean: 0.2 }, 0.3); s.feet.L.to(s.t, [X(1.32), g0 - 24, 70], 0.1, 'in'); s.mood('oops'); s.sfx('trip'); s.reach('B', { R: { chest: [-70, 60, 10] }, L: { chest: [66, 34, 30] } }, { d: 0.16, shape: 'spread', async: true }); s.c.lean.bump(s.t, 0.5, 0.13, 3); s.wait(0.42); s.feet.L.to(s.t, { root: [13, 0, 0] }, 0.24, 'io', 14); s.c.x.to(s.t, X(0), 0.24); s.pose({ lean: 0 }, 0.24); s.rest('B', 0.25); s.look('class'); s.wait(0.2);
      const across = (v) => { const g = Y(f(v)); const p = s.prop('plank', [X(v) + ux / 2, g - 7, 60], { w: ux, h: 9, c: '#8FD3FF', show: false }); s.look([X(v + 1), g, 80]).mood('focus'); s.show(p, 0.2); s.sfx('place'); s.wait(0.1); s.feet.L.to(s.t, [X(v + 1) + 13, g, 64], 0.3, 'io', 16); s.c.x.to(s.t + 0.1, X(v + 1), 0.34); s.c.hip.bump(s.t + 0.05, 0.4, 7); s.feet.R.to(s.t + 0.26, { root: [-13, 0, 0] }, 0.24, 'io', 12); s.feet.L.to(s.t + 0.46, { root: [13, 0, 0] }, 0); s.sfx('step', 0.3); s.wait(0.32); const n = label(s, '1', [X(v) + ux / 2, g - 34, 60], 46, 'sky'); s.show(n, 0.2); s.wait(0.2); return n; };
      const climb = (v) => { const g = Y(f(v)); const h = Y(m); const x = X(v + 1); const lad = s.prop('rungs', [x, g, 44], { w: 56, h, show: false, parts: [...[-24, 24].map((q) => ({ t: 'box', s: [5, h, 6], p: [q, h / 2, 0], c: WOOD })), ...seq(m, (i) => ({ t: 'round', s: [58, 8, 3, 34], p: [0, (i + 1) * uy - 5, 12], c: '#FFC93C' }))] }); s.show(lad, 0.18); s.sfx('knock'); s.face(0.35, 0.2); s.wait(0.1); let n = null;
        for (let i = 1; i <= m; i += 1) { const y = g + i * uy; s.look([x + 30, y, 100]); s.reach(i % 2 ? 'L' : 'R', [x + (i % 2 ? 26 : -26), y + 96, 74], { d: 0.16, shape: 'grip', async: true }); s.feet[i % 2 ? 'R' : 'L'].to(s.t, [x + (i % 2 ? -13 : 13), y, 64], 0.18, 'io', 8); s.c.ground.to(s.t + 0.08, y, 0.26, 'heavy'); s.feet[i % 2 ? 'L' : 'R'].to(s.t + 0.16, [x + (i % 2 ? 13 : -13), y, 64], 0.18, 'io', 6); s.c.hip.bump(s.t, 0.3, 6); s.sfx('tap', 0.3); if (n) s.hide(n, 0.03, { dt: 0.24 }); n = label(s, i, v ? [x + 62, g + h / 2, 70] : [x - 52, g + 26, 70], 50, 'sun'); s.show(n, 0.16, { dt: 0.24 }); s.wait(0.36); }
        for (const [k, q] of [['R', -13], ['L', 13]]) s.feet[k].to(s.t, { root: [q, 0, 0] }, 0); s.rest('B', 0.24); pt(v + 1); s.pop(M, 0.2, 0.3); s.mood('happy'); s.wait(0.12); return n; };
      across(0); const r1 = climb(0); across(1); const r2 = climb(1);
      // the same number, in the equation and on the steps, at the same moment
      s.face(0, 0.2); aim(s, 'R', s.posOf(M)); s.reach('L', [X(2) + 62, Y(f(2)) + 44, 84], { d: 0.3, shape: 'point', e: 'back', fingers: [0, -1, 0.1], stretch: 1.6, async: true }); s.color([M, r1, r2], 'mint', 0.3); s.pop([M, r1, r2], 0.4, 0.45, 0.3); s.sfx('ding', 0.3); s.look(M); s.wait(0.55); s.look('class').mood('proud'); s.wait(0.5); s.rest('B', 0.25); s.look([X(2) + 170, 0, 90]).mood('sly'); s.wait(0.2);
      s.jump({ to: X(2) + 170, land: 0, hold: 0.16 }); s.air[s.air.length - 1].h = 26; s.home({ mood: 'laugh' }); s.wait(0.25);
    },
  },
];
