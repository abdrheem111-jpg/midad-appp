// Khalfoun 5.13: talking about the grade 9 and 10 books, at once and without Claude:
//   «درس ٤-٢ تاسع», «وش دروس الوحدة الرابعة عاشر», «اشرح قانون الجيب»  → that lesson, by the strategy that fits it
//   «اشرح كيف نحلل س² + ٥س + ٦», «كم ميل المستقيم …»                     → his own question, worked out on his numbers
//   while it is on the card: «ما فهموا», «بقصة», «فهموا», «مثال ثاني», «الجزء التالي», «الدرس التالي»
// The page calls the four steps below from its road of what it heard (renderer/overlay.js); each says whether it took the sentence.

import { addressOf, lookup } from '../core/curriculum-om.js';
import { lessonByName, lessonControl, onlyAddress, ownQuestion, waySaid } from '../core/om-ask.js';
import { sayMaths } from '../core/maths-lessons.js';
import { omLesson } from '../core/curriculum-om-9-10.js';
import { wayById } from '../core/explain-ways.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
const OURS = (u) => u?.subject === 'maths' && (u.grade === 9 || u.grade === 10);

export class BookTalk {
  /**
   * @param {{lessons: object, bubble: (text: string, mood?: string, long?: boolean) => void, choices?: (labels: string[], pick: (label: string) => void) => void,
   *   remember?: (kind: string, text: string) => void, note?: (t: string) => void, period?: () => number|null, stops?: () => number, digits?: () => string}} d
   *   lessons: renderer/lesson-library.js · period: the grade of the class he has now (his timetable) · stops: grows when he says «وقف»
   */
  constructor(d) { this.d = d; this.turn = 0; }

  num(v) { return this.d.digits?.() === 'latin' ? String(v) : String(v).replace(/[0-9]/g, (c) => AR[c]); }
  /** The grade he means when he names none: this hour's class, else the lesson he had a moment ago. */
  grade() { return this.d.period?.() ?? (this.d.lessons.taught?.key ? this.d.lessons.taught.lesson.grade : null); }

  /** Opens a lesson of the books, asking first what worked with his classes. */
  async open(key, o = {}, said = '') {
    const L = omLesson(key); if (!L) return false; const mine = ++this.turn; const stops = this.d.stops?.();
    await this.d.lessons.ask(key); if (mine !== this.turn || stops !== this.d.stops?.()) return true; // he asked for something else, or said «وقف»
    this.d.note?.(`heard «${said}» → book ${key}${o.topic ? ` ${o.topic}` : ''}${o.way ? ` ${o.way}` : ''}`);
    return this.shown(this.d.lessons.openKey(key, o));
  }
  shown(r) {
    if (!r?.ok) { this.d.bubble(r?.error || 'ما قدرت أفتح الدرس.', 'sorry', true); return true; }
    const w = this.d.lessons.where(); const L = w.lesson; const unit = lookup({ grade: L.grade, unit: L.unit }).unit; const at = addressOf(unit, L);
    this.d.bubble(`${at} 📘${w.parts > 1 ? ` هذا الجزء ${this.num(w.part)} من ${this.num(w.parts)}، وقول «${w.part < w.parts ? 'الجزء' : 'الدرس'} التالي».` : ''}`, 'happy', w.parts > 1);
    this.d.remember?.('topic', at); return true;
  }

  /** While a lesson is on the card (or closed a moment ago). */
  control(text) {
    const lib = this.d.lessons; if (!lib.teaching) return false; const c = lessonControl(text); if (!c) return false;
    if ((c.op === 'part' || c.op === 'next') && !lib.where().lesson) return false; // a lesson of the library, not of the books: it knows its own next
    this.turn += 1; this.d.note?.(`heard «${text}» → lesson ${c.op}${c.way ? ` ${c.way}` : ''}`);
    if (c.op === 'got') {
      const g = lib.got(); const next = g.parts > g.part ? 'قول «الجزء التالي» ونكمل.' : g.next ? `الدرس التالي: ${g.next.title}.` : '';
      this.d.bubble(`ممتاز 👏 ${next}`.trim(), 'happy', Boolean(next)); return true;
    }
    if (c.op === 'part' || c.op === 'next') return this.shown(c.op === 'part' ? lib.part() : lib.next());
    const r = c.op === 'example' ? lib.example() : lib.another(c.way); if (!r?.ok) { this.d.bubble(r?.error || 'ما قدرت.', 'sorry', true); return true; }
    const how = r.way === 'example' ? 'ونشوف وين يغلطوا الطلاب' : `نجربها ${wayById(r.way)?.ar || 'بطريقة ثانية'}`;
    this.d.bubble(c.op === 'example' ? 'هذا مثال ثاني 👇' : c.way && c.way !== r.way ? `هالدرس ما يركب عليه ${wayById(c.way)?.ar || 'هذا'}، ${how} 👇` : `تمام، ${how} 👇`, 'happy'); return true;
  }

  /**
   * An address (core/curriculum-om.js parseCurriculumAsk, its grade known). Only the two books here; the other grades keep their own way.
   * @returns {boolean|'pass'} 'pass': it names a lesson of ours, but asks for another job («سو ورقة عمل لدرس ٤-٢»)
   */
  address(ca, said = '') {
    const f = lookup(ca); const u = f.unit; if (!OURS(u) || !u.lessons?.length) return false; if (!onlyAddress(said)) return 'pass'; const way = waySaid(said);
    if (f.lesson) { this.open(f.lesson.key, { way }, said); return true; }
    if (ca.lesson) { this.d.bubble(`الوحدة ${this.num(u.unit)} (${u.title}) فيها ${this.num(u.lessons.length)} ${u.lessons.length > 2 ? 'دروس' : 'درس'} بس. أي واحد تقصد؟`, 'thinking', true); this.pick(u, said); return true; }
    if (!ca.list && /(?:^|\s)(?:اشرح|وضح|ابدا|افتح|درس|علم)/.test(said.replace(/[أإآ]/g, 'ا'))) { this.open(u.lessons[0].key, { way }, said); return true; }
    this.d.bubble(`دروس ${addressOf(u)} 📘 اختار:`, 'happy', true); this.pick(u, said); return true;
  }
  pick(u, said) {
    const L = u.lessons.map((l) => [`${this.num(l.code)} ${l.title}`, l.key]);
    this.d.choices?.(L.map(([t]) => t), (label) => { const hit = L.find(([t]) => t === label); if (hit) this.open(hit[1], {}, said); });
  }

  /** «اشرح قانون الجيب», «درس المتباينات للتاسع بالرسم» */
  name(text, { sure = false, scene = null } = {}) {
    const n = lessonByName(text, { grade: this.grade(), sure }); if (!n) return false;
    if (n.told && scene) return false; // a scene he named with his own words is shown as he said it
    if (scene === 'area' && n.topic === 'g9-area-shapes') return false; // «اشرح مساحة متوازي الأضلاع»: the scene that cuts and slides the shape he named
    this.open(n.key, { topic: n.topic, way: n.way }, text); return true;
  }

  /**
   * His own question on his own numbers. o.explain: only when he wants it explained · o.sure: said in class without his name ·
   * o.bare: surely said to Khalfoon. The answer is said only when he asked for it alone; an explanation keeps it for the end.
   */
  own(text, o = {}) {
    const q = ownQuestion(text, { grade: this.grade(), ...o }); if (!q) return false; this.turn += 1;
    const r = this.d.lessons.openOwn(q); if (!r?.ok) { this.d.note?.(`own question «${text}»: ${r?.error || 'not shown'}`); return false; }
    this.d.note?.(`heard «${text}» → own question ${q.topic} by ${r.way}`);
    if (q.explain) this.d.bubble(`يلا نشوفها ${r.way === 'example' ? 'ونكشف الغلط اللي يصير فيها' : wayById(r.way)?.ar || 'خطوة خطوة'} ✏️`, 'happy'); else this.d.bubble(`الجواب: ${sayMaths(q.answer, { digits: this.d.digits?.() })} ✅`, 'happy', true);
    this.d.remember?.('topic', `سؤال: ${q.lesson.title}`); return true;
  }
}
