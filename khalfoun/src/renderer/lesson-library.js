// Khalfoun 3.18: the maths lesson library on the screen. A small searchable panel (grades 1–12 → topics
// → lessons) and the lesson itself, played in the live card (renderer/live-explain.js) as one scene:
// opening card → the helpers act it out → worked example → the check question. When a lesson opens,
// its worked answers are sent to the maths engine (SymPy); once it agrees, the chalkboard shows
// «✔ تحقق منه محرك الرياضيات». Display only: nothing here runs anything on the PC.

import { allLessons, curriculum, searchLessons, randomLesson, lessonById, lessonScene, GRADE_NAMES, findTopics, sayMaths } from '../core/maths-lessons.js';
import { buildScene } from '../core/live-scenes.js';
import { engineAgrees, engineRequest } from '../core/maths-verify.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export class LessonLibrary {
  /**
   * @param {{liveExplain: object, parent?: HTMLElement, digits?: () => string, calm?: () => boolean,
   *   say?: (t: string, mood?: string) => void, note?: (t: string) => void,
   *   solve?: (task: string, expr: string) => Promise<object>}} d
   */
  constructor(d = {}) { this.d = d; this.root = null; this.current = null; this.grade = 0; this.topic = null; this.query = ''; }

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
    this.countEl.textContent = `${this.num(allLessons().length)} درس`;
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

  /** Plays a lesson (object or id) in the live card. */
  openLesson(lesson, o = {}) {
    const l = typeof lesson === 'string' ? lessonById(lesson) : lesson;
    if (!l) return { ok: false, error: 'ما لقيت الدرس.' };
    const scene = lessonScene(l, buildScene, { digits: this.digits(), calm: Boolean(this.d.calm?.()) });
    if (!scene.ok) return scene;
    this.closePanel();
    const out = this.d.liveExplain.show(scene, { place: o.place || 'center' });
    if (!out.ok) return out;
    this.current = l;
    this.d.note?.(`lesson open ${l.id}: ${scene.beats.length} beats`);
    this.verify(l, scene);
    return { ok: true, id: l.id, title: l.title, grade: l.grade, topic: l.topicName, beats: scene.beats.length };
  }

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

  /** «الدرس التالي»: the next lesson of the same topic (round). */
  next() {
    if (!this.current) return { ok: false, error: 'ما فيه درس مفتوح.' };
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
      case 'next': return this.next();
      case 'close': { this.closePanel(); if (this.current) this.d.liveExplain.close(); this.current = null; return { ok: true }; }
      default: return { ok: false, error: 'unknown op' };
    }
  }
}
