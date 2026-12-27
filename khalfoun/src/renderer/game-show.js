// Khalfoun 3.28 «مسابقة خلفون»: the game show on the class screen. The game itself is core/class-quiz.js
// (pure); this draws it and runs its clock: a ring of seconds, the teams' chips (who has answered,
// never what), the last five seconds, a drumroll, the reveal with how many chose each answer, the most
// common wrong answer with «اشرحها», the leaderboard and the podium. Teams answer with the keyboard
// (team number, then a/b/c/d), by voice («الفريق الثاني ب») or by a tap; in «hands» mode the teacher
// counts raised hands per answer (the ± buttons, or «ب ١٢» by voice or from his phone).

import { createGameShow, LETTERS, TEAM_NAMES, TEAM_ICONS, TEAM_COLORS, ar } from '../core/class-quiz.js';
import { reactionFor, quizKey } from '../core/quiz-show.js';

const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const btn = (text, cls, on) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', on); return b; };
const SUSPENSE_MS = 1600;

export class GameShowBoard {
  /**
   * @param {{say?: Function, sound?: Function, celebrate?: Function, react?: Function, explain?: Function,
   *   onRight?: Function, onDone?: Function, onOpen?: Function, onClose?: Function, write?: Function,
   *   now?: () => number, calm?: () => boolean}} d
   */
  constructor(parent, d = {}) {
    this.parent = parent; this.d = d; this.root = null; this.g = null; this.timer = 0; this.pending = null; this.view = 'question'; this.suspense = 0;
  }

  get open() { return Boolean(this.root); }
  get collecting() { return this.g?.phase === 'open'; }
  now() { return this.d.now ? this.d.now() : Date.now(); }

  /** @param {{title?, questions, teams?, seconds?}} quiz @returns {boolean} */
  show(quiz) {
    const g = createGameShow(quiz);
    if (!g) return false;
    this.close(true);
    this.g = g; this.view = 'question'; this.pending = null; this.lastResults = null; this.boardFor = 0;
    this.root = el('section', 'quiz-board game-show fx-ui');
    this.root.tabIndex = -1;
    this.parent.append(this.root);
    this.d.onOpen?.();
    this.render();
    const who = g.mode === 'teams' ? `${ar(g.teams)} فرق` : 'برفع الإيد';
    this.d.say?.(`مسابقة ${who}! ${ar(g.total)} أسئلة، وكل سؤال له ${ar(g.seconds)} ثانية. جاهزين؟`);
    return true;
  }

  // ------------------------------------------------------------------ the game's moves

  start() {
    if (!this.g || !this.g.open(this.now())) return false;
    this.view = 'question'; this.pending = null; this.lastBeep = null;
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 250);
    this.d.sound?.('cue_start');
    this.render();
    return true;
  }

  tick() {
    const g = this.g; if (!g || !this.root) return;
    const now = this.now();
    if (g.timeUp(now)) { this.lock(); return; }
    const left = g.left(now);
    if (g.lastFive(now) && left !== this.lastBeep) {
      this.lastBeep = left;
      this.d.sound?.('tick');
      if (left === 5) this.d.react?.({ emotion: 'surprised', gesture: 'look_up', line: '' });
    }
    this.paintTimer(now);
  }

  /** A team's answer (keyboard, voice or tap). */
  answer(team, choice) {
    if (!this.g) return { ok: false, why: 'closed' };
    const r = this.g.answer(team, choice, this.now());
    if (r.ok) {
      this.d.sound?.('pop');
      this.render();
      if (r.all) setTimeout(() => this.lock(), 400);
    }
    return r;
  }

  /** Hands mode: how many raised their hand for a choice. */
  count(choice, n) {
    const ok = Boolean(this.g?.count(choice, n));
    if (ok) this.render();
    return ok;
  }

  lock() {
    const g = this.g; if (!g) return false;
    clearInterval(this.timer); this.timer = 0;
    if (g.phase === 'ready') return false;
    if (g.phase === 'open') g.lock(this.now());
    if (g.phase !== 'locked') return false;
    if (g.mode === 'hands' && g.answered() === 0) { this.render(); this.d.say?.('قولوا لي كم واحد اختار كل جواب (مثلاً «ب ١٢»)، أو اضغطوا الجواب.'); return true; }
    // a short drumroll before the answer
    this.view = 'suspense'; this.render();
    const calm = this.d.calm?.();
    if (!calm) [0, 200, 400, 600, 800, 1000, 1200].forEach((t) => setTimeout(() => this.open && this.d.sound?.('tick'), t));
    clearTimeout(this.suspense);
    this.suspense = setTimeout(() => this.reveal(), calm ? 200 : SUSPENSE_MS);
    return true;
  }

  reveal() {
    const g = this.g; if (!g) return null;
    clearInterval(this.timer); this.timer = 0; clearTimeout(this.suspense);
    if (g.phase === 'ready') return null;
    const r = g.reveal(this.now());
    if (!r) return null;
    this.view = 'reveal';
    this.reaction = reactionFor(r);
    this.render();
    this.d.sound?.(r.percent === null || r.percent >= 40 ? 'chime' : 'aww');
    if (this.reaction.confetti) this.d.celebrate?.();
    for (const t of r.winners) this.d.onRight?.(t);
    const Q = g.question;
    this.d.react?.(this.reaction);
    this.d.say?.(`الجواب ${LETTERS[Q.answer]}: ${Q.choices[Q.answer]}. ${this.reaction.line}`);
    return r;
  }

  next() {
    const g = this.g; if (!g) return false;
    if (this.view === 'podium' || this.view === 'summary') return true; // the result stays until it is closed
    if (g.phase === 'ready') return this.start();
    if (g.phase === 'open' || g.phase === 'locked') { if (g.phase === 'open') this.lock(); else this.reveal(); return true; }
    if (g.phase === 'revealed' && this.view === 'reveal' && g.mode === 'teams' && g.number % 2 === 0 && g.number < g.total && this.boardFor !== g.number) { this.boardFor = g.number; this.board(); return true; }
    const n = g.next();
    if (n === 'done') { this.finish(); return true; }
    this.view = 'question'; this.render();
    return true;
  }

  board() {
    if (!this.g || this.g.mode !== 'teams') return false;
    this.view = 'board'; this.render();
    const top = this.g.leaderboard()[0]; const tied = this.g.leaderboard().filter((t) => t.score === top?.score);
    if (top?.score && tied.length > 1) this.d.say?.(`تعادل بين ${tied.map((t) => t.name).join(' و')}، كل واحد ${ar(top.score)} نقطة!`);
    else if (top?.score) this.d.say?.(`${top.name} متقدم بـ ${ar(top.score)} نقطة!`);
    return true;
  }

  finish() {
    const g = this.g; if (!g) return;
    this.view = g.mode === 'teams' ? 'podium' : 'summary';
    this.lastResults = g.results();
    this.render();
    if (g.mode === 'teams') {
      const [w] = g.leaderboard(); const tied = g.leaderboard().filter((t) => t.score === w.score);
      if (!w.score) this.d.say?.('خلصت المسابقة! ما فيه فايز هالمرة، والجاية أحلى 👏');
      else {
        this.d.celebrate?.();
        this.d.react?.({ emotion: 'excited', gesture: 'celebrate', line: '' });
        this.d.say?.(tied.length > 1 ? `تعادل! ${tied.map((t) => `${t.name} ${t.icon}`).join(' و')} بـ ${ar(w.score)} نقطة. مبروك عليكم كلكم 🏆` : `والفايز… ${w.name} ${w.icon} بـ ${ar(w.score)} نقطة! مبروك عليكم 🏆`);
      }
    } else {
      const avg = this.lastResults.average;
      this.d.say?.(avg === null ? 'خلصت المسابقة 👏' : `خلصت المسابقة! معدل الصح ${ar(avg)}٪ 👏`);
    }
    this.d.onDone?.(this.lastResults);
  }

  /** The keyboard while the show is open. @returns {boolean} the key was the game's */
  key(k) {
    const g = this.g; if (!g) return false;
    if (k === 'Escape') { this.close(); return true; }
    if (g.phase === 'open' && g.mode === 'teams') {
      const r = quizKey(k, this.pending, g.teams);
      if (!r) return false;
      if (r.pending) { this.pending = r.pending; this.render(); return true; }
      if (r.answer) { this.pending = null; this.answer(r.answer.team, r.answer.choice); return true; }
      if (r.lock) { this.lock(); return true; }
    }
    if (k === ' ' || k === 'Enter' || k === 'ArrowLeft' || k === 'PageDown') { this.next(); return true; }
    return false;
  }

  /** The results so far, while the game is still on the screen (for quiz_results). */
  partial() { return this.g && this.g.state.history.length ? (this.lastResults || this.g.results()) : null; }

  close(quiet = false) {
    clearInterval(this.timer); this.timer = 0; clearTimeout(this.suspense);
    if (!this.root) return;
    const done = this.g && !this.lastResults && this.g.state.history.length ? this.g.results() : null;
    this.root.remove(); this.root = null;
    if (done) this.d.onDone?.(done);
    if (!quiet) this.d.onClose?.();
  }

  // ------------------------------------------------------------------ drawing

  paintTimer(now) {
    const ring = this.root?.querySelector('.gs-time');
    if (!ring || !this.g) return;
    const g = this.g;
    const left = g.phase === 'open' ? Math.max(0, g.state.openedAt + g.seconds * 1000 - now) : g.phase === 'ready' ? g.seconds * 1000 : 0;
    const frac = left / (g.seconds * 1000);
    ring.style.setProperty('--frac', String(frac));
    ring.classList.toggle('urgent', g.lastFive(now));
    ring.querySelector('b').textContent = ar(Math.ceil(left / 1000));
  }

  render() {
    const g = this.g; if (!g || !this.root) return;
    const s = g.state; const Q = g.question;
    const w = this.d.write || ((t) => t);
    this.root.textContent = '';
    this.root.dataset.view = this.view;
    const head = el('div', 'qb-head');
    head.append(el('b', '', s.title), el('span', 'qb-count', `سؤال ${ar(g.number)} من ${ar(g.total)}`), btn('✕', 'qb-close', () => this.close()));
    this.root.append(head);

    if (this.view === 'board' || this.view === 'podium') { this.root.append(this.boardView(this.view === 'podium')); this.root.append(this.bar()); return; }
    if (this.view === 'summary') { this.root.append(this.summaryView()); this.root.append(this.bar()); return; }

    const top = el('div', 'gs-top');
    const ring = el('div', 'gs-time'); ring.append(el('b', '', ar(g.seconds)));
    const body = el('div', 'qb-q'); body.append(w(Q.q));
    top.append(ring, body);
    this.root.append(top);

    const r = this.view === 'reveal' ? s.last : null;
    const grid = el('div', 'qb-grid');
    Q.choices.forEach((c, k) => {
      const tile = el('div', 'qb-choice'); tile.dataset.k = String(k);
      const label = el('span'); label.append(w(c));
      tile.append(el('i', '', LETTERS[k]), label);
      if (r) {
        tile.classList.add(k === Q.answer ? 'right' : 'dim');
        const n = r.picks[k] || 0;
        const bar = el('em', 'gs-bar'); bar.style.setProperty('--w', String(r.total ? n / r.total : 0));
        bar.append(el('small', '', ar(n)));
        tile.append(bar);
      } else if (g.mode === 'hands' && (s.phase === 'open' || s.phase === 'locked')) {
        const box = el('span', 'gs-count');
        box.append(btn('−', '', (e) => { e.stopPropagation(); this.count(k, Math.max(0, (s.counts[k] || 0) - 1)); }), el('b', '', ar(s.counts[k] || 0)), btn('+', '', (e) => { e.stopPropagation(); this.count(k, (s.counts[k] || 0) + 1); }));
        tile.append(box);
      } else if (g.mode === 'teams' && s.phase === 'open' && this.pending) {
        tile.classList.add('pick');
        tile.addEventListener('click', () => { const t = this.pending; this.pending = null; this.answer(t, k); });
      }
      grid.append(tile);
    });
    this.root.append(grid);

    if (this.view === 'suspense') this.root.append(el('div', 'gs-drum', '🥁 والجواب الصح هو…'));
    if (r) this.root.append(this.radar(r));
    if (g.mode === 'teams') this.root.append(this.teamsStrip());
    else if (s.phase === 'open' || s.phase === 'locked') this.root.append(el('div', 'gs-hint', `ارفعوا إيدكم للجواب، والمعلم يعد (أو يقول «ب ١٢»). المجموع: ${ar(g.answered())}`));
    this.root.append(this.bar());
    this.paintTimer(this.now());
  }

  teamsStrip() {
    const g = this.g; const s = g.state;
    const strip = el('div', 'gs-teams');
    for (let t = 1; t <= g.teams; t++) {
      const chip = el('button', 'gs-team'); chip.type = 'button';
      chip.style.setProperty('--c', TEAM_COLORS[t - 1]);
      const done = s.answers.has(t);
      chip.classList.toggle('done', done); chip.classList.toggle('pending', this.pending === t);
      chip.append(el('span', '', `${TEAM_ICONS[t - 1]} ${ar(t)}`), el('b', '', ar(s.scores[t - 1])));
      if (done) chip.append(el('i', '', '✓'));
      if (s.phase === 'revealed' && s.last?.gained[t - 1]) chip.append(el('em', 'gs-plus', `+${ar(s.last.gained[t - 1])}`));
      chip.title = TEAM_NAMES[t - 1];
      chip.addEventListener('click', () => { if (s.phase === 'open' && !done) { this.pending = t; this.render(); } });
      strip.append(chip);
    }
    if (s.phase === 'open') strip.append(el('div', 'gs-hint', this.pending ? `${TEAM_NAMES[this.pending - 1]}: اختاروا الجواب (a b c d أو اضغطوا عليه)` : `جاوب ${ar(s.answers.size)} من ${ar(g.teams)} — رقم الفريق ثم الحرف`));
    return strip;
  }

  radar(r) {
    const box = el('div', 'gs-radar');
    const rx = this.reaction || reactionFor(r);
    box.append(el('span', '', rx.line));
    if (rx.offerExplain && this.d.explain) {
      const Q = this.g.question;
      box.append(btn('اشرحها 💡', 'go', () => this.d.explain({ q: Q.q, right: Q.choices[Q.answer], wrong: r.topWrong ? Q.choices[r.topWrong.choice] : null, why: r.topWrong?.why || '' })));
    }
    return box;
  }

  boardView(podium) {
    const list = this.g.leaderboard();
    const box = el('div', podium ? 'gs-podium' : 'gs-board');
    box.append(el('h3', '', podium ? '🏆 النتيجة النهائية' : '📊 الترتيب'));
    if (podium) {
      const stand = el('div', 'gs-stand');
      [1, 0, 2].forEach((k) => {
        const t = list[k]; if (!t) return;
        const col = el('div', `gs-step s${k + 1}`); col.style.setProperty('--c', TEAM_COLORS[t.team - 1]);
        col.append(el('span', 'gs-medal', t.score ? ['🥇', '🥈', '🥉'][list.filter((x) => x.score > t.score).length] : ''), el('b', '', `${t.icon} ${t.name}`), el('small', '', `${ar(t.score)} نقطة`));
        stand.append(col);
      });
      box.append(stand);
    }
    const ol = el('ol');
    for (const t of list.slice(0, 5)) {
      const li = el('li'); li.style.setProperty('--c', TEAM_COLORS[t.team - 1]);
      li.append(el('span', '', `${t.icon} ${t.name}`), el('b', '', `${ar(t.score)}`), el('small', '', `${ar(t.right)} صح${t.streak >= 2 ? ` · 🔥${ar(t.streak)}` : ''}`));
      ol.append(li);
    }
    box.append(ol);
    return box;
  }

  summaryView() {
    const r = this.lastResults || this.g.results();
    const box = el('div', 'gs-board');
    box.append(el('h3', '', '📊 نتيجة الصف'));
    if (r.average !== null) box.append(el('p', '', `معدل الإجابات الصحيحة: ${ar(r.average)}٪`));
    for (const h of r.hardest) box.append(el('p', '', `أصعب سؤال: ${ar(h.n)} (${ar(h.percent)}٪ صح)`));
    return box;
  }

  bar() {
    const g = this.g; const s = g.state;
    const bar = el('div', 'qb-bar');
    if (this.view === 'podium' || this.view === 'summary') { bar.append(btn('سكّر', 'go', () => this.close())); return bar; }
    if (this.view === 'board') { bar.append(btn(g.phase === 'revealed' && g.number >= g.total ? 'النتيجة النهائية 🏆' : 'السؤال الجاي ◀', 'go', () => { this.view = 'reveal'; this.boardFor = g.number; this.next(); })); return bar; }
    if (s.phase === 'ready') bar.append(btn('ابدأ ⏱', 'go', () => this.start()));
    if (s.phase === 'open') bar.append(btn('اقفل الأجوبة', 'go', () => this.lock()));
    if (s.phase === 'locked' && this.view !== 'suspense') bar.append(btn('الجواب', 'go', () => this.reveal()));
    if (s.phase === 'revealed') {
      if (g.mode === 'teams') bar.append(btn('الترتيب 📊', '', () => this.board()));
      bar.append(btn(g.number >= g.total ? 'النتيجة النهائية 🏆' : 'السؤال الجاي ◀', 'go', () => { this.boardFor = g.number; this.next(); }));
    }
    return bar;
  }
}
