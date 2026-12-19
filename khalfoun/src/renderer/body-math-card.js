// Khalfoun 5.6 «خلفون يشتغل بيده»: the card where a small Khalfoun's body does the maths
// (core/body-math.js has the moves and checks them). He walks, bends, carries, throws, pulls a rope,
// writes with a big crayon, hops along the number line, points, and the numbers walk between steps.
// Plain DOM + one SVG + the Web Animations API: nothing runs when the card is closed.

import { MOVE_NAMES, SAMPLES, cleanMove, formatMath, termsOf, linesOf, BLANK } from '../core/body-math.js';
import { mathPrefs } from './math-render.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const SMILE = 'M52 81 Q60 87 68 81';
const OPEN = 'M50 80 Q60 95 70 80 Z';
const ACTOR = `<svg class="bm-ak" viewBox="0 0 120 210" aria-hidden="true"><g class="whole"><g class="lean"><g class="bob">
<ellipse class="footL" cx="47" cy="203" rx="10" ry="5" fill="#7a4a26" stroke="#2b2b2b" stroke-width="1.5"/>
<ellipse class="footR" cx="73" cy="203" rx="10" ry="5" fill="#7a4a26" stroke="#2b2b2b" stroke-width="1.5"/>
<path d="M36 94 Q30 150 27 199 L93 199 Q90 150 84 94 Q60 86 36 94Z" fill="#f6f3ec" stroke="#2b2b2b" stroke-width="2"/>
<path d="M60 97 L60 122" stroke="#c9c2b4" stroke-width="2"/><path d="M60 124 L60 140" stroke="#b9864f" stroke-width="2"/><circle cx="60" cy="141" r="2.5" fill="#b9864f"/>
<g class="armR"><rect x="76" y="94" width="12" height="49" rx="6" fill="#f6f3ec" stroke="#2b2b2b" stroke-width="2"/><circle class="handR" cx="82" cy="147" r="6" fill="#d9a27a" stroke="#2b2b2b" stroke-width="2"/></g>
<g class="armL"><rect x="32" y="94" width="12" height="49" rx="6" fill="#f6f3ec" stroke="#2b2b2b" stroke-width="2"/><circle class="handL" cx="38" cy="147" r="6" fill="#d9a27a" stroke="#2b2b2b" stroke-width="2"/></g>
<circle cx="30" cy="66" r="6" fill="#d9a27a" stroke="#2b2b2b" stroke-width="2"/><circle cx="90" cy="66" r="6" fill="#d9a27a" stroke="#2b2b2b" stroke-width="2"/>
<circle cx="60" cy="64" r="30" fill="#d9a27a" stroke="#2b2b2b" stroke-width="2"/>
<path d="M29 56 Q29 24 60 24 Q91 24 91 56 Q60 47 29 56Z" fill="#f4f1ea" stroke="#2b2b2b" stroke-width="2"/>
<path d="M32 51 Q60 42 88 51" fill="none" stroke="#9aa3ad" stroke-width="5" stroke-dasharray="2 3"/>
<path d="M44 58 L54 57 M66 57 L76 58" stroke="#2b2b2b" stroke-width="2.5" stroke-linecap="round"/>
<circle cx="49" cy="67" r="6" fill="#fff" stroke="#2b2b2b" stroke-width="1.5"/><circle cx="71" cy="67" r="6" fill="#fff" stroke="#2b2b2b" stroke-width="1.5"/>
<g class="eyes"><circle cx="49" cy="67" r="3" fill="#1d1d1d"/><circle cx="71" cy="67" r="3" fill="#1d1d1d"/></g>
<path d="M57 73 Q60 76 63 73" fill="none" stroke="#a86f4c" stroke-width="1.8"/>
<path class="mouth" d="M52 81 Q60 87 68 81" fill="none" stroke="#2b2b2b" stroke-width="2.2" stroke-linecap="round"/>
</g></g></g></svg>`;

class Stale extends Error {}

export class BodyMathCard {
  /**
   * @param {{parent?: HTMLElement, say?: (t: string) => unknown, play?: (move: string) => void,
   *   calm?: () => boolean, note?: (t: string) => void}} deps
   */
  constructor(deps = {}) {
    this.d = deps;
    this.parent = deps.parent || document.body;
    this.root = null;
    this.run = 0;
    this.closeTimer = 0;
  }

  get open() { return Boolean(this.root); }

  /** p: {op: 'show', move, …} | {op: 'gallery'} | {op: 'close'} | {op: 'replay'} */
  command(p = {}) {
    const op = p.op || 'show';
    if (op === 'close') { const was = this.open; this.close(); return { ok: was }; }
    // `current` settles when the move (or the whole gallery) has played: the checks wait on it
    if (op === 'gallery') { this.current = this.gallery(); return { ok: true, moves: SAMPLES.length }; }
    if (op === 'replay') { if (!this.last) return { ok: false, error: 'no_move' }; this.current = this.play(this.last); return { ok: true }; }
    const c = cleanMove(p);
    if (!c.ok) return c;
    this.current = this.play(c.spec);
    return { ok: true, title: MOVE_NAMES[c.spec.move] };
  }

  close() {
    this.run += 1;
    clearTimeout(this.closeTimer);
    const r = this.root; this.root = null;
    if (!r) return;
    r.classList.add('bm-out');
    setTimeout(() => r.remove(), 350);
  }

  /** One move, then the card stays a while so the class can read the result. */
  async play(spec) {
    this.last = spec;
    const my = this.begin(MOVE_NAMES[spec.move]);
    try {
      await this.perform(spec, my);
      this.d.play?.('clap');
      this.later(my, 14000);
    } catch (err) {
      if (!(err instanceof Stale)) this.d.note?.(`body-math ${spec.move} failed: ${err?.message || err}`);
    }
  }

  /** All eight, one after another (by voice: «وريني حركات خلفون»). */
  async gallery() {
    const my = this.begin(MOVE_NAMES[SAMPLES[0].move]);
    try {
      for (let i = 0; i < SAMPLES.length; i += 1) {
        const spec = cleanMove(SAMPLES[i]).spec;
        this.title(`${MOVE_NAMES[spec.move]}`, `${formatMath(String(i + 1), this.digits())} من ${formatMath(String(SAMPLES.length), this.digits())}`);
        await this.perform(spec, my);
        await this.wait(my, 1400);
      }
      this.d.play?.('clap');
      this.later(my, 6000);
    } catch (err) {
      if (!(err instanceof Stale)) this.d.note?.(`body-math gallery failed: ${err?.message || err}`);
    }
  }

  later(my, ms) {
    clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => { if (this.run === my) this.close(); }, ms);
  }

  // ------------------------------------------------------------------ the card

  begin(name) {
    this.run += 1;
    clearTimeout(this.closeTimer);
    if (!this.root) {
      const W = innerWidth; const H = innerHeight;
      const w = Math.round(Math.min(920, W * 0.56)); const h = Math.round(Math.min(H * 0.8, w * 0.64));
      const root = document.createElement('div');
      root.className = 'bm-card';
      root.dir = 'rtl';
      Object.assign(root.style, { left: `${Math.round(Math.max(W * 0.03, (W - w) / 2 - W * 0.1))}px`, top: `${Math.round(H * 0.07)}px`, width: `${w}px`, height: `${h}px` });
      root.innerHTML = '<div class="bm-head"><span class="bm-title"></span><span class="bm-count"></span></div><div class="bm-stage"></div>';
      this.parent.append(root);
      this.root = root;
    }
    this.title(name, '');
    this.d.play?.('present');
    return this.run;
  }

  title(name, count) {
    if (!this.root) return;
    this.root.querySelector('.bm-title').textContent = name;
    this.root.querySelector('.bm-count').textContent = count || '';
  }

  digits() { return mathPrefs().digits === 'latin' ? 'latin' : 'arabic'; }
  dir() { return mathPrefs().dir === 'ltr' ? 'ltr' : 'rtl'; }
  calm() { return Boolean(this.d.calm?.()) || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  fm(s) { return formatMath(s, this.digits()); }

  /** A fresh stage for one move; the old one (and anything still moving on it) is dropped. */
  fresh(my) {
    if (this.run !== my || !this.root) throw new Stale();
    const old = this.root.querySelector('.bm-stage');
    const stg = document.createElement('div');
    stg.className = 'bm-stage';
    old.replaceWith(stg);
    stg.style.fontSize = `${Math.max(14, stg.clientWidth / 22)}px`;
    this.stg = stg;
    return stg;
  }

  wait(my, ms) {
    return new Promise((res, rej) => setTimeout(() => (this.run === my && this.root ? res() : rej(new Stale())), this.calm() ? Math.min(ms, 250) : ms));
  }

  /** He says it (voice and bubble); quick: the bubble only (a count while he hops). */
  say(text, quick = false) { if (text) { try { this.d.say?.(text, { quick }); } catch { /* no voice */ } } }

  // ------------------------------------------------------------------ the small Khalfoun

  actor(stg) {
    const el = document.createElement('div');
    el.className = 'bm-act';
    el.innerHTML = ACTOR;
    stg.append(el);
    const A = { stg, el, svg: el.querySelector('svg'), x: 0, y: 0 };
    A.w = el.offsetWidth;
    A.x = stg.clientWidth - A.w - 6;
    this.pos(A);
    return A;
  }

  pos(A) { A.el.style.transform = `translate(${A.x}px,${A.y}px)`; }
  q(A, sel) { return A.svg.querySelector(sel); }
  arms(A, l, r) { this.q(A, '.armL').style.transform = `rotate(${l}deg)`; this.q(A, '.armR').style.transform = `rotate(${r}deg)`; }
  lean(A, d) { this.q(A, '.lean').style.transform = d ? `rotate(${d}deg)` : ''; }
  mouth(A, open) { const m = this.q(A, '.mouth'); m.setAttribute('d', open ? OPEN : SMILE); m.setAttribute('fill', open ? '#7a2b2b' : 'none'); }
  rest(A) { this.arms(A, 0, 0); this.lean(A, 0); this.q(A, '.eyes').style.transform = ''; this.mouth(A, false); }

  rel(el) {
    const r = el.getBoundingClientRect(); const s = this.stg.getBoundingClientRect();
    return [r.left - s.left + r.width / 2, r.top - s.top + r.height / 2];
  }

  put(el, cx, cy, rot = 0) { el.style.transform = `translate(${cx - el.offsetWidth / 2}px,${cy - el.offsetHeight / 2}px) rotate(${rot}deg)`; el._c = [cx, cy]; }

  look(A, cx, cy) {
    const s = this.stg.getBoundingClientRect(); const r = A.svg.getBoundingClientRect(); const k = r.width / 120;
    const gx = cx + s.left - (r.left + 60 * k); const gy = cy + s.top - (r.top + 67 * k); const g = Math.hypot(gx, gy) || 1;
    this.q(A, '.eyes').style.transform = `translate(${(gx / g) * 3}px,${(gy / g) * 2.6}px)`;
  }

  /** One arm toward a point of the stage (the left arm points left and up, the right arm right). */
  aim(A, cx, cy, side = 'L') {
    const s = this.stg.getBoundingClientRect(); const r = A.svg.getBoundingClientRect(); const k = r.width / 120;
    const sx = r.left + (side === 'L' ? 38 : 82) * k; const sy = r.top + 98 * k;
    let d = (Math.atan2(-(cx + s.left - sx), cy + s.top - sy) * 180) / Math.PI;
    d = side === 'L' ? Math.max(-30, Math.min(175, d)) : Math.max(-175, Math.min(30, d));
    this.q(A, side === 'L' ? '.armL' : '.armR').style.transform = `rotate(${d}deg)`;
    this.look(A, cx, cy);
  }

  hand(A, side) { return this.rel(this.q(A, side === 'L' ? '.handL' : '.handR')); }

  /** The thing follows his hands until stop() (both: held in front; Lup: lifted; Ltip/Rtip: a crayon). */
  hold(A, item, mode = 'both') {
    let on = true;
    const f = () => {
      if (!on || !item.isConnected) return;
      let x; let y;
      if (mode === 'both') { const a = this.hand(A, 'L'); const b = this.hand(A, 'R'); x = (a[0] + b[0]) / 2; y = (a[1] + b[1]) / 2 - item.offsetHeight * 0.15; }
      else {
        const h = this.hand(A, mode[0] === 'L' ? 'L' : 'R'); x = h[0];
        y = mode === 'Lup' ? h[1] - item.offsetHeight * 0.45 : /tip$/.test(mode) ? h[1] - item.offsetHeight / 2 : h[1];
      }
      this.put(item, x, y);
      requestAnimationFrame(f);
    };
    f();
    return () => { on = false; };
  }

  async commit(el, kf, o) {
    const a = el.animate(kf, { ...o, duration: this.calm() ? Math.min(o.duration, 200) : o.duration, fill: 'forwards' });
    await a.finished;
    try { a.commitStyles(); } catch { /* gone */ }
    a.cancel();
  }

  async walkTo(A, x, speed = 0.4) {
    const d = Math.abs(x - A.x); if (d < 2) return;
    const duration = Math.max(380, (d / (this.stg.clientWidth * speed)) * 1000);
    A.el.classList.add('walking');
    await this.commit(A.el, [{ transform: `translate(${A.x}px,${A.y}px)` }, { transform: `translate(${x}px,${A.y}px)` }], { duration, easing: 'ease-in-out' });
    A.x = x; A.el.classList.remove('walking');
  }

  squat(A, ms = 260) { return this.q(A, '.whole').animate([{ transform: 'none' }, { transform: 'scale(1.08,.84)' }, { transform: 'none' }], { duration: ms, easing: 'ease-in-out' }).finished; }

  jump(A) {
    this.mouth(A, true);
    return this.q(A, '.whole').animate([{ transform: 'none' }, { transform: 'scale(1.1,.86)', offset: 0.2 }, { transform: 'translateY(-30px) scale(.93,1.08)', offset: 0.5 }, { transform: 'scale(1.06,.93)', offset: 0.8 }, { transform: 'none' }], { duration: 700, easing: 'ease-in-out' }).finished;
  }

  arc(el, from, to, h, duration, spin = 0) {
    const kf = [];
    for (let i = 0; i <= 16; i += 1) {
      const t = i / 16; const x = from[0] + (to[0] - from[0]) * t; const y = from[1] + (to[1] - from[1]) * t - 4 * h * t * (1 - t);
      kf.push({ transform: `translate(${x - el.offsetWidth / 2}px,${y - el.offsetHeight / 2}px) rotate(${spin * t}deg)` });
    }
    return this.commit(el, kf, { duration, easing: 'linear' }).then(() => { el._c = to; });
  }

  pulse(el) { return el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(1)' }], { duration: 650, easing: 'ease-in-out' }).finished; }

  spark(cx, cy, n = 12) {
    if (this.calm()) return;
    for (let i = 0; i < n; i += 1) {
      const s = document.createElement('i'); s.className = 'bm-spark';
      s.style.left = `${cx - 4}px`; s.style.top = `${cy - 4}px`;
      this.stg.append(s);
      const a = (i / n) * Math.PI * 2; const d = this.stg.clientWidth * (0.05 + Math.random() * 0.03);
      s.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(.3)`, opacity: 0 }], { duration: 550, easing: 'cubic-bezier(.2,.8,.3,1)' }).finished.then(() => s.remove(), () => s.remove());
    }
  }

  tile(text, cls = 'bm-tile') {
    const t = document.createElement('div'); t.className = cls; t.textContent = text; this.stg.append(t); return t;
  }

  /** A line of maths with its blank as a slot. */
  problem(text) {
    const top = document.createElement('div'); top.className = 'bm-top';
    const eq = document.createElement('span'); eq.className = 'bm-eq'; eq.dir = this.dir();
    const [a, b] = this.fm(text).split(BLANK);
    const slot = document.createElement('span'); slot.className = 'bm-slot';
    eq.append(document.createTextNode(a), slot, document.createTextNode(b ?? ''));
    top.append(eq); this.stg.append(top);
    return { eq, slot };
  }

  ground() { return this.stg.clientHeight * (this.stg.classList.contains('bm-hi') ? 0.84 : 0.92); }

  // ------------------------------------------------------------------ the moves

  async perform(spec, my) {
    const stg = this.fresh(my);
    const A = this.actor(stg);
    const L = linesOf(spec, this.digits());
    const w8 = (ms) => this.wait(my, ms);
    await this[spec.move](spec, A, L, w8);
    this.rest(A);
  }

  async carry(spec, A, L, w8) {
    const W = this.stg.clientWidth; const { eq, slot } = this.problem(spec.problem);
    const n = spec.choices.length;
    const gap = n > 1 ? 0.5 / (n - 1) : 0;
    const ts = spec.choices.map((c, i) => { const t = this.tile(this.fm(c)); this.put(t, W * (n > 1 ? 0.1 + gap * i : 0.3), this.ground() - t.offsetHeight / 2); return t; });
    await w8(500);
    const sc = this.rel(slot); this.aim(A, sc[0], sc[1], 'L'); this.say(L.ask);
    await w8(1600); this.rest(A); this.say(L.go);
    const t = ts[spec.choices.indexOf(spec.answer)];
    await this.walkTo(A, t._c[0] - A.w / 2); this.look(A, t._c[0], t._c[1]);
    this.arms(A, -28, 28); await this.squat(A, 380); const stop = this.hold(A, t, 'both'); t.classList.add('up');
    this.say(L.got);
    const s2 = this.rel(slot);
    await this.walkTo(A, Math.max(4, Math.min(W - A.w - 4, s2[0] - A.w / 2)), 0.32);
    this.look(A, s2[0], s2[1]); this.lean(A, -4); await this.squat(A, 320); stop(); this.lean(A, 0); this.arms(A, 150, -150);
    await this.arc(t, t._c, this.rel(slot), this.stg.clientHeight * 0.18, 650, 360);
    t.remove(); slot.textContent = this.fm(spec.answer); slot.classList.add('in'); this.spark(s2[0], s2[1], 14); this.pulse(eq);
    this.say(L.done); await this.jump(A); await w8(800);
  }

  async sort(spec, A, L, w8) {
    const W = this.stg.clientWidth; const H = this.stg.clientHeight; const { eq, slot } = this.problem(spec.problem);
    // the right answer farthest from him, the wrong ones on his way
    const cards = [spec.answer, ...spec.wrong];
    const gap = Math.min(0.24, 0.56 / (cards.length - 1));
    const ts = cards.map((c, i) => { const t = this.tile(this.fm(c)); this.put(t, W * (0.08 + gap * i) + t.offsetWidth / 2, this.ground() - t.offsetHeight / 2); return t; });
    await w8(500); this.say(L.ask); this.look(A, ts[ts.length - 1]._c[0], ts[ts.length - 1]._c[1]); await w8(1200);
    for (let i = cards.length - 1; i >= 1; i -= 1) {
      const t = ts[i];
      if ((cards.length - 1 - i) % 2 === 0) { // thrown over his shoulder
        await this.walkTo(A, t._c[0] - A.w / 2); this.arms(A, -28, 28); await this.squat(A, 320); const stop = this.hold(A, t, 'both');
        this.lean(A, -10); await w8(350); this.say(L.no(cards[i])); this.lean(A, 8); stop(); this.arms(A, 40, -170);
        await this.arc(t, t._c, [W + 60, H * 0.15], H * 0.3, 750, 600);
      } else { // pushed off the card
        await this.walkTo(A, Math.max(2, t._c[0] - t.offsetWidth / 2 - A.w * 0.92)); this.say(L.no(cards[i]));
        this.lean(A, 14); this.arms(A, -70, -80); await w8(250); const c = t._c;
        await Promise.all([this.commit(t, [{ transform: t.style.transform }, { transform: `translate(${W + 40}px,${c[1] - t.offsetHeight / 2}px) rotate(80deg)` }], { duration: 900, easing: 'cubic-bezier(.4,0,.9,.6)' }), this.walkTo(A, A.x + A.w * 0.35, 0.5)]);
      }
      t.remove(); this.lean(A, 0); this.arms(A, 0, 0);
    }
    const ok = ts[0];
    await this.walkTo(A, Math.max(4, ok._c[0] - A.w / 2)); this.arms(A, -28, 28); await this.squat(A, 300);
    this.arms(A, 165, 0); let stop = this.hold(A, ok, 'Lup');
    this.say(L.yes); this.spark(ok._c[0], ok._c[1]); await this.jump(A); await w8(300);
    stop(); stop = null;
    const sc = this.rel(slot); await this.arc(ok, ok._c, sc, H * 0.12, 650, 360);
    ok.remove(); slot.textContent = this.fm(spec.answer); slot.classList.add('in'); this.spark(sc[0], sc[1]); this.pulse(eq);
    await w8(900);
  }

  async pull(spec, A, L, w8) {
    const W = this.stg.clientWidth; const H = this.stg.clientHeight;
    const ov = document.createElementNS(SVGNS, 'svg'); ov.setAttribute('class', 'bm-ov'); ov.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const rope = document.createElementNS(SVGNS, 'path'); rope.setAttribute('class', 'bm-rope'); ov.append(rope); this.stg.prepend(ov);
    const card = document.createElement('div'); card.className = 'bm-q';
    const small = document.createElement('small'); small.textContent = spec.label;
    const eq = document.createElement('span'); eq.className = 'bm-eq'; eq.dir = this.dir(); eq.textContent = this.fm(spec.question);
    card.append(small, eq); this.stg.append(card);
    const cw = card.offsetWidth; const cy = H * 0.34; const endX = W * 0.06 + cw / 2; let cx = -cw / 2 - 12; this.put(card, cx, cy);
    const rEnd = [W * 0.16, this.ground() - 6]; let tied = false; let on = true;
    const draw = () => {
      if (!on || !card.isConnected) return;
      const a = [card._c[0] + cw / 2 - 4, card._c[1] + card.offsetHeight * 0.2]; let b = rEnd;
      if (tied) { const l = this.hand(A, 'L'); const r = this.hand(A, 'R'); b = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]; }
      const mx = (a[0] + b[0]) / 2; const my2 = Math.max(a[1], b[1]) + (tied ? 8 : 30);
      rope.setAttribute('d', `M${a[0]} ${a[1]} Q${mx} ${my2} ${b[0]} ${b[1]}`);
      requestAnimationFrame(draw);
    };
    draw();
    await w8(500); this.aim(A, rEnd[0], rEnd[1], 'L'); this.say(L.ask); await w8(1500); this.rest(A);
    await this.walkTo(A, rEnd[0] - A.w * 0.15); this.arms(A, 55, 60); await this.squat(A, 300); tied = true;
    this.say(L.pull);
    const step = (endX - cx) / 3;
    for (let i = 0; i < 3; i += 1) {
      this.lean(A, -6); await w8(220); this.lean(A, 14);
      cx += step; const ms = Math.max(380, (step / (W * 0.5)) * 1000);
      await Promise.all([this.walkTo(A, A.x + step * 0.7, 0.35), this.commit(card, [{ transform: card.style.transform }, { transform: `translate(${cx - cw / 2}px,${cy - card.offsetHeight / 2}px)` }], { duration: ms, easing: 'ease-in-out' }).then(() => { card._c = [cx, cy]; })]);
      this.lean(A, 4); await w8(160);
    }
    tied = false; on = false; this.lean(A, 0); this.arms(A, 0, 0);
    rope.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
    card.animate([{ transform: `${card.style.transform} scale(1)` }, { transform: `${card.style.transform} scale(1.08)` }, { transform: `${card.style.transform} scale(1)` }], { duration: 400 });
    const c = this.rel(card); this.aim(A, c[0], c[1], 'L'); this.say(L.done); await w8(1800);
  }

  async write(spec, A, L, w8) {
    const W = this.stg.clientWidth; const rtl = this.dir() === 'rtl';
    const wr = document.createElement('div'); wr.className = 'bm-wr';
    const eq = document.createElement('span'); eq.className = 'bm-eq'; eq.dir = this.dir();
    const text = this.fm(spec.text); const ans = spec.answer ? this.fm(spec.answer) : '';
    const at = ans ? text.lastIndexOf(ans) : -1;
    if (at >= 0) { const b = document.createElement('b'); b.textContent = ans; eq.append(document.createTextNode(text.slice(0, at)), b, document.createTextNode(text.slice(at + ans.length))); }
    else eq.textContent = text;
    wr.append(eq); wr.style.visibility = 'hidden'; this.stg.append(wr);
    const mk = this.tile('', 'bm-mk'); mk.style.width = `${Math.round(A.w * 0.13)}px`; mk.style.height = `${Math.round(A.w * 0.6)}px`; mk.style.opacity = '0';
    await w8(400); this.say(L.ask);
    const side = rtl ? 'L' : 'R';
    const stop = this.hold(A, mk, `${side}tip`); mk.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'forwards' });
    const k = A.w / 120; const tw = wr.offsetWidth;
    // the crayon's tip, from his left edge, with the arm straight up (left arm: x 29.5, right arm: x 91)
    const off = (rtl ? 29.5 : 91) * k;
    const x0 = rtl ? Math.min(W - (A.w - off) - 6, (W + tw) / 2) : Math.max(off + 6, (W - tw) / 2); // where writing starts
    await this.walkTo(A, x0 - off);
    if (rtl) this.arms(A, 170, 0); else this.arms(A, 0, -170);
    await w8(650);
    const h = this.hand(A, side); const tipY = h[1] - mk.offsetHeight;
    const left = rtl ? h[0] - tw : h[0];
    wr.style.left = `${left}px`; wr.style.top = `${Math.max(4, tipY - wr.offsetHeight * 0.85)}px`;
    const clip = (done) => { wr.style.clipPath = rtl ? `inset(-30% 0 -30% ${Math.max(0, tw - done)}px)` : `inset(-30% ${Math.max(0, tw - done)}px -30% 0)`; };
    clip(0); wr.style.visibility = 'visible';
    let on = true;
    const rev = () => { if (!on || !wr.isConnected) return; const hx = this.hand(A, side)[0]; clip(rtl ? left + tw - hx : hx - left); requestAnimationFrame(rev); };
    rev();
    await this.walkTo(A, A.x + (rtl ? -tw : tw), 0.16);
    on = false; wr.style.clipPath = 'none';
    stop(); mk.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }); this.arms(A, 0, 0);
    await this.walkTo(A, rtl ? Math.max(4, A.x - A.w * 0.5) : Math.min(W - A.w - 4, A.x + A.w * 0.5), 0.5);
    const b = wr.querySelector('b');
    if (b) { const bc = this.rel(b); this.aim(A, bc[0], bc[1], bc[0] < A.x + A.w / 2 ? 'L' : 'R'); this.say(L.done); await this.pulse(b); await this.pulse(b); }
    await w8(700);
  }

  async hop(spec, A, L, w8) {
    this.stg.classList.add('bm-hi');
    const W = this.stg.clientWidth; const H = this.stg.clientHeight;
    const q = `${spec.start} ${spec.step < 0 ? '−' : '+'} ${Math.abs(spec.step)} = _`;
    const { eq, slot } = this.problem(q);
    const vals = []; for (let v = spec.lo; v <= spec.hi; v += 1) vals.push(v);
    const n = vals.length; const xs = vals.map((v, i) => W * (0.1 + (0.8 * i) / (n - 1)));
    const nl = document.createElement('div'); nl.className = 'bm-nl'; nl.dir = 'ltr';
    vals.forEach((v, i) => { const t = document.createElement('span'); t.className = 'bm-tick'; t.style.left = `${xs[i]}px`; const lab = document.createElement('i'); lab.textContent = this.fm(String(v)); t.append(lab); nl.append(t); });
    this.stg.append(nl);
    const ov = document.createElementNS(SVGNS, 'svg'); ov.setAttribute('class', 'bm-ov'); ov.setAttribute('viewBox', `0 0 ${W} ${H}`); this.stg.append(ov);
    const ticks = [...nl.children]; const i0 = vals.indexOf(spec.start); const dirn = Math.sign(spec.step);
    await w8(500); this.say(L.ask);
    await this.walkTo(A, Math.max(2, Math.min(W - A.w - 2, xs[i0] - A.w / 2))); ticks[i0].classList.add('on'); await w8(700);
    const ly = this.ground() - 2;
    for (let s = 1; s <= Math.abs(spec.step); s += 1) {
      const a = i0 + dirn * (s - 1); const b = i0 + dirn * s; const x0 = xs[a]; const x1 = xs[b];
      const p = document.createElementNS(SVGNS, 'path');
      p.setAttribute('d', `M${x0} ${ly} Q${(x0 + x1) / 2} ${ly - H * 0.3} ${x1} ${ly}`); p.setAttribute('class', 'bm-arc'); ov.append(p);
      const len = p.getTotalLength(); p.style.strokeDasharray = `${len}`;
      await this.squat(A, 160);
      const hh = H * 0.17; const kf = [];
      for (let j = 0; j <= 12; j += 1) { const t = j / 12; kf.push({ transform: `translate(${A.x + (x1 - x0) * t}px,${-4 * hh * t * (1 - t)}px)` }); }
      p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 420, fill: 'forwards' });
      await this.commit(A.el, kf, { duration: 420, easing: 'linear' }); A.x += x1 - x0;
      this.say(L.count(s), true); ticks[a].classList.remove('on'); ticks[b].classList.add('on'); this.squat(A, 180); await w8(320);
    }
    const end = ticks[vals.indexOf(spec.end)]; const tc = this.rel(end); this.say(L.done); this.spark(tc[0], tc[1]);
    const t = this.tile(this.fm(String(spec.end)), 'bm-tile bm-sm'); this.put(t, tc[0], tc[1]);
    const sc = this.rel(slot); await this.arc(t, t._c, sc, H * 0.15, 650, 0);
    t.remove(); slot.textContent = this.fm(String(spec.end)); slot.classList.add('in'); this.pulse(eq);
    await this.jump(A); await w8(900);
  }

  async point(spec, A, L, w8) {
    const box = document.createElement('div'); box.className = 'bm-lines'; this.stg.append(box);
    const rows = spec.lines.map((line, i) => {
      const r = document.createElement('div'); r.className = 'bm-eq bm-line'; r.dir = this.dir(); r.style.opacity = '0';
      const text = this.fm(line); const f = spec.focus[i] ? this.fm(spec.focus[i]) : '';
      const at = f ? text.indexOf(f) : -1;
      const lit = document.createElement('span'); lit.className = 'bm-f';
      if (at >= 0) { lit.textContent = f; r.append(document.createTextNode(text.slice(0, at)), lit, document.createTextNode(text.slice(at + f.length))); }
      else { lit.textContent = text; r.append(lit); }
      box.append(r); return { r, lit };
    });
    await w8(500); this.say(L.ask);
    for (const { r, lit } of rows) {
      await this.commit(r, [{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'ease-out' });
      box.classList.add('dim'); box.querySelectorAll('.lit').forEach((e) => e.classList.remove('lit')); lit.classList.add('lit');
      const c = this.rel(lit); this.aim(A, c[0], c[1], 'L');
      await w8(450); await this.pulse(lit); await w8(900);
    }
    box.classList.remove('dim'); await w8(600);
  }

  async morph(spec, A, L, w8) {
    const row = document.createElement('div'); row.className = 'bm-eq bm-morph'; row.dir = this.dir(); this.stg.append(row);
    const keyed = (terms) => { const seen = {}; return terms.map((t) => { seen[t] = (seen[t] || 0) + 1; return { t, k: `${t}#${seen[t]}` }; }); };
    const span = ({ t, k }, cls = '') => { const s = document.createElement('span'); s.className = `bm-tok ${cls}`; s.dataset.k = k; s.textContent = this.fm(t); return s; };
    let cur = keyed(termsOf(spec.lines[0]));
    cur.forEach((x) => row.append(span(x)));
    await w8(600); this.say(L.ask);
    for (let i = 1; i < spec.lines.length; i += 1) {
      const op = spec.ops[i - 1];
      const toks = () => [...row.children];
      if (op) { // the same thing done to both sides: it drops onto each side first
        await this.flip(row, () => {
          const eqAt = toks().findIndex((e) => e.dataset.k === '=#1');
          const a = span({ t: op, k: 'op#1' }, 'hot'); const b = span({ t: op, k: 'op#2' }, 'hot');
          if (eqAt >= 0) row.insertBefore(a, toks()[eqAt]); else row.append(a);
          if (eqAt >= 0) row.append(b);
        });
        const c = this.rel(row.querySelector('[data-k="op#1"]')); this.aim(A, c[0], c[1], 'L'); await w8(900);
      }
      const next = keyed(termsOf(spec.lines[i]));
      const keep = new Set(next.map((x) => x.k));
      const eqEl = row.querySelector('[data-k="=#1"]');
      const going = toks().filter((e) => !keep.has(e.dataset.k));
      // the terms that go: each side's meet in the middle and vanish
      const sides = [going.filter((e) => eqEl && (e.compareDocumentPosition(eqEl) & Node.DOCUMENT_POSITION_FOLLOWING)), going.filter((e) => !eqEl || (e.compareDocumentPosition(eqEl) & Node.DOCUMENT_POSITION_PRECEDING))];
      await Promise.all(sides.filter((g) => g.length).map((g) => this.meet(g)));
      await this.flip(row, () => {
        const have = new Map(toks().map((e) => [e.dataset.k, e]));
        const out = next.map((x) => (have.get(x.k) && keep.has(x.k) && !going.includes(have.get(x.k)) ? have.get(x.k) : span(x, 'hot')));
        row.replaceChildren(...out);
      }, 'pop');
      const fresh = row.querySelector('.hot'); if (fresh) { const c = this.rel(fresh); this.aim(A, c[0], c[1], 'L'); }
      await w8(1100);
      row.querySelectorAll('.hot').forEach((e) => e.classList.remove('hot'));
      cur = next;
    }
    void cur;
    this.pulse(row); this.say(this.fm(spec.lines[spec.lines.length - 1])); await this.jump(A); await w8(900);
  }

  /** The terms of one side fly together and pop away. */
  async meet(group) {
    const cs = group.map((e) => this.rel(e)); const mx = cs.reduce((s, c) => s + c[0], 0) / cs.length; const my = cs.reduce((s, c) => s + c[1], 0) / cs.length;
    await Promise.all(group.map((e, i) => this.commit(e, [{ transform: 'none', opacity: 1 }, { transform: `translate(${mx - cs[i][0]}px,${my - cs[i][1]}px)`, opacity: 1, offset: 0.7 }, { transform: `translate(${mx - cs[i][0]}px,${my - cs[i][1]}px) scale(0)`, opacity: 0 }], { duration: 650, easing: 'ease-in' })));
    if (group.length > 1) this.spark(mx, my);
  }

  /** FLIP: the things that stay glide to their new place, the new ones come in. */
  async flip(box, mutate, enter = 'drop', stagger = 0, duration = 600) {
    const before = new Map([...box.querySelectorAll('[data-k]')].map((e) => [e.dataset.k, e.getBoundingClientRect()]));
    mutate();
    const pop = [{ opacity: 0, transform: 'scale(0)' }, { opacity: 1, transform: 'scale(1.35)', offset: 0.6 }, { opacity: 1, transform: 'none' }];
    const drop = [{ opacity: 0, transform: 'translateY(-40px) scale(.6)' }, { opacity: 1, transform: 'none' }];
    const d = this.calm() ? 200 : duration;
    await Promise.all([...box.querySelectorAll('[data-k]')].map((e, i) => {
      const b = before.get(e.dataset.k); const a = e.getBoundingClientRect();
      const anim = b && e.style.opacity !== '0'
        ? e.animate([{ transform: `translate(${b.left - a.left}px,${b.top - a.top}px)` }, { transform: 'none' }], { duration: d, delay: i * stagger, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' })
        : e.animate(enter === 'pop' ? pop : drop, { duration: d, delay: i * stagger, easing: 'cubic-bezier(.3,1.3,.6,1)', fill: 'backwards' });
      return anim.finished;
    }));
  }

  async split(spec, A, L, w8) {
    const blocks = document.createElement('div'); blocks.className = 'bm-blocks'; blocks.dir = 'ltr';
    for (let i = 0; i < spec.total; i += 1) { const b = document.createElement('span'); b.className = 'bm-blk'; b.dataset.k = `b${i}`; blocks.append(b); }
    const lbl = document.createElement('div'); lbl.className = 'bm-eq bm-lbl'; lbl.dir = this.dir();
    const box = document.createElement('div'); box.className = 'bm-splitbox'; box.append(blocks, lbl); this.stg.append(box);
    await w8(500); const c = this.rel(blocks); this.aim(A, c[0], c[1], 'L'); this.say(L.ask);
    await w8(1300);
    await this.flip(blocks, () => {
      const ks = [...blocks.children]; blocks.replaceChildren();
      for (let g = 0; g < spec.groups; g += 1) {
        const d = document.createElement('div'); d.className = `bm-grp g${g % 6}`;
        d.style.gridTemplateColumns = `repeat(${Math.min(spec.per, spec.per > 4 ? Math.ceil(spec.per / 2) : 2)}, auto)`;
        ks.slice(g * spec.per, (g + 1) * spec.per).forEach((k) => d.append(k)); blocks.append(d);
      }
    }, 'drop', 30, 800);
    for (const g of blocks.children) { const gc = this.rel(g); this.aim(A, gc[0], gc[1], 'L'); await this.pulse(g); }
    const word = (k, t, hot = false) => { const s = document.createElement('span'); s.className = `bm-tok${hot ? ' hot' : ''}`; s.dataset.k = k; s.textContent = this.fm(t); return s; };
    for (const [k, t] of [['n', String(spec.total)], ['o', '÷'], ['d', String(spec.groups)], ['q', '='], ['r', String(spec.per)]]) {
      await this.flip(lbl, () => lbl.append(word(k, t, k === 'r')), 'pop', 0, 300);
    }
    await w8(700);
    if (spec.fraction) {
      const g0 = blocks.firstElementChild; blocks.classList.add('dim'); g0.classList.add('lit');
      const gc = this.rel(g0); this.aim(A, gc[0], gc[1], 'L'); this.say(L.one);
      await this.flip(lbl, () => {
        const fr = document.createElement('span'); fr.className = 'bm-tok bm-fr hot'; fr.dataset.k = 'fr';
        const top = document.createElement('i'); top.textContent = this.fm('1'); const bot = document.createElement('i'); bot.textContent = this.fm(String(spec.groups));
        fr.append(top, bot);
        lbl.replaceChildren(word('r', String(spec.per), true), word('of', 'من'), word('n', String(spec.total)), word('q', '='), fr);
      }, 'pop');
      await w8(1800); blocks.classList.remove('dim'); g0.classList.remove('lit');
    }
    await w8(500);
  }
}

