// He does the operation with his body, on the real numbers: sharing, undoing, carrying, swapping. (see ./index.js)
const each = (n, f) => Array.from({ length: n }, (_, i) => f(i));
/** n places in reading order, gap apart, round cx. */
const row = (s, n, gap, cx = 0) => each(n, (i) => cx + s.D * (i - (n - 1) / 2) * gap);
const FINGERS = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five' };
const WOOD = '#B5793F'; const DARK = '#7A4A28'; const PALM = '#C8B26A'; const STEEL = '#C9D1D6'; const SAND = '#C79A5B';
/** The line the class is on, high up in the middle, so he can work under it. */
const top = (s, line, { x = 0, y = 318, ...o } = {}) => { const l = s.have(line, { x, y, ...o }); if (Math.abs(l.x - x) + Math.abs(l.y - y) > 4) s.moveLine(l, { x, y }, 0.4); return l; };
/** Changes several pieces of a line in the same instant (what happens to one side happens to the other). [piece, new or null, colour] */
const change = (s, l, list, { x = l.x, y = l.y, size = l.size, d = 0.36 } = {}) => {
  const m = new Map(list.map(([q, src, color]) => { if (src === null) { s.hide(q, 0.14, { how: 'shrink' }); return [q, []]; } return [q, [s.swap(q, src, { color })]]; }));
  const toks = l.toks.flatMap((q) => m.get(q) || [q]); const r = s.become(toks, { x, y, size }); s.settle(toks, { x, y, size, d, dt: 0.06, e: 'back' }); return r;
};
/** A thing flies by itself from where it is (or from a hand) to p on a real arc. */
const fly = (s, o, p, d = 0.3, h = 60, dt = 0) => o.pos.to(s.t + dt, p, d, 'lin', h);
const xbox = (s, at, label = 'x', o = {}) => s.prop('block', at, { w: 46, h: 46, d: 30, c: '#F2A65A', label, labelSize: 38, labelColor: '#5b3012', labelAt: [0, 2, 17], ...o });
const date = (s, at, o = {}) => s.prop('date', at, { w: 14, h: 18, ...o });
/** Date i of a small heap: rows of c, from the ground up. */
const heap = (i, c = 2, dx = 21, dy = 19) => [((i % c) - (c - 1) / 2) * dx, 10 + Math.floor(i / c) * dy];

export const OPERATE2 = [
  {
    id: 'op_share_into_trays', ar: 'يقسم الطرفين على صواني', moment: 'operate', takes: 'kx = b with k ≤ 4 and b a multiple of k', demo: { line: '3x=12', x: 'x', k: 3, b: 12, each: '4' },
    run(s, { line, x, k, b, each: one }) {
      // every tray goes through BOTH sides: one x here, its share of the dates there
      const D = s.D; const per = b / k; const l = top(s, line); const [A, , B] = l.toks; const pa = s.posOf(A); const pb = s.posOf(B); const gap = Math.min(236, 760 / k); const W = gap - 24; const xs = row(s, k, gap); const Z = -8;
      s.enter(0, { depth: 'behind' }); s.look('class').mood('happy'); s.wait(0.15);
      const trays = xs.map((q) => s.prop('t', [q, 8, Z], { parts: [{ t: 'round', s: [W, 8, 4, 46], c: STEEL }, ...[-1, 1].map((i) => ({ t: 'round', s: [8, 17, 3, 46], p: [(i * W) / 2, 4, 0], c: STEEL }))], w: W, h: 12, show: false }));
      const hf = D < 0 ? 'L' : 'R'; s.reach(hf, { chest: [-D * 62, 62, 46] }, { d: 0.26, shape: FINGERS[k] || 'five', async: true }); trays.forEach((t, i) => { s.show(t, 0.24, { dt: 0.12 + i * 0.1 }); s.sfx('place', 0.16 + i * 0.1); });
      const tags = [pa, pb].map((p) => s.text(`÷${k}`, [p[0], 250, 0], { size: 40, color: 'sky', show: false })); s.show(tags, 0.24, { dt: 0.3 }); s.wait(0.62);
      // the k x's take a tray each
      s.look(A); s.reach(hf, [pa[0] - D * 8, 270, 6], { d: 0.24, shape: 'flat', stretch: 1.8 }); s.pop(A, 0.16, 0.3); s.sfx('knock');
      const boxes = xs.map((q, i) => { const o = xbox(s, [pa[0], pa[1] - 20, 2], x, { show: false }); s.aside(0.04 + i * 0.13, () => { s.show(o, 0.12); fly(s, o, [q - D * W * 0.27, 36, Z], 0.34, 26); s.look(o); s.sfx('thud', 0.34); s.c.hip.bump(s.t + 0.34, 0.16, 3); }); return o; }); s.rest(hf, 0.3); s.wait(0.72);
      // the dates are caught in a basket held under the other side
      const hb = pb[0] < 0 ? 'R' : 'L'; const ho = hb === 'R' ? 'L' : 'R'; const sg = Math.sign(pb[0]) || 1; const bas = s.prop('basket', [0, 0, 0], { w: 84, h: 48, show: false }); bas.pos.r0 = { hand: hb, off: [0, -20, 6] };
      s.show(bas, 0.18); s.look(B); s.c.lean.to(s.t, Math.sign(pb[0]) * 0.12, 0.3).to(s.t + 0.9, 0, 0.3); s.reach(hb, [pb[0] * 0.9, 222, 6], { d: 0.28, shape: 'cup', stretch: 2.2 }); s.pop(B, 0.16, 0.3); each(b, (i) => { const o = date(s, [pb[0] + ((i % 3) - 1) * 16, pb[1] - 26, 4], { show: false }); s.aside(i * 0.035, () => { s.show(o, 0.05); o.pos.to(s.t, { hand: hb, off: [0, 14, 4] }, 0.17, 'in'); s.hide(o, 0.03, { dt: 0.17 }); }); }); s.sfx('pour'); s.wait(0.2 + b * 0.035);
      s.reach(hb, { chest: [sg * 34, -34, 50] }, { d: 0.26, shape: 'cup' }); s.mood('focus');
      // round after round, one date for every tray in the same throw
      const spot = (i, r) => { const [dx, dy] = heap(r, per > 6 ? 3 : 2); return [xs[i] + D * W * 0.24 + dx, dy + 4, Z + 4]; }; let stuck = null; const all = xs.map(() => []);
      for (let r = 0; r < per; r += 1) {
        const last = r === per - 1; const q = r ? 0.13 : 0.18; s.look({ hand: hb }); s.reach(ho, { chest: [sg * 20, -8, 60] }, { d: q, shape: 'pinch', arc: 4 }); s.look(trays[r % k]); s.c.hip.bump(s.t, 0.2, 6);
        s.reach(ho, { chest: [-sg * 26, 66, 56] }, { d: 0.12, shape: 'spread', arc: 0, e: 'in' }); s.sfx('whoosh');
        for (let i = 0; i < k; i += 1) { const o = date(s, { hand: ho, off: [0, 8, 6] }); all[i].push(o); if (last && i === 0) { stuck = o; continue; } fly(s, o, spot(i, r), 0.32, 54); s.sfx('tap', 0.32 + i * 0.015); } s.wait(last ? 0.36 : 0.12);
      }
      s.look(stuck).mood('oops'); s.wait(0.3); for (let i = 0; i < 2; i += 1) { s.hand[ho].p.to(s.t, { chest: [-sg * 40, 44, 60] }, 0.08).to(s.t + 0.08, { chest: [-sg * 26, 70, 58] }, 0.08); s.wait(0.16); } s.mood('sly'); s.reach(ho, { chest: [-sg * 48, 40, 60] }, { d: 0.09, shape: 'spread', e: 'in' }); fly(s, stuck, spot(0, per - 1), 0.3, 50); s.sfx('pop'); s.look(trays[0]); s.wait(0.32); s.sfx('tap');
      // all trays the same: keep one, and both sides show it at the same moment
      s.hide(bas, 0.16, { how: 'shrink' }); s.rest('B', 0.26); s.pose({ hip: 20, bow: 0.18 }, 0.22, { async: true }); for (const t of trays) { s.look(t); s.pop(t, 0.05, 0.2); s.wait(0.2); }
      const m = Math.floor((k - 1) / 2); trays.forEach((t, i) => { for (const o of [boxes[i], ...all[i]]) { const p = s.posOf(o); o.pos.to(s.t, { obj: t.id, off: [p[0] - xs[i], p[1] - 8, p[2] - Z] }, 0); } });
      s.mood('happy'); s.reach('B', { R: { chest: [-96, -30, 50] }, L: { chest: [96, -30, 50] } }, { d: 0.22, shape: 'flat', e: 'in' }); s.sfx('slide'); trays.forEach((t, i) => { if (i !== m) { const to = Math.sign(xs[i] - xs[m]) * 620; s.move(t, { x: to }, 0.5, { e: 'in' }); s.hide([t, boxes[i], ...all[i]], 0.1, { dt: 0.4 }); } }); if (Math.abs(xs[m]) > 4) s.move(trays[m], { x: 0 }, 0.4); s.wait(0.42);
      const keep = trays[m]; for (const h of ['R', 'L']) s.hand[h].stretch.to(s.t, 1.6); s.grab('B', keep, { w: 0.25, edge: 62, d: 0.24 }); s.carry(keep, [0, 84, -6], { d: 0.36, e: 'back' }); s.pose({ hip: 0, bow: 0 }, 0.3, { async: true });
      s.hide(tags, 0.16); change(s, l, [[A, x, 'sun'], [B, one, 'mint']]); s.sfx('ding'); s.look('class').mood('proud'); s.wait(0.75); s.pose({ hip: 20, bow: 0.22 }, 0.26, { async: true }); s.put(keep, [0, 8, Z], { d: 0.34 }); s.home({ mood: 'proud' });
    },
  },
  {
    id: 'op_add_same_to_both', ar: 'ينزّل نفس العدد في الكفتين', moment: 'operate', takes: 'x − n = m', demo: { line: 'x−5=7', n: '5', result: '12' },
    run(s, { line, n, result }) {
      const D = s.D; const T = 74; const size = 84; const y = T + 6 + size * 0.5; const l = s.have(line, { x: 0, y, size, z: 0 }); const [X, minus, five, eq, seven] = l.toks; const k = size / l.size;
      s.enter(0, { depth: 'behind' }); const beam = s.prop('plank', [0, T - 6, -4], { w: 700, h: 13, show: false }); const post = s.prop('post', [0, 0, -8], { h: T - 12, show: false }); s.show([beam, post], 0.3, { from: 'fade' });
      const on = (q, r, d = 0) => s.move(q, { x: D * r, y, z: 0, s: k }, d); const dd = s.t > 0 ? 0.35 : 0; [[X, -330], [minus, -276], [five, -226], [eq, 0], [seven, 62]].forEach(([q, r]) => on(q, r, dd)); s.wait(dd);
      // the same weight in each hand: he clinks them together first, so the class sees that they are the same
      const w = ['R', 'L'].map((h) => s.prop('w', { hand: h, off: [0, -27, 4] }, { parts: [{ t: 'round', s: [50, 40, 7, 30], c: '#4FA883' }, { t: 'torus', s: [9, 3, Math.PI], p: [0, 20, 0], c: DARK }], label: n, labelSize: 40, labelAt: [0, 0, 17], w: 50, h: 44, show: false }));
      s.look('class').mood('happy'); s.reach('B', { R: { chest: [-46, 40, 54] }, L: { chest: [46, 40, 54] } }, { d: 0.24, shape: 'grip' }); s.show(w, 0.2); s.sfx('pop'); s.wait(0.2); s.reach('B', { R: { chest: [-28, 40, 54] }, L: { chest: [28, 40, 54] } }, { d: 0.1, shape: 'grip', e: 'in' }); s.sfx('ding'); s.wait(0.3);
      const X0 = 152; const up = 192; s.mood('focus'); s.reach('B', { R: [-X0, up - 24, -20], L: [X0, up, -20] }, { d: 0.42, shape: 'grip', stretch: 1.8, e: 'back' }); s.c.roll.to(s.t, 0.05, 0.2); s.look({ hand: 'L' }); s.wait(0.24); s.look({ hand: 'R' }).mood('think'); s.wait(0.32); s.reach('R', [-X0, up, -20], { d: 0.28, stretch: 1.8, arc: 0 }); s.look('class'); s.c.sq.to(s.t, 1.05, 0.25); s.wait(0.3);
      // let go of both in the same instant: the beam only dips, it never tilts
      s.shape('B', 'open'); for (const [i, o] of w.entries()) { const sx = i ? X0 : -X0; o.pos.to(s.t, [sx, T + 20, 0], 0.17, 'in'); } s.look({ fn: () => [0, 90, 200] }); s.wait(0.17); s.sfx('slam'); s.mood('surprise');
      const all = [beam, ...l.toks, ...w]; for (const o of all) { const p = s.posOf(o); o.pos.to(s.t, [p[0], p[1] - 9, p[2]], 0.07, 'out').to(s.t + 0.07, p, 0.42, 'elastic'); } s.puff(-X0, T); s.puff(X0, T); s.c.hip.to(s.t, 12, 0.08, 'out').to(s.t + 0.1, 0, 0.4, 'back'); s.c.sq.to(s.t, 1, 0.2); const plus = [-1, 1].map((q) => s.text('+', [D * (q < 0 ? -190 : 106), y, 0], { size: size * 0.62, show: false })); s.show(plus, 0.2, { dt: 0.12 }); s.sfx('pop', 0.12);
      s.rest('B', 0.4); s.wait(0.55); s.mood('happy');
      // −5 and +5 are nothing together; 7 and 5 are 12
      const [wa, wb] = D < 0 ? [w[1], w[0]] : w; const h1 = D < 0 ? 'L' : 'R'; const h2 = D < 0 ? 'R' : 'L'; s.look(five); s.reach(h1, [-D * 130, 168, -14], { d: 0.28, shape: 'point', stretch: 1.6, fingers: [-D * 0.6, -0.6, 0.3] }); s.color([minus, five], 'coral'); s.move([minus][0], { x: -D * 232 }, 0.24, { e: 'in' }); s.move(five, { x: -D * 200 }, 0.24, { e: 'in' }); s.move(plus[0], { x: -D * 176 }, 0.24, { e: 'in' }); s.move(wa, { x: -D * 160 }, 0.24, { e: 'in' }); s.wait(0.24);
      const zero = s.text('0', [-D * 188, y, 0], { size, color: 'sky', show: false }); s.hide([minus, five, plus[0], wa], 0.08, { how: 'shrink' }); s.show(zero, 0.24, { dt: 0.05 }); s.sfx('pop'); s.wait(0.5); s.hide(zero, 0.2, { how: 'shrink' }); s.rest(h1, 0.3); s.look(seven); s.reach(h2, [D * 120, 168, -14], { d: 0.26, shape: 'point', stretch: 1.6, fingers: [D * 0.5, -0.7, 0.3] });
      s.move(wb, { x: D * 104 }, 0.18, { e: 'in' }); s.wait(0.16); const twelve = s.text(result, [D * 96, y, 0], { size, color: 'mint', show: false }); s.hide([seven, plus[1], wb], 0.08, { how: 'shrink' }); s.show(twelve, 0.28); s.sfx('ding'); s.burst(twelve, { color: '#7BE3B0' }); s.rest(h2, 0.3); s.move(X, { x: -D * 78 }, 0.4, { e: 'back' }); s.move(twelve, { x: D * 92 }, 0.3); s.wait(0.36); s.become([X, eq, twelve], { x: 0, y, size: l.size }); s.home({ mood: 'proud' }); s.wait(0.15);
    },
  },
];
