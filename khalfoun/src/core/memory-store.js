// Khalfoun's long memory (3.14), pure logic; main/memory-db.js keeps it in a file.
//
//  - facts: things the teacher told him. Each has a time it became true (`from`) and, once it
//    changed, a time it stopped (`to`): a changed fact closes the old row with a date and opens
//    a new one, so «كم كان عدد الطلاب الشهر اللي فات؟» still has an answer (Graphiti's idea).
//    Every new fact goes through one decision — add / update / noop / delete (Mem0's idea).
//  - episodes: one per lesson or session: a short summary, the topics, who took part, and a few
//    of the teacher's sentences word for word (verbatim snippets recall better than summaries).
//  - profile(): a short block that goes with every Claude request.
//  - search(): keywords (BM25 on normalized Arabic) + meaning vectors when there are some,
//    joined with reciprocal rank fusion, optionally inside a time range.

import { normalize } from './arabic.js';
import { tokens, Bm25, cosine, rrf } from './memory-text.js';
import { classOf } from './lesson-memory.js';
import { extractiveSummary } from './lesson-summary.js';

export const STORE_VERSION = 1;
const MAX_FACTS = 2000;
const MAX_EPISODES = 1500;
const MAX_SNIPPETS = 12;
export const FACT_KINDS = ['fact', 'word', 'like', 'fix', 'student', 'class'];

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const num = (v, d = null) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);

/**
 * The «slot» a fact fills, so a new value replaces the old one: «عدد طلاب عاشر ٢: ٢٥» and
 * «… : ٢٧» share a key; so do «اسم المدير هو سالم» / «… هو خالد» and «مدرستي X» / «مدرستي Y».
 * '' when the sentence has no clear slot (then only near-duplicates are merged).
 */
export function factKey(text) {
  const raw = String(text || '');
  const colon = raw.split(/[:：]/);
  if (colon.length > 1 && colon[0].trim().length >= 2 && colon.slice(1).join(':').trim()) return normalize(colon[0]);
  const n = normalize(raw);
  const is = /^(.{2,60}?) (هو|هي|صار|صارت|يكون|تكون|=) (.+)$/.exec(n);
  if (is) return /^ه[وي]$/.test(is[2]) && /^(?!ال)\S+$/.test(is[1]) ? '' : is[1]; // («أحمد هو قائد الفريق», «أحمد هو ضعيف في القسمة»: two things about one pupil)
  const mine = /^((?:اسمي|مدرستي|صفي|مادتي|تخصصي|بيتي|رقم صفي|عمري)) .+$/.exec(n);
  if (mine) return mine[1];
  return '';
}

/** Word overlap of two texts (0..1) — near-duplicates are not stored twice. */
function overlap(a, b) {
  const x = new Set(tokens(a)); const y = new Set(tokens(b));
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both += 1;
  return both / Math.max(x.size, y.size);
}

const CHANGES = new Set(['الاحد', 'الاثنين', 'الثلاثاء', 'الاربعاء', 'الخميس', 'الجمعه', 'السبت', 'بكره', 'اليوم', 'الصبح', 'الظهر', 'العصر', 'الليل', 'المسا',
  'يناير', 'فبراير', 'مارس', 'ابريل', 'مايو', 'يونيو', 'يوليو', 'اغسطس', 'سبتمبر', 'اكتوبر', 'نوفمبر', 'ديسمبر',
  'واحد', 'وحده', 'ثنتين', 'اثنين', 'ثلاث', 'ثلاثه', 'اربع', 'اربعه', 'خمس', 'خمسه', 'ست', 'سته', 'سبع', 'سبعه', 'ثمان', 'ثمانيه', 'تسع', 'تسعه', 'عشر', 'عشره', 'احدعش', 'اثنعش', 'نص', 'ربع', 'عشرين', 'ثلاثين', 'اربعين', 'خمسين']);
const NOT = new Set(['ما', 'لا', 'مو', 'مب', 'مش', 'ليس', 'ليست', 'لم', 'لن', 'غير', 'بدون', 'مافي']);
const SCOPE = /^(?:ال)?(?:شعبه|صف|فصل|وحده|درس|مجموعه|فريق|خامس|سادس|سابع|ثامن|تاسع|عاشر|حادي عشر|ثاني عشر|عشر)$/;
/**
 * Two sentences about (nearly) the same thing: 'same' (nothing new), 'changed' (its day, hour, page, number or
 * «ما» changed, or it says more), 'other' (another section, another pupil: a fact of its own).
 */
function compare(old, now) {
  const a = normalize(old).split(' '); const b = normalize(now).split(' ');
  const not = (w) => w.filter((x) => NOT.has(x)).length;
  if (not(a) !== not(b)) return 'changed';
  // a number counts with the word before it («شعبة ٣» is not «تمرين ٣»)
  const parts = (list) => list.map((w, i) => ({ w, before: list[i - 1] || '', t: /\d/.test(w) ? [`${list[i - 1] || ''} ${w}`] : tokens(w) }));
  const has = (list) => new Set(parts(list).flatMap((x) => x.t));
  const A = has(a); const B = has(b);
  const only = (list, other) => parts(list).filter((x) => x.t.some((t) => !other.has(t)));
  const gone = only(a, B); const came = only(b, A);
  if (!came.length) return 'same';
  if (!gone.length) return 'changed'; // the same with more in it
  const moves = ({ w, before }) => before === 'الساعه' || ((/\d/.test(w) || CHANGES.has(w)) && !SCOPE.test(before));
  return [...gone, ...came].every(moves) ? 'changed' : 'other';
}

function cleanFact(f, now) {
  if (!f || typeof f !== 'object' || !clip(f.text, 300)) return null;
  return {
    id: clip(f.id, 40) || null, text: clip(f.text, 300), key: clip(f.key ?? factKey(f.text), 80),
    kind: FACT_KINDS.includes(f.kind) ? f.kind : 'fact', from: num(f.from, now), to: num(f.to, null),
    at: num(f.at, now), uses: Math.max(1, num(f.uses, 1)), pinned: f.pinned === true, source: clip(f.source || 'teacher', 20),
    ...(Array.isArray(f.vec) && f.vecModel ? { vec: f.vec.map(Number), vecModel: String(f.vecModel) } : {}),
  };
}

function cleanEpisode(e) {
  if (!e || typeof e !== 'object' || !Number.isFinite(Number(e.start))) return null;
  const list = (v, n, len) => (Array.isArray(v) ? v.map((x) => clip(x, len)).filter(Boolean).slice(-n) : []);
  const period = clip(e.period, 60);
  return {
    id: clip(e.id, 40) || null, kind: e.kind === 'session' ? 'session' : 'lesson', period, cls: clip(e.cls || classOf(period), 60),
    start: Number(e.start), end: num(e.end, Number(e.start)), summary: clip(e.summary, 600), summaryBy: clip(e.summaryBy || 'local', 12),
    topics: list(e.topics, 12, 120), students: list(e.students, 30, 40), snippets: list(e.snippets, MAX_SNIPPETS, 200),
    pinned: e.pinned === true, legacy: e.legacy === true,
    ...(Array.isArray(e.vec) && e.vecModel ? { vec: e.vec.map(Number), vecModel: String(e.vecModel) } : {}),
  };
}

/** What a row says, as one searchable text. */
export function rowText(r) {
  if (!r) return '';
  if ('topics' in r) return [r.cls, r.summary, r.topics.join('، '), r.students.join('، '), r.snippets.join(' | ')].filter(Boolean).join(' — ');
  return r.text;
}

export class MemoryStore {
  /** @param {object} [data] saved JSON  @param {{now?: () => number}} [opts] */
  constructor(data = {}, opts = {}) {
    this.now = opts.now || (() => Date.now());
    const d = data && typeof data === 'object' ? data : {};
    const t = this.now();
    this.facts = (Array.isArray(d.facts) ? d.facts : []).map((f) => cleanFact(f, t)).filter(Boolean);
    this.episodes = (Array.isArray(d.episodes) ? d.episodes : []).map(cleanEpisode).filter(Boolean);
    this.meta = d.meta && typeof d.meta === 'object' ? { ...d.meta } : {};
    this.seq = Math.max(0, ...[...this.facts, ...this.episodes].map((r) => Number(String(r.id || '').replace(/^\D+/, '')) || 0));
    for (const r of [...this.facts, ...this.episodes]) if (!r.id) r.id = this.newId('topics' in r ? 'e' : 'f');
    this.index = null;
  }

  newId(prefix) { this.seq += 1; return `${prefix}${this.seq}`; }

  toJSON() { return { version: STORE_VERSION, meta: this.meta, facts: this.facts, episodes: this.episodes }; }

  changed() { this.index = null; }

  get(id) { return this.facts.find((f) => f.id === id) || this.episodes.find((e) => e.id === id) || null; }

  /** Facts true now. */
  current() { return this.facts.filter((f) => f.to === null); }

  /** Facts that were true at time t. */
  validAt(t) { return this.facts.filter((f) => f.from <= t && (f.to === null || f.to > t)); }

  /**
   * The Mem0-style decision for a new fact, without changing anything.
   * @returns {{op: 'add'|'update'|'noop', target?: object}}
   */
  decide(fact) {
    const key = fact.key ?? factKey(fact.text);
    const live = this.current();
    const same = live.find((f) => normalize(f.text) === normalize(fact.text));
    if (same) return { op: 'noop', target: same };
    if (key) {
      const slot = live.find((f) => f.key && f.key === key);
      if (slot) return { op: compare(slot.text, fact.text) === 'same' ? 'noop' : 'update', target: slot };
    }
    // nearly the same words: what differs decides («يوم الأحد» → «يوم الخميس» is not the same fact)
    const near = live.filter((f) => overlap(f.text, fact.text) >= 0.85).map((f) => ({ f, is: compare(f.text, fact.text) }));
    const it = near.find((x) => x.is === 'same') || near.find((x) => x.is === 'changed');
    return it ? { op: it.is === 'same' ? 'noop' : 'update', target: it.f } : { op: 'add' };
  }

  /**
   * A new fact (from the teacher's words, a rule, or Claude's remember tool).
   * @param {{text: string, key?: string, kind?: string, source?: string}} f
   * @returns {{op: string, fact: object|null, closed?: object}}
   */
  remember(f) {
    const t = this.now();
    const fact = cleanFact({ ...f, key: f.key ? normalize(f.key) : undefined, from: t, at: t, to: null, uses: 1, pinned: false }, t);
    if (!fact) return { op: 'ignore', fact: null };
    const d = this.decide(fact);
    if (d.op === 'noop') { d.target.uses += 1; d.target.at = t; this.changed(); return { op: 'noop', fact: d.target }; }
    fact.id = this.newId('f');
    if (d.op === 'update') { d.target.to = t; fact.pinned = d.target.pinned; }
    this.facts.push(fact);
    this.trim();
    this.changed();
    return d.op === 'update' ? { op: 'update', fact, closed: d.target } : { op: 'add', fact };
  }

  trim() {
    while (this.facts.length > MAX_FACTS) {
      // closed history goes first, then the least used and oldest; pinned ones stay
      const pool = this.facts.filter((f) => !f.pinned);
      const closed = pool.filter((f) => f.to !== null);
      const drop = (closed.length ? closed : pool).sort((a, b) => a.uses - b.uses || a.at - b.at)[0];
      if (!drop) break;
      this.facts.splice(this.facts.indexOf(drop), 1);
    }
    if (this.episodes.length > MAX_EPISODES) {
      const keep = this.episodes.filter((e) => e.pinned);
      const rest = this.episodes.filter((e) => !e.pinned).slice(-(MAX_EPISODES - keep.length));
      this.episodes = [...keep, ...rest].sort((a, b) => a.start - b.start);
    }
  }

  /** «انسَ إن …»: facts that match are deleted for real (privacy), with their history, and his own sentences that said it. */
  forget(query) {
    const q = tokens(query);
    if (!q.length) return [];
    const says = (text) => { const w = new Set(tokens(text)); return q.filter((x) => w.has(x)).length >= Math.max(1, Math.ceil(q.length * 0.6)); };
    const hits = this.facts.filter((f) => says(f.text));
    const keys = new Set(hits.map((f) => f.key).filter(Boolean));
    const gone = this.facts.filter((f) => hits.includes(f) || (f.key && keys.has(f.key) && f.to !== null));
    this.facts = this.facts.filter((f) => !gone.includes(f));
    const said = [];
    const without = (list, text = (x) => x) => list.filter((x) => { const hit = says(text(x)); if (hit) said.push({ kind: 'said', text: text(x) }); return !hit; });
    if (Array.isArray(this.meta.said)) this.meta.said = without(this.meta.said, (s) => s.text);
    for (const e of this.episodes) {
      const n = said.length;
      e.snippets = without(e.snippets);
      if (says(e.summary)) { e.summary = extractiveSummary(e); e.summaryBy = 'local'; said.push({ kind: 'said', text: '' }); }
      if (said.length > n) { delete e.vec; delete e.vecModel; }
    }
    if (gone.length || said.length) this.changed();
    return [...gone, ...said];
  }

  /** «انسَ كل شي»: nothing stays (only that the old memory was already copied in, and the lock). */
  clear() {
    this.facts = []; this.episodes = [];
    this.meta = { migrated: this.meta.migrated, encrypt: this.meta.encrypt };
    this.changed();
  }

  edit(id, text) {
    const r = this.get(id);
    const t = clip(text, 'topics' in (r || {}) ? 600 : 300);
    if (!r || !t) return false;
    if ('topics' in r) r.summary = t; else { r.text = t; r.key = factKey(t) || r.key; }
    delete r.vec; delete r.vecModel;
    this.changed();
    return true;
  }

  pin(id, on = true) { const r = this.get(id); if (!r) return false; r.pinned = Boolean(on); return true; }

  remove(id) {
    const before = this.facts.length + this.episodes.length;
    const lesson = this.episodes.find((e) => e.id === id);
    if (lesson) this.meta.gone = [...(Array.isArray(this.meta.gone) ? this.meta.gone : []), lesson.start].slice(-200); // never made again from the page's own list
    this.facts = this.facts.filter((f) => f.id !== id);
    this.episodes = this.episodes.filter((e) => e.id !== id);
    const ok = before !== this.facts.length + this.episodes.length;
    if (ok) this.changed();
    return ok;
  }

  /** A finished lesson or session. Returns the stored episode. */
  addEpisode(e) {
    const ep = cleanEpisode({ ...e, id: null });
    if (!ep) return null;
    ep.id = this.newId('e');
    this.episodes.push(ep);
    this.episodes.sort((a, b) => a.start - b.start);
    this.trim();
    this.changed();
    return ep;
  }

  /** Rows (facts and episodes) still without a meaning vector from this model. */
  needsVector(model) {
    return [...this.facts, ...this.episodes].filter((r) => r.vecModel !== model).map((r) => ({ id: r.id, text: rowText(r) }));
  }

  setVector(id, vec, model) {
    const r = this.get(id);
    if (!r || !Array.isArray(vec)) return false;
    r.vec = Array.from(vec, (v) => Math.round(v * 1e5) / 1e5); r.vecModel = model;
    return true;
  }

  buildIndex() {
    const idx = new Bm25();
    for (const r of [...this.facts, ...this.episodes]) idx.add(r.id, tokens(rowText(r)));
    this.index = idx;
    return idx;
  }

  /**
   * Hybrid search.
   * @param {string} query
   * @param {{from?: number, to?: number, limit?: number, vector?: number[], model?: string,
   *   kinds?: ('fact'|'episode')[], history?: boolean}} [o]
   * @returns {{item: object, type: 'fact'|'episode', score: number}[]}
   */
  search(query, o = {}) {
    const limit = o.limit || 8;
    const inRange = (r) => {
      if (o.from == null && o.to == null) return true;
      const from = o.from ?? -Infinity; const to = o.to ?? Infinity;
      if ('topics' in r) return r.start <= to && r.end >= from;
      // a fact counts when it was said (or said again) inside the range
      return (r.from >= from && r.from <= to) || (r.at >= from && r.at <= to);
    };
    const rows = new Map();
    const want = o.kinds || ['fact', 'episode'];
    if (want.includes('fact')) for (const f of this.facts) if ((o.history || f.to === null || o.from != null) && inRange(f)) rows.set(f.id, f);
    if (want.includes('episode')) for (const e of this.episodes) if (inRange(e)) rows.set(e.id, e);
    const q = tokens(query);
    const lists = [];
    if (q.length) lists.push((this.index || this.buildIndex()).search(q, 200).map((h) => h.id).filter((id) => rows.has(id)));
    if (o.vector && o.model) {
      const scored = [...rows.values()].filter((r) => r.vecModel === o.model && r.vec).map((r) => ({ id: r.id, s: cosine(o.vector, r.vec) }))
        .filter((x) => x.s >= (o.minSim ?? 0.3)).sort((a, b) => b.s - a.s).slice(0, 50);
      lists.push(scored.map((x) => x.id));
    }
    if (!lists.length || (!q.length && !o.vector)) {
      // no words: everything in the time range, newest first
      if (o.from == null && o.to == null) return [];
      return [...rows.values()].sort((a, b) => (b.start ?? b.at) - (a.start ?? a.at)).slice(0, limit).map((item) => ({ item, type: 'topics' in item ? 'episode' : 'fact', score: 0 }));
    }
    return rrf(lists).slice(0, limit).map(({ id, score }) => { const item = rows.get(id); return { item, type: 'topics' in item ? 'episode' : 'fact', score }; });
  }

  /** A short block about the teacher for every Claude request (pinned first, then the most used). */
  profile({ name = '', period = '', max = 700 } = {}) {
    const lines = [];
    if (name) lines.push(`المعلم: ${name}`);
    const live = this.current().sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.uses - a.uses || b.at - a.at);
    const facts = live.slice(0, 14).map((f) => `- ${f.text}`);
    if (facts.length) lines.push('اللي تعرفه:', ...facts);
    const cls = classOf(period);
    const last = [...this.episodes].reverse().find((e) => e.kind === 'lesson' && (!cls || e.cls === cls));
    if (last?.summary) lines.push(`آخر درس${last.cls ? ` (${last.cls})` : ''}: ${last.summary}`);
    let out = lines.join('\n');
    if (out.length > max) out = `${out.slice(0, max - 1)}…`;
    return out;
  }

  /**
   * Once, on the first run of 3.14: the old memory.json (Claude's notes, past lessons) and
   * teacher-notes.json come in. Nothing in them is changed; running it again adds nothing.
   */
  importLegacy(memory = {}, notes = {}) {
    let facts = 0; let episodes = 0;
    const t = this.now();
    const has = (text) => this.facts.some((f) => normalize(f.text) === normalize(text));
    const add = (text, kind, at) => {
      const s = clip(text, 300);
      if (!s || has(s)) return;
      const f = cleanFact({ text: s, kind, from: at || t, at: at || t, source: 'old' }, t);
      f.id = this.newId('f');
      this.facts.push(f); facts += 1;
    };
    for (const n of Array.isArray(notes?.notes) ? notes.notes : []) add(n?.text, n?.kind, num(n?.at));
    for (const n of Array.isArray(memory?.claudeNotes) ? memory.claudeNotes : []) add(n, 'fact');
    const old = [...(Array.isArray(memory?.lessons?.episodes) ? memory.lessons.episodes : [])];
    if (memory?.lessons?.open?.topics?.length) old.push(memory.lessons.open);
    for (const e of old) {
      if (!e || !Number.isFinite(Number(e.start)) || this.episodes.some((x) => x.start === Number(e.start))) continue;
      const topics = Array.isArray(e.topics) ? e.topics : [];
      const ep = cleanEpisode({ kind: 'lesson', period: e.period, start: e.start, end: e.last ?? e.start, topics, students: e.students, snippets: [], legacy: true,
        summary: `شرحنا: ${topics.slice(-4).join('، ')}${e.stop ? ` — وقفنا عند ${e.stop}` : ''}` });
      if (!ep) continue;
      ep.id = this.newId('e');
      this.episodes.push(ep); episodes += 1;
    }
    this.episodes.sort((a, b) => a.start - b.start);
    this.trim();
    if (facts || episodes) this.changed();
    return { facts, episodes };
  }
}
