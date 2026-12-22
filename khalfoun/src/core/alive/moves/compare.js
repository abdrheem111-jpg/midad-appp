// He compares and measures with real weights, levels, depths and steps. (see ./index.js)
const WOOD = '#B5793F'; const DARK = '#7A4A28'; const STEEL = '#C9D1D6'; const GOLD = '#E3B341'; const NIGHT = '#153f47';
const on = (o, off) => ({ obj: o.id, off });

export const COMPARE = [
  {
    id: 'compare_souq_scale', ar: 'يوزن بميزان السوق', moment: 'compare', takes: 'unknown weight x + a known weight too heavy, one too light, and what must be added', demo: { x: 700, heavy: 1000, light: 500, add: 200 },
    run(s, { x, heavy, light, add }) {
      const D = s.D; const U = -D; const up = U < 0 ? 'R' : 'L'; const k = U < 0 ? 'L' : 'R'; const L = 122; // the unknown hangs on the side that is read first
      const tilt = (w) => U * 0.3 * Math.tanh((2.2 * (w - x)) / x); // the beam leans by the true difference
      const beam = s.prop('beam', { hand: up, off: [0, -17, 0] }, { parts: [{ t: 'round', s: [L * 2 + 14, 11, 4, 12], c: WOOD }, { t: 'torus', s: [10, 2.8], p: [0, 14, 0], c: GOLD }, ...[-L, L].map((q) => ({ t: 'ball', s: [6], p: [q, 0, 0], c: GOLD }))], w: L * 2, h: 20 }); beam.c.rot.v0 = tilt(0);
      const end = (d, dx = 0, dy = 0) => ({ fn: (t, env) => { const b = env.obj(beam.id, t); const a = beam.c.rot.at(t); return [b[0] + Math.cos(a) * d * L + dx, b[1] + Math.sin(a) * d * L + dy, b[2]]; } });
      const pans = {}; const strings = []; for (const d of [U, D]) { pans[d] = s.prop('tray', end(d, 0, -136), { w: 104 }); for (const q of [-46, 46]) strings.push(s.rope(end(d), end(d, q, -132), { stiff: true, r: 1.6, color: '#EADFC4' })); }
      const sack = s.prop('sack', on(pans[U], [0, 3, 0]), { label: 'x', labelSize: 46, labelAt: [0, 26, 38], labelColor: NIGHT }); const wt = (v, r, h) => { const o = s.prop('weight', [0, 0, 0], { parts: [{ t: 'cyl', s: [r, r + 2, h], p: [0, h / 2, 0], c: STEEL }, { t: 'cyl', s: [6, 6, 8], p: [0, h + 3, 0], c: STEEL }, { t: 'ball', s: [7], p: [0, h + 10, 0], c: STEEL }], w: r * 2, h: h + 16, label: v, labelSize: r * 0.92, labelAt: [0, h / 2 - 2, r + 4], labelColor: NIGHT }); o.top = h + 12; return o; };
      const H = wt(heavy, 34, 46); const A = wt(light, 28, 40); const B = wt(add, 23, 32); const shelf = s.prop('block', [D * 106, 24, 60], { w: 160, h: 48, d: 60, c: DARK }); const spot = { [B.id]: D * 54, [A.id]: D * 100, [H.id]: D * 150 }; for (const q of [A, B]) q.pos.r0 = [spot[q.id], 48, 78];
      s.enter(0); s.hand[up].p.to(0, { chest: [U * 4, 164, 30] }, 0); s.shape(up, 'grip'); s.hand[up].fingers.to(0, [0, 1, 0.1]); s.hand[up].stretch.to(0, 1.8); s.hand[k].stretch.to(0, 1.7); s.hand[k].p.to(0, { chest: [D * 56, -4, 46] }, 0); s.shape(k, 'grip'); s.held(H, k, [0, -H.top, 2], 0.7); beam.c.rot.bump(0, 1, 0.05, 1.3);
      s.look(sack).mood('focus'); s.wait(0.4); s.look(H); s.wait(0.2);
      const load = (q, dx, sum) => { const p = s.posOf(pans[D]); s.c.lean.to(s.t, D * 0.1, 0.3); s.put(q, [p[0] + dx, p[1] + 4, p[2]], { d: 0.42, arc: 22, home: false, sound: 'place' }); q.pos.to(s.t, on(pans[D], [dx, 4, 0]), 0.05); beam.c.rot.to(s.t - 0.08, tilt(sum), 0.8, 'elastic'); };
      const lift = (q) => { s.grab(k, q, { d: 0.26, w: 0.25, at: [0, q.top * 0.55, -26], shape: 'grip' }); };
      load(H, 0, heavy); s.sfx('thud'); s.mood('surprise'); s.c.hip.bump(s.t, 0.35, 9); s.c.lean.to(s.t, D * 0.16, 0.12, 'out').to(s.t + 0.25, 0, 0.3); s.rest(k, 0.3); const n1 = s.text(`x<${heavy}`, [U * 160, 366, 0], { size: 58, show: false }); s.wait(0.2); s.show(n1); s.wait(0.55);
      lift(H); beam.c.rot.to(s.t, tilt(0), 0.6, 'elastic'); s.c.lean.to(s.t, D * 0.2, 0.3).to(s.t + 0.5, 0, 0.3); s.put(H, [spot[H.id], 48, 78], { d: 0.4, home: false }); s.look(sack); s.mood('think');
      lift(A); load(A, -D * 18, light); s.rest(k, 0.3); const n2 = s.text(`x>${light}`, [D * 160, 366, 0], { size: 58, show: false }); s.look(sack); s.wait(0.25); s.show(n2); s.wait(0.5); s.look(B).mood('sly'); s.wait(0.12);
      lift(B); load(B, D * 24, light + add); beam.c.rot.to(s.t - 0.08, tilt(light + add), 0.5, 'soft').bump(s.t, 1.3, 0.035, 1.5);
      // like an honest seller he gives it one more second before he believes it
      s.mood('focus'); s.c.lean.to(s.t, 0, 0.3); s.reach(k, { chest: [D * 52, 44, 50] }, { d: 0.3, shape: 'one', async: true }); s.pose({ sq: 1.05 }, 0.3, { async: true }); s.look(pans[D]); s.wait(0.45); s.look(pans[U]); s.wait(0.45); s.look(pans[D]); s.wait(0.35);
      s.sfx('ding'); s.hide([n1, n2], 0.15); const r = s.line(`x|=|${light + add}`, { x: 0, y: 366, size: 92, show: false }); s.color(r.toks[2], 'mint'); s.show(r, 0.28); s.pose({ sq: 1 }, 0.25, { async: true }); s.mood('proud'); s.look('class'); s.rest(k, 0.35); s.wait(1);
      s.hide([beam, ...Object.values(pans), ...strings, sack, H, A, B, shelf], 0.22, { how: 'shrink' }); s.home({ mood: 'proud' });
    },
  },
  {
    id: 'compare_level_cup', ar: 'يختبر المساواة بالفنجان', moment: 'compare', takes: 'a false statement a+b=c+d and the number that makes it true', demo: { left: [8, 4], wrong: [12, 5], fix: 7 },
    run(s, { left, wrong, fix }) {
      const D = s.D; const u = 9; const [a, b] = left; const [c, d] = wrong; const l = s.raise(s.have(`${a}+${b}=${c}+${d}`, { y: 332, x: 0, size: 84 }), 332); const eq = l.find('='); const cTok = l.toks[4];
      const X = 118; const xa = -D * X; const xb = D * X; const col = (x, v, y0, cc) => { const o = s.prop('block', [x, y0 + (v * u) / 2, 0], { w: 108, h: v * u, d: 50, c: cc }); const t = s.text(v, [x, y0 + (v * u) / 2, 28], { size: 40, color: '#FFF7E3' }); return { o, t }; };
      col(xa, a, 0, '#3E8FB0'); col(xa, b, a * u, '#5FB0CC'); const C = col(xb, c, 0, '#C9793B'); const E = col(xb, d, c * u, '#DE9A57');
      // a stiff tray rests on the edge of the higher side and on the top of the lower one: its slope is the true difference
      const lie = (hb) => { const ha = (a + b) * u; const dh = hb - ha; const hi = Math.sign(dh * xb); const r = dh ? Math.atan(Math.abs(dh) / 200) * hi : 0; return { y: Math.max(ha, hb) - Math.tan(Math.abs(r)) * 62 + 5, rot: r }; };
      const tray = s.prop('sheet', [0, 0, 6], { parts: [{ t: 'round', s: [300, 8, 4, 46], c: STEEL }, { t: 'round', s: [300, 3, 1, 48], p: [0, 4, 0], c: '#E9EEF1', line: 0.4 }], w: 300, h: 8 }); const cup = s.prop('cup', [0, 0, 10], { w: 30, h: 26, show: false });
      const onTray = { fn: (t, env) => { const p = env.obj(tray.id, t); const r = tray.c.rot.at(t); const q = cup.c.sag.at(t); return [p[0] + Math.cos(r) * q - Math.sin(r) * 5, p[1] + Math.sin(r) * q + Math.cos(r) * 5, 12]; } };
      const L0 = lie((c + d) * u); const low = -Math.sign(L0.rot); const k = low < 0 ? 'R' : 'L'; const j = k === 'R' ? 'L' : 'R'; const S = { R: -1, L: 1 };
      s.enter(0, { depth: 'behind' }); s.look(l).mood('think'); tray.pos.r0 = { hands: [0, 0, 0] }; for (const q of ['R', 'L']) { s.hand[q].p.to(0, [S[q] * 96, 206, 0], 0); s.shape(q, 'hold'); s.hand[q].stretch.to(0, 1.6); } s.wait(0.4);
      s.look(tray); for (const q of ['R', 'L']) s.hand[q].p.to(s.t, [S[q] * 96, L0.y + Math.tan(L0.rot) * S[q] * 96, 6], 0.34); s.wait(0.34); tray.pos.to(s.t, [0, L0.y, 6], 0.08); tray.c.rot.to(s.t - 0.12, L0.rot, 0.2, 'out'); s.sfx('place'); s.rest('B', 0.3); s.wait(0.2);
      const cupUp = () => { cup.pos.to(s.t, { hand: j, off: [0, -18, 4] }, 0.05); s.reach(j, { chest: [S[j] * 34, 26, 60] }, { d: 0.24, shape: 'pinch' }); };
      s.show(cup, 0.2); s.sfx('pop'); cupUp(); s.look(cup).mood('focus'); const mid = L0.y + 6; s.reach(j, [0, mid + 18, 14], { d: 0.36, shape: 'pinch', arc: 14 }); cup.pos.to(s.t, onTray, 0.05); cup.c.rot.to(s.t, L0.rot, 0.05); s.sfx('place'); s.shape(j, 'open');
      s.reach('B', { R: [-52, mid + 34, 20], L: [52, mid + 34, 20] }, { d: 0.22, shape: 'open' }); s.wait(0.22); // both hands stay close; then it goes
      const far = low * 118; cup.c.sag.to(s.t, far, 0.75, 'in'); s.sfx('slide'); s.mood('surprise'); s.c.x.to(s.t + 0.1, low * 34, 0.6); s.c.lean.to(s.t + 0.1, low * 0.2, 0.5); s.reach('B', { R: [far - 26, mid - 6 + Math.tan(L0.rot) * far, 22], L: [far + 26, mid - 6 + Math.tan(L0.rot) * far, 22] }, { d: 0.62, dt: 0.12, shape: 'cup', e: 'in' }); cup.pos.to(s.t, { hands: [0, -4, 0] }, 0.05); cup.c.rot.to(s.t, 0, 0.12); s.sfx('grab');
      s.reach('B', { R: { chest: [-20, 34, 62] }, L: { chest: [20, 34, 62] } }, { d: 0.26, shape: 'cup' }); s.c.x.to(s.t - 0.2, 0, 0.3); s.straight(0.25, { async: true }); s.mood('worry'); s.look(eq); s.color(eq, 'coral'); s.pop(eq, 0.25, 0.4); s.say('مايل! يعني مو متساوي', { d: 1.2 }); s.wait(0.2); s.shakeHead(2); s.wait(0.7);
      // he presses the higher side down, and the number under his palm falls with it until the tray is level
      const P = S[j] === Math.sign(xb) ? j : k; const Q = P === 'R' ? 'L' : 'R'; cup.pos.to(s.t, { hand: Q, off: [0, -14, 6] }, 0.1); s.shape(Q, 'pinch'); s.reach(Q, { chest: [S[Q] * 40, 34, 56] }, { d: 0.24, async: true }); s.look(C.t).mood('effort'); s.effort(0.7); s.color(cTok, 'coral'); const y1 = (h) => { const q = lie(h); return q.y + Math.tan(q.rot) * xb + 10; };
      s.reach(P, [xb, y1((c + d) * u), 8], { d: 0.3, shape: 'flat', fingers: [S[P] * 0.6, 0, 0.8], palm: [0, -1, 0], stretch: 1.7 }); s.pose({ lean: Math.sign(xb) * 0.16 }, 0.2, { async: true }); let v = c; const dir = Math.sign(fix - c) || -1; let tag = C.t;
      while (v !== fix) { v += dir; const h = v * u; const q = lie(h + d * u); const T = 0.15; C.o.c.sy.to(s.t, v / c, T); C.o.pos.to(s.t, [xb, h / 2, 0], T); s.move(E.o, { y: h + (d * u) / 2 }, T); s.move(E.t, { y: h + (d * u) / 2 }, T); s.hide(tag, 0.02); tag = s.text(v, [xb, h / 2, 28], { size: 40 }); s.move(tray, { y: q.y, rot: q.rot }, T); s.hand[P].p.to(s.t, [xb, y1(h + d * u), 8], T); s.c.hip.bump(s.t, T, 4); s.sfx('tap'); s.wait(T + 0.02); }
      s.effort(0); const good = s.replace(cTok, String(fix), { l }); void good; s.color(eq, 'mint'); s.sfx('ding'); s.color(tag, 'mint'); s.straight(0.25, { async: true }); s.rest(P, 0.3); s.mood('focus'); s.wait(0.1);
      const m2 = (a + b) * u + 11; cup.c.sag.to(s.t, 0, 0); cup.c.rot.to(s.t, 0, 0); s.look(cup); s.reach(Q, [0, m2 + 18, 14], { d: 0.36, shape: 'pinch', arc: 12 }); cup.pos.to(s.t, onTray, 0.05); s.sfx('place'); s.shape(Q, 'open'); s.reach('B', { R: [-46, m2 + 28, 20], L: [46, m2 + 28, 20] }, { d: 0.22, shape: 'open' }); s.wait(0.15);
      s.reach('B', { R: { chest: [-22, -34, -34] }, L: { chest: [22, -34, -34] } }, { d: 0.34, shape: 'relaxed', async: true }); s.pose({ bow: 0.3 }, 0.35); s.wait(0.55); s.mood('proud'); s.glance({ hold: 0.45, wait: true });
      s.pose({ bow: 0 }, 0.2, { async: true }); s.reach(Q, [0, m2 + 18, 14], { d: 0.26, shape: 'pinch' }); cup.pos.to(s.t, { hand: Q, off: [0, -14, 6] }, 0.05); s.sfx('grab'); s.reach(Q, { head: [S[Q] * 14, -8, 52] }, { d: 0.32, shape: 'pinch' }); cup.c.rot.to(s.t - 0.1, S[Q] * -0.5, 0.2).to(s.t + 0.4, 0, 0.2); s.c.nod.bump(s.t - 0.1, 0.55, -0.22); s.wait(0.45); s.put(cup, [0, m2, 12], { d: 0.3 }); s.home({ mood: 'happy' });
    },
  },
  {
    id: 'compare_sea_depth', ar: 'ينزّل الخيط في البحر', moment: 'compare', takes: 'two negative numbers, the nearer to zero first', demo: { a: -3, b: -8 },
    run(s, { a, b }) {
      const D = s.D; const deep = Math.abs(b); const u = Math.min(28, 216 / deep); const y0 = deep * u + 36; const deck = y0 + 12; const lev = (n) => y0 + n * u; const M = (n) => String(n).replace('-', '−'); const k = D < 0 ? 'R' : 'L'; const o = k === 'R' ? 'L' : 'R';
      s.prop('sea', [0, 0, -30], { parts: [{ t: 'box', s: [1500, y0, 2], p: [0, y0 / 2 - 20, 0], c: '#2C86B8', flat: true, a: 0.42, line: 0 }, { t: 'box', s: [1500, 5, 2], p: [0, y0 - 1, 1], c: '#CDEFF5', flat: true, a: 0.85, line: 0 }] }); s.prop('quay', [-D * 330, deck / 2 - 20, 40], { parts: [{ t: 'round', s: [420, deck + 40, 6, 90], c: '#A88F6C' }, { t: 'round', s: [430, 14, 4, 96], p: [0, deck / 2 + 13, 0], c: '#C9B08A' }], w: 420, h: deck });
      const x1 = -D * 4; const x2 = -D * 76; const bar = deck + 70; s.prop('davit', [-D * 128, deck, 60], { parts: [{ t: 'cyl', s: [6, 7, 76], p: [0, 38, 0], c: DARK }, { t: 'round', s: [150, 9, 3, 12], p: [D * 66, 72, 0], c: WOOD }] });
      const sx = D * 150; for (let i = 0; i <= deep; i += 1) s.obj('ink', { pts: [[-11, 0], [11, 0]], width: 4, color: '#CDEFF5' }, [sx, lev(-i), 0], { k: 1 }); s.obj('ink', { pts: [[0, 0], [0, -deep * u]], width: 3, color: '#CDEFF5' }, [sx, y0, 0], { k: 1 }); s.text('0', [sx + D * 44, y0 + 2, 0], { size: 50, color: '#CDEFF5' });
      const lead = (x) => s.prop('lead', { hand: k, off: [0, -22, 0] }, { parts: [{ t: 'lathe', s: [[0, 0], [13, 0], [14, 8], [7, 26], [0, 28]], c: '#5C6B73' }], w: 28, h: 28, show: false, x });
      s.c.ground.to(0, deck, 0); s.enter(-D * 176, { face: D * 0.5 }); s.look([x1, 60, 0]).mood('think'); s.wait(0.35); const nums = [];
      const sink = (x, n, per) => {
        const w = lead(x); s.show(w, 0.15); const line = s.rope({ hand: k }, { obj: w.id, off: [0, 26, 0] }, { sag: 2, r: 2, color: '#F3E3BE' }); s.pose({ lean: D * 0.24, bow: 0.18 }, 0.3, { async: true }); s.reach(k, [x, bar + 14, 62], { d: 0.36, shape: 'fist', stretch: 1.75 }); s.look(w); w.pos.to(s.t, [x, y0 - 6, 60], 0.16, 'in'); s.wait(0.16); s.sfx('pour');
        for (let i = 1; i <= n; i += 1) { w.pos.to(s.t, [x, lev(-i) - 13, 60], per * 0.8); s.hand[k].p.to(s.t, [x, bar + 26, 62], per * 0.4).to(s.t + per * 0.45, [x, bar + 12, 62], per * 0.45); s.c.nod.bump(s.t, per, 0.1); s.sfx('tap', per * 0.8); if (n > 4) { s.c.bow.to(s.t, 0.18 + (0.34 * i) / n, per); s.c.hip.to(s.t, (12 * i) / n, per); } s.wait(per); }
        line.o.ends[0] = [x, bar + 2, 62]; s.sfx('cloth'); s.wait(0.1); const t = s.text(M(-n), [x + D * 60, lev(-n), 10], { size: 66, color: 'coral', show: false }); s.show(t, 0.25); nums.push(t); return t;
      };
      sink(x1, Math.abs(a), 0.2); s.glance({ hold: 0.4, wait: true, mood: 'happy' }); s.rest(k, 0.25); s.straight(0.25);
      sink(x2, deep, 0.15); s.c.cap.to(s.t, 15, 0.1, 'out'); s.c.lean.to(s.t, D * 0.36, 0.14); s.mood('oops'); s.reach(o, { head: [-D * 16, 52, 30] }, { d: 0.16, shape: 'flat', arc: 4 }); s.c.cap.to(s.t, 0, 0.1, 'in'); s.sfx('cloth'); s.rest(k, 0.3); s.pose({ lean: -D * 0.05, bow: 0, hip: 0 }, 0.36); s.mood('laugh'); s.glance({ hold: 0.4, wait: true }); s.rest(o, 0.3); s.straight(0.2, { async: true });
      // the flat hand goes from the height of the first to the height of the second: lower is smaller
      s.look(nums[0]).mood('focus'); s.reach(k, { chest: [D * 72, 44, 34] }, { d: 0.26, shape: 'flat', fingers: [D, 0, 0.2], palm: [0, -1, 0] }); s.pop(nums[0], 0.25, 0.35); s.wait(0.2); s.look(nums[1]); s.hand[k].p.to(s.t, { chest: [D * 72, -44, 34] }, 0.45, 'heavy'); s.wait(0.4); s.pop(nums[1], 0.25, 0.35); s.say('الأعمق أصغر', { d: 0.9 }); s.wait(0.35);
      const yl = deck + 128; const big = 92; const A2 = s.text(M(b), s.posOf(nums[1]), { size: big, color: 'coral' }); const B2 = s.text(M(a), s.posOf(nums[0]), { size: big, color: 'coral' }); const lt = s.text(D < 0 ? '>' : '<', [D * 190, yl, 0], { size: big, show: false }); for (const q of [A2, B2]) q.c.s.to(s.t, 0.72, 0).to(s.t, 1, 0.5);
      const xs = s.slots([A2.w, lt.w, B2.w], { x: D * 190, size: big }); s.move(A2, { x: xs[0], y: yl, z: 0 }, 0.55, { arc: 20 }); s.move(B2, { x: xs[2], y: yl, z: 0 }, 0.55, { arc: 20, dt: 0.12 }); s.move(lt, { x: xs[1] }, 0); s.look([D * 190, yl, 0]); s.rest(k, 0.4); s.wait(0.62); s.show(lt, 0.22); s.sfx('ding'); const l = s.become([A2, lt, B2]); l.src = `${M(b)}<${M(a)}`; s.wait(0.35); s.home({ mood: 'proud' });
    },
  },
];
