// He makes the class look at one place. (see ./index.js)
const arc = (cx, cy, rx, ry, a0, a1, n = 26) => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });

export const SPOT = [
  {
    id: 'spot_trip_on_minus', ar: 'يتعثر في السالب', moment: 'spot', takes: 'line with a minus', demo: { line: '7−(−2)=9', part: 1 },
    run(s, { line, part }) {
      const D = s.D; const l = s.have(line, { y: 215 }); const m = l.find(part); const home = s.posOf(m); const floor = 12;
      // the sign has slipped to the floor; he strolls by without looking
      s.move(m, { y: floor }, 0); const x0 = home[0] - D * 230; s.c.x.to(s.t, x0, 0); s.look([D * 500, 330, 100]).mood('calm'); s.sfx('whistle'); s.walk(home[0] - D * 34, { v: 'stroll', keepLook: true });
      s.sfx('trip'); s.mood('surprise'); s.wobble(m, 0.5, 0.5); s.c.lean.to(s.t, D * 0.55, 0.16, 'out').to(s.t + 0.2, D * -0.12, 0.28).to(s.t + 0.5, 0, 0.3);
      s.reach('R', { chest: [-80, 60, 30] }, { d: 0.16, shape: 'spread', async: true }); s.reach('L', { chest: [80, 40, 30] }, { d: 0.16, shape: 'spread', async: true });
      s.foot(D < 0 ? 'R' : 'L', 0.02, 0.2, 20); s.c.x.to(s.t, home[0] + D * 62, 0.45, 'out'); s.foot(D < 0 ? 'L' : 'R', 0.18, 0.2, 14); s.foot('R', 0.4, 0.16); s.wait(0.62);
      s.rest('B', 0.3); s.look(m).mood('oops'); s.face(-D * 0.8, 0.25); s.wait(0.4);
      const k = D < 0 ? 'L' : 'R'; s.pose({ hip: 26, bow: 0.62 }, 0.28, { async: true }); s.wait(0.1); s.grab(k, m, { w: 0.15, at: [0, 0, 0] });
      s.pose({ hip: 0, bow: 0 }, 0.34, { async: true }); s.carry(m, [home[0] + D * 16, 176, 100], { d: 0.36 }); s.look('class').mood('ask'); s.color(m, 'coral'); s.wait(0.55);
      s.look(m).mood('proud'); s.put(m, home, { d: 0.32 }); s.pop(m, 0.4, 0.4, -0.1); s.burst(m, { r: 46, color: '#FF8A73', n: 8 }); s.wait(0.2); s.clear(l);
    },
  },
  {
    id: 'spot_hoop_sign', ar: 'يرمي حلقة على الحد مع إشارته', moment: 'spot', takes: 'line, two neighbouring pieces', demo: { line: '8x−3=13', from: 1, to: 2 },
    run(s, { line, from, to }) {
      const D = s.D; const l = s.have(line); const a = l.find(from); const b = l.find(to); const box = s.boundsOf([a, b]); const R = Math.max(box.w / 2 + 22, 58);
      s.clear(l, { mood: 'sly' }); const k = s.near(box.x); const side = Math.sign(box.x - s.x);
      const hoop = s.prop('hoop', [s.x + side * 60, 150, 90], { r: 46, w: 90, h: 90, show: false }); s.show(hoop, 0.2); s.sfx('pop'); s.reach(k, { chest: [side * 62, 24, 44] }, { d: 0.24, shape: 'grip', async: true }); hoop.pos.to(s.t, { hand: k, off: [side * 4, 34, 0] }, 0.2); s.wait(0.3);
      s.look([box.x, box.y, 0]).mood('focus'); for (let i = 0; i < 2; i += 1) { s.hand[k].p.to(s.t, { chest: [side * 74, 34, 44] }, 0.15).to(s.t + 0.15, { chest: [side * 48, 10, 44] }, 0.17); s.wait(0.32); }
      s.c.lean.to(s.t, -side * 0.16, 0.18).to(s.t + 0.18, side * 0.2, 0.12, 'out').to(s.t + 0.5, 0, 0.4); s.hand[k].p.to(s.t, { chest: [side * 20, 0, 40] }, 0.18).to(s.t + 0.18, { chest: [side * 96, 70, 30] }, 0.12, 'in'); s.wait(0.27); s.shape(k, 'open'); s.sfx('whoosh');
      hoop.pos.to(s.t, [box.x, box.y, 18], 0.52, 'soft', 95); hoop.c.rx.to(s.t, 0.5, 0.2).to(s.t + 0.3, 0, 0.22); hoop.c.rot.to(s.t, -side * 6.28, 0.52, 'lin'); hoop.c.sx.to(s.t + 0.2, R / 46, 0.32); hoop.c.sy.to(s.t + 0.2, 1.12, 0.32); s.wait(0.52);
      s.sfx('ding'); s.wobble(hoop, 0.1, 0.6); s.pop([a, b], 0.16, 0.36); s.color([a, b], 'sun'); s.rest(k, 0.3); s.mood('proud'); s.jump({ h: 26, wind: 0.14 }); s.look([a, b][0]).wait(0.2); s.home();
    },
  },
  {
    id: 'spot_knock_like_watermelon', ar: 'يدق على الحدود ويسمع', moment: 'spot', takes: 'line with an unknown', demo: { line: '3x+5=20' },
    run(s, { line }) {
      const D = s.D; const l = s.raise(s.have(line), 300, 0.01); const nums = l.toks.filter((q) => !/^[+−=×÷]$/.test(q.src)); const xs = nums.filter((q) => /[xyسص]/.test(q.src)); const others = nums.filter((q) => !xs.includes(q)); const order = [...others.slice(0, 2), xs[0]].filter(Boolean);
      for (const [i, q] of order.entries()) {
        const p = s.posOf(q); const un = q === xs[0]; const side = s.x > p[0] ? 1 : -1; const k = side > 0 ? 'R' : 'L';
        s.walk(p[0] + side * 74, { face: -side * 0.75, v: i ? 'go' : 'go' }); s.look(q).mood('focus'); s.pose({ lean: -side * 0.16, roll: -side * 0.18 }, 0.2, { async: true });
        s.reach(k, [p[0] + side * 22, p[1] - 30, 40], { d: 0.26, shape: 'fist', stretch: 1.7 });
        for (let j = 0; j < 3; j += 1) { s.hand[k].p.to(s.t, [p[0] + side * 30, p[1] - 38, 44], 0.08).to(s.t + 0.09, [p[0] + side * 14, p[1] - 26, 30], 0.06, 'in'); s.sfx(un ? 'hollow' : 'knock', 0.14); s.wobble(q, un ? 0.1 : 0.03, 0.22, 0.13); s.wait(0.2); }
        if (un) { s.mood('surprise'); s.wait(0.35); s.pop(q, 0.25, 0.5); s.color(q, 'sun'); s.glance({ hold: 0.7, mood: 'ask', wait: true }); } else { s.nod(1); s.mood('proud'); s.wait(0.24); }
        s.rest(k, 0.26); s.straight(0.2, { async: true });
      }
      const x = xs[0]; if (x) { const p = s.posOf(x); const g = s.glow(x, { soft: true, pad: 40, alpha: 0.6 }); s.wait(0.2); void p; void g; } s.clear(l);
    },
  },
  {
    id: 'spot_circle_it', ar: 'يحوّط المهم بقلمه', moment: 'spot', takes: 'line and one piece', demo: { line: '12+7×2', from: 2, to: 4 },
    run(s, { line, from, to }) {
      const l = s.have(line); const b = s.boundsOf(l.toks.slice(from, to + 1)); const side = s.x > b.x ? 1 : -1; s.walk(b.x + side * (b.w / 2 + 92), { face: -side * 0.7 });
      s.mood('focus'); s.draw(arc(b.x, b.y, b.w / 2 + 24, b.h / 2 + 8, side > 0 ? 20 : 160, side > 0 ? 400 : -220), { color: 'coral', w: 8, d: 0.75 }); s.pop(l.toks.slice(from, to + 1), 0.12, 0.3); s.glance({ hold: 0.6, mood: 'sly', wait: true }); s.home({ mood: 'happy' });
    },
  },
];
