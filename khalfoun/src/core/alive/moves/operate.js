// He does the operation with his body, on the real numbers. (see ./index.js)
export const OPERATE = [
  {
    id: 'op_take_from_both', ar: 'يسحب نفس العدد من الطرفين', moment: 'operate', takes: 'x-side + n = m', demo: { line: '3x+5=20', n: '5', left: '15', result: '3x=15' },
    run(s, { line, n, left }) {
      const D = s.D; const l = s.raise(s.have(line, { y: 322 }), 322, 0.3); const eq = l.find('='); const plus = l.find('+') || l.find('−'); const five = l.toks[l.toks.indexOf(plus) + 1]; const big = l.toks[l.toks.length - 1];
      const e = s.posOf(eq); const pb = s.posOf(big); s.enter(pb[0] + D * 30); s.look(big).mood('think'); s.wait(0.25);
      // the big number is cracked into two: what we take, and what stays
      s.reach('B', { R: [pb[0] - 66, 292, 40], L: [pb[0] + 66, 292, 40] }, { d: 0.26, shape: 'flat', stretch: 1.6, fingers: [0, 1, 0] }); s.wait(0.08); s.par(() => s.reach('R', [pb[0] - 20, 292, 40], { d: 0.09, e: 'in', shape: 'flat' }), () => s.reach('L', [pb[0] + 20, 292, 40], { d: 0.09, e: 'in', shape: 'flat' }));
      s.sfx('crack'); s.hide(big, 0.06, { how: 'shrink' }); const size = l.size; const take = s.text(n, pb, { size, color: 'coral' }); const p2 = s.text('+', pb, { size }); const keep = s.text(left, pb, { size }); s.burst(pb, { r: 60 });
      const gap = size * 0.2; let cx = e[0] + (D * eq.w) / 2 + D * gap; const place = (q) => { const x = cx + (D * q.w) / 2; cx += D * (q.w + gap); return x; }; for (const q of [take, p2, keep]) s.move(q, { x: place(q) }, 0.34, { e: 'back' });
      s.rest('B', 0.26); s.color(five, 'coral'); s.pop([five, take], 0.2, 0.4); s.wait(0.4);
      // one hand on each side of the equals sign, and both pull at the same moment
      s.walk(e[0], { face: 0 }); s.look('class').mood('sly'); const pf = s.posOf(five); const pt = s.posOf(take); const rightIsFive = pf[0] > e[0];
      const A = rightIsFive ? take : five; const B = rightIsFive ? five : take; const pa = s.posOf(A); const pc = s.posOf(B); s.stance(1.8);
      s.reach('B', { R: [pa[0], pa[1] - 34, 34], L: [pc[0], pc[1] - 34, 34] }, { d: 0.32, shape: 'grip', stretch: 1.8, fingers: [0, 1, 0.1] }); s.held(A, 'R', [0, 34, -28], 0.3); s.held(B, 'L', [0, 34, -28], 0.3); s.sfx('grab');
      s.mood('effort').effort(0.8); s.pose({ hip: 14 }, 0.16, { async: true }); s.wobble([A, B], 0.06, 0.4); s.wait(0.42);
      s.par(() => { s.hand.R.p.to(s.t, [e[0] - 58, 92, 80], 0.26, 'in'); s.hand.L.p.to(s.t, [e[0] + 58, 92, 80], 0.26, 'in'); s.wait(0.26); }, () => s.pose({ hip: 34, sq: 0.88 }, 0.26, { e: 'in' })); s.sfx('pop'); s.effort(0);
      const op = [plus, p2]; s.hide(op, 0.12, { how: 'shrink' }); s.mood('laugh'); s.hide([A, B], 0.2, { dt: 0.24, how: 'shrink' }); s.puff(e[0] - 58, 70); s.puff(e[0] + 58, 70);
      const rest = [...l.toks.slice(0, l.toks.indexOf(plus)), eq, keep]; s.settle(rest, { x: -30, y: 322, size, d: 0.5, dt: 0.3, e: 'back' }); s.wait(0.4); s.pose({ hip: 0, sq: 1 }, 0.36, { e: 'back' }); s.shape('B', 'open'); s.wait(0.1); s.rest('B', 0.3); s.feetHome(); s.color(keep, 'mint'); s.wait(0.2);
      const r = s.become(rest, { x: -30, y: 322, size }); s.moveLine(r, { y: 300 }, 0.3); s.home({ mood: 'proud' }); s.wait(0.2);
    },
  },
  {
    id: 'op_serve_the_bracket', ar: 'يقهوي كل اللي داخل القوس', moment: 'operate', takes: 'k(a+b)', demo: { k: '3', a: 'x', b: '4', ka: '3x', kb: '12' },
    run(s, { k, a, b, ka, kb }) {
      // the bracket stands on the floor like guests in a row; he serves from behind them
      const D = s.D; const Y0 = 62; const size = 122; const l = s.line([k, '(', a, '+', b, ')'], { y: Y0, x: 0, size, gap: 0.26 }); const [K, , A, , B] = l.toks; const pk = s.posOf(K); const h = D < 0 ? 'R' : 'L';
      s.enter(pk[0] - D * 6, { depth: 'behind' }); s.look(K).mood('happy'); s.wait(0.35);
      const pot = s.prop('dallah', [pk[0], pk[1], 40], { w: 70, h: 70, show: false, label: k, labelSize: 40, labelAt: [0, 20, 30], labelColor: '#5b3a12', ch: { sx: D < 0 ? 1 : -1 } });
      s.pose({ hip: 12, bow: 0.3 }, 0.22, { async: true }); s.reach(h, [pk[0], pk[1] + 34, 0], { d: 0.28, shape: 'grip' }); s.hide(K, 0.12, { how: 'shrink' }); s.show(pot, 0.24); s.burst(K, { r: 50 }); pot.pos.to(s.t, { hand: h, off: [D * 20, -34, 4] }, 0.05); s.sfx('pop'); s.pose({ hip: 0, bow: 0 }, 0.25, { async: true }); s.reach(h, { chest: [D * 50, 22, 40] }, { d: 0.25, shape: 'grip' });
      const serve = (q, to) => {
        const p = s.posOf(q); s.walk(p[0] - D * 92, { face: D * 0.55 }); s.look(q).mood('focus'); s.par(() => s.reach(h, [p[0] - D * 34, 214, 10], { d: 0.3, shape: 'grip', stretch: 1.4 }), () => { s.c.lean.to(s.t, D * 0.12, 0.3); pot.c.rot.to(s.t + 0.2, -D * 0.62 * -1, 0.24); s.wait(0.4); });
        const top = [p[0] + D * 14, 214]; const st = s.obj('ink', { pts: [top, [top[0] + D * 5, 176], [top[0] + D * 6, p[1] + 40]], width: 7, color: '#A8692C' }, [0, 0, -4], { k: 0 }); st.c.k.to(s.t, 1, 0.16, 'lin'); s.sfx('pour'); s.wait(0.55); s.hide(st, 0.1); pot.c.rot.to(s.t, 0, 0.2); s.sfx('ding'); s.burst(p, { r: 66, color: '#7BE3B0' }); const n = s.swap(q, to, { color: 'mint' }); s.reach(h, { chest: [D * 50, 22, 40] }, { d: 0.26, shape: 'grip' }); s.straight(0.2, { async: true }); return n;
      };
      const nA = serve(A, ka); const nw = nA.w - A.w; for (const [i, q] of l.toks.entries()) if (i !== 2 && i !== 0) s.move(q, { x: s.posOf(q)[0] + (i < 2 ? -D : D) * nw * 0.5 }, 0.3, { e: 'back' });
      s.mood('proud'); s.look('class'); s.walk(s.x - D * 70, { face: 0 }); s.mood('happy').wait(0.15);
      s.sfx('ahem'); s.wobble(B, 0.16, 0.6); s.color(B, 'coral'); s.pop(B, 0.2, 0.4); s.wait(0.35); s.mood('oops'); s.look(B); s.c.y.bump(s.t, 0.2, 14); s.wait(0.42); s.look('class').wait(0.35);
      const nB = serve(B, kb); s.hide(pot, 0.2, { how: 'shrink' }); s.rest(h, 0.3); s.hide([l.toks[1], l.toks[5]], 0.2); const r = [nA, l.toks[3], nB]; s.settle(r, { x: 0, size, d: 0.45, e: 'back' }); s.become(r, { x: 0, y: Y0, size }); s.wait(0.35); s.home({ mood: 'proud' });
    },
  },
  {
    id: 'op_carry_to_blank', ar: 'يشيل العدد ويثبّته في الفراغ', moment: 'operate', takes: 'line with one blank + choices', demo: { line: '8|+|□|=|13', answer: '5', choices: ['3', '5', '7'] },
    run(s, { line, answer, choices }) {
      const D = s.D; const l = s.have(line, { y: 300, x: -120 }); const hole = l.find('□'); const ph = s.posOf(hole); const xs = [250, 350, 450]; const cs = choices.map((c, i) => s.text(c, [xs[i], 44, 20], { size: 92 })); const pick = cs[choices.indexOf(answer)];
      s.enter(170); s.look(hole).mood('think'); s.pop(hole, 0.2, 0.4); s.wait(0.45); s.look(cs[0]); s.wait(0.25); s.look(cs[2]); s.wait(0.25); s.look(pick).mood('sly'); s.wait(0.2);
      const pp = s.posOf(pick); s.walk(pp[0] - 6, { face: 0 }); s.pose({ hip: 26, bow: 0.5 }, 0.26, { async: true }); s.grab('B', pick, { w: 0.75 }); s.heave(pick, 'over'); s.glance({ hold: 0.35, wait: true, mood: 'effort' });
      s.walk(ph[0] + 6, { v: 'heavy', face: 0 }); s.look(hole); s.wait(0.12); s.pose({ hip: 22, sq: 0.88 }, 0.24); s.pose({ hip: 0, sq: 1.08 }, 0.12, { e: 'out', async: true });
      const g = pick.grip; void g; s.c.y.bump(s.t, 0.36, 34); s.sfx('jump'); s.wait(0.13); s.free(pick); pick.pos.to(s.t, [ph[0], ph[1], 2], 0.12, 'out'); s.hide(hole, 0.08); s.wait(0.12); s.sfx('slam'); s.color(pick, 'mint'); s.pop(pick, 0.22, 0.36); s.burst(pick, { r: 80 }); for (const q of l.toks) s.wobble(q, 0.05, 0.4);
      s.effort(0).mood('laugh'); s.shape('B', 'open'); s.wait(0.14); s.c.hip.bump(s.t, 0.3, 14); s.sfx('land'); s.rest('B', 0.4); s.straight(0.3, { async: true }); s.wait(0.3); const t = l.toks.map((q) => (q === hole ? pick : q)); s.become(t, { x: l.x, y: 300, size: l.size }); s.hide(cs.filter((q) => q !== pick), 0.25); s.home({ mood: 'proud' });
    },
  },
];
