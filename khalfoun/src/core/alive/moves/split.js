// He takes numbers apart and puts them together. (see ./index.js)
export const SPLIT = [
  {
    id: 'split_body_wedge', ar: 'يدخل بين الرقمين ويباعدهن', moment: 'split', takes: 'a two-digit number', demo: { n: '47', tens: '4', ones: '7' },
    run(s, { tens, ones }) {
      const size = 190; const y = 84; const a = s.text(tens, [-48, y, 0], { size }); const b = s.text(ones, [48, y, 0], { size }); const zero = s.text('0', [48, y, -14], { size, show: false }); s.move(a, { x: -a.w / 2 - 3 }, 0); s.move(b, { x: b.w / 2 + 3 }, 0); zero.pos.to(0, [b.w / 2 + 3, y, -14], 0);
      s.enter(250); s.look(b).mood('think'); s.wait(0.25); s.walk(150, { face: -0.8 }); s.reach('R', [104, 170, 40], { d: 0.25, shape: 'flat' }); s.c.lean.to(s.t, -0.2, 0.2); s.wait(0.3); s.glance({ hold: 0.5, mood: 'sly', wait: true }); s.rest('R', 0.2);
      s.walk(10, { v: 'tiptoe', face: 0, keepLook: true }); s.look('class'); s.mood('focus'); s.pose({ sq: 1.14 }, 0.2); s.reach('B', { R: [-34, 128, 56], L: [34, 128, 56] }, { d: 0.24, shape: 'flat', palm: undefined }); s.hand.R.palm.to(s.t - 0.1, [-1, 0, 0]); s.hand.L.palm.to(s.t - 0.1, [1, 0, 0]);
      s.mood('effort').effort(1); s.sfx('creak'); for (let i = 1; i <= 2; i += 1) { s.stance(1 + i * 0.7, 0.2); s.move(a, { x: -a.w / 2 - 3 - i * 6 }, 0.26, { e: 'heavy' }); s.move(b, { x: b.w / 2 + 3 + i * 12 }, 0.26, { e: 'heavy' }); s.c.hip.to(s.t, i * 9, 0.25); s.wait(0.36); }
      const far = b.w / 2 + 215; s.show(zero, 0.01, { from: 'none' }); const zx = -a.w / 2 - 15 + a.w / 2 + zero.w / 2 + 6; void zx; s.sfx('slide'); s.reach('L', [98, 124, 50], { d: 0.32, shape: 'flat', async: true, stretch: 1.7 }); s.reach('R', [-62, 124, 50], { d: 0.32, shape: 'flat', async: true }); s.move(b, { x: far }, 0.6, { e: 'out' }); s.stance(2.9, 0.24); s.pose({ hip: 26 }, 0.3); s.effort(0); s.mood('surprise'); s.wait(0.18);
      // the zero that was behind the ones all the time
      s.look(zero); s.move(zero, { z: 0 }, 0.2); s.color(zero, 'sun'); s.pop(zero, 0.14, 0.4); s.sfx('ding'); s.rest('B', 0.35); s.pose({ hip: 0, sq: 1 }, 0.3, { async: true }); s.feetHome(); s.wait(0.3);
      const zp = -14 + zero.w / 2; s.move(a, { x: zp - zero.w / 2 - a.w / 2 - 4 }, 0.4, { e: 'back' }); s.move(zero, { x: zp }, 0.4, { e: 'back' }); s.walk(far + b.w / 2 + 84, { v: 'scurry', face: -0.5 }); const plus = s.text('+', [(zp + zero.w / 2 + far - b.w / 2) / 2, y, 0], { size: 130, show: false }); s.show(plus, 0.24); s.sfx('pop'); s.color(b, 'mint'); s.look(plus); s.mood('proud'); s.wait(0.3); s.look('class'); s.become(s.D < 0 ? [b, plus, a, zero] : [a, zero, plus, b]); s.home();
    },
  },
];
