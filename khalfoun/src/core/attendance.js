// Attendance by voice: «غايب أحمد ومريم», «سالم تأخر», «حضر أحمد». One record per school
// day, kept in memory; exported as a spreadsheet the teacher can open in Excel.

import { normalize } from './arabic.js';
import { withoutAnd } from './pupil-names.js';

const MAX_DAYS = 400;

export function dayKey(time) {
  const d = new Date(time);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Whether a day's key («2026-12-23», or «2026-12-23|رياضيات سابع ٢» for one class) is this class's; '' = any class. */
const ofClass = (key, cls) => !cls || !key.includes('|') || key.slice(11) === cls;

export class Attendance {
  /** @param {{days?: Record<string, {absent: string[], late: string[]}>}} [data] */
  constructor(data = {}) {
    this.days = {};
    for (const [k, v] of Object.entries(data?.days || {})) {
      if (!/^\d{4}-\d{2}-\d{2}(?:\|.{1,60})?$/.test(k) || !v) continue;
      this.days[k] = { absent: [...new Set((v.absent || []).map(String))].slice(0, 80), late: [...new Set((v.late || []).map(String))].slice(0, 80) };
    }
  }

  toJSON() {
    const keys = Object.keys(this.days).sort().slice(-MAX_DAYS);
    return { days: Object.fromEntries(keys.map((k) => [k, this.days[k]])) };
  }

  /** The day keys of one date that belong to a class ('' = all of them). */
  keysOn(date, cls = '') { return Object.keys(this.days).filter((k) => k.slice(0, 10) === date && ofClass(k, cls)); }

  /** One class's days, each under its date only (for the sheet, the report and the counts). */
  forClass(cls = '') {
    const out = new Attendance();
    for (const [k, v] of Object.entries(this.days)) {
      if (!ofClass(k, cls)) continue;
      const d = out.day(k.slice(0, 10));
      d.absent = [...new Set([...d.absent, ...v.absent])]; d.late = [...new Set([...d.late, ...v.late])];
    }
    return out;
  }

  day(key) {
    if (!this.days[key]) this.days[key] = { absent: [], late: [] };
    return this.days[key];
  }

  /** Marks names as absent / late / present for a day. Returns the names changed. */
  mark(key, names, kind) {
    const d = this.day(key);
    const changed = [];
    for (const name of names) {
      if (kind === 'present') {
        const before = d.absent.length + d.late.length;
        d.absent = d.absent.filter((n) => n !== name);
        d.late = d.late.filter((n) => n !== name);
        if (d.absent.length + d.late.length < before) changed.push(name);
        continue;
      }
      const list = kind === 'late' ? d.late : d.absent;
      const other = kind === 'late' ? 'absent' : 'late';
      d[other] = d[other].filter((n) => n !== name); // late replaces absent and the other way round
      if (!list.includes(name)) { list.push(name); changed.push(name); }
    }
    return changed;
  }

  /** Days each student was absent or late (newest first), for the export and «كم غاب أحمد». */
  summary() {
    const out = {};
    for (const [day, d] of Object.entries(this.days)) {
      for (const n of d.absent) (out[n] ||= { absent: 0, late: 0, days: [] }).absent += 1;
      for (const n of d.late) (out[n] ||= { absent: 0, late: 0, days: [] }).late += 1;
      for (const n of [...d.absent, ...d.late]) out[n].days.push(day);
    }
    return out;
  }

  /**
   * Rows for the spreadsheet: one per student per day with a status, plus a summary block.
   * @param {string[]} students the class list, so present students appear too
   */
  rows(students = [], fromKey = '0000-00-00') {
    const keys = Object.keys(this.days).filter((k) => k >= fromKey).sort();
    const names = [...new Set([...students, ...keys.flatMap((k) => [...this.days[k].absent, ...this.days[k].late])])];
    const header = ['الطالب', ...keys, 'أيام الغياب', 'مرات التأخر'];
    const body = names.map((n) => {
      let absent = 0;
      let late = 0;
      const cells = keys.map((k) => {
        const d = this.days[k];
        if (d.absent.includes(n)) { absent += 1; return 'غائب'; }
        if (d.late.includes(n)) { late += 1; return 'متأخر'; }
        return 'حاضر';
      });
      return [n, ...cells, String(absent), String(late)];
    });
    return [header, ...body];
  }
}

/**
 * Finds which class names a sentence mentions: «غايب احمد وسالم ومريم».
 * The longest name of the list comes first («أحمد ناصر» before «أحمد»); a name two pupils have, or a part of
 * a name with a word after it that is not on the list («أحمد خلفان»), is nobody: never the nearest pupil.
 * @param {string} text the names part of the sentence
 * @param {(name: string) => string|null|{name: string|null, many: string[], whole: boolean}} find the class list's finder
 * @returns {{found: string[], unknown: string[], which: {said: string, names: string[]}[]}}
 */
export function namesIn(text, find) {
  const parts = String(text || '').split(/[،,]|\s+و(?=\s)|\s+/u).map((p) => p.trim()).filter(Boolean);
  const found = [];
  const unknown = [];
  const which = [];
  const ask = (words) => { // «وسام» may be وسام, or «و» and سام
    for (const first of new Set([words[0], withoutAnd(words[0]), words[0].replace(/^و(?=\S{2,})/u, '')])) {
      const r = find([first, ...words.slice(1)].join(' '));
      if (typeof r === 'string') return { name: r, many: [], whole: true };
      if (r?.name || r?.many?.length) return r;
    }
    return { name: null, many: [], whole: false };
  };
  const SKIP = new Set(['اليوم', 'الحين', 'كلهم', 'يا', 'خلفون', 'و', 'بعد', 'كمان', 'برضو', 'والله', 'تراه', 'تراهم', 'هم', 'هو', 'هي', 'غايب', 'غايبين', 'غايبه', 'متاخر', 'متاخرين', 'تاخر', 'تاخرت', 'حاضر', 'حضر', 'حضرت', 'الطالب', 'الطالبه'].map(normalize));
  const REASON = /^(?:عشان\S*|علشان\S*|لان\S*|بسبب|مريض\S*|مسافر\S*|تعبان\S*|معه|معها|عنده|عندها|بعذر|بدون|مع)$/; // «غايب سالم لأنه مريض»: the names end there
  const more = (w) => w !== undefined && !SKIP.has(normalize(w)) && !REASON.test(normalize(w)) && w !== 'و' && withoutAnd(w) === w; // a word that goes on with the name before it
  for (let i = 0; i < parts.length; i += 1) {
    if (SKIP.has(normalize(parts[i]))) continue;
    if (REASON.test(normalize(parts[i]))) break;
    let len = 1;
    while (len < 4 && more(parts[i + len])) len += 1;
    let hit = null;
    for (; len >= 1; len -= 1) { hit = ask(parts.slice(i, i + len)); if (hit.name || hit.many.length) break; }
    const said = withoutAnd(parts[i]);
    if (len < 1) { if (said.length > 1) unknown.push(said); continue; }
    const next = parts[i + len];
    const name = [said, ...parts.slice(i + 1, i + len)].join(' ');
    // «أحمد خلفان» when the list has another أحمد: not him (two whole names side by side are two pupils)
    if (more(next) && !(hit.whole && ask([next]).whole)) { unknown.push(`${name} ${next}`); i += len; continue; }
    if (hit.name) { if (!found.includes(hit.name)) found.push(hit.name); } else which.push({ said: name, names: hit.many });
    i += len - 1;
  }
  return { found, unknown, which };
}

/** A CSV that Excel opens with Arabic intact (UTF-8 with BOM). */
export function toCsv(rows) {
  const cell = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `﻿${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
