// Two seconds of life between the steps: he is there with them. (see ./index.js)
export const BETWEEN = [
  {
    id: 'btw_dust_hands', ar: 'ينفض الطباشير من يدينه', moment: 'between', takes: 'nothing', demo: { line: 'x=5' },
    run(s, { line }) {
      if (line) s.have(line, { x: -120 }); s.look('down').mood('focus'); s.reach('B', { R: { chest: [-13, -16, 58] }, L: { chest: [13, -8, 58] } }, { d: 0.26, shape: 'flat', fingers: [0, 0.6, 0.8] });
      for (let i = 0; i < 3; i += 1) { s.hand.R.p.to(s.t, { chest: [-7, -2, 58] }, 0.09).to(s.t + 0.1, { chest: [-13, -22, 58] }, 0.09); s.hand.L.p.to(s.t, { chest: [7, -22, 58] }, 0.09).to(s.t + 0.1, { chest: [13, -4, 58] }, 0.09); s.sfx('dust'); s.puff(s.x, 96 + i * 3, { n: 4, s: 0.45, color: '#ffffff' }); s.wait(0.21); }
      s.rest('B', 0.3); s.look('class').mood('proud'); s.pose({ bow: -0.05 }, 0.2); s.pose({ bow: 0 }, 0.25);
    },
  },
  {
    id: 'btw_step_back_read', ar: 'يرجع خطوة ويقرا اللي كتبه', moment: 'between', takes: 'line', demo: { line: '3x+5=20' },
    run(s, { line }) {
      const D = s.D; const l = s.have(line, { x: -60 }); const b = s.boundsOf(l); const side = s.x > b.x ? 1 : -1; s.c.x.to(0, b.x + side * (b.w / 2 + 60), 0); s.walk(b.x + side * (b.w / 2 + 118), { back: true, v: 'stroll', face: -side * 0.75, keepLook: true }); s.reach(side > 0 ? 'L' : 'R', { chest: [side * 16, 26, 52] }, { d: 0.26, shape: 'one', async: true }); s.mood('think');
      for (const q of l.toks) { s.look(q); s.c.nod.bump(s.t, 0.16, 0.05); s.wait(0.16); } s.wait(0.25); s.mood('happy'); s.nod(2, 0.14); s.wait(0.3); s.rest('B', 0.3); s.look('class'); void D; s.face(-side * 0.25, 0.25); s.wait(0.25);
    },
  },
  {
    id: 'btw_fix_cap', ar: 'يعدّل كمته', moment: 'between', takes: 'nothing', demo: { line: 'x=5' },
    run(s, { line }) {
      if (line) s.have(line, { x: -120 }); s.look('up').mood('think'); s.reach('B', { R: { head: [-40, 40, 26] }, L: { head: [40, 40, 26] } }, { d: 0.28, shape: 'pinch', fingers: [0, 1, -0.2] }); s.c.cap.to(s.t, 9, 0.12, 'out').to(s.t + 0.16, 0, 0.12, 'in'); s.c.roll.bump(s.t, 0.4, 0.1); s.sfx('cloth'); s.wait(0.34); s.rest('B', 0.32); s.look('class').mood('proud'); s.nod(1); s.wait(0.35);
    },
  },
];
