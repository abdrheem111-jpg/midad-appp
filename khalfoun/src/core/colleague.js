// 3.40 «زميل المعلم»: the paperwork side of the job, done on the PC.
//   - parent messages and report notes: Claude writes ONE text with [الاسم]; the names are put in
//     here, on this PC, so they never go to Claude;
//   - the unit plan week by week on the teacher's own school calendar (days off skipped);
//   - printouts at three levels with an answer key;
//   - the after-lesson summary, for the teacher only;
//   - «علّمني مرة»: a plan of hand steps he showed once, kept under a name and run again.

import { threeLevels, LEVEL_AR } from './three-levels.js';

export const NAME_MARK = '[الاسم]';
const NAME_FORMS = /\[\s*(?:الاسم|اسم الطالب|name)\s*\]|\{\s*(?:الاسم|اسم الطالب|name)\s*\}|«\s*الاسم\s*»/gi;
const LINK = /(https?:\/\/|www\.)\S+/i;
const PHONE = /(?:\+?\d[\d\s-]{6,}\d)/; // Omani numbers have 8 digits

/**
 * One message per student, names filled here. Refuses a text with no name mark, a link, a phone
 * number, or a student's real name written in it (Claude should never have had one).
 * @returns {{ok: true, messages: {name: string, text: string}[]} | {ok: false, why: string}}
 */
export function parentMessages(template, names) {
  const t = String(template || '').trim();
  if (!t) return { ok: false, why: 'empty' };
  if (!new RegExp(NAME_FORMS.source, 'i').test(t)) return { ok: false, why: 'no_name_mark' };
  if (LINK.test(t)) return { ok: false, why: 'link' };
  if (PHONE.test(t.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))) return { ok: false, why: 'phone' };
  const list = [...new Set((names || []).map((n) => String(n).trim()).filter(Boolean))];
  if (!list.length) return { ok: false, why: 'no_students' };
  if (list.some((n) => n.length > 1 && t.replace(NAME_FORMS, ' ').includes(n))) return { ok: false, why: 'real_name' };
  return { ok: true, messages: list.map((name) => ({ name, text: t.replace(NAME_FORMS, name) })) };
}

/**
 * The unit plan: lessons spread over school weeks from `start` (a Date), `perWeek` lessons a week,
 * weeks inside a break skipped. cal: a SchoolCalendar (or null: every week counts).
 * @returns {{week: number, from: Date, to: Date, lessons: string[]}[]}
 */
export function unitPlan(lessons, { start, perWeek = 3, cal = null } = {}) {
  const list = (lessons || []).map((l) => String(l).trim()).filter(Boolean);
  const per = Math.max(1, Math.min(10, Math.round(perWeek)));
  const out = [];
  // the Sunday of the starting week (Omani school week: Sunday–Thursday)
  const d = new Date(start || Date.now());
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  let i = 0;
  for (let guard = 0; i < list.length && guard < 80; guard += 1) {
    const from = new Date(d); const to = new Date(d); to.setDate(to.getDate() + 4);
    let school = 5;
    if (cal?.isSchoolDay) { school = 0; for (let k = 0; k < 5; k += 1) { const x = new Date(d); x.setDate(x.getDate() + k); if (cal.isSchoolDay(x)) school += 1; } }
    if (school >= 2) {
      const take = Math.min(per, list.length - i, school);
      out.push({ week: out.length + 1, from, to, lessons: list.slice(i, i + take) });
      i += take;
    }
    d.setDate(d.getDate() + 7);
  }
  return out;
}

/**
 * Printouts at three levels: `count` exercises a level (each answer worked out), as a document
 * plan for the Word builder, with the answers on a last page for the teacher.
 */
export function levelPrintout(kind, { count = 6, seed = 1, title = '' } = {}) {
  const n = Math.max(1, Math.min(20, Math.round(count)));
  const rows = { easy: [], medium: [], hard: [] };
  for (let k = 0; k < n; k += 1) {
    const L = threeLevels(kind, seed * 1000 + k);
    if (!L) return null;
    for (const l of L) rows[l.level].push(l);
  }
  const blocks = [];
  for (const lv of ['easy', 'medium', 'hard']) {
    blocks.push({ type: 'heading', text: `المستوى ${LEVEL_AR[lv]}` });
    blocks.push({ type: 'numbered', items: rows[lv].map((l) => l.q) });
    blocks.push({ type: 'pagebreak' });
  }
  blocks.push({ type: 'heading', text: 'الأجوبة (للمعلم)' });
  for (const lv of ['easy', 'medium', 'hard']) blocks.push({ type: 'bullets', items: rows[lv].map((l, j) => `${LEVEL_AR[lv]} ${j + 1}: ${l.answer}`) });
  return { kind: 'document', title: title || 'تمارين بثلاث مستويات', blocks, answers: rows };
}

/**
 * The after-lesson summary for the teacher only: what the class understood, what they didn't, what
 * was done on the PC, and what comes next. entry: a ClassBook class entry; did: hand actions.
 */
export function afterLesson({ cls = '', entry = null, did = [], due = [], notes = [] } = {}) {
  const lines = [];
  lines.push(`ملخص الحصة${cls ? ` (${cls})` : ''}، لك بس:`);
  if (entry?.gauge !== undefined && entry?.gauge !== null) lines.push(`- الفهم: تقريباً ${Math.round(entry.gauge)}٪.`);
  const notGot = Object.entries(entry?.notGot || {}).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (notGot.length) lines.push(`- ما فهموا زين: ${notGot.map(([t, c]) => `${t} (${c} مرات)`).join('، ')}.`);
  const impact = (Array.isArray(entry?.impact) ? entry.impact : []).filter((v) => v && Number.isFinite(v.before) && Number.isFinite(v.after)).slice(-2);
  for (const v of impact) lines.push(`- ${v.topic}: من ${Math.round(v.before)}٪ إلى ${Math.round(v.after)}٪.`);
  const ok = (did || []).filter((x) => x.ok !== false).length;
  if (did?.length) lines.push(`- سويت على الجهاز ${ok} شي${did.length > ok ? `، و${did.length - ok} ما زبطت` : ''}.`);
  for (const n of (notes || []).slice(-3)) lines.push(`- ملاحظة: ${n}`);
  if (due?.length) lines.push(`- مراجعة مستحقة: ${due.slice(0, 3).join('، ')}.`);
  if (lines.length === 1) lines.push('- ما عندي شي مسجل لهالحصة.');
  return lines.join('\n');
}

const normName = (s) => String(s || '').replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();

/** «علّمني مرة»: plans of hand steps kept under the teacher's names for them. */
export class RoutineBook {
  constructor(data = {}) {
    this.items = {};
    for (const [k, v] of Object.entries(data?.items || {})) if (Array.isArray(v?.steps) && v.steps.length) this.items[k] = { name: String(v.name || k), steps: v.steps, used: Number(v.used) || 0 };
  }

  toJSON() { return { items: this.items }; }

  /** Keep a plan (only steps from `allowed` tools; no plan inside a plan). */
  save(name, steps, allowed = () => true) {
    const key = normName(name);
    if (!key || key.length > 60) return { ok: false, why: 'name' };
    const list = (steps || []).map((s) => ({ tool: String(s?.tool || ''), args: s?.args && typeof s.args === 'object' ? s.args : {} }));
    if (!list.length || list.length > 12) return { ok: false, why: 'steps' };
    const bad = list.find((s) => s.tool === 'do_steps' || s.tool === 'routine' || s.tool === 'ask_user' || !allowed(s.tool));
    if (bad) return { ok: false, why: `tool:${bad.tool}` };
    this.items[key] = { name: String(name).trim(), steps: list, used: this.items[key]?.used || 0 };
    return { ok: true, key };
  }

  get(name) {
    const key = normName(name);
    if (this.items[key]) return this.items[key];
    const hit = Object.keys(this.items).filter((k) => k.includes(key) || key.includes(k));
    return hit.length === 1 ? this.items[hit[0]] : null;
  }

  used(name) { const r = this.get(name); if (r) r.used += 1; }
  drop(name) { const r = this.get(name); if (!r) return false; delete this.items[normName(r.name)]; return true; }
  list() { return Object.values(this.items).map((r) => `${r.name} (${r.steps.length} خطوات)`); }
}

/** 3.40 accessibility: the line Claude gets in dyscalculia mode. */
export const DYSCALCULIA_LINE = '[وضع صعوبات الحساب شغال: خطوة وحدة في كل جملة، الأرقام صغيرة ومكتوبة بالأرقام وبالكلام، استعمل خط الأعداد والأشياء المحسوسة قبل الرموز، لا تسابق الوقت ولا تسوي مسابقات بالسرعة، ولون منزلة الآحاد والعشرات بنفس الألوان كل مرة.]';

/** A scene told in words, beat by beat, for a student who can't see it well (no emoji). */
export function describeScene(scene) {
  const beats = (scene?.beats || []).map((b) => String(b.say || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').trim()).filter(Boolean);
  if (!beats.length) return '';
  return beats.map((s, i) => `${i + 1}. ${s}`).join('\n');
}
