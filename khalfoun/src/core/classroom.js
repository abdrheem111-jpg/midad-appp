// Classroom helpers for the teacher: the class list, picking a student at
// random (nobody twice until everyone has had a turn), splitting the class into
// groups, and points per student. Pure logic; the brain keeps the data in memory.

import { normalize } from './arabic.js';
import { whichPupil } from './pupil-names.js';

export { parseNames } from './pupil-names.js';

/** Fisher–Yates with an injectable random source. */
export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const LOG_MAX = 4000;
const SHELF_MAX = 12; // the lists of his other classes kept beside this one
const SHELF_LOG = 400; // what a class did lately (the fair pick looks at two weeks)
/** The same class's list, given again with a pupil more or less. */
const alike = (a, b) => { const has = new Set(a.map(normalize)); return b.filter((n) => has.has(normalize(n))).length * 2 > Math.max(a.length, b.length); };

export class Classroom {
  /** @param {{students?: string[], points?: Record<string, number>, picked?: string[]}} [data] */
  constructor(data = {}) {
    this.students = Array.isArray(data.students) ? [...data.students] : [];
    this.points = data.points && typeof data.points === 'object' ? { ...data.points } : {};
    this.picked = Array.isArray(data.picked) ? [...data.picked] : [];
    // Khalfoun 3: what each student did and when (picked, a star, present…), for the fair pick and the weekly report
    this.log = Array.isArray(data.log) ? data.log.filter((e) => e && typeof e.n === 'string' && Number.isFinite(e.at)).slice(-LOG_MAX) : [];
    this.cls = typeof data.cls === 'string' ? data.cls : ''; // the class this list is of, when the timetable says
    this.others = Array.isArray(data.others) ? data.others.filter((o) => o && Array.isArray(o.students)).slice(0, SHELF_MAX) : []; // his other classes, each with its own stars
  }

  toJSON() {
    return { students: this.students, points: this.points, picked: this.picked, log: this.log, ...(this.cls ? { cls: this.cls } : {}), ...(this.others.length ? { others: this.others } : {}) };
  }

  /** This class put away beside the others; `next` comes in its place (nothing = an empty list). */
  swap(next = null, cls = '') {
    const mine = { cls: this.cls, students: this.students, points: this.points, picked: this.picked, log: this.log.slice(-SHELF_LOG) };
    this.others = [...(mine.students.length ? [mine] : []), ...this.others.filter((o) => o !== next)].slice(0, SHELF_MAX);
    this.students = [...(next?.students || [])]; this.points = { ...(next?.points || {}) }; this.picked = [...(next?.picked || [])]; this.log = [...(next?.log || [])];
    this.cls = cls || next?.cls || '';
  }

  /** The class in his timetable now: its own list. A list given without a class serves any class; another class's list does not. */
  useClass(cls) {
    if (!cls || cls === this.cls) return false;
    const own = this.others.find((o) => o.cls === cls);
    if (!own && !this.cls) return false;
    this.swap(own || this.others.find((o) => !o.cls) || null, own ? cls : '');
    if (!own && !this.students.length) this.cls = cls;
    return true;
  }

  /** Notes a moment of taking part. kind: pick | star | answer | present | absent | grade */
  note(name, kind, at = Date.now(), extra = {}) {
    const who = this.find(name) || name;
    if (!who) return;
    this.log.push({ n: who, k: kind, at, ...extra });
    if (this.log.length > LOG_MAX) this.log.splice(0, this.log.length - LOG_MAX);
  }

  /** How many times each student took part (picked, a star, an answer) in the last `days`. */
  participation(days = 14, now = Date.now()) {
    const from = now - days * 86400000;
    const out = Object.fromEntries(this.students.map((s) => [s, 0]));
    for (const e of this.log) if (e.at >= from && ['pick', 'star', 'answer'].includes(e.k) && e.n in out) out[e.n] += 1;
    return out;
  }

  /** Why this student was chosen, in a sentence the teacher can ask for («ليش هو؟»). */
  why(name, now = Date.now()) {
    const counts = this.participation(14, now);
    const c = counts[name] ?? 0;
    const last = [...this.log].reverse().find((e) => e.n === name && e.k !== 'pick-now');
    const avg = Object.values(counts).reduce((a, b) => a + b, 0) / Math.max(1, Object.keys(counts).length);
    if (!c) return `${name} ما شارك ولا مرة في الأسبوعين اللي فاتوا، فكان له الحظ الأكبر.`;
    if (c < avg) return `${name} شارك ${c === 1 ? 'مرة وحدة' : `${c} مرات`} في الأسبوعين اللي فاتوا، أقل من متوسط الصف، فكان حظه أكبر.`;
    return `${name} طلع بالقرعة العادية (كل الطلاب لهم فرصة، واللي شاركوا أقل حظهم أكبر شوي).${last ? '' : ''}`;
  }

  /** A list he gives. The same class's (its name in the timetable, or most of its names) keeps its stars; another class starts without them. */
  setStudents(names, cls = '') {
    const list = names.slice(0, 60);
    const same = (o) => (cls && o.cls === cls) || ((!cls || !o.cls) && alike(o.students, list));
    if (!same(this)) this.swap(this.others.find((o) => cls && o.cls === cls) || this.others.find(same) || null, cls);
    this.cls = cls || this.cls;
    this.students = list;
    this.points = Object.fromEntries(Object.entries(this.points).filter(([n]) => list.includes(n)));
    this.picked = [];
    return this.students.length;
  }

  add(name) {
    if (!name || this.who(name).whole) return false;
    this.students.push(name);
    return true;
  }

  remove(name) {
    const found = this.find(name);
    if (!found) return null;
    this.students = this.students.filter((n) => n !== found);
    this.picked = this.picked.filter((n) => n !== found);
    return found;
  }

  /** Who a said name means (core/pupil-names.js): {name, many, whole}. */
  who(name) { return whichPupil(this.students, name); }

  /** The student a name means (other spellings and a part of a full name are fine), or null: nobody, or two. */
  find(name) { return this.who(name).name; }

  /**
   * A random student who has not been picked yet this round — weighted so that those who took
   * part less in the last two weeks are more likely (never certain: everyone keeps a chance).
   * @param {string[]} [away] written absent today: not called (unless nobody is left)
   */
  pick(rng = Math.random, now = Date.now(), away = []) {
    if (!this.students.length) return null;
    const here = this.here(away);
    let pool = here.filter((s) => !this.picked.includes(s));
    let newRound = false;
    if (!pool.length) { this.picked = []; pool = [...here]; newRound = true; }
    const counts = this.participation(14, now);
    const weights = pool.map((s) => 1 / (1 + (counts[s] || 0)));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rng() * total;
    let name = pool[pool.length - 1];
    for (let i = 0; i < pool.length; i += 1) { r -= weights[i]; if (r < 0) { name = pool[i]; break; } }
    this.picked.push(name);
    this.note(name, 'pick', now);
    return { name, left: pool.length - 1, newRound };
  }

  /** The pupils in class: all but the ones written absent. */
  here(away = []) {
    const left = this.students.filter((s) => !away.includes(s));
    return left.length ? left : this.students;
  }

  /** Splits the class into `count` groups (or groups of `size`), as even as possible. */
  groups({ count, size } = {}, rng = Math.random, away = []) {
    const here = this.here(away);
    if (!here.length) return [];
    const n = size ? Math.max(1, Math.ceil(here.length / size)) : Math.max(1, Math.min(count || 2, here.length));
    const order = shuffle(here, rng);
    const out = Array.from({ length: n }, () => []);
    order.forEach((name, i) => out[i % n].push(name));
    return out;
  }

  /** Adds points (or takes them away with a negative delta); unknown names are added to the class. */
  award(name, delta = 1) {
    const who = this.find(name) || String(name).trim();
    if (!who) return null;
    if (!this.students.includes(who)) this.students.push(who);
    this.points[who] = Math.max(0, (this.points[who] || 0) + delta);
    if (delta > 0) this.note(who, 'star', Date.now(), { d: delta });
    // escalating celebrations: every 5th star is bigger, every 10th the biggest
    const p = this.points[who];
    const level = delta > 0 ? (p % 10 === 0 ? 3 : p % 5 === 0 ? 2 : 1) : 0;
    return { name: who, points: p, level };
  }

  board(limit = 10) {
    return Object.entries(this.points).filter(([, p]) => p > 0).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name, points]) => ({ name, points }));
  }

  resetPoints() { this.points = {}; }
}
