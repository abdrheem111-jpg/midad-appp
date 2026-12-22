// More ways the question comes in: he hangs it, digs it out, fishes it up, folds it. (see ./index.js)
import { SIDE } from '../pose.js';

const PALM_GREEN = '#8E9B4F'; const SAND = '#E4C48D';

export const ARRIVE2 = [
  {
    id: 'arrive_hang_terms', ar: 'ينشر الحدود على الحبل', moment: 'arrive', takes: 'terms with their signs', demo: { line: '5x−3+7' },
    run(s, { line }) {
      const D = s.D; const W = D < 0 ? 'L' : 'R'; const B = D < 0 ? 'R' : 'L'; const y = 190; const l = s.line(line, { x: 0, y, size: 100, gap: 0.24, show: false }); const b = s.boundsOf(l); const at = new Map(l.toks.map((q) => [q, s.posOf(q)])); const ry = y + l.toks[0].h / 2 + 8;
      for (const x of [b.x0 - 48, b.x1 + 48]) s.prop('post', [x, 0, -14], { h: ry + 14 }); s.rope([b.x0 - 48, ry, -4], [b.x1 + 48, ry, -4], { sag: 7, r: 2.6, color: '#EADCC0' });
      const groups = []; for (const q of l.toks) { if (/^[+−]$/.test(q.src) || !groups.length || groups[groups.length - 1].length === 2 || !/^[+−]$/.test(groups[groups.length - 1][0].src)) groups.push([q]); else groups[groups.length - 1].push(q); }
      const mid = (g) => (at.get(g[0])[0] + at.get(g[g.length - 1])[0]) / 2; const stand = (g) => { const q = g[g.length - 1]; return at.get(q)[0] + D * (q.w / 2 + 66); };
      const basket = s.prop('basket', { hand: B, off: [D * 6, -52, 0] }, { w: 92, h: 50 }); s.hand[B].p.to(s.t, { chest: [D * 46, -30, 44] }, s.t ? 0.25 : 0); s.shape(B, 'grip'); s.enter(stand(groups[0]), { face: -D * 0.45 });
      const peg = (x, w = 9) => { const p = s.prop('x', [x, ry - 5, 16], { parts: [{ t: 'round', s: [w, 27, 3, 8], c: '#C98A4B' }, { t: 'box', s: [w + 2, 3, 9], p: [0, 4, 0], c: '#C9D1D6', line: 0.6 }], w, h: 27, show: false }); s.show(p, 0.1); s.sfx('tap'); return p; };
      const take = (g) => { s.look({ hand: B }); s.reach(W, { chest: [D * 34, -20, 60] }, { d: 0.22, shape: 'pinch' }); const m = mid(g); s.show(g, 0.14); for (const q of g) q.pos.to(s.t, { hand: W, off: [at.get(q)[0] - m, y - ry, 0] }, 0); s.sfx('pop'); };
      const lift = (g) => { const m = mid(g); s.look([m, ry, 0]); s.c.sq.to(s.t, 1.07, 0.3); s.reach(W, [m, ry, 24], { d: 0.36, arc: 18, shape: 'pinch', stretch: 1.85 }); };
      const down = () => { s.c.sq.to(s.t, 1, 0.25); s.reach(W, { chest: [-D * 40, -8, 50] }, { d: 0.22, async: true }); };
      s.look('class').mood('happy'); s.wait(0.15); take(groups[0]); lift(groups[0]); for (const q of groups[0]) q.pos.to(s.t, at.get(q), 0.06); peg(mid(groups[0])); s.wobble(groups[0], 0.07, 0.5); s.wait(0.12); down();
      // only the number is pegged, so its sign drops
      const [sg, num] = groups[1]; s.walk(stand(groups[1]), { face: -D * 0.45, keepLook: true }); take([sg, num]); lift(groups[1]); num.pos.to(s.t, at.get(num), 0.06); sg.pos.to(s.t, at.get(sg), 0.06); const p1 = peg(at.get(num)[0]); s.wobble(num, 0.06, 0.4); s.wait(0.14); down();
      sg.c.rot.to(s.t, 0.5, 0.2, 'in'); const fx = at.get(sg)[0] + D * 4; sg.pos.to(s.t + 0.14, [fx, 10, 40], 0.34, 'in').to(s.t + 0.48, [fx, 10, 40], 0.2, 'lin', 22); sg.c.rot.to(s.t + 0.2, 0, 0.3); s.wait(0.1); s.look(sg).mood('surprise'); s.sfx('tap', 0.38); s.wait(0.5); s.look('class').mood('oops'); s.wait(0.45);
      s.walk(fx + D * 62, { v: 'scurry', face: -D * 0.7, keepLook: true }); s.pose({ hip: 28, bow: 0.55 }, 0.24, { async: true }); s.reach(W, [fx, 24, 66], { d: 0.28, shape: 'pinch' }); sg.pos.to(s.t, { hand: W, off: [0, -10, -10] }, 0.05); s.sfx('grab'); s.wait(0.06); s.straight(0.3, { async: true });
      s.reach(W, { chest: [-D * 52, 40, 50] }, { d: 0.26, shape: 'pinch' }); s.walk(stand(groups[1]), { back: true, face: -D * 0.45, keepLook: true }); s.look(num).mood('focus'); s.c.sq.to(s.t, 1.07, 0.25); s.reach(W, [at.get(sg)[0], y + 14, 30], { d: 0.3, stretch: 1.95 }); sg.pos.to(s.t, at.get(sg), 0.06); s.hide(p1, 0.06); s.reach(W, [mid(groups[1]), ry, 26], { d: 0.16, shape: 'pinch' }); peg(mid(groups[1]), Math.abs(at.get(sg)[0] - at.get(num)[0]) * 0.8);
      // one tug: they move together now
      s.color(groups[1], 'coral'); s.mood('sly'); for (const [i, dy] of [-16, 0].entries()) { for (const q of groups[1]) s.move(q, { y: y + dy }, i ? 0.22 : 0.12, { dt: i * 0.13, e: i ? 'back' : 'out' }); s.hand[W].p.to(s.t + i * 0.13, [mid(groups[1]), ry + dy, 26], i ? 0.2 : 0.12); } s.sfx('creak'); s.wait(0.36); s.glance({ hold: 0.3, wait: true, mood: 'proud' }); down();
      for (const g of groups.slice(2)) { s.walk(stand(g), { face: -D * 0.45, keepLook: true, v: 'scurry' }); take(g); lift(g); for (const q of g) q.pos.to(s.t, at.get(q), 0.06); peg(mid(g), g.length > 1 ? Math.abs(at.get(g[0])[0] - at.get(g[1])[0]) * 0.8 : 9); s.wobble(g, 0.05, 0.4); s.wait(0.12); down(); }
      s.walk(b.x0 + (D > 0 ? b.w : 0) + D * 116, { face: -D * 0.3, keepLook: true }); s.pose({ hip: 14, bow: 0.3 }, 0.2, { async: true }); basket.pos.to(s.t, [s.x + D * 52, 0, 64], 0.26, 'in'); s.sfx('place', 0.24); s.wait(0.24); s.home({ mood: 'proud' });
    },
  },
  {
    id: 'arrive_shuwa_pit', ar: 'يطلّع السؤال من حفرة الشوا', moment: 'arrive', takes: 'a line left from yesterday', demo: { line: '4x−1=19' },
    run(s, { line }) {
      const D = s.D; const cx = -20; const l = s.line(line, { x: cx, y: 212, show: false }); const px = cx - D * 60; const home = l.toks.map((q) => s.posOf(q)); const far = D < 0 ? 'R' : 'L'; const near = D < 0 ? 'L' : 'R';
      const tap = (n) => { s.foot(far, 0, 0.2, 16); s.c[`foot${far}`].bump(s.t, 0.2, -0.5); s.sfx(n, 0.18); s.wait(0.26); };
      s.enter(px - D * 74, { face: D * 0.6 }); s.look([px, 0, 90]).mood('think'); s.pose({ roll: D * 0.14 }, 0.2, { async: true }); tap('tap'); s.walk(px - D * 8, { face: D * 0.2, keepLook: true }); tap('tap'); tap('hollow'); s.mood('surprise'); s.wait(0.25); s.glance({ hold: 0.45, mood: 'sly', wait: true }); s.face(0, 0.2);
      // he digs: the heap grows in front of the hole
      const heap = s.prop('x', [px, -30, 100], { parts: [{ t: 'ball', s: [52], k: [1.75, 1, 0.5], c: SAND }], w: 180, h: 100, ch: { sy: 0.35, sx: 0.6 } }); s.show(heap, 0.12, { from: 'none' }); s.pose({ hip: 26, bow: 0.55 }, 0.2, { async: true }); s.mood('focus');
      for (let i = 0; i < 5; i += 1) { const k = i % 2 ? near : far; const x = SIDE[k]; s.reach(k, [px + x * 22, 12, 128], { d: 0.12, shape: 'cup', async: true, e: 'in' }); s.hand[k].p.to(s.t + 0.12, [px + x * 92, 78, 84], 0.14, 'out'); s.sfx('dust', 0.1); s.aside(0.2, () => s.puff(px + x * 96, 70, { n: 6, s: 0.7, color: SAND })); s.c.twist.bump(s.t, 0.24, x * 0.16); heap.c.sy.to(s.t + 0.1, 0.5 + i * 0.13, 0.14); heap.c.sx.to(s.t + 0.1, 0.7 + i * 0.075, 0.14); s.wait(0.21); }
      const sack = s.prop('sack', [px, -72, 82], { c: PALM_GREEN, w: 74, h: 74 }); const hold = (k) => ({ obj: sack.id, off: [SIDE[k] * 14, 66, 34] }); s.reach('B', { R: hold('R'), L: hold('L') }, { d: 0.22, shape: 'grip' }); s.sfx('grab'); s.mood('effort').effort(0.9); s.stance(1.7);
      s.pose({ hip: 14, bow: 0.35 }, 0.24, { async: true, e: 'heavy' }); s.move(sack, { y: -56 }, 0.24, { e: 'heavy' }); s.sfx('creak'); s.wait(0.3); s.pose({ hip: 26, bow: 0.5 }, 0.14, { async: true }); s.move(sack, { y: -70 }, 0.14); s.wait(0.24);
      s.pose({ hip: 0, bow: -0.08 }, 0.34, { async: true, e: 'heavy' }); s.move(sack, { y: 66, z: 100 }, 0.36, { e: 'heavy' }); s.wait(0.26); s.sfx('pop'); for (const i of [-1, 0, 1]) s.aside(i * 0.05 + 0.05, () => s.puff(px + i * 30, 30, { n: 7, s: 1.1, color: '#ffffff' })); s.effort(0); s.feetHome(); s.wait(0.14); s.mood('oops');
      // too hot: from hand to hand all the way
      const to = cx + D * (l.w / 2 + 92); s.par(() => { s.wait(0.05); s.walk(to, { v: 'scurry', face: -D * 0.4, keepLook: true }); }, () => { const n = 6; for (let i = 0; i < n; i += 1) { const k = i % 2 ? near : far; const o = i % 2 ? far : near; sack.pos.to(s.t, { chest: [SIDE[k] * 30, -40, 66] }, 0.2, 'lin', 46); s.hand[k].p.to(s.t, { chest: [SIDE[k] * 34, -46, 66] }, 0.16); s.hand[o].p.to(s.t, { chest: [SIDE[o] * 56, 34, 44] }, 0.14); s.hand[k].shape.to(s.t, 'cup'); s.hand[o].shape.to(s.t, 'spread'); s.hand[k].palm.to(s.t, [0, 1, 0]); s.hand[o].palm.to(s.t, null); s.sfx('tip', 0.18); s.look(sack); s.wait(0.2); } });
      s.look([cx, 190, 0]); s.c.lean.to(s.t, D * 0.14, 0.14).to(s.t + 0.14, -D * 0.12, 0.12).to(s.t + 0.4, 0, 0.3); s.wait(0.14); sack.pos.to(s.t, [cx, 160, 4], 0.36, 'soft', 70); s.sfx('whoosh'); s.reach('B', { R: { chest: [-12, 34, 62] }, L: { chest: [12, 34, 62] } }, { d: 0.26, shape: 'pinch', async: true }); s.wait(0.36); s.sfx('place'); s.wobble(sack, 0.12, 0.5); s.puff(s.x, 176, { n: 3, s: 0.4, color: '#ffffff' }); s.wait(0.42);
      // the string is pulled and the leaves fall open
      const string = s.rope({ hand: near, off: [0, 0, 0] }, { obj: sack.id, off: [0, 60, 12] }, { sag: 26, r: 2.4, color: '#7A4A28' }); s.reach(near, { chest: [-D * 62, 20, 44] }, { d: 0.2, shape: 'fist', async: true }); s.rest(far, 0.3); s.mood('sly').look(sack); s.wait(0.28); string.c.sag.to(s.t, 2, 0.14); s.c.lean.to(s.t, D * 0.16, 0.16).to(s.t + 0.3, 0, 0.3); s.reach(near, { chest: [-D * 14, -22, 52] }, { d: 0.18, e: 'in' }); s.hide(string, 0.1); s.hide(sack, 0.1, { how: 'shrink' }); s.sfx('cloth');
      for (const a of [-1, 0, 1]) { const leaf = s.prop('x', [cx, 190, 10], { parts: [{ t: 'poly', s: [[0, -40], [22, -10], [16, 26], [0, 46], [-16, 26], [-22, -10]], d: 3, c: PALM_GREEN }], w: 40, h: 80 }); s.move(leaf, { x: cx + a * 120, y: 24, rot: -a * 2 - 0.4 }, 0.6, { arc: 60, e: 'soft' }); s.hide(leaf, 0.2, { dt: 0.7 }); }
      l.toks.forEach((q, i) => { q.pos.to(s.t, [cx, 190, 0], 0); s.show(q, 0.3, { dt: i * 0.03 }); q.pos.to(s.t + 0.02, home[i], 0.42, 'back'); }); s.burst([cx, 200], { r: 110 }); s.sfx('ding'); for (const i of [-1, 0, 1]) s.aside(0.12 + (i + 1) * 0.12, () => s.puff(cx + i * 90, 250, { n: 5, s: 0.9, color: '#ffffff' })); s.rest('B', 0.35); s.wait(0.3);
      s.mood('proud'); s.pose({ bow: -0.12, sq: 1.07 }, 0.4); s.wait(0.15); s.pose({ bow: 0, sq: 1 }, 0.3, { async: true }); s.hide(heap, 0.4); s.home({ mood: 'happy' });
    },
  },
  {
    id: 'arrive_roll_the_zeros', ar: 'يشوت الأصفار ورا العدد', moment: 'arrive', takes: 'a digit followed by zeros', demo: { lead: '1', zeros: 6 },
    run(s, { lead, zeros }) {
      // digits read left to right in both directions, so the zeros line up to the right of the leading digit
      const size = Math.min(122, 700 / (zeros + 1)); const y = size * 0.5; const st = s.boxOf('0', size).w * 1.04; const x0 = -40 - (st * zeros) / 2 - 60; const place = (i) => x0 + i * st + (i ? Math.ceil(i / 3 - 0.01) * 0 : 0); const L = s.text(lead, [x0, y, 0], { size, color: 'sun' });
      const me = place(zeros) + 128; const toks = [L]; const cy = y + size * 1.25; let count = null;
      s.enter(x0 + 78, { face: -0.6 }); s.look(L).mood('happy'); s.reach('R', [x0 + 16, y + size * 0.42, 40], { d: 0.26, shape: 'flat', palm: [0, -1, 0] }); s.pop(L, -0.06, 0.2); s.sfx('tap'); s.wait(0.12); s.hand.R.p.to(s.t, [x0 + 16, y + size * 0.62, 40], 0.1).to(s.t + 0.11, [x0 + 16, y + size * 0.42, 40], 0.09); s.sfx('tap', 0.2); s.pop(L, -0.06, 0.2, 0.2); s.wait(0.24); s.rest('R', 0.25);
      s.walk(me, { v: 'scurry', face: 0.7 }); s.look([600, 120, 60]).mood('sly'); s.sfx('whistle'); s.reach('L', { chest: [74, 40, 30] }, { d: 0.2, shape: 'open', async: true }); s.wait(0.32); s.rest('L', 0.25);
      const land = (i, q) => { s.sfx('tap'); toks.push(q); toks.forEach((t, j) => { t.c.sy.bump(s.t + j * 0.015, 0.2, 0.1); }); const c = lead === '1' ? `10^${i}` : `${lead}×10^${i}`; if (count) s.hide(count, 0.05); count = s.text(c, [(x0 + place(i)) / 2, cy, 0], { size: 74, color: 'sky', show: false }); s.show(count, 0.18); };
      const zero = () => s.text('0', [640, y, 84], { size, color: 'mint' }); const roll = (q, x, d, e = 'lin') => { const a = s.posOf(q)[0]; q.pos.to(s.t, [x, y, 84], d, e); q.c.rot.to(s.t, q.c.rot.at(s.t) + ((a - x) / (size * 0.36)), d, e); s.sfx('drag'); };
      const kick = (q, i, k = 'R') => { s.look([place(i), y, 0]); s.feet[k].to(s.t, { root: [16, 16, 0] }, 0.11).to(s.t + 0.11, { root: [-46, 22, 26] }, 0.09, 'in').to(s.t + 0.26, { root: [SIDE[k] * 13, 0, 0] }, 0.2); s.c[`foot${k}`].bump(s.t + 0.08, 0.3, 0.6); s.c.lean.to(s.t, -0.1, 0.1).to(s.t + 0.11, 0.14, 0.1).to(s.t + 0.35, 0, 0.25); s.hand.R.p.to(s.t, { chest: [-62, 6, 10] }, 0.16).to(s.t + 0.4, { rest: 'R' }, 0.25); s.hand.L.p.to(s.t, { chest: [66, 20, 30] }, 0.16).to(s.t + 0.4, { rest: 'L' }, 0.25); s.wait(0.17); s.sfx('knock'); const d = 0.2 + (me - place(i)) / 1500; const a = s.posOf(q)[0]; q.pos.to(s.t, [place(i), y, 0], d, 'out'); q.c.rot.to(s.t, Math.round((q.c.rot.at(s.t) + (a - place(i)) / (size * 0.36)) / 6.2832) * 6.2832, d, 'out'); return d; };
      for (let i = 1; i <= zeros; i += 1) {
        const q = zero(); const last = i === zeros;
        if (last && zeros > 2) { // the last one comes high: he heads it into its place
          s.look(q).mood('surprise'); q.pos.to(s.t, [me + 4, 292, 66], 0.55, 'lin', 130); q.c.rot.to(s.t, 6.28, 0.55, 'lin'); s.sfx('whoosh'); s.c.hip.to(s.t + 0.16, 20, 0.2).to(s.t + 0.4, 0, 0.12); s.wait(0.42); s.c.y.bump(s.t, 0.34, 26); s.sfx('jump'); s.wait(0.13); s.sfx('knock'); s.c.nod.bump(s.t, 0.24, -0.3); s.c.cap.bump(s.t, 0.3, 8); q.pos.to(s.t, [place(i), y, 0], 0.5, 'lin', 90); q.c.rot.to(s.t, 0, 0.5, 'lin'); s.look([place(i), y, 0]).mood('laugh'); s.wait(0.5); land(i, q); s.sfx('ding'); s.burst([place(i), y], { r: 60 }); continue;
        }
        s.look(q).mood('focus'); const quick = i > 1; roll(q, me - 44, quick ? 0.4 : 0.55, 'out'); if (!quick) { s.wait(0.42); s.feet.R.to(s.t, { root: [-40, 30, 26] }, 0.12).to(s.t + 0.3, { root: [-13, 0, 0] }, 0.16); s.wait(0.3); } else s.wait(0.3); const d = kick(q, i, i % 2 ? 'R' : 'L'); s.wait(d); s.aside(0, () => land(i, q)); s.wait(0.02);
      }
      s.wait(0.25); s.color(toks.slice(1), 'chalk'); s.mood('surprise'); s.look(L); s.wait(0.25); s.look(toks[toks.length - 1]); s.wait(0.3); s.look('class').mood('proud'); s.pop(count, 0.2, 0.4); s.become(toks, { size }); s.home({ mood: 'proud' });
    },
  },
  {
    id: 'arrive_unroll_problem', ar: 'يتعلق بالزولية وينزّل المسألة', moment: 'arrive', takes: 'a word problem in 2-4 phrases', demo: { phrases: ['مع سالم 24 وردة', 'وزّعها على 6 علب', 'كم وردة في كل علبة؟'] },
    run(s, { phrases }) {
      const D = s.D; const n = phrases.length; const row = 84; const H = n * row + 34; const Wd = 440; const cx = -D * 40; const bot = 34; const top = bot + H; const size = 58; const ex = cx + D * (Wd / 2 + 34); // he hangs on the free end of the roll, never on the words
      const cloth = s.prop('x', [cx, top, -8], { parts: [{ t: 'box', s: [Wd, H, 3], c: '#7C2F38', line: 1 }, ...[-1, 1].flatMap((k) => [{ t: 'box', s: [12, H, 4], p: [k * (Wd / 2 - 16), 0, 0], c: '#E3B341', line: 0 }, { t: 'box', s: [5, H, 4], p: [k * (Wd / 2 - 32), 0, 0], c: '#F3E3C0', line: 0 }])], w: Wd, h: H, ch: { sy: 0.02 } });
      const bar = s.prop('x', [cx, top + 6, -8], { parts: [{ t: 'cyl', s: [5, 5, Wd + 40], r: [0, 0, Math.PI / 2], c: '#7A4A28' }], w: Wd, h: 10 }); void bar;
      const roll = s.prop('x', [cx, top - 6, 6], { parts: [{ t: 'cyl', s: [21, 21, Wd + 8], r: [0, 0, Math.PI / 2], c: '#96404A' }, ...[-1, 1].map((k) => ({ t: 'cyl', s: [22, 22, 14], r: [0, 0, Math.PI / 2], p: [k * (Wd / 2 - 16), 0, 0], c: '#E3B341', line: 0 })), { t: 'cyl', s: [6, 6, Wd + 120], r: [0, 0, Math.PI / 2], c: '#7A4A28' }], w: Wd, h: 42 });
      const lines = phrases.map((p, i) => s.text(p, [cx, top - 17 - row * (i + 0.5), 0], { size, color: i === n - 1 ? 'sun' : 'chalk', show: false })); const fit = Math.min(1, (Wd - 84) / Math.max(...lines.map((l) => l.w))); for (const l of lines) l.c.s.v0 = fit;
      const pull = (y, d, e) => { s.move(cloth, { sy: Math.max(0.02, (top - y) / H), y: (top + y) / 2 }, d, { e }); s.move(roll, { y, rx: roll.c.rx.at(s.t) + (s.posOf(roll)[1] - y) / 21 }, d, { e }); }; const grab = (k) => ({ obj: roll.id, off: [D * (Wd / 2 + 34) + SIDE[k] * 11, -4, 30] });
      s.enter(ex, { face: -D * 0.2 }); s.look(roll).mood('think'); s.wait(0.35); s.pose({ hip: 18, sq: 0.9 }, 0.2); s.sfx('jump'); s.mood('focus');
      // he jumps, hangs there, and his weight brings it down phrase by phrase
      const hang = (y) => y - 250; s.pose({ hip: 0, sq: 1.08 }, 0.08, { async: true, e: 'out' }); s.c.y.to(s.t, hang(top - 6), 0.26, 'out'); s.reach('B', { R: grab('R'), L: grab('L') }, { d: 0.22, shape: 'grip', stretch: 1.75, fingers: [0, 1, 0] }); s.sfx('grab'); s.wait(0.12); for (const k of ['R', 'L']) s.c[`foot${k}`].to(s.t, 0.5, 0.2);
      let y = top - 6; for (const [i, q] of lines.entries()) {
        const y1 = i === n - 1 ? bot : top - 17 - row * (i + 1) + 4; const d = 0.5; if (i) { s.mood('effort'); for (const [j, k] of ['R', 'L'].entries()) s.feet[k].to(s.t + j * 0.12, { root: [SIDE[k] * 24, 16, 10] }, 0.12).to(s.t + 0.14 + j * 0.12, { root: [SIDE[k] * 12, 0, 0] }, 0.14); s.wait(0.3); }
        s.sfx('drag'); pull(y1, d, 'heavy'); const f0 = Math.max(0, hang(y)); const f1 = Math.max(0, hang(y1)); s.c.y.to(s.t, f1, d, 'heavy'); if (hang(y1) < 0) s.pose({ hip: Math.min(40, -hang(y1) * 0.35), sq: 1 - Math.min(0.14, -hang(y1) * 0.001), bow: Math.min(0.5, -hang(y1) * 0.003) }, d, { async: true, e: 'heavy' }); if (f0 > 0 && f1 === 0) s.sfx('land', d); s.show(q, 0.18, { dt: d * 0.72, from: 'fade' }); y = y1; s.wait(d); s.look(q); s.c.roll.bump(s.t, 0.3, D * -0.06); s.wait(i === n - 1 ? 0.25 : 0.42);
      }
      for (const k of ['R', 'L']) s.c[`foot${k}`].to(s.t, 0, 0.1);
      // the end that will not stay down
      s.mood('proud').look('class'); s.rest('B', 0.25); s.straight(0.3, { async: true }); s.wait(0.3); pull(bot + 74, 0.22, 'back'); s.hide(lines[n - 1], 0.1, { dt: 0.06 }); s.sfx('slide'); s.wait(0.18); s.mood('surprise').look(roll); s.wait(0.3);
      s.pose({ hip: 30, bow: 0.45 }, 0.2, { async: true }); s.reach('B', { R: grab('R'), L: grab('L') }, { d: 0.2, shape: 'grip', fingers: null }); lines[n - 1].show.to(s.t + 0.16, true); lines[n - 1].c.op.to(s.t + 0.16, 1, 0.1); pull(bot, 0.2, 'heavy'); s.wait(0.22); s.sfx('slam'); s.puff(ex, 0); s.wait(0.12); s.rest('B', 0.3); s.straight(0.3, { async: true }); s.wait(0.15); s.foot(D < 0 ? 'L' : 'R', 0, 0.2, 20); s.sfx('tap', 0.2); s.look(lines[n - 1]).mood('ask'); s.wait(0.3); s.walk(ex + D * 34, { face: -D * 0.3, back: true, keepLook: true }); s.become(lines, { size }); s.home({ mood: 'ask' });
    },
  },
];
