// «التقويم الدراسي»: the teacher's own school year — the terms and the breaks, as he tells them
// («الفصل الثاني من ١/٢/٢٠٢٧ إلى ١٠/٦/٢٠٢٧»). Khalfoun doesn't guess the ministry's dates: they
// change every year. From what the teacher gave, it knows if today is a school day (Friday and
// Saturday off), how many school weeks are left, and the next break; reviews never fall on a
// day off.

const DAY = 86400000;
const AR = '٠١٢٣٤٥٦٧٨٩';
const toLatin = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)));
export const arNum = (n) => String(n).replace(/\d/g, (d) => AR[d]);
const WEEKEND = new Set([5, 6]); // Friday, Saturday

/** «١/٢/٢٠٢٧», «2027-02-01», «1-2-2027» → a UTC midnight time, or null. Day first, as in Oman. */
export function parseDate(text) {
  const t = toLatin(text).trim();
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  let y; let mo; let d;
  if (m) { [, y, mo, d] = m.map(Number); } else {
    m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
    if (!m) return null;
    [, d, mo, y] = m.map(Number);
    if (y < 100) y += 2000;
  }
  const at = Date.UTC(y, mo - 1, d);
  const back = new Date(at);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return at;
}

const dayOf = (t) => { const x = new Date(t); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()); };
/** «Today» on the teacher's own clock, as a day key (UTC midnight of his local date). */
export const todayKey = (t = Date.now()) => { const x = new Date(t); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()); };
export const dateText = (t) => { const x = new Date(t); return arNum(`${x.getUTCDate()}/${x.getUTCMonth() + 1}/${x.getUTCFullYear()}`); };

export class SchoolCalendar {
  /** @param {{terms?: {name:string,start:number,end:number}[], breaks?: {name:string,start:number,end:number}[]}} data */
  constructor(data = {}) {
    const ok = (p) => p && typeof p.name === 'string' && Number.isFinite(p.start) && Number.isFinite(p.end) && p.end >= p.start;
    this.terms = (Array.isArray(data.terms) ? data.terms : []).filter(ok).slice(0, 6);
    this.breaks = (Array.isArray(data.breaks) ? data.breaks : []).filter(ok).slice(0, 40);
  }

  toJSON() { return { terms: this.terms, breaks: this.breaks }; }

  /** Add or replace a term or a break by name. kind: 'term' | 'break'. */
  set(kind, name, start, end) {
    const s = typeof start === 'number' ? start : parseDate(start);
    const e = typeof end === 'number' ? end : parseDate(end ?? start);
    if (s == null || e == null || e < s) return { ok: false, say: 'التاريخ مو واضح: قله مثل ١/٢/٢٠٢٧.' };
    const list = kind === 'term' ? this.terms : this.breaks;
    const n = String(name || '').trim().slice(0, 40) || (kind === 'term' ? 'الفصل' : 'إجازة');
    const i = list.findIndex((p) => p.name === n);
    const item = { name: n, start: s, end: e };
    if (i >= 0) list[i] = item; else list.push(item);
    list.sort((a, b) => a.start - b.start);
    return { ok: true, say: `سجلت ${n}: من ${dateText(s)} إلى ${dateText(e)}.` };
  }

  remove(name) {
    const n = String(name || '').trim();
    const before = this.terms.length + this.breaks.length;
    this.terms = this.terms.filter((p) => p.name !== n);
    this.breaks = this.breaks.filter((p) => p.name !== n);
    return before !== this.terms.length + this.breaks.length;
  }

  termOf(t) { const d = dayOf(t); return this.terms.find((p) => d >= p.start && d <= p.end) || null; }
  breakOf(t) { const d = dayOf(t); return this.breaks.find((p) => d >= p.start && d <= p.end) || null; }

  /** A school day: a weekday, inside a term when terms are known, and not in a break. */
  isSchoolDay(t) {
    const d = dayOf(t);
    if (WEEKEND.has(new Date(d).getUTCDay())) return false;
    if (this.breakOf(d)) return false;
    if (this.terms.length && !this.termOf(d)) return false;
    return true;
  }

  /** The first school day on or after t (searches a year ahead at most). */
  nextSchoolDay(t) {
    let d = dayOf(t);
    for (let i = 0; i < 366; i += 1, d += DAY) if (this.isSchoolDay(d)) return d;
    return dayOf(t);
  }

  schoolDaysBetween(a, b) {
    let n = 0;
    for (let d = dayOf(a); d <= dayOf(b) && n < 400; d += DAY) if (this.isSchoolDay(d)) n += 1;
    return n;
  }

  nextBreak(t) { const d = dayOf(t); return this.breaks.find((p) => p.end >= d) || null; }

  /** One sentence: where the year stands today. */
  where(t) {
    const br = this.breakOf(t);
    if (br) return `اليوم في ${br.name} (لين ${dateText(br.end)}).`;
    const term = this.termOf(t);
    if (!this.terms.length) return 'ما عطيتني مواعيد الفصول بعد: قل مثلاً «الفصل الثاني من ١/٢/٢٠٢٧ إلى ١٠/٦/٢٠٢٧».';
    if (!term) {
      const next = this.terms.find((p) => p.start > dayOf(t));
      return next ? `ما فيه دوام الحين. ${next.name} يبدأ ${dateText(next.start)}.` : 'خلصت الفصول اللي عطيتني إياها.';
    }
    const days = this.schoolDaysBetween(t, term.end);
    const nb = this.nextBreak(t);
    const brText = nb && nb.start <= term.end ? ` وأقرب إجازة ${nb.name} ${dateText(nb.start)}.` : '';
    return `باقي ${arNum(days)} يوم دراسي في ${term.name} (حوالي ${arNum(Math.ceil(days / 5))} أسابيع).${brText}`;
  }
}
