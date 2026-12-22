// The answer is fixed, checked and celebrated in one clear act. (see ./index.js)
export const SEAL = [
  {
    id: 'seal_jump_stamp', ar: 'ينط ويختم الجواب', moment: 'seal', takes: 'the answer line', demo: { line: 'x=5' },
    run(s, { line }) {
      const l = s.have(line, { y: 118, size: 130, x: 0 }); const tall = (Math.max(...l.toks.map((q) => q.h)) * 130) / l.size; const size = tall > 200 ? (130 * 200) / tall : 130; // a fraction must fit the card
      if (Math.abs(l.y - 118) > 6 || Math.abs(l.size - size) > 6) { s.moveLine(l, { y: 118, x: 0, k: size / l.size }, 0.35, { e: 'back' }); s.wait(0.35); }
      const b = s.boundsOf(l); const side = s.x > b.x ? 1 : -1; const ch = Math.max(170, Math.min(tall, 200) + 30); const card = s.card(' ', [b.x, Math.max(b.y - 4, ch / 2 + 4), -12], { cw: b.w + 90, ch, show: false, bg: '#F7E9C8' }); s.show(card, 0.3); s.color(l, '#153f47'); s.sfx('place');
      s.enter(b.x + side * (b.w / 2 + 160), { face: -side * 0.7 }); s.look(l).mood('proud'); s.wait(0.2); s.nod(2); s.wait(0.45);
      const k = side > 0 ? 'R' : 'L'; const st = s.prop('stamp', [s.x, 60, 90], { w: 70, h: 80, show: false }); s.show(st, 0.22); s.sfx('pop'); st.pos.to(s.t, { hands: [0, -44, 14] }, 0.1); s.reach('B', { R: { chest: [-16, -8, 52] }, L: { chest: [16, -8, 52] } }, { d: 0.24, shape: 'fist' }); s.look([b.x, b.y, 0]).mood('sly'); s.wait(0.25);
      const tx = b.x + side * (b.w / 2 + 40); s.hand.R.p.to(s.t, { chest: [-16, 100, 40] }, 0.26); s.hand.L.p.to(s.t, { chest: [16, 100, 40] }, 0.26); s.jump({ to: tx + side * 26, h: 96, arms: false, land: 0 }); void k;
      s.hand.R.p.to(s.t - 0.36, [tx - 16, 96, 60], 0.13, 'in'); s.hand.L.p.to(s.t - 0.36, [tx + 16, 96, 60], 0.13, 'in'); s.sfx('slam', -0.22); const at = [tx - side * 6, 62, 4]; const mark = s.obj('ink', { pts: [[-26, 4], [-8, -16], [30, 26]], width: 13, color: '#D9583F' }, at, { k: 1 }); mark.t0 = s.t - 0.23; mark.show.k[0].t = s.t - 0.23; const ring = s.obj('ink', { pts: Array.from({ length: 41 }, (_, i) => [Math.cos((i / 40) * 6.283) * 48, Math.sin((i / 40) * 6.283) * 48]), width: 7, color: '#D9583F' }, at, { k: 1 }); ring.t0 = s.t - 0.23; ring.show.k[0].t = s.t - 0.23; for (const q of [mark, ring]) q.c.rot.v0 = 0.2;
      s.aside(-0.22, () => { s.wobble(card, 0.05, 0.4); s.burst([at[0], at[1]], { r: 74, color: '#D9583F' }); }); s.mood('laugh'); s.wait(0.2); s.hide(st, 0.2, { how: 'shrink' }); s.rest('B', 0.3); s.walk(b.x + side * (b.w / 2 + 172), { back: true, face: -side * 0.3, keepLook: true }); s.look('class'); s.home({ mood: 'proud' });
    },
  },
  {
    id: 'seal_bend_question_mark', ar: 'يثني علامة السؤال وتصير صح', moment: 'seal', takes: 'question and its answer', demo: { line: '6|×|7|=|؟', answer: '42' },
    run(s, { line, answer }) {
      const D = s.D; const l = s.have(line, { y: 215, size: 110, x: 40 }); const q = l.toks[l.toks.length - 1]; const p = s.posOf(q); s.enter(p[0] + D * 90, { face: -D * 0.6 }); s.look(q).mood('sly'); const k = D < 0 ? 'L' : 'R'; s.grab(k, q, { w: 0.25, at: [0, -6, 0] }); s.sfx('pop'); s.carry(q, [s.x + D * 4, 128, 118], { d: 0.35 });
      const ans = s.text(answer, p, { size: 110, color: 'mint', show: false }); s.show(ans, 0.3); const all = [...l.toks.slice(0, -1), ans]; s.settle(all, { x: 40 - D * 20, size: 110, d: 0.35, e: 'back' }); p[0] = s.slots(all.map((x) => x.w), { x: 40 - D * 20, size: 110 }).pop(); s.burst(p, { r: 60, color: '#7BE3B0' }); s.sfx('ding'); s.wait(0.2);
      s.reach(k === 'L' ? 'R' : 'L', { chest: [D * 34, 2, 58] }, { d: 0.2, shape: 'fist' }); s.look(q).mood('effort').effort(0.9); const kn = D < 0 ? 'R' : 'L'; s.feet[kn].to(s.t, { root: [D * 14, 42, 26] }, 0.2); s.c.hip.to(s.t, 6, 0.2); q.c.sy.to(s.t + 0.1, 0.72, 0.4, 'heavy'); q.c.rot.to(s.t + 0.1, -0.5, 0.4, 'heavy'); s.hand[k].p.to(s.t, { chest: [-D * 26, -34, 56] }, 0.45, 'heavy'); s.c.bow.to(s.t, 0.34, 0.45, 'heavy'); s.wait(0.5);
      s.sfx('crack'); const at = s.posOf(q); s.hide(q, 0.04); const v = s.obj('ink', { pts: [[-24, 6], [-6, -18], [34, 32]], width: 14, color: '#7BE3B0' }, at, { k: 1 }); v.pos.to(s.t, { hand: k, off: [0, 12, 10] }, 0); s.burst(at, { r: 60 }); s.effort(0).mood('laugh'); s.foot(kn, 0, 0.18); s.pose({ hip: 0, bow: 0 }, 0.25); s.wait(0.12); s.rest(k === 'L' ? 'R' : 'L', 0.25);
      const to = [p[0] + D * (ans.w / 2 + 44), p[1] + 2, 6]; s.look(to); s.reach(k, [to[0], to[1] - 8, 40], { d: 0.32, shape: 'grip', e: 'io' }); v.pos.to(s.t, to, 0.06); s.sfx('place'); s.pop(v, 0.3, 0.3); s.wait(0.1); s.rest(k, 0.3); s.become([...l.toks.slice(0, -1), ans]); s.walk(to[0] + D * 90, { back: true, face: 0, keepLook: true }); s.home({ mood: 'proud' });
    },
  },
];
