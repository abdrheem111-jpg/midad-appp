// The movement IS the idea, second set: one body move for each big idea of school maths, grades 2 to 12. (see ./index.js)
import { SIDE } from '../pose.js';
import { INKS } from '../act.js';

// Number lines and graphs grow to the screen's right, as in the Omani books and in the app's own number line (live-scenes.js).
// Written lines of maths follow s.D as everywhere else.
const AX = 1;
const RAD = Math.PI / 180;
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const neg = (v) => String(Math.round(v * 100) / 100).replace('-', '−');

/** These moves need the whole board: whatever an earlier move left there fades out. */
const fresh = (s) => { const old = [...s.objs.values()].filter((o) => o.show.at(s.t)); if (s.t > 0 && old.length) s.hide(old, 0.25); s.now = null; };
/** A drawn line: k 1 is there already, k 0 is still to be drawn with grow(). */
const ink = (s, pts, color = 'chalk', { w = 6, z = 0, k = 1, dash = false } = {}) => s.obj('ink', { pts, width: w, color: INKS[color] || color, dash, w: 10, h: 10 }, [0, 0, z], { k });
const grow = (s, o, d = 0.3, e = 'soft') => { o.c.k.to(s.t, 1, d, e); return o; };
const label = (s, src, at, size = 56, color = 'chalk') => s.text(src, at, { size, color, show: false });
/** A flat coloured patch (an area). pts round its own origin. */
const patch = (s, pts, c, at = [0, 0, -4], { a = 0.6, show = true, ch = {} } = {}) => s.prop('patch', at, { parts: [{ t: 'poly', s: pts, d: 1, c: INKS[c] || c, flat: true, a, line: 0 }], w: 10, h: 10, show, ch });
/** A long arm toward something far: the finger points, the hand does not have to get there. */
const aim = (s, k, p, { d = 0.28, far = 92, lift = 0 } = {}) => {
  const c = [s.x, 128 + s.at('ground')]; const v = [p[0] - c[0], p[1] - c[1]]; const L = Math.hypot(...v) || 1; const f = [v[0] / L, v[1] / L];
  s.look(p); s.reach(k, [c[0] + SIDE[k] * 12 + f[0] * far, c[1] + f[1] * far + lift, 84], { d, wind: 0.1, shape: 'point', e: 'back', fingers: [f[0], f[1], 0.05], async: true }); s.wait(d + 0.1);
};
/** A number line on the floor under his feet. Gives X(v) and the numbers n[v]. */
const floorLine = (s, { from, to, u, at = 0, every = 1, nums = null, size = 38 }) => {
  const X = (v) => at + AX * (v - (from + to) / 2) * u; const n = {}; ink(s, [[X(from) - AX * 22, -4], [X(to) + AX * 22, -4]], 'chalk', { w: 5, z: 60 });
  for (let i = 0; i <= Math.round((to - from) / every); i += 1) { const v = Math.round((from + i * every) * 1000) / 1000; const big = !nums || nums.includes(v); ink(s, [[X(v), big ? -12 : -8], [X(v), big ? 5 : 0]], 'chalk', { w: big ? 5 : 3.4, z: 60 }); if (big) n[v] = s.text(neg(v), [X(v), -20, 60], { size }); }
  return { X, n };
};

export const TOPIC2 = [
  {
    id: 'turn_then_backstep', ar: 'يلف ويمشي ورا', moment: 'topic', topic: 'integers: subtract a negative', grades: '6-8', takes: 'a − (−b), small whole a and b', demo: { a: 3, b: 2 },
    run(s, { a, b }) {
      fresh(s); const { X, n } = floorLine(s, { from: a - b - 2, to: a + b + 1, u: 92 }); const l = s.line([String(a), '−', `(−${b})`, '=', String(a + b)], { y: 420, x: 0, size: 100, show: false }); const [A, op, B, eq, ans] = l.toks; s.show([A, op, B], 0.2);
      s.enter(X(a), { face: AX }); s.look([X(a + 3), 20, 90]).mood('happy'); s.color(n[a], 'sun'); s.pop(n[a], 0.3); s.wait(0.45);
      // the first minus has one job: it turns him to face the other way
      s.look(op).mood('surprise'); s.color(op, 'coral'); s.pop(op, 0.4, 0.4); s.sfx('ding'); s.wait(0.35); s.pose({ hip: 8, sq: 0.94 }, 0.14); s.c.y.bump(s.t, 0.34, 16); s.sfx('whoosh'); s.face(-AX, 0.34); s.pose({ hip: 0, sq: 1 }, 0.3, { async: true }); s.look([X(a - b), 10, 90]); s.wait(0.42);
      // he is about to go forward (that would be a − b) and stops with his foot in the air
      const k = AX > 0 ? 'R' : 'L'; s.mood('focus'); s.feet[k].to(s.t, [X(a) - AX * 52, 22, 66], 0.26); s.pose({ lean: -AX * 0.16 }, 0.26); const go = grow(s, ink(s, seq(17, (i) => [X(a) + (X(a - b) - X(a)) * (i / 16), 14 + 60 * (i / 8) * (2 - i / 8) * 0.55]), 'dim', { w: 4, k: 0, dash: true }), 0.25); s.wait(0.15);
      s.look(B).mood('oops'); s.color(B, 'sun'); s.pop(B, 0.25, 0.4); s.sfx('ahem'); s.wait(0.42); s.hide(go, 0.2); s.foot(k, 0, 0.2); s.pose({ lean: 0 }, 0.25, { async: true });
      // the second minus has its own job: the steps go backward
      s.mood('sly'); s.reach(AX > 0 ? 'L' : 'R', { chest: [AX * 66, 34, 24] }, { d: 0.26, shape: 'thumb', async: true, fingers: [AX, 0.2, 0.2] }); s.look('class'); s.wait(0.5);
      for (let i = 1; i <= b; i += 1) { s.look([X(a + i) + AX * 70, 10, 100]).mood('focus'); const x0 = s.x; grow(s, ink(s, seq(15, (j) => { const u = j / 14; return [x0 + (X(a + i) - x0) * u, 10 + 88 * u * (1 - u)]; }), 'mint', { w: 6, z: 100, k: 0 }), 0.6); s.walk(X(a + i), { back: true, v: 'stroll', face: -AX }); s.color(n[a + i], 'mint'); s.pop(n[a + i], 0.35, 0.35); s.sfx('tap'); if (i < b) s.wait(0.05); }
      s.rest('B', 0.3); s.look([X(a + b), -20, 130]).mood('surprise'); s.wait(0.4); s.show([eq, ans], 0.25); s.color(ans, 'mint'); s.sfx('ding'); s.become(l.toks); const l2 = s.line([String(a), '+', String(b), '=', String(a + b)], { y: 316, x: 0, size: 72, show: false, colors: { [a + b]: 'mint' } }); s.show(l2, 0.25, { dt: 0.25 }); s.now = l; s.face(0, 0.35); s.look('class').mood('laugh'); s.nod(2); s.wait(0.9);
    },
  },
  {
    id: 'carry_the_gap_pole', ar: 'يمشّي الفرق بالعصا', moment: 'topic', topic: 'subtraction: constant difference', grades: '3-5', takes: 'a − b and a small shift that makes b easy', demo: { a: 43, b: 28, shift: 2 },
    run(s, { a, b, shift }) {
      fresh(s); const d = a - b; const u = Math.min(28, 600 / (d + shift + 4)); const mid = (a + b) / 2; const { X, n } = floorLine(s, { from: b - 2, to: a + shift + 2, u, nums: [b, b + shift, a, a + shift] }); const [b2, a2] = [n[b + shift], n[a + shift]]; for (const q of [b2, a2]) q.c.op.v0 = 0;
      const l = s.line([String(a), '−', String(b), '=', String(d)], { y: 404, size: 92, x: 0, show: false }); s.show(l.toks.slice(0, 3), 0.2); s.color([n[a], n[b], l.toks[0], l.toks[2]], 'sun');
      // a stiff pole with two feet: its length is the difference, and it never changes
      const half = (d * u) / 2; const H = 64; const pole = s.prop('pole', [X(mid), H, 100], { w: 120, h: 20, parts: [{ t: 'cyl', s: [6, 6, half * 2], r: [0, 0, Math.PI / 2], c: '#B5793F' }, ...[-1, 1].flatMap((q) => [{ t: 'cyl', s: [4.4, 4.4, 75], p: [q * half, -31, -20], r: [0.56, 0, 0], c: '#D9583F' }, { t: 'ball', s: [9], p: [q * half, 0, 0], c: '#E3B341' }])] });
      const tag = s.card(String(d), { obj: pole.id, off: [0, -34, 14] }, { size: 44, pad: 14, show: false });
      s.enter(X(mid), { face: 0 }); s.look(l).mood('think'); s.reach('R', { head: [-34, 40, 30] }, { d: 0.3, shape: 'point' }); s.c.roll.to(s.t, 0.14, 0.2); s.wait(0.5); s.rest('R', 0.3); s.c.roll.to(s.t, 0, 0.2);
      s.look(pole).mood('sly'); s.pose({ hip: 24, bow: 0.5 }, 0.26, { async: true }); s.wait(0.08); s.grab('B', pole, { w: 0.35 }); s.show(tag, 0.25); s.sfx('ding'); s.wait(0.35);
      s.pose({ hip: 0, bow: 0 }, 0.36, { async: true }); s.hug(pole, 'chest', { d: 0.3 }); s.mood('focus'); s.look([X(b), 60, 120]);
      for (let i = 1; i <= shift; i += 1) { if (i === 1) { s.wobble(pole, 0.05, 0.7); s.c.lean.bump(s.t, 0.6, 0.1, 1.7); } s.walk(X(mid + i), { turn: false, keepLook: true }); s.sfx('tap'); s.wait(i === 1 ? 0.22 : 0.05); if (i === 1) s.look([X(a), 60, 120]); }
      s.color([n[a], n[b]], 'dim'); s.pose({ hip: 24, bow: 0.5 }, 0.36, { async: true }); s.put(pole, [X(mid + shift), H, 100], { d: 0.38, arc: 0 }); for (const q of [b2, a2]) { q.c.op.to(s.t, 1, 0.1); s.pop(q, 0.5, 0.4); s.color(q, 'mint'); } s.sfx('ding'); s.pose({ hip: 0, bow: 0 }, 0.34, { async: true }); s.wait(0.3);
      const e = s.line([String(a + shift), '−', String(b + shift), '=', String(d)], { y: 316, size: 92, x: 0, show: false, colors: { [a + shift]: 'mint', [b + shift]: 'mint', [d]: 'sun' } }); s.show(e, 0.22); s.look(e).mood('happy'); s.wait(0.45); s.show(l.toks.slice(3), 0.22); s.color(l.toks[4], 'sun'); s.look('class').mood('proud'); s.reach('R', { head: [-26, 44, 34] }, { d: 0.26, shape: 'flat', async: true }); s.wait(0.3); s.hand.R.p.to(s.t, { chest: [-74, 40, 40] }, 0.22, 'out'); s.wait(0.25); s.home({ mood: 'proud' });
    },
  },
  {
    id: 'same_digit_heavier', ar: 'يشل الخمسة وتثقل', moment: 'topic', topic: 'place value: the place sets the value', grades: '2-4', takes: 'one digit 2 to 6', demo: { digit: 5 },
    run(s, { digit }) {
      fresh(s); const u = 11; const N = digit; const cols = [260, 0, -260]; const mk = [
        [...seq(N, (i) => ({ t: 'round', s: [u, u, 2, u], p: [(i - (N - 1) / 2) * 16, u / 2, 0], c: '#F2A65A' }))],
        seq(N, (i) => i).flatMap((i) => [{ t: 'round', s: [u, u * 10, 2, u], p: [(i - (N - 1) / 2) * 16, u * 5, 0], c: '#7BE3B0' }, ...seq(9, (j) => ({ t: 'box', s: [u, 1.2, u + 1], p: [(i - (N - 1) / 2) * 16, (j + 1) * u, 0], c: '#2b6b52', line: 0 }))]),
        [...seq(N, (i) => ({ t: 'round', s: [u * 10, u * 10, 3, u], p: [(i - (N - 1) / 2) * 13, u * 5 + i * 5, -i * 13], c: '#8FD3FF' })), ...seq(9, (j) => ({ t: 'box', s: [u * 10, 1.2, 1], p: [(-(N - 1) / 2) * 13, (j + 1) * u, u / 2 + 0.5], c: '#2b5f80', line: 0 })), ...seq(9, (j) => ({ t: 'box', s: [1.2, u * 10, 1], p: [(-(N - 1) / 2) * 13 + (j + 1 - 5) * u, u * 5, u / 2 + 0.5], c: '#2b5f80', line: 0 }))]]; // 1, 10 and 100 at one true scale
      const tops = [u, u * 10, u * 10 + (N - 1) * 5]; const five = (x, i) => { const q = [s.text(String(N), [0, 0, 0], { size: 84, color: 'sun', show: false }), ...seq(i, () => s.text('0', [0, 0, 0], { size: 84, show: false }))]; let cx = x - q.reduce((m, t) => m + t.w, 0) / 2; for (const t of q) { t.pos.r0 = [cx + t.w / 2, 214, 0]; cx += t.w; } return q; }; // digits of one number always stand left to right
      for (const x of cols) s.prop('plank', [x, -7, 20], { w: 150, h: 9, c: '#7A4A28' });
      s.enter(cols[0] + 128, { face: -0.6 }); let load = s.prop('load', { hand: 'R', off: [0, 2, 0] }, { parts: mk[0], w: 60, h: 20 }); const dig = s.text(String(N), { obj: load.id, off: [0, tops[0] + 40, 4] }, { size: 84, color: 'sun' }); s.hand.R.shape.to(0, 'cup'); s.hand.R.palm.to(0, [0, 1, 0]); s.reach('R', { chest: [-104, 6, 44] }, { d: s.t ? 0.3 : 0.01, shape: 'cup', palm: [0, 1, 0], stretch: 1.6 });
      s.look(dig).mood('happy'); s.wait(0.3); for (let i = 0; i < 2; i += 1) { s.hand.R.p.to(s.t, { chest: [-104, 34, 44] }, 0.12, 'out').to(s.t + 0.12, { chest: [-104, 4, 44] }, 0.16, 'in'); s.wait(0.29); } s.look('class'); s.wait(0.15);
      const leave = (i) => { const c = s.prop('copy', [cols[i], 0, 0], { parts: mk[i], w: 80, h: tops[i] }); s.pop(c, 0.12, 0.3); s.sfx('place'); const f = five(cols[i], i); s.show(f, 0.22); return f; }; leave(0);
      for (const i of [1, 2]) {
        const x0 = cols[i - 1]; const x1 = cols[i]; grow(s, ink(s, seq(21, (j) => [x0 - 14 + (x1 - x0 + 28) * (j / 20), 276 + 34 * 4 * (j / 20) * (1 - j / 20)]), 'sky', { w: 5, k: 0 }), 0.9); s.show(label(s, '×10', [(x0 + x1) / 2, 346, 0], 48, 'sky'), 0.25, { dt: 0.7 });
        s.look([x1, 90, 100]); s.walk(x1 + 128, i === 1 ? { v: 'go', face: -0.6, keepLook: true } : { v: 'stroll', face: -0.6, keepLook: true });
        // the digit is the same; what it stands for is ten times as much, and his body feels it
        const big = s.prop('load', { hands: [i === 1 ? 0 : -14, 6, i === 1 ? 0 : 30] }, { parts: mk[i], w: 80, h: tops[i], show: false }); s.hide(load, 0.08, { how: 'shrink' }); s.show(big, 0.22); s.sfx('pop'); dig.pos.to(s.t, { obj: big.id, off: [0, tops[i] + 42, 4] }, 0.2, 'back'); s.burst([x1, 120], { r: 90, color: '#8FD3FF' }); load = big; s.mood('surprise');
        const y = i === 1 ? -52 : -78; s.reach('B', { R: { chest: [-134, y, 40] }, L: { chest: [-74, y, 62] } }, { d: 0.2, e: 'in', shape: 'cup', palm: [0, 1, 0], stretch: 1.7 }); s.pose(i === 1 ? { hip: 14, lean: 0.2, sq: 0.95 } : { hip: 24, lean: 0.36, sq: 0.8, bow: 0.12 }, 0.16, { e: 'out' }); s.sfx('thud'); s.effort(i === 1 ? 0.55 : 1); s.mood('effort'); s.stance(i === 1 ? 1.4 : 1.9); s.look(dig); s.wait(i === 1 ? 0.45 : 0.75);
        if (i === 1) { s.pose({ hip: 3, lean: 0.14, sq: 0.98 }, 0.3); leave(1); s.feetHome(0.15); }
      }
      s.hand.R.p.to(s.t, { chest: [-126, -90, 40] }, 0.4, 'heavy'); s.hand.L.p.to(s.t, { chest: [-74, -88, 62] }, 0.4, 'heavy'); s.pose({ hip: 30, bow: 0.4 }, 0.4, { e: 'heavy' }); s.hide(dig, 0.05); s.hide(load, 0.05); leave(2); s.sfx('thud'); s.puff(cols[2]); s.c.y.bump(s.t, 0.2, 6);
      s.effort(0).mood('oops'); s.rest('L', 0.3); s.feetHome(); s.straight(0.4, { async: true }); s.reach('R', { chest: [-44, 40, 60] }, { d: 0.28, shape: 'flat', palm: [0, 0, 1] }); for (let i = 0; i < 3; i += 1) { s.hand.R.p.to(s.t, { chest: [-20, 48, 64] }, 0.08).to(s.t + 0.09, { chest: [-52, 40, 60] }, 0.09); s.wait(0.18); } s.look('class'); s.home({ mood: 'proud' }); s.wait(0.2);
    },
  },
  {
    id: 'part_the_rows', ar: 'يفتح الصفوف بيدينه', moment: 'topic', topic: 'multiplication: split a hard fact', grades: '3-5', takes: 'rows × cols, cut after column `at`', demo: { rows: 7, cols: 8, at: 5 },
    run(s, { rows, cols, at }) {
      fresh(s); const D = s.D; const t = Math.min(32, 300 / cols, 236 / rows); const H = rows * t; const x0 = (-D * cols * t) / 2; const seam = x0 + D * at * t; const G = 66; // the first part stands at the side where reading starts
      const mk = (n, c) => seq(rows * n, (i) => ({ t: 'round', s: [t - 4, t - 4, 5, 14], p: [((i % n) - (n - 1) / 2) * t, (Math.floor(i / n) + 0.5) * t, 0], c, line: 1 })); const ca = x0 + (D * at * t) / 2; const cb = seam + (D * (cols - at) * t) / 2; const A = s.prop('tiles', [ca, 0, 0], { parts: mk(at, '#F2A65A'), w: at * t, h: H }); const B = s.prop('tiles', [cb, 0, 0], { parts: mk(cols - at, '#5EC2C9'), w: (cols - at) * t, h: H });
      const q = s.line([String(rows), '×', String(cols)], { y: 424, x: 0, size: 96 }); const kA = D > 0 ? 'R' : 'L'; const kB = D > 0 ? 'L' : 'R';
      // he is behind the wall of tiles: first only his cap, then his eyes
      s.enter(seam, { depth: 'behind' }); s.look('class').mood('sly'); s.c.y.to(s.t, -14, 0).to(s.t + 0.25, 46, 0.3, 'back'); s.wait(0.9); s.look(q).mood('think'); s.wait(0.4); s.c.y.to(s.t, 0, 0.22); s.wait(0.2);
      s.look([seam, 130, 40]); s.reach('B', { R: [seam - 7, 128, 34], L: [seam + 7, 128, 34] }, { d: 0.22, shape: 'flat', fingers: [0, 0.3, 1], stretch: 1.6 }); s.hand.R.palm.to(s.t, [-1, 0, 0]); s.hand.L.palm.to(s.t, [1, 0, 0]); s.sfx('creak');
      const open = (g, d, e) => { s.move(A, { x: ca - D * g }, d, { e }); s.move(B, { x: cb + D * g }, d, { e }); s.hand[kA].p.to(s.t, [seam - D * (g + 8), 128, 34], d, e); s.hand[kB].p.to(s.t, [seam + D * (g + 8), 128, 34], d, e); s.wait(d); };
      s.effort(0.8).mood('effort'); open(26, 0.32, 'heavy'); s.sfx('creak'); open(14, 0.16, 'io'); s.wait(0.1); s.pose({ hip: 10, sq: 0.94 }, 0.12, { async: true }); s.sfx('slide'); open(G, 0.4, 'heavy'); s.effort(0).mood('happy'); s.pose({ hip: 0, sq: 1 }, 0.25, { async: true }); s.look('class'); s.wait(0.3);
      // one palm on each part: a small easy fact, and another
      const say = (o, k, n, c, x) => { s.look(o); s.c.lean.to(s.t, SIDE[k] * 0.12, 0.2); s.hand[k].p.to(s.t, [seam + SIDE[k] * (G + 26), 150, 34], 0.16).to(s.t + 0.16, [seam + SIDE[k] * (G + 26), 128, 26], 0.1, 'in'); s.wait(0.26); s.wobble(o, 0.02, 0.3); s.sfx('knock'); const m = s.line([String(rows), '×', String(n), '=', String(rows * n)], { y: 312, x, size: 60, show: false, colors: { [rows * n]: c } }); s.show(m, 0.22); s.wait(0.5); return m; };
      const a = say(A, kA, at, '#F2A65A', ca - D * (G + 26)); const b = say(B, kB, cols - at, '#5EC2C9', cb + D * (G + 26)); s.c.lean.to(s.t, 0, 0.2); s.look('class').mood('sly'); s.wait(0.2);
      // he slips out behind and the wall claps shut: not one tile was lost
      s.hand[kA].p.to(s.t, [seam - D * (G + 8), 128, 34], 0.15); s.hand[kB].p.to(s.t, [seam + D * (G + 8), 128, 34], 0.15); s.wait(0.18); s.mood('focus'); open(0, 0.24, 'in'); s.sfx('slam'); s.puff(seam); for (const o of [A, B]) s.wobble(o, 0.02, 0.35); s.rest('B', 0.2);
      const sum = [a.toks[4], s.text('+', [0, 312, 0], { size: 60, show: false }), b.toks[4]]; s.hide([...a.toks.slice(0, 4), ...b.toks.slice(0, 4)], 0.2); const tot = [s.text('=', [0, 312, 0], { size: 84, show: false }), s.text(String(rows * cols), [0, 312, 0], { size: 84, color: 'mint', show: false })]; for (const o of sum) o.c.s.to(s.t, 84 / 60, 0.3); const all = [...sum, ...tot]; const xs = s.slots(all.map((o) => o.w * (o.size === 60 ? 1.4 : 1)), { x: 0, size: 84 }); all.forEach((o, i) => { if (o === sum[0] || o === sum[2]) s.move(o, { x: xs[i] }, 0.4, { e: 'back' }); else { o.pos.to(s.t, [xs[i], 312, 0], 0); s.show(o, 0.22, { dt: 0.2 + i * 0.08 }); } }); s.become(all);
      const out = cb + D * (((cols - at) * t) / 2 + 74); s.c.z.to(s.t, -78, 0); s.walk(out, { face: -D * 0.3 }); s.c.z.to(s.t, 60, 0.3); s.foot('R', 0, 0.15); s.foot('L', 0.15, 0.15); s.look('class'); s.sfx('ding'); s.home({ mood: 'proud' }); s.wait(0.3);
    },
  },
  {
    id: 'walk_quarters_past_one', ar: 'يمشي بخطوة الربع', moment: 'topic', topic: 'fractions: a fraction is a number', grades: '3-5', takes: 'unit fraction 1/den, one more step than den', demo: { den: 4 },
    run(s, { den }) {
      fresh(s); const u = 304; const { X, n } = floorLine(s, { from: 0, to: 1.5, u, every: 1 / den, nums: [0, 1], size: 46 }); s.enter(X(0), { face: AX * 0.8 }); s.look([X(1), 0, 90]).mood('happy'); s.wait(0.45);
      const cs = ['#F2A65A', '#FFC93C']; const tops = []; const step = (i) => {
        s.look([X(i / den), 0, 100]); const piece = s.prop('block', [X((i - 0.5) / den), 17, 36], { w: u / den - 3, h: 30, d: 12, r: 4, c: cs[i % 2], show: false }); piece.c.sx.to(s.t, 0.05, 0).to(s.t + 0.05, 1, 0.3); piece.pos.to(s.t, [X((i - 1) / den), 17, 36], 0).to(s.t + 0.05, [X((i - 0.5) / den), 17, 36], 0.3); piece.show.to(s.t, true);
        s.walk(X(i / den), { face: AX * 0.8, keepLook: true }); s.sfx('knock'); const q = label(s, `${i}/${den}`, [X(i / den), 330, 0], 62, i > den ? 'mint' : 'chalk'); s.show(q, 0.2); tops.push(q); };
      for (let i = 1; i < den; i += 1) step(i);
      // stop on the last one before 1: the fraction is the whole way from 0, not the last piece
      s.look([X(0), 20, 60]).mood('think'); s.face(-AX * 0.7, 0.3); const sweep = grow(s, ink(s, [[X(0), 48], [X((den - 1) / den), 48]], 'mint', { w: 7, z: 100, k: 0 }), 0.5); s.reach(AX > 0 ? 'R' : 'L', [s.x - AX * 104, 92, 80], { d: 0.35, shape: 'flat', fingers: [-AX, -0.3, 0.1] }); s.pop(tops[tops.length - 1], 0.3, 0.4); s.wait(0.45); s.rest('B', 0.25); s.hide(sweep, 0.2); s.face(AX * 0.8, 0.3); s.wait(0.2);
      step(den); s.color([n[1], tops[den - 1]], 'sun'); s.pop([n[1], tops[den - 1]], 0.4, 0.4); s.sfx('ding'); s.mood('proud'); s.look('class'); s.wait(0.45);
      // is there anything after 1? he peeps over it like over a fence
      s.look([X(1.5), 60, 90]).mood('surprise'); s.reach(AX > 0 ? 'R' : 'L', { head: [AX * 26, 18, 44] }, { d: 0.26, shape: 'flat', palm: [0, -1, 0], async: true }); s.c.y.to(s.t, 9, 0.25); s.pose({ lean: AX * 0.24 }, 0.32); s.wait(0.4); s.c.y.to(s.t, 0, 0.2); s.rest('B', 0.25); s.pose({ lean: 0 }, 0.2); s.mood('sly');
      step(den + 1); s.sfx('ding'); const e = s.line([`${den + 1}/${den}`, '=', '1', `1/${den}`], { x: X(0.45), y: 480, size: 84, show: false }); s.show(e, 0.25); s.color(e.toks[0], 'mint'); s.color(e.toks[2], 'mint'); s.color(e.toks[3], 'mint'); s.look(e).mood('happy'); s.wait(0.5); s.face(0, 0.3); s.look('class').mood('proud'); s.nod(1); s.wait(0.6);
    },
  },
];
