// He hands the question to the class and waits, alive but quiet. (see ./index.js)
export const ASK = [
  {
    id: 'ask_stand_in_the_gap', ar: 'يوقف مكان العدد الناقص', moment: 'ask', takes: 'line with one blank', demo: { line: '7|+|□|=|12' },
    run(s, { line }) {
      const l = s.have(line, { y: 190, size: 120, x: -40 }); const hole = l.find('□'); const p = s.posOf(hole); const i = l.toks.indexOf(hole); const need = 150;
      s.look(hole).mood('think'); s.wait(0.3); l.toks.forEach((q, j) => { if (j !== i) { const d = Math.sign(s.posOf(q)[0] - p[0]); s.move(q, { x: s.posOf(q)[0] + (d * (need - hole.w)) / 2 }, 0.4, { dt: 0.5 }); } });
      s.enter(p[0] + 210, { face: -0.8 }); s.wait(0.3); s.walk(p[0] + 150, { v: 'scurry', face: -0.8 }); s.jump({ to: p[0], h: 60 }); s.hide(hole, 0.1); s.face(0, 0.2); s.look('class');
      // he tries to look like a number: a one, a seven, an eight
      s.mood('proud'); s.pose({ sq: 1.1 }, 0.2, { async: true }); s.hand.R.p.to(s.t, { chest: [-30, -72, 20] }, 0.2); s.hand.L.p.to(s.t, { chest: [30, -72, 20] }, 0.2); s.wait(0.5);
      s.reach('B', { R: { chest: [-78, 74, 10] }, L: { chest: [78, 74, 10] } }, { d: 0.26, shape: 'flat', fingers: undefined }); s.stance(0.5); s.mood('happy'); s.wait(0.5);
      s.reach('B', { R: { chest: [-14, 116, 20] }, L: { chest: [14, 116, 20] } }, { d: 0.26, shape: 'flat' }); s.stance(2.4); s.wait(0.42); s.mood('worry'); s.shakeHead(2); s.rest('B', 0.3); s.feetHome(); s.pose({ sq: 1 }, 0.2, { async: true }); s.wait(0.4);
      s.reach('B', { R: { chest: [-66, 10, 46] }, L: { chest: [66, 10, 46] } }, { d: 0.26, shape: 'open', palm: [0, 1, 0.2] }); s.c.hip.bump(s.t - 0.1, 0.3, -6); s.mood('ask'); s.say('من المفروض يكون مكاني؟', { d: 1.3 }); s.pose({ roll: 0.16 }, 0.25, { async: true }); s.wait(1.4); s.rest('B', 0.3); s.pose({ roll: 0 }, 0.2, { async: true }); s.wait(0.3);
    },
  },
  {
    id: 'ask_freeze_mid_lift', ar: 'يتجمّد والعدد فوق راسه', moment: 'ask', takes: 'one number (the next step)', demo: { line: '3x=15', n: '15' },
    run(s, { line }) {
      const D = s.D; const l = s.have(line, { y: 180, x: -120, size: 110 }); const q = l.toks[l.toks.length - 1]; const p = s.posOf(q); s.enter(p[0] + 2); s.look(q); s.pose({ hip: 12 }, 0.2, { async: true }); s.grab('B', q, { w: 0.7 }); s.heave(q, 'over'); s.walk(p[0] + D * 150, { v: 'heavy', face: 0 });
      s.look('class').mood('ask'); s.say('وين أحطه؟', { d: 0.8 }); s.wait(0.9); s.mood('effort'); for (let i = 0; i < 4; i += 1) { s.effort(0.4 + i * 0.2, 0.2); s.c.roll.bump(s.t, 0.4, 0.05 * (i % 2 ? 1 : -1)); s.c.hip.to(s.t, 4 + i * 5, 0.4); s.look(i % 2 ? { head: [160, 40, 300] } : { head: [-160, 40, 300] }); s.wait(0.42); }
      s.look('class').mood('worry'); s.wait(0.7); s.keepsHold = true; // he stays like that until the class answers
    },
  },
];
