// Khalfoun 3.30 «فهرس المنهج»: where things are in the Omani books. Every unit Khalfoon knows
// gets an address (grade · track · term · unit · lesson code like «٥-٢») and is linked to what
// Khalfoon can already show for it: lessons in the maths library (maths-lessons.js topic ids) and
// animated templates (anim-catalog.js ids).
//
// Only what was checked against real sources goes in (research report 16, read 2026-12-12): the
// Grade 11 Basic maths semester 1 and Grade 12 Basic semester 2 teacher's guides, and the Grade 4
// and Grade 8 unit lists in the TIMSS 2023 Oman encyclopedia; since 5.13 also every unit and lesson of
// the Grade 9 and 10 maths books (curriculum-om-9-10.js). The titles are our own words (no book
// text). Where a unit's NUMBER was not seen in a source, `numbered` is false: Khalfoon names the unit
// but never claims its number. The teacher can correct anything; books change every year.
// Pure: no DOM, no files.

import { OM_UNITS } from './curriculum-om-9-10.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
export const ar = (n) => String(n).replace(/[0-9]/g, (d) => AR[d]);
export const GRADE_WORDS = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر'];
export const TRACKS = { basic: 'أساسي', advanced: 'متقدم' };

const SRC_TG11 = 'دليل المعلم، رياضيات أساسية، الصف الحادي عشر، الفصل الأول (فهرس)';
const SRC_TG12 = 'دليل المعلم، رياضيات أساسية، الصف الثاني عشر، الفصل الثاني (فهرس)';
const SRC_TIMSS = 'موسوعة TIMSS 2023، سلطنة عُمان (قائمة الوحدات)';

/** @type {{id, subject, grade, track?, term?, unit, numbered, title, aliases?, lessons?, topics, scenes, verified, source}[]} */
export const UNITS = [
  // ---- Grade 11 Basic maths, semester 1 (the TOC was read: units 1–5)
  ...[
    ['المعادلات والمتباينات والدوال التربيعية', ['المتباينات', 'الدوال التربيعيه', 'المعادلات التربيعيه'], [], ['inequality_flip_negative']],
    ['الدوال', ['الداله', 'الدوال'], [], []],
    ['المتتاليات والمتسلسلات', ['المتتاليات', 'المتسلسلات', 'المتتابعات'], [], ['sequence_steps']],
    ['مقاييس النزعة المركزية', ['الوسط الحسابي', 'الوسيط', 'المنوال', 'النزعه المركزيه'], [], []],
    ['مقاييس التشتت', ['التشتت', 'الانحراف المعياري', 'المدى', 'التباين'], [], []],
  ].map(([title, aliases, topics, scenes], i) => ({ id: `om-m11b-1-${i + 1}`, subject: 'maths', grade: 11, track: 'basic', term: 1, unit: i + 1, numbered: true, title, aliases, topics, scenes, verified: true, source: SRC_TG11 })),
  // ---- Grade 12 Basic maths, semester 2 (units 4–6; unit 5's four lessons were read)
  { id: 'om-m12b-2-4', subject: 'maths', grade: 12, track: 'basic', term: 2, unit: 4, numbered: true, title: 'توزيع ذي الحدين والتوزيع الهندسي', aliases: ['ذي الحدين', 'التوزيع الهندسي', 'التوزيعات الاحتماليه'], topics: [], scenes: [], verified: true, source: SRC_TG12 },
  {
    id: 'om-m12b-2-5', subject: 'maths', grade: 12, track: 'basic', term: 2, unit: 5, numbered: true, title: 'التكامل', aliases: ['التكامل', 'تكامل'], topics: ['g12-integral'], scenes: [], verified: true, source: SRC_TG12,
    lessons: [
      { code: '5-1', title: 'التكامل عملية عكسية للاشتقاق' },
      { code: '5-2', title: 'التكامل غير المحدد' },
      { code: '5-3', title: 'إيجاد ثابت التكامل' },
      { code: '5-4', title: 'التكامل المحدد' },
    ],
  },
  { id: 'om-m12b-2-6', subject: 'maths', grade: 12, track: 'basic', term: 2, unit: 6, numbered: true, title: 'التوزيع الطبيعي', aliases: ['التوزيع الطبيعي', 'المنحنى الطبيعي', 'الدرجه المعياريه'], topics: [], scenes: [], verified: true, source: SRC_TG12 },
  // ---- Grade 8 maths: 15 units (the list was read, its numbering was not)
  ...[
    ['الأعداد الصحيحة والقوى والجذور', ['الاعداد الصحيحه', 'القوى', 'الجذور'], [], []],
    ['القيمة المكانية والتقريب', ['القيمه المكانيه', 'التقريب'], [], []],
    ['الشبكات والزوايا', ['الشبكات', 'الزوايا'], [], []],
    ['الكسور', ['الكسور'], [], ['fraction_add_common']],
    ['المقادير الجبرية والصيغ', ['المقادير الجبريه', 'الصيغ', 'فك الاقواس'], ['g8-expand'], ['like_terms_merge', 'distributive_split']],
    ['المساحة والمحيط والحجم', ['المساحه', 'المحيط', 'الحجم'], ['g8-cuboid'], []],
    ['الاحتمالات', ['الاحتمال', 'الاحتمالات'], [], []],
    ['النسب المئوية', ['النسبه المئويه', 'النسب المئويه'], [], []],
    ['النسبة والتناسب', ['النسبه والتناسب', 'التناسب'], ['g8-proportion'], []],
    ['المعادلات والمتباينات', ['المعادلات', 'المتباينات'], ['g8-both-sides'], ['inequality_flip_negative']],
    ['التمثيلات البيانية', ['التمثيل البياني', 'الرسوم البيانيه'], ['g8-linear-graph'], []],
    ['الأشكال والاتجاهات', ['الاشكال', 'الاتجاهات', 'الاتجاه الجغرافي'], [], []],
    ['معالجة البيانات وعرضها', ['البيانات', 'عرض البيانات', 'القطاعات الدائريه'], ['g8-pie'], []],
    ['رسوم الحياة اليومية والمقاييس المركبة', ['المقاييس المركبه', 'السرعه'], [], []],
    ['الجداول التكرارية والأشكال', ['الجداول التكراريه', 'التكرار'], [], []],
  ].map(([title, aliases, topics, scenes], i) => ({ id: `om-m8-${i + 1}`, subject: 'maths', grade: 8, unit: null, numbered: false, title, aliases, topics, scenes, verified: true, source: SRC_TIMSS })),
  // ---- Grades 9 and 10 maths: every unit and lesson of the ministry's student books (5.13)
  ...OM_UNITS,
  // ---- Grade 4 science (units listed, not numbered)
  ...[
    ['الإنسان والحيوان', ['الانسان', 'الحيوان'], ['food_chain']],
    ['الكائنات الحية والبيئة', ['الكائنات الحيه', 'البيئه'], ['food_chain', 'plant_needs']],
    ['المواد الصلبة والسائلة والغازية', ['حالات الماده', 'الصلب والسائل والغاز'], ['states_of_matter', 'water_cycle_drop']],
    ['الصوت', ['الصوت'], []],
    ['الكهرباء والمغناطيسية', ['الكهرباء', 'المغناطيس', 'الدائره الكهربائيه'], ['circuit_switch', 'magnet_poles']],
  ].map(([title, aliases, scenes], i) => ({ id: `om-s4-${i + 1}`, subject: 'science', grade: 4, unit: null, numbered: false, title, aliases, topics: [], scenes, verified: true, source: SRC_TIMSS })),
  // ---- Grade 8 science
  ...[
    ['النباتات', ['النبات', 'النباتات'], ['plant_needs']],
    ['العناصر والمركبات', ['العناصر', 'المركبات'], ['ionic_transfer']],
    ['الضوء', ['الضوء'], []],
    ['الغذاء والهضم', ['الهضم', 'الغذاء'], []],
    ['تغيرات المواد', ['تغيرات الماده', 'التغير الكيميائي'], ['states_of_matter']],
    ['القوى والحركة', ['القوى', 'الحركه'], []],
    ['الدوران وتبادل الغازات', ['الدوره الدمويه', 'التنفس', 'تبادل الغازات'], []],
    ['الأملاح', ['الاملاح', 'الملح'], ['ionic_transfer']],
    ['الصوت', ['الصوت'], []],
    ['التكاثر', ['التكاثر'], []],
    ['المغناطيسية', ['المغناطيس', 'المغناطيسيه'], ['magnet_poles']],
  ].map(([title, aliases, scenes], i) => ({ id: `om-s8-${i + 1}`, subject: 'science', grade: 8, unit: null, numbered: false, title, aliases, topics: [], scenes, verified: true, source: SRC_TIMSS })),
];

/** Lessons in the maths library whose grade the sources do not back (report 16 §6); kept, flagged. */
export const UNCERTAIN_TOPICS = Object.freeze({
  'g11-matrix-add': 'مو في فهرس الحادي عشر أساسي (الفصل الأول)؛ يمكن في المتقدم',
  'g11-matrix-mul': 'مو في فهرس الحادي عشر أساسي (الفصل الأول)؛ يمكن في المتقدم',
  'g11-exp': 'مو في فهرس الحادي عشر أساسي (الفصل الأول)',
});

// ------------------------------------------------------------------ searching

const prep = (s) => String(s || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, (d) => AR.indexOf(d))
  .replace(/[–—ـ]/g, '-').replace(/[؟?!،,.:]/g, ' ').replace(/\s+/g, ' ').trim();
const strip = (w) => w.replace(/^(وال|بال|لل|ال|و|ب)/, '');

const UNIT_ORD = { الاولي: 1, اولي: 1, الاولى: 1, الاول: 1, الثانيه: 2, الثاني: 2, الثالثه: 3, الثالث: 3, الرابعه: 4, الرابع: 4, الخامسه: 5, الخامس: 5, السادسه: 6, السادس: 6, السابعه: 7, السابع: 7, الثامنه: 8, الثامن: 8, التاسعه: 9, التاسع: 9, العاشره: 10, العاشر: 10, اولى: 1, ثانيه: 2, ثالثه: 3, رابعه: 4, خامسه: 5, سادسه: 6 };
const GRADES = [[/(?:^|\s)(?:ال|لل)?ثاني عشر(?=\s|$)|(?:^|\s)12(?=\s|$)/, 12], [/(?:^|\s)(?:ال|لل)?حادي عشر(?=\s|$)|(?:^|\s)11(?=\s|$)/, 11], [/(?:^|\s)(?:ال|لل)?عاشر(?=\s|$)/, 10], [/(?:^|\s)(?:ال|لل)?تاسع(?=\s|$)/, 9],
  [/(?:^|\s)(?:ال|لل)?ثامن(?=\s|$)/, 8], [/(?:^|\s)(?:ال|لل)?سابع(?=\s|$)/, 7], [/(?:^|\s)(?:ال|لل)?سادس(?=\s|$)/, 6], [/(?:^|\s)(?:ال|لل)?خامس(?=\s|$)/, 5], [/(?:^|\s)(?:ال|لل)?رابع(?=\s|$)/, 4]];

const GRADE_WORD = { اول: 1, ثاني: 2, ثالث: 3, رابع: 4, خامس: 5, سادس: 6, سابع: 7, ثامن: 8, تاسع: 9, عاشر: 10, حادي: 11 };
/** The grade named in a class, a book's title or a sentence («رياضيات سابع ٢», «الصف التاسع», «من كتاب التاسع», «صف ٧»), or null. «الدرس السابع» is no grade. */
export function gradeIn(text) {
  const t = ` ${prep(text)} `;
  const of = (w, next) => (/^\d{1,2}$/.test(w) && Number(w) >= 1 && Number(w) <= 12 ? Number(w) : w === 'ثاني' && next === 'عشر' ? 12 : GRADE_WORD[w] ?? null);
  const said = /\s(?:و|لل|ل|ب|بال|ال)?صف\s+(?:ال)?(\S+)(?:\s+(\S+))?\s/.exec(t);
  if (said) return of(said[1], said[2]);
  const alone = /(?<!\s(?:ال)?(?:درس|وحده|سوال|تمرين|مثال|فصل|باب|جزء|فرع|بند))\s(?:لل|ال|ل)?(ثاني(?= عشر)|حادي(?= عشر)|خامس|سادس|سابع|ثامن|تاسع|عاشر)\s/.exec(t);
  return alone ? of(alone[1], alone[1] === 'ثاني' ? 'عشر' : '') : null;
}

// numbers as a teacher says them after «درس» / «وحده»: «درس أربعة اثنين», «الوحدة الثانية عشرة», «ثاني درس»
const NUM_WORD = { واحد: 1, اثنين: 2, ثنين: 2, اثنان: 2, ثلاثه: 3, ثلاث: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5, سته: 6, ست: 6, سبعه: 7, سبع: 7, ثمانيه: 8, ثمان: 8, ثماني: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10, احدعش: 11, اثنعش: 12, ثلطعش: 13, اربعطعش: 14, خمسطعش: 15, سطعش: 16, سبعطعش: 17 };
const LESSON_ORD = { اول: 1, ثاني: 2, ثالث: 3, رابع: 4, خامس: 5, سادس: 6, سابع: 7, اخر: -1, اخير: -1 };
const TEN = 'حاديه|ثانيه|ثالثه|رابعه|خامسه|سادسه|سابعه'; const TENS = TEN.split('|');
const W = Object.keys(NUM_WORD).join('|');
function spoken(t) {
  return t.replace(new RegExp(`(^|\\s)((?:ال)?(?:درس|وحده)(?:\\s+رقم)?)\\s+(${W})(?=\\s|$)`, 'g'), (m, a, w, n) => `${a}${w} ${NUM_WORD[n]}`)
    .replace(new RegExp(`(^|\\s)((?:ال)?درس(?:\\s+رقم)?\\s+\\d{1,2})\\s+(?:(?:علي|شرطه|ناقص)\\s+)?(${W})(?=\\s|$)`, 'g'), (m, a, w, n) => `${a}${w} ${NUM_WORD[n]}`)
    .replace(new RegExp(`(^|\\s)((?:ال)?وحده)\\s+(?:ال)?(${TEN})\\s+عشره?(?=\\s|$)`, 'g'), (m, a, w, n) => `${a}${w} ${11 + TENS.indexOf(n)}`);
}

/**
 * A teacher's question about a place in the books: «اشرح درس ٥-٢ ثاني عشر أساسي»، «درس أربعة اثنين تاسع»،
 * «الدرس الثاني من الوحدة الرابعة»، «وش دروس الوحدة الخامسة»، «الوحدة ٣ حادي عشر». Needs «درس N-M» or
 * «الوحدة …» (so «كم ٥-٢» stays maths).
 * @returns {null | {grade: number|null, track: 'basic'|'advanced'|null, term: number|null, unit: number|null, lesson: string|null, subject: 'maths'|'science', list?: true}}
 *   list: he asks what the unit holds
 */
export function parseCurriculumAsk(text) {
  let t = spoken(prep(text).replace(/^(?:يا )?(?:خلفون|خلفان)\s+/, ''));
  if (!t || t.length > 120) return null;
  let unit = null; let lesson = null;
  const code = /(?:^|\s)(?:ال)?درس\s+(?:رقم\s+)?(\d{1,2})\s*(?:-|\/|\sعلي\s|\sشرطه\s|\s)\s*([1-9])([ابجد]|[a-d])?(?=\s|$)/.exec(t);
  if (code) { unit = Number(code[1]); lesson = `${unit}-${Number(code[2])}${code[3] ? code[3] : ''}`; t = t.replace(code[0], ' '); }
  const u = /(?:^|\s)(?:من\s+|في\s+|ب)?(?:ال)?وحده\s+(?:رقم\s+)?(\d{1,2}|\S+)(?=\s|$)/.exec(t);
  if (u) {
    const n = /^\d+$/.test(u[1]) ? Number(u[1]) : UNIT_ORD[u[1]] ?? null;
    if (n) { unit = unit ?? n; t = t.replace(u[0], ' '); }
  }
  if (!unit) return null;
  if (!lesson) { // «الدرس الثاني من الوحدة الرابعة», «الوحدة ٤ الدرس ٢», «ثاني درس في الوحدة ٤», «آخر درس»
    const o = /(?:^|\s)(?:ال)?درس\s+(?:رقم\s+)?(?:(\d)|(?:ال)?(اول|ثاني|ثالث|رابع|خامس|سادس|سابع|اخير))(?=\s|$)(?!\s+عشر)/.exec(t) || /(?:^|\s)()(اول|ثاني|ثالث|رابع|خامس|سادس|سابع|اخر)\s+درس(?=\s|$)/.exec(t);
    if (o) { const n = o[1] ? Number(o[1]) : LESSON_ORD[o[2]]; const last = n < 0 ? UNITS.filter((r) => r.numbered && r.unit === unit && r.lessons?.length).map((r) => r.lessons.length) : null; lesson = `${unit}-${last ? last[0] ?? 1 : n}`; t = t.replace(o[0], ' '); }
  }
  const term = /(?:^|\s)(?:ال)?فصل\s+(?:ال)?(اول|ثاني|1|2)(?=\s|$)/.exec(t);
  if (term) t = t.replace(term[0], ' ');
  let grade = null;
  for (const [re, g] of GRADES) if (re.test(` ${t} `)) { grade = g; break; }
  if (!grade) { const m = /(?:^|\s)(?:لل|ل|ال)?صف\s+(9|10)(?=\s|$)/.exec(t); if (m) grade = Number(m[1]); }
  const track = /(?:^|\s)(?:ال)?اساسي(?:ه)?(?=\s|$)/.test(t) ? 'basic' : /(?:^|\s)(?:ال)?متقدم(?:ه)?(?=\s|$)/.test(t) ? 'advanced' : null;
  const list = !lesson && /(?:^|\s)(?:دروس|دروسها|كم درس|وش فيها|ايش فيها|وش في|ايش في|شو في|ماذا في)(?=\s|$)/.test(t);
  return { grade, track, term: term ? (/اول|1/.test(term[1]) ? 1 : 2) : null, unit, lesson, subject: /(?:^|\s)(?:ال)?علوم(?=\s|$)/.test(t) ? 'science' : 'maths', ...(list ? { list } : {}) };
}

/**
 * The unit(s) at an address. Units whose number was not seen in a source never match by number.
 * @returns {{unit: object|null, lesson: object|null, candidates: object[]}}
 */
export function lookup({ grade = null, track = null, term = null, unit = null, lesson = null, subject = 'maths' } = {}) {
  const at = (n) => UNITS.filter((r) => r.numbered && r.subject === subject && r.unit === n && (!grade || r.grade === grade) && (!track || r.track === track) && (!term || r.term === term));
  let hits = at(unit);
  // «الوحدة الأولى في الفصل الثاني»: the second book goes on counting (its first unit is ١٠ in grade 9, ٩ in grade 10)
  if (!hits.length && term === 2 && grade) { const T2 = UNITS.filter((r) => r.numbered && r.subject === subject && r.grade === grade && r.term === 2).map((r) => r.unit).sort((a, b) => a - b); const n = T2[unit - 1]; if (n && T2[0] > unit) { hits = at(n); if (lesson) lesson = `${n}-${String(lesson).split('-')[1]}`; } }
  const one = hits.length === 1 ? hits[0] : null;
  const les = one && lesson ? (one.lessons || []).find((l) => l.code === lesson) || null : null;
  return { unit: one, lesson: les, candidates: hits };
}

/** Units matching words (their titles and aliases), best first. */
export function findByText(words, { grade = null, subject = null } = {}) {
  const q = prep(words).replace(/(?:^|\s)(?:درس|دروس|وحده|الوحده|اشرح|عن|في|لي|لنا|الصف|صف)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return [];
  const qs = q.split(' ').map(strip).filter((w) => w.length > 2);
  const scored = [];
  for (const r of UNITS) {
    if (grade && r.grade !== grade) continue;
    if (subject && r.subject !== subject) continue;
    const names = [r.title, ...(r.aliases || [])].map(prep);
    let s = 0;
    for (const n of names) if (n === q) s = Math.max(s, 100); else if (n.length >= 4 && q.includes(n)) s = Math.max(s, 60);
    const ws = names.join(' ').split(' ').map(strip);
    const hits = qs.filter((w) => ws.includes(w)).length;
    if (hits) s = Math.max(s, 20 + (30 * hits) / qs.length);
    if (s) scored.push({ r, s });
  }
  return scored.sort((a, b) => b.s - a.s || a.r.grade - b.r.grade).map((x) => x.r);
}

/** A unit's address in words: «الوحدة ٥ (التكامل)، الصف الثاني عشر أساسي، الفصل الثاني». */
export function addressOf(r, lesson = null) {
  if (!r) return '';
  const parts = [];
  if (lesson) parts.push(`درس ${ar(lesson.code)} (${lesson.title})`);
  parts.push(r.numbered ? `الوحدة ${ar(r.unit)} (${r.title})` : `وحدة «${r.title}»`);
  parts.push(`${r.subject === 'science' ? 'علوم ' : ''}الصف ${GRADE_WORDS[r.grade]}${r.track ? ` ${TRACKS[r.track]}` : ''}${r.term ? `، الفصل ${r.term === 1 ? 'الأول' : 'الثاني'}` : ''}`);
  return parts.join('، ');
}

/** What Claude needs to stay on the syllabus (the `curriculum` tool). Our own words only. */
export function forClaude(r, lesson = null) {
  if (!r) return null;
  return {
    address: addressOf(r, lesson), grade: r.grade, track: r.track || null, term: r.term || null, unit: r.numbered ? r.unit : null, title: r.title,
    lessons: (r.lessons || []).map((l) => `${l.code} ${l.title}`), lesson: lesson ? `${lesson.code} ${lesson.title}` : null,
    khalfoonLessons: r.topics, animations: r.scenes, verified: r.verified, numbered: r.numbered, source: r.source,
  };
}
