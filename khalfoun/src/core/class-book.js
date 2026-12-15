// «يعرف صفك»: what Khalfoun knows about each class, kept on the teacher's PC.
//  - مقياس الفهم: how well the class is following lately (0–100), from quick checks and
//    «فهمتوا؟» answers, weighted towards the latest ones.
//  - عدّاد «ما فهموا»: how many times the class said it didn't get a topic. At three, Khalfoun
//    offers another way and puts the topic on the review list.
//  - الطريقة لكل صف: which explanation ways worked with this class (a story, the hands, steps…).
//  - شخصية لكل صف: the tone with this class (calm, lively, firm) and the pace.
//  - مراجعة في وقتها (FSRS): when each topic should come back for this class.
//  - دفتر الأثر: a check before teaching a topic and one after, so the teacher sees the gain.
// Only class names and topics are kept here — no student names.

import { review as fsrsReview, gradeOf, dueCards, retrievability } from './fsrs.js';
import { wayById, WAYS } from './explain-ways.js';

const DAY = 86400000;
const AR = '٠١٢٣٤٥٦٧٨٩';
const ar = (n) => String(n).replace(/\d/g, (d) => AR[d]);
const toLatin = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)));
const MAX_CLASSES = 40;
const MAX_TOPICS = 120;
const MAX_IMPACT = 60;
export const NOT_GOT_LIMIT = 3;
export const TONES = { calm: 'هادي', lively: 'حماسي', firm: 'حازم', playful: 'مزوح' };
export const PACES = { slow: 'على مهل', normal: 'عادي', fast: 'سريع' };

const key = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 60);
const topicKey = (s) => key(s).slice(0, 80);

/** «٧٥٪», «75», «١٥ من ٢٠» → 0–100, or null. */
export function percentOf(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : null;
  const t = toLatin(v).replace(/[٪%]/g, '').trim();
  const of = t.match(/^(\d+(?:\.\d+)?)\s*(?:من|\/|of)\s*(\d+(?:\.\d+)?)$/);
  if (of) { const b = Number(of[2]); return b > 0 ? Math.min(100, Math.max(0, Math.round((Number(of[1]) / b) * 100))) : null; }
  const n = Number(t);
  return Number.isFinite(n) && t !== '' ? Math.min(100, Math.max(0, n)) : null;
}

function blank(name) {
  return { name, gauge: null, checks: 0, notGot: {}, ways: {}, tone: '', pace: '', cards: {}, impact: [], lore: {}, seen: 0 };
}

export class ClassBook {
  /** @param {{classes?: object}} data @param {() => number} [now] */
  constructor(data = {}, now = () => Date.now()) {
    this.now = now;
    this.classes = {};
    const src = data && typeof data.classes === 'object' && data.classes ? data.classes : {};
    for (const [k, v] of Object.entries(src).slice(0, MAX_CLASSES)) {
      if (!v || typeof v !== 'object') continue;
      this.classes[key(k)] = { ...blank(key(k)), ...v, name: key(k) };
    }
  }

  toJSON() { return { classes: this.classes }; }

  names() { return Object.keys(this.classes); }

  /** The class's record (made on first use). The oldest unused class goes when there are too many. */
  of(name) {
    const k = key(name);
    if (!k) return null;
    if (!this.classes[k]) {
      const names = this.names();
      if (names.length >= MAX_CLASSES) {
        const oldest = names.sort((a, b) => (this.classes[a].seen || 0) - (this.classes[b].seen || 0))[0];
        delete this.classes[oldest];
      }
      this.classes[k] = blank(k);
    }
    this.classes[k].seen = this.now();
    return this.classes[k];
  }

  /**
   * A check of understanding: «٨ من ١٠ فهموا», 70, a show of hands. Moves the gauge (the last
   * checks weigh more) and, with a topic, counts as a review of it.
   */
  understood(name, value, topic = '') {
    const c = this.of(name);
    const p = percentOf(value);
    if (!c || p == null) return { ok: false, say: 'وش النسبة؟ مثل «٧ من ١٠» أو «٧٠٪».' };
    const w = c.checks < 3 ? 1 / (c.checks + 1) : 0.35;
    c.gauge = Math.round(c.gauge == null ? p : c.gauge * (1 - w) + p * w);
    c.checks += 1;
    let extra = '';
    if (topic) {
      const r = this.review(name, topic, p);
      extra = ` ${r.say}`;
      if (p >= 70 && c.notGot[topicKey(topic)]) delete c.notGot[topicKey(topic)];
    }
    return { ok: true, gauge: c.gauge, say: `مقياس فهم ${c.name}: ${ar(c.gauge)}٪.${extra}`.trim() };
  }

  /** The class said «ما فهمنا» about a topic. */
  notGot(name, topic) {
    const c = this.of(name);
    const t = topicKey(topic);
    if (!c || !t) return { ok: false, say: 'أي درس ما فهموه؟' };
    c.notGot[t] = (c.notGot[t] || 0) + 1;
    const n = c.notGot[t];
    // a topic they didn't get is due for review soon
    c.cards[t] = fsrsReview(c.cards[t] || null, 1, this.now());
    this._trimTopics(c);
    if (n >= NOT_GOT_LIMIT) {
      const w = this.bestWay(name);
      return { ok: true, count: n, offer: true, say: `${ar(n)} مرات قالوا ما فهموا «${t}». أشرحها بطريقة ثانية${w ? ` (${w.ar} تنفع معهم)` : ''}؟` };
    }
    return { ok: true, count: n, offer: false, say: `سجلت: ${ar(n)} مرة ما فهموا «${t}».` };
  }

  /** How a way of explaining went with this class. */
  way(name, wayId, ok) {
    const c = this.of(name);
    const w = wayById(wayId);
    if (!c || !w) return { ok: false, say: `ما أعرف هالطريقة. الطرق: ${WAYS.map((x) => x.ar).join('، ')}.` };
    const s = c.ways[w.id] || { ok: 0, tries: 0 };
    s.tries += 1;
    if (ok) s.ok += 1;
    c.ways[w.id] = s;
    return { ok: true, say: ok ? `حلو، ${w.ar} نفعت مع ${c.name}.` : `سجلت إن ${w.ar} ما نفعت هالمرة مع ${c.name}.` };
  }

  /** The way that worked best with this class (at least one success), or null. */
  bestWay(name) {
    const c = this.classes[key(name)];
    if (!c) return null;
    let best = null;
    for (const [id, s] of Object.entries(c.ways || {})) {
      if (!s.ok) continue;
      // a small prior so one lucky try doesn't beat a steady record
      const score = (s.ok + 1) / (s.tries + 2);
      if (!best || score > best.score) best = { id, score };
    }
    return best ? wayById(best.id) : null;
  }

  /** The tone and pace with this class. */
  persona(name, { tone, pace } = {}) {
    const c = this.of(name);
    if (!c) return { ok: false, say: 'أي صف؟' };
    if (tone !== undefined) c.tone = TONES[tone] ? tone : '';
    if (pace !== undefined) c.pace = PACES[pace] ? pace : '';
    const parts = [c.tone && TONES[c.tone], c.pace && PACES[c.pace]].filter(Boolean);
    return { ok: true, say: parts.length ? `مع ${c.name}: ${parts.join('، ')}.` : `مع ${c.name}: الأسلوب العادي.` };
  }

  /**
   * 3.38 حكايات الصف: the class's nickname, its running joke, its victory dance — no personal data.
   * Refused: links, long numbers, and any of the class's student names (passed in `names`).
   */
  lore(name, patch = {}, names = []) {
    const c = this.of(name);
    if (!c) return { ok: false, say: 'أي صف؟' };
    c.lore = c.lore && typeof c.lore === 'object' ? c.lore : {};
    const bad = (t) => /https?:|www\.|@|[0-9٠-٩]{6,}/i.test(t) || names.some((n) => n && String(n).length >= 2 && t.includes(String(n)));
    for (const k of ['nickname', 'joke', 'dance']) {
      if (patch[k] === undefined) continue;
      const t = String(patch[k] || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (t && bad(t)) return { ok: false, say: 'حكايات الصف بدون أسماء طلاب أو أرقام أو روابط.' };
      if (t) c.lore[k] = t; else delete c.lore[k];
    }
    const parts = [c.lore.nickname && `لقبهم «${c.lore.nickname}»`, c.lore.joke && `نكتتهم «${c.lore.joke}»`, c.lore.dance && `رقصة الفوز «${c.lore.dance}»`].filter(Boolean);
    return { ok: true, say: parts.length ? `${c.name}: ${parts.join('، ')}.` : `ما عند ${c.name} حكايات بعد.` };
  }

  /** A review of a topic with this class, graded from the share who got it (0–100). */
  review(name, topic, value, cal = null) {
    const c = this.of(name);
    const t = topicKey(topic);
    const p = percentOf(value);
    if (!c || !t || p == null) return { ok: false, say: 'وش الدرس، وكم فهموا؟' };
    const card = fsrsReview(c.cards[t] || null, gradeOf(p), this.now());
    if (cal?.nextSchoolDay) card.due = cal.nextSchoolDay(card.due);
    c.cards[t] = card;
    this._trimTopics(c);
    const days = Math.max(1, Math.round((card.due - this.now()) / DAY));
    return { ok: true, due: card.due, say: `نرجع لـ«${t}» بعد ${ar(days)} يوم.` };
  }

  /** Topics due for review with this class, the most forgotten first. */
  due(name, limit = 5) {
    const c = this.classes[key(name)];
    if (!c) return [];
    return dueCards(c.cards, this.now()).slice(0, limit).map((x) => ({ topic: x.topic, remember: Math.round(x.R * 100) }));
  }

  /** دفتر الأثر: a check before (stage 'before') or after ('after') teaching a topic. */
  impact(name, topic, stage, value) {
    const c = this.of(name);
    const t = topicKey(topic);
    const p = percentOf(value);
    if (!c || !t || p == null) return { ok: false, say: 'وش الدرس وكم النتيجة؟' };
    let row = [...c.impact].reverse().find((r) => r.topic === t && r.after == null);
    if (stage === 'before' || !row) {
      if (stage !== 'before') return { ok: false, say: `ما عندي قياس قبل الشرح لـ«${t}». سجّل القبل أول.` };
      row = { topic: t, before: p, after: null, at: this.now() };
      c.impact.push(row);
      if (c.impact.length > MAX_IMPACT) c.impact.splice(0, c.impact.length - MAX_IMPACT);
      return { ok: true, say: `سجلت قبل الشرح: ${ar(p)}٪ في «${t}».` };
    }
    row.after = p;
    row.doneAt = this.now();
    const gain = p - row.before;
    const word = gain > 0 ? `زاد ${ar(gain)} نقطة` : gain < 0 ? `نزل ${ar(-gain)} نقطة` : 'ما تغير';
    return { ok: true, gain, say: `«${t}» مع ${c.name}: من ${ar(row.before)}٪ إلى ${ar(p)}٪، ${word}.` };
  }

  /** The finished before/after pairs of a class (newest first). */
  impactRows(name, limit = 10) {
    const c = this.classes[key(name)];
    if (!c) return [];
    return c.impact.filter((r) => r.after != null).slice(-limit).reverse();
  }

  /** What Khalfoun knows about a class, in a few lines for the teacher. */
  summary(name) {
    const c = this.classes[key(name)];
    if (!c) return `ما عندي شي عن ${key(name) || 'هالصف'} بعد.`;
    const lines = [`${c.name}:`];
    lines.push(c.gauge == null ? '- مقياس الفهم: ما قسناه بعد.' : `- مقياس الفهم: ${ar(c.gauge)}٪ (من ${ar(c.checks)} قياس).`);
    const ng = Object.entries(c.notGot).sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (ng.length) lines.push(`- ما فهموا: ${ng.map(([t, n]) => `${t} (${ar(n)})`).join('، ')}.`);
    const bw = this.bestWay(name);
    if (bw) lines.push(`- الطريقة اللي تنفع معهم: ${bw.ar}.`);
    if (c.tone || c.pace) lines.push(`- الأسلوب: ${[c.tone && TONES[c.tone], c.pace && PACES[c.pace]].filter(Boolean).join('، ')}.`);
    const due = this.due(name, 3);
    if (due.length) lines.push(`- مراجعة اليوم: ${due.map((d) => d.topic).join('، ')}.`);
    const im = this.impactRows(name, 2);
    if (im.length) lines.push(`- الأثر: ${im.map((r) => `${r.topic} ${ar(r.before)}٪→${ar(r.after)}٪`).join('، ')}.`);
    return lines.join('\n');
  }

  /** One short line for Claude with every turn in this class (empty when nothing is known). */
  line(name) {
    const c = this.classes[key(name)];
    if (!c) return '';
    const parts = [];
    if (c.gauge != null) parts.push(`الفهم ${ar(c.gauge)}٪`);
    const bw = this.bestWay(name);
    if (bw) parts.push(`تنفع معهم: ${bw.ar}`);
    if (c.tone) parts.push(`الأسلوب: ${TONES[c.tone]}`);
    if (c.pace) parts.push(`السرعة: ${PACES[c.pace]}`);
    if (c.lore?.nickname) parts.push(`لقبهم: ${c.lore.nickname}`);
    if (c.lore?.joke) parts.push(`نكتتهم: ${c.lore.joke}`);
    const due = this.due(name, 2);
    if (due.length) parts.push(`مراجعة مستحقة: ${due.map((d) => d.topic).join('، ')}`);
    return parts.length ? `[صف ${c.name} · ${parts.join(' · ')}]` : '';
  }

  _trimTopics(c) {
    const ks = Object.keys(c.cards);
    if (ks.length <= MAX_TOPICS) return;
    ks.sort((a, b) => (c.cards[a].last || 0) - (c.cards[b].last || 0));
    for (const k of ks.slice(0, ks.length - MAX_TOPICS)) delete c.cards[k];
  }
}

export { retrievability };
