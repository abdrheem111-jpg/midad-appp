// Khalfoun 3.18: the maths lesson library on the screen. A small searchable panel (grades 1–12 → topics
// → lessons) and the lesson itself, played in the live card (renderer/live-explain.js) as one scene:
// opening card → the helpers act it out → worked example → the check question. When a lesson opens,
// its worked answers are sent to the maths engine (SymPy); once it agrees, the chalkboard shows
// «✔ تحقق منه محرك الرياضيات». Display only: nothing here runs anything on the PC.

import { allLessons, lessonCount, curriculum, searchLessons, randomLesson, lessonById, lessonScene, GRADE_NAMES, findTopics, sayMaths } from '../core/maths-lessons.js';
import { buildScene } from '../core/live-scenes.js';
import { engineAgrees, engineRequest } from '../core/maths-verify.js';
import { OM_LESSONS, omLesson, lessonOfTopic } from '../core/curriculum-om-9-10.js';
import { choosePlan, exampleOf, nextWay, plansFor, teachScene } from '../core/om-teach.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export class LessonLibrary {
  /**
   * @param {{liveExplain: object, parent?: HTMLElement, digits?: () => string, calm?: () => boolean,
   *   say?: (t: string, mood?: string) => void, note?: (t: string) => void,
   *   solve?: (task: string, expr: string) => Promise<object>,
   *   mine?: (answer: string, way: string|null) => object,
   *   learn?: {plan?: Function, result?: Function, rank?: (key: string, plans: object[]) => Promise<object[]>}}} d
   *   learn: what worked with his classes (the memory of use), when the PC has it
   */
  constructor(d = {}) { this.d = d; this.root = null; this.current = null; this.grade = 0; this.topic = null; this.query = ''; this.taught = null; this.ranks = new Map(); }

  get open() { return Boolean(this.root); }
  digits() { return this.d.digits?.() === 'latin' ? 'latin' : 'arabic'; }
  num(v) { return this.digits() === 'latin' ? String(v) : String(v).replace(/[0-9]/g, (c) => AR[c]); }
  /** Lesson titles carry Latin digits and x: shown in the teacher's digits. */
  show(s) { return sayMaths(String(s).replace(/\^2/g, '²'), { digits: this.digits() }); }

  // ------------------------------------------------------------------ the panel

  /** Opens the panel: {grade?, text?}. */
  browse({ grade = 0, text = '' } = {}) {
    this.grade = grade || 0; this.query = text || ''; this.topic = null;
    if (text) { const t = findTopics(text, grade || null)[0]; if (t) { this.topic = t.id; if (!grade) this.grade = t.grade; } }
    if (!this.root) this.build();
    this.render();
    this.d.note?.(`lesson library: browse grade ${this.grade || 'all'}${text ? ` «${text}»` : ''}`);
    return { ok: true, grade: this.grade, topic: this.topic, lessons: this.visible().length };
  }

  build() {
    const root = el('section', 'lesson-lib fx-ui');
    root.setAttribute('aria-label', 'مكتبة دروس الرياضيات');
    const head = el('div', 'll-head');
    const title = el('b', 'll-title', '📚 مكتبة دروس الرياضيات');
    this.countEl = el('span', 'll-count');
    const close = el('button', 'll-close fx-ui', '✕'); close.type = 'button'; close.title = 'سكّر'; close.addEventListener('click', () => this.closePanel());
    head.append(title, this.countEl, close);
    this.search = el('input', 'll-search fx-ui'); this.search.type = 'search'; this.search.placeholder = 'دوّر: فيثاغورس، الكسور، المتباينات…'; this.search.setAttribute('aria-label', 'بحث في الدروس');
    this.search.addEventListener('input', () => { this.query = this.search.value; this.topic = null; this.render(); });
    this.gradesEl = el('div', 'll-grades');
    const body = el('div', 'll-body');
    this.topicsEl = el('div', 'll-topics');
    this.listEl = el('div', 'll-list');
    body.append(this.topicsEl, this.listEl);
    const foot = el('div', 'll-foot');
    const rnd = el('button', 'll-random fx-ui', '🎲 درس عشوائي'); rnd.type = 'button'; rnd.addEventListener('click', () => this.random({ text: this.topic ? '' : this.query, grade: this.grade || null, topic: this.topic }));
    foot.append(rnd);
    root.append(head, this.search, this.gradesEl, body, foot);
    (this.d.parent || document.body).append(root);
    this.root = root;
  }

  /** Does the library have lessons for these words? */
  has(text, grade = null) { return searchLessons({ text, grade, limit: 1 }).length > 0; }

  closePanel() { this.root?.remove(); this.root = null; return true; }

  visible() {
    if (this.topic) return searchLessons({ topic: this.topic, limit: 200 });
    if (this.query.trim()) {
      const inGrade = searchLessons({ text: this.query, grade: this.grade || null, limit: 200 });
      return inGrade.length || !this.grade ? inGrade : searchLessons({ text: this.query, limit: 200 });
    }
    return searchLessons({ grade: this.grade || null, limit: 200 });
  }

  render() {
    if (!this.root) return;
    if (this.search.value !== this.query) this.search.value = this.query;
    this.countEl.textContent = `${this.num(lessonCount())} درس`;
    // grades
    this.gradesEl.textContent = '';
    const chip = (label, g) => { const b = el('button', `ll-grade fx-ui${this.grade === g ? ' on' : ''}`, label); b.type = 'button'; b.addEventListener('click', () => { this.grade = g; this.topic = null; this.render(); }); this.gradesEl.append(b); };
    chip('الكل', 0);
    for (let g = 1; g <= 12; g += 1) chip(this.num(g), g);
    // topics of the grade (or matching the search)
    this.topicsEl.textContent = '';
    const map = curriculum();
    const found = this.query.trim() && !this.topic ? findTopics(this.query, this.grade || null) : [];
    const topics = this.query.trim() && !this.topic ? (found.length || !this.grade ? found : findTopics(this.query, null)).map((t) => ({ ...t, count: allLessons().filter((l) => l.topic === t.id).length }))
      : map.filter((g) => !this.grade || g.grade === this.grade).flatMap((g) => g.topics.map((t) => ({ ...t, grade: g.grade })));
    let unit = '';
    for (const t of topics) {
      const grade = t.grade ?? allLessons().find((l) => l.topic === t.id)?.grade;
      const head = `${!this.grade ? `الصف ${GRADE_NAMES[grade]} · ` : ''}${t.unit}`;
      if (head !== unit) { this.topicsEl.append(el('div', 'll-unit', head)); unit = head; }
      const b = el('button', `ll-topic fx-ui${this.topic === t.id ? ' on' : ''}`);
      b.type = 'button';
      b.append(el('span', 'll-tname', t.name), el('span', 'll-tcount', this.num(t.count)));
      if (t.uncertain) b.title = 'اسم الموضوع أو صفه تقريبي';
      b.addEventListener('click', () => { this.topic = t.id; this.render(); });
      this.topicsEl.append(b);
    }
    // lessons
    this.listEl.textContent = '';
    const list = this.visible();
    if (!list.length) this.listEl.append(el('div', 'll-empty', 'ما لقيت درس بهالاسم. جرّب كلمة ثانية.'));
    for (const l of list.slice(0, 80)) {
      const b = el('button', 'll-lesson fx-ui'); b.type = 'button'; b.dataset.id = l.id;
      b.append(el('span', 'll-lgrade', this.num(l.grade)), el('span', 'll-ltitle', this.show(l.title)));
      b.addEventListener('click', () => this.openLesson(l));
      this.listEl.append(b);
    }
  }

  // ------------------------------------------------------------------ playing a lesson

  /** Plays a lesson (object or id) in the live card. A lesson of the grade 9 / 10 books is taught by the strategy that fits it (core/om-teach.js). */
  openLesson(lesson, o = {}) {
    const l = typeof lesson === 'string' ? lessonById(lesson) : lesson;
    if (!l) return { ok: false, error: 'ما لقيت الدرس.' };
    const key = o.key || lessonOfTopic(l.topic)?.key;
    if (key) return this.teach(l, choosePlan(key, { topic: l.topic, way: o.way, rank: this.rankOf(key) }), { key, n: this.numberOf(l) });
    return this.play(l, lessonScene(l, buildScene, this.look()), { key: null, way: 'picture', tried: ['picture'], n: this.numberOf(l), mine: false }, o);
  }

  look() { return { digits: this.digits(), calm: Boolean(this.d.calm?.()) }; }
  numberOf(l) { return Math.max(0, (Number(/-(\d+)$/.exec(l.id)?.[1]) || 1) - 1); }

  /** One scene on the card, remembered as what is being taught now. */
  play(l, scene, taught, o = {}) {
    if (!scene.ok) return scene;
    this.closePanel();
    const out = this.d.liveExplain.show(scene, { place: o.place || 'center' });
    if (!out.ok) return out;
    this.current = l; this.taught = { ...taught, lesson: l, scene, at: Date.now() };
    this.d.note?.(`lesson open ${l.id}: ${scene.beats.length} beats${taught.key ? `, ${taught.key} by ${taught.way}` : ''}`);
    this.verify(l, scene);
    return { ok: true, id: l.id, title: l.title, grade: l.grade, topic: l.topicName, beats: scene.beats.length, way: taught.way, ...(taught.key ? { lesson: taught.key } : {}) };
  }

  // ------------------------------------------------------------------ 5.13: the strategies

  /** Is his lesson what the class is looking at (on the card, or closed a moment ago)? */
  get teaching() { const t = this.taught; const live = this.d.liveExplain; return Boolean(t) && (live.open ? live.scene === t.scene : Date.now() - t.at < 6 * 60000); }

  /** An example by a plan ({way, act…}): his lesson's, or his own question (o.mine). */
  teach(l, plan, { key = null, tried = [], n = 0, mine = false } = {}) {
    const scene = teachScene(plan || { way: 'picture' }, l, buildScene, { ...this.look(), mine, ...(mine ? { quiz: false } : {}) });
    const r = this.play(l, scene, { key, way: scene.way, tried: [...tried, scene.way], n, mine });
    if (r.ok && key) this.tell('plan', { lesson: key, way: scene.way, act: plan?.act || null });
    return r;
  }
  tell(what, ...args) { try { this.d.learn?.[what]?.(...args); } catch { /* the lesson goes on without the memory */ } }

  /** What worked with his classes for this lesson, if the memory answers at once (it never holds the lesson back). */
  rankOf(key) { const r = this.ranks.get(key); return r ? () => r : null; }
  async ask(key) {
    if (!this.d.learn?.rank) return;
    const r = await Promise.race([Promise.resolve().then(() => this.d.learn.rank(key, plansFor(key))).catch(() => null), new Promise((done) => { setTimeout(() => done(null), 150); })]);
    if (Array.isArray(r) && r.length) this.ranks.set(key, r); else this.ranks.delete(key);
  }

  /** A lesson of the books by its key («om9-1-4-2»). o: topic (a part of it) · way (he named one). */
  openKey(key, { topic = null, way = null } = {}) {
    const plan = choosePlan(key, { topic, way, rank: this.rankOf(key) });
    if (!plan) return { ok: false, error: 'هذا الدرس ما عندي له شرح جاهز.' };
    return this.teach(exampleOf(plan.topic, 0), plan, { key });
  }
  /** The same, asking first what worked with his classes (150 ms at most). */
  async openKeyRanked(key, o = {}) { await this.ask(key); return this.openKey(key, o); }

  /** His own question, worked out on his numbers (core/om-ask.js ownQuestion). */
  openOwn(q) { return this.teach(q.lesson, q.plan, { key: q.key, mine: true }); }

  /** «ما فهموا» / «بطريقة ثانية» / «بقصة»: the same example, another strategy. */
  another(way = null) {
    const t = this.taught; if (!t) return { ok: false, error: 'ما فيه درس مفتوح.' };
    if (t.key && !way) this.tell('result', { lesson: t.key, way: t.way }, false);
    const next = nextWay(t.lesson, t.tried, way); return this.teach(t.lesson, { way: next }, t);
  }
  /** «فهموا»: this way worked with this class. */
  got() { const t = this.taught; if (!t) return { ok: false }; if (t.key) this.tell('result', { lesson: t.key, way: t.way }, true); return { ok: true, way: t.way, ...this.where() }; }

  /** «مثال ثاني»: the next numbers of the same idea, the same way. */
  example() {
    const t = this.taught; if (!t) return this.next();
    if (!t.key) return this.next();
    const n = t.mine ? 0 : t.n + 1; const l = exampleOf(t.lesson.topic, n);
    return this.teach(l, choosePlan(t.key, { topic: l.topic, way: t.way }), { key: t.key, n });
  }

  /** Where the class is: the lesson, its parts, and the lesson after it. */
  where() {
    const L = omLesson(this.taught?.key); if (!L) return { parts: 0, part: 0, next: null };
    const topics = [...new Set(plansFor(L.key).map((p) => p.topic))]; const i = OM_LESSONS.indexOf(L); const after = OM_LESSONS[i + 1];
    return { lesson: L, parts: topics.length, part: topics.indexOf(this.taught.lesson.topic) + 1, topics, next: after && after.grade === L.grade ? after : null };
  }
  /** «الجزء التالي»: the next idea of the same lesson (null when that was the last). */
  part() { const w = this.where(); const topic = w.topics?.[w.part]; return topic ? this.openKey(w.lesson.key, { topic }) : { ok: false, error: w.lesson ? 'هذا آخر جزء من الدرس. قول «الدرس التالي».' : 'ما فيه درس مفتوح.' }; }

  /** The maths engine checks the lesson's worked answers in the background; the board shows it once it agreed. */
  async verify(l, scene) {
    if (!this.d.solve) return false;
    try {
      for (const item of l.verify) {
        const q = engineRequest(item);
        const r = await this.d.solve(q.task, q.expr);
        if (!engineAgrees(item, r)) { this.d.note?.(`lesson ${l.id}: the engine said «${r?.answer ?? r?.error}» for ${item.expr}`); return false; }
      }
      if (this.d.liveExplain.scene === scene) { scene.verified = true; this.d.liveExplain.kick?.(true); }
      this.d.note?.(`lesson ${l.id}: verified by the maths engine`);
      return true;
    } catch { return false; }
  }

  /** «درس عشوائي في الكسور» */
  random({ text = '', grade = null, topic = null, seed } = {}) {
    let l;
    if (topic) { const pool = allLessons().filter((x) => x.topic === topic); l = pool[Math.floor(Math.random() * pool.length)]; } else l = randomLesson({ text, grade, seed: seed ?? Math.floor(Math.random() * 1e9) });
    return l ? this.openLesson(l) : { ok: false, error: 'ما لقيت درس بهالاسم.' };
  }

  /** «اشرح درس نظرية فيثاغورس»: the topic's first lesson. */
  openTopic(text, grade = null) {
    const l = searchLessons({ text, grade, limit: 1 })[0];
    return l ? this.openLesson(l) : { ok: false, error: `ما لقيت درس «${text}».` };
  }

  /** «الدرس التالي»: the next lesson of the book (grades 9 and 10), else the next lesson of the same topic (round). */
  next() {
    if (!this.current) return { ok: false, error: 'ما فيه درس مفتوح.' };
    if (this.taught?.key) { const n = this.where().next; return n ? this.openKey(n.key) : { ok: false, error: 'هذا آخر درس في الكتاب 👏' }; }
    const pool = allLessons().filter((x) => x.topic === this.current.topic);
    const i = pool.findIndex((x) => x.id === this.current.id);
    return this.openLesson(pool[(i + 1) % pool.length]);
  }

  /** From voice (core/lesson-intents.js) or Claude's tool. */
  command(p = {}) {
    switch (p.op) {
      case 'browse': return this.browse({ grade: p.grade || 0, text: p.text || '' });
      case 'open': return p.id ? this.openLesson(p.id) : this.openTopic(p.text || '', p.grade || null);
      case 'random': return this.random({ text: p.text || '', grade: p.grade || null });
      case 'lesson': return this.openKey(p.key, { topic: p.topic || null, way: p.way || null });
      case 'mine': return this.d.mine ? this.d.mine(String(p.answer || ''), p.way || null) : { ok: false, error: 'ما عندي شرح جاهز لهالسؤال.' };
      case 'another': return this.another(p.way || null);
      case 'example': return this.example();
      case 'part': return this.part();
      case 'got': return this.got();
      case 'next': return this.next();
      case 'close': { this.closePanel(); if (this.current) this.d.liveExplain.close(); this.current = null; this.taught = null; return { ok: true }; }
      default: return { ok: false, error: 'unknown op' };
    }
  }
}
