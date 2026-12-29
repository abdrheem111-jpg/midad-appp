// 5.13 «يعرف أسلوبي والعفوية والمزح»: how the teacher himself talks, learned from what he says to
// Khalfoon: the words he uses for the things everybody says in their own way (ايش/شو/وش, الحين/تو,
// واجد/وايد…), how short he is, what made him or the class laugh and what did not, and the jokes already
// told, so none comes back. It leaves as one short line with a turn (line) and it turns a remembered
// answer into his own words (own). Counts and short lines only; a pupil's name never enters. Pure.

import { normalize } from './arabic.js';

/** Words that mean the same and may stand for one another in a sentence. The first is what Khalfoon says by himself. */
export const SAME_SAYING = Object.freeze({
  what: ['شو', 'ايش', 'ويش', 'وش', 'شنو'], now: ['الحين', 'توا', 'دحين', 'هالحين'], not: ['مب', 'مو', 'مش'], very: ['واجد', 'وايد', 'كثير'], go: ['يلا', 'يالله', 'هيا'], yes: ['هيه', 'ايوا', 'نعم'],
  fine: ['زين', 'طيب', 'تمام', 'اوكي'], thus: ['كذا', 'كذيه', 'جذي', 'هكذا'], class: ['شباب', 'ابطال', 'جماعه', 'اولاد', 'عيال', 'بنات'], praise: ['كفو', 'ممتاز', 'احسنت', 'بطل', 'عاش', 'شاطر', 'برافو'],
});
/** Only these are changed inside a sentence that is already written: they fit anywhere. */
const SWAP = ['what', 'now', 'not', 'very', 'go', 'yes', 'thus'];
const FORM = Object.fromEntries(Object.entries(SAME_SAYING).flatMap(([k, l]) => l.map((w) => [w, k])));
const WRITTEN = { ايش: 'ايش', احسنت: 'أحسنت', اولاد: 'أولاد', ابطال: 'أبطال', جماعه: 'جماعة', كذيه: 'كذيه', ايوا: 'أيوا', اوكي: 'أوكي' };
const LAUGH = /(?:^| )(?:ه{3,}|هه+|ضحكتني|ضحكتنا|عجبتني|حلوه هذي|قويه هذي|فظيع)(?= |$)/;
const NOT_NOW = /(?:مب|مو|ما هو|مش) (?:وقت|وقته|وقتها)|(?:بلا|بدون|خلي|بس|كفايه|خلاص) (?:ال)?(?:مزح|نكت|ضحك)|بايخ|ما تضحك|خلك جاد|جد شوي/;
/** What a joke is about, by a word in it. */
const ABOUT = [['القهوة', /قهو|حلوى|حلوي|تمر/], ['الكرة', /كره|كوره|هدف|مباراه|ملعب/], ['النوم', /نوم|نعس|نايم/], ['الكُمة والدشداشة', /كمه|كمتي|دشداش/], ['جدك خلفون', /جدي/], ['كونك رسمة', /رسمه|كرتون|شاشه/], ['الرياضيات', /رقم|معادل|مثلث|صفر|سالب|زاوي|باي|حل/], ['الأكل', /شوا|رز|خبز|غدا|فطور/]];
const aboutOf = (t) => ABOUT.find(([, re]) => re.test(normalize(t)))?.[0] || 'شي ثاني';
const JOKE_MS = 45 * 1000;

export class HisWay {
  constructor(data = {}, { now = () => Date.now() } = {}) {
    this.now = now;
    this.words = {}; for (const [w, n] of Object.entries(data?.words || {})) if (FORM[w] && Number(n) > 0) this.words[w] = Math.min(500, Math.round(Number(n)));
    this.turns = Math.max(0, Number(data?.turns) || 0); this.length = Math.max(0, Number(data?.length) || 0);
    this.jokes = (Array.isArray(data?.jokes) ? data.jokes : []).filter((j) => typeof j?.t === 'string').map((j) => ({ t: j.t.slice(0, 90), about: String(j.about || '').slice(0, 30), at: Number(j.at) || 0, ok: j.ok === true ? true : j.ok === false ? false : null })).slice(-60);
  }

  toJSON() { return { words: this.words, turns: this.turns, length: Math.round(this.length * 10) / 10, jokes: this.jokes }; }

  /** Something he said to Khalfoon. */
  hear(text, { names = [] } = {}) {
    const t = normalize(String(text || '')).replace(/(?:^| )(?:يا )?خلفون(?= |$)/g, ' ').trim(); if (!t) return;
    void names; // (only the words of the list above are counted: no name can enter)
    for (const w of t.split(' ')) { const k = FORM[w] ? w : FORM[w.replace(/^و/, '')] ? w.replace(/^و/, '') : null; if (k) this.words[k] = Math.min(500, (this.words[k] || 0) + 1); }
    const n = t.split(' ').length; this.turns += 1; this.length = this.turns === 1 ? n : this.length * 0.95 + n * 0.05;
    const j = this.jokes.at(-1);
    if (j && j.ok === null && this.now() - j.at < JOKE_MS) { if (NOT_NOW.test(t)) j.ok = false; else if (LAUGH.test(t)) j.ok = true; }
    else if (j && NOT_NOW.test(t) && this.now() - j.at < 5 * 60000) j.ok = false;
  }

  /** The class laughed at his last joke (the class ear), or nobody did. */
  laughed(ok) { const j = this.jokes.at(-1); if (j && this.now() - j.at < JOKE_MS) j.ok = Boolean(ok); }

  /** Something Khalfoon said: a joke is remembered, so it is not told again. */
  said(reply, { names = [] } = {}) {
    const raw = String(reply || ''); if (!/^\s*\[laughing\]/.test(raw)) return;
    const t = raw.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90); const n = ` ${normalize(t)} `;
    if (!t || names.some((x) => { const f = normalize(String(x)).split(' ')[0]; return f.length > 1 && n.includes(` ${f} `); })) return;
    this.jokes.push({ t, about: aboutOf(t), at: this.now(), ok: null }); if (this.jokes.length > 60) this.jokes.shift();
  }

  /** His word for something, once he is known by it; null before that. */
  word(kind) {
    const list = SAME_SAYING[kind] || []; const all = list.reduce((n, w) => n + (this.words[w] || 0), 0);
    const top = [...list].sort((a, b) => (this.words[b] || 0) - (this.words[a] || 0))[0];
    return (this.words[top] || 0) >= 4 && this.words[top] / all >= 0.6 ? WRITTEN[top] || top : null;
  }

  /** A sentence that is already written, in his words. */
  own(text) {
    let s = String(text || '');
    for (const k of SWAP) {
      const mine = this.word(k); if (!mine) continue;
      for (const w of SAME_SAYING[k]) if (w !== normalize(mine)) s = s.replace(new RegExp(`(^|[\\s،,.!؟(])(و?)${w}(?=[\\s،,.!؟:)]|$)`, 'gu'), `$1$2${mine}`);
    }
    return s;
  }

  /** Whether his jokes are welcome these days (three in a row he did not like: rest). */
  jokesWelcome() { const l = this.jokes.filter((j) => j.ok !== null).slice(-3); return !(l.length === 3 && l.every((j) => j.ok === false)); }
  /** What made them laugh, most first. */
  funny() { const n = {}; for (const j of this.jokes) if (j.ok !== null) n[j.about] = (n[j.about] || 0) + (j.ok ? 1 : -1); return Object.entries(n).filter(([a, v]) => v > 0 && a !== 'شي ثاني').sort((a, b) => b[1] - a[1]).map(([a]) => a); }

  /** «[أسلوبه: …]» for a turn, or ''. playful: this turn may hold a joke (chatting, not a lesson step). */
  line({ playful = false } = {}) {
    const parts = [];
    const w = ['what', 'now', 'very', 'not', 'class', 'praise', 'fine'].map((k) => this.word(k)).filter(Boolean);
    if (w.length) parts.push(`كلماته: ${w.map((x) => `«${x}»`).join(' ')}، قلها مثله`);
    if (this.turns >= 12) { if (this.length <= 5.5) parts.push('كلامه قصير، فرد عليه بقصير'); else if (this.length >= 11) parts.push('يحب السوالف'); }
    if (!this.jokesWelcome()) parts.push('ما عجبه مزحك آخر مرات: خلك خفيف بدون نكت');
    else if (playful) {
      const f = this.funny().slice(0, 2); if (f.length) parts.push(`يضحكهم مزحك عن ${f.join(' و')}`);
      const old = this.jokes.slice(-4).map((j) => `«${j.t.slice(0, 45)}»`); if (old.length) parts.push(`نكت قلتها، لا تعيدها: ${old.join(' ')}`);
    }
    return parts.length ? `[أسلوبه: ${parts.join('؛ ')}]` : '';
  }

  /** The same teacher on his other PC: the larger count of each word, both PCs' jokes. */
  merge(data) {
    const o = new HisWay(data); let n = 0;
    for (const [w, c] of Object.entries(o.words)) if (c > (this.words[w] || 0)) { this.words[w] = c; n += 1; }
    if (o.turns > this.turns) { this.turns = o.turns; this.length = o.length; }
    const have = new Set(this.jokes.map((j) => `${j.at}${j.t}`)); for (const j of o.jokes) if (!have.has(`${j.at}${j.t}`)) { this.jokes.push(j); n += 1; }
    this.jokes.sort((a, b) => a.at - b.at); this.jokes = this.jokes.slice(-60);
    return n;
  }
}
