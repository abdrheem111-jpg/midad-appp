// 5.9 «خلفون يذاكر الدرس قبل الحصة»: the study runner and its store (main process).
//   prepare(): the teacher's book (if he added it) and the maths library give the source; Claude on
//     his own plan (one request, no tools) writes the lesson pack; the maths engine checks every
//     answer and drops what is wrong; the pack is saved; then each line's voice is made ahead in the
//     voice in use, quietly, a line at a time, never while he is speaking.
//   match(): in class, a sentence that clearly matches a prepared line is answered from it (a few
//     milliseconds, its audio already on disk). Anything else goes to the live mind with summary().
// One file per lesson in <userData>/study/<id>.json. Nothing here leaves the PC except the one
// request to the mind he already uses (the same as any question he asks).

import { readFile, writeFile, readdir, mkdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import {
  studyPrompt, parseStudyPack, mathChecks, applyChecks, indexPack, matchStudy, packSummary, renderOrder, findPack, learnedLine, LEARNED_MAX,
} from '../../core/study-pack.js';
import { searchLessons } from '../../core/maths-lessons.js';
import { gradeIn } from '../../core/curriculum-om.js';

const ID_RE = /^[a-f0-9]{16}$/;
/** One lesson's request to the mind (Claude writes a long answer): up to four minutes. */
const STUDY_MS = 4 * 60 * 1000;
/** Lessons kept on the PC (the oldest go first). */
export const MAX_PACKS = 40;

const HOUR = 60 * 60 * 1000;
/** One lesson's hour: what he chose by name, and a lesson being taught, hold this long. */
const LESSON_MS = 45 * 60 * 1000;
const gradeOf = (p) => gradeIn(`الصف ${p?.grade || 'x'}`) ?? gradeIn(p?.title);

export const studyId = (title, grade = '') => createHash('sha256').update(`${String(title).trim()}\u0000${String(grade).trim()}`).digest('hex').slice(0, 16);

/**
 * @param {{dir: string, oneShot: (system: string, prompt: string, o?: object) => Promise<string|null>,
 *   books?: {lookup: (q: string) => Promise<{text?: string}>}, math?: {solve: (task: string, expr: string) => Promise<any>},
 *   voice?: {render: (text: string) => Promise<{ok: boolean, keys?: string[], made?: number}>, keep?: (keys: string[]) => void},
 *   busy?: () => boolean, log?: Function, now?: () => number, sleep?: (ms: number) => Promise<void>}} d
 */
export function createStudy(d) {
  const log = d.log || (() => {});
  const now = d.now || Date.now;
  const sleep = d.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const ready = mkdir(d.dir, { recursive: true }).catch(() => {});
  let packs = null; // id → pack
  let active = null; // the pack in use in class
  let index = [];
  let off = false;
  let chosenAt = 0; // he named the lesson himself
  let working = null; // the title being studied
  let rendering = false;

  async function load() {
    if (packs) return packs;
    await ready;
    packs = new Map();
    let names = [];
    try { names = (await readdir(d.dir)).filter((n) => /^[a-f0-9]{16}\.json$/.test(n)); } catch { /* none yet */ }
    for (const n of names) {
      try {
        const p = JSON.parse(await readFile(join(d.dir, n), 'utf8'));
        if (p && Array.isArray(p.lines)) packs.set(n.slice(0, 16), { ...p, id: n.slice(0, 16) });
      } catch { /* a broken file is left alone */ }
    }
    let state = {};
    try { state = JSON.parse(await readFile(join(d.dir, 'study-state.json'), 'utf8')); } catch { /* first time */ }
    off = state.off === true;
    for (const [id, at] of Object.entries(state.used || {})) if (packs.has(id) && Number.isFinite(at)) packs.get(id).usedAt = at;
    if (ID_RE.test(String(state.active || '')) && packs.has(state.active)) use(packs.get(state.active), { quiet: true });
    return packs;
  }

  async function saveState() {
    const used = Object.fromEntries([...packs.values()].filter((p) => p.usedAt).map((p) => [p.id, p.usedAt]));
    await writeFile(join(d.dir, 'study-state.json'), JSON.stringify({ active: active?.id || null, off, used })).catch(() => {});
  }

  /**
   * The lesson for the class going on now («رياضيات سابع ٢ ٨:٠٠»; '' when the timetable does not say):
   * never another grade's, the newest one of this grade; a lesson already taught rests the next day (a week
   * when the timetable shows its own grade) until he asks for it by name.
   */
  function lessonFor(period = '') {
    if (off || !packs) return null;
    const cls = gradeIn(period);
    const chosen = active && now() - chosenAt < LESSON_MS;
    const awake = (p) => now() - (p.usedAt || p.madeAt || 0) < (p.usedAt && !(cls && gradeOf(p) === cls) ? 20 : 7 * 24) * HOUR;
    if (active && (chosen || !cls || !gradeOf(active) || gradeOf(active) === cls)) return chosen || awake(active) ? active : null;
    if (!cls) return null;
    const its = [...packs.values()].filter((p) => gradeOf(p) === cls && awake(p)).sort((a, b) => (b.usedAt || b.madeAt || 0) - (a.usedAt || a.madeAt || 0))[0];
    if (its) use(its);
    return its || null;
  }

  /** He asked for this lesson himself: it is on now, in any class, for this hour. */
  function choose(p) { off = false; chosenAt = now(); p.usedAt = now(); use(p); }

  function use(pack, { quiet = false } = {}) {
    active = pack || null;
    index = active ? indexPack(active) : [];
    if (!quiet) saveState();
    keepAudio();
  }

  /** The audio of the lesson in use and the last few studied is kept through the cache's pruning. */
  function keepAudio() {
    if (!d.voice?.keep || !packs) return;
    const recent = [...packs.values()].sort((a, b) => (b.madeAt || 0) - (a.madeAt || 0)).slice(0, 6);
    if (active && !recent.includes(active)) recent.unshift(active);
    d.voice.keep(recent.flatMap((p) => p.audio || []));
  }

  async function write(pack) {
    await ready;
    await writeFile(join(d.dir, `${pack.id}.json`), JSON.stringify(pack));
    packs.set(pack.id, pack);
    // the oldest beyond the limit go
    const all = [...packs.values()].sort((a, b) => (b.madeAt || 0) - (a.madeAt || 0));
    for (const old of all.slice(MAX_PACKS)) {
      if (old.id === active?.id) continue;
      packs.delete(old.id);
      await unlink(join(d.dir, `${old.id}.json`)).catch(() => {});
    }
  }

  /** What the book and the maths library say about the lesson (both optional). */
  async function sources(title, grade) {
    let book = '';
    let which = null;
    try {
      const r = await d.books?.lookup?.(`${title}${grade ? ` الصف ${grade}` : ''}`);
      which = r?.which || null;
      const t = String(r?.text || '');
      if (t && !/ما (?:لقيت|فيه)|مو متاح/.test(t.slice(0, 60))) book = t;
    } catch { /* no books */ }
    let library = '';
    try {
      const found = searchLessons({ text: title, limit: 3 });
      library = found.map((l) => `${l.gradeName}: ${l.unit} — ${l.topicName}: ${l.goal}`).join(' | ');
    } catch { /* the library cannot place it */ }
    return { book, library, which };
  }

  /**
   * Studies one lesson. Returns at once with {ok, started} when a study is already running.
   * @param {{title: string, grade?: string, notes?: string}} l
   */
  async function prepare(l) {
    await load();
    // 5.9 «ذاكر من PDF»: a lesson picked in one of his books (or a short PDF as a whole) is studied from its own text
    let picked = null;
    if (l?.bookId) {
      picked = await Promise.resolve(d.books?.studyText?.(l.bookId, l.sectionId || '')).catch(() => null);
      if (!picked?.text) return { ok: false, error: 'no_lesson' };
    }
    const title = String(picked?.title || l?.title || '').trim().slice(0, 120);
    if (!title) return { ok: false, error: 'no_title' };
    if (working) return { ok: false, error: 'busy', working };
    working = title;
    const t0 = now();
    const grade = String(l?.grade || picked?.grade || '').slice(0, 20);
    try {
      const src = picked ? { book: picked.text, library: '' } : await sources(title, grade);
      // «ذاكر درس ٢-١»: two books have it → he says which; no book has it → no lesson made up from a number
      if (src.which) return { ok: false, error: 'which_lesson', say: `عندي أكثر من درس بهالرقم: ${src.which.join('، أو ')}. قول «ذاكر درس ${title}» ومعه الصف.` };
      if (!src.book && !/\p{L}{2,}/u.test(title)) return { ok: false, error: 'no_lesson' };
      const { system, prompt } = studyPrompt({ title, grade, unit: picked?.unit, book: src.book, library: src.library, notes: l.notes });
      log('study: asking the mind', `«${title}»`, src.book ? `book ${src.book.length} chars` : 'no book', src.library ? 'library' : '');
      const raw = await d.oneShot(system, prompt, { label: 'study', model: 'sonnet', timeoutMs: STUDY_MS });
      if (!raw) return { ok: false, error: 'no_mind' };
      const parsed = parseStudyPack(raw, { title, grade, source: src.book ? 'book' : 'mind', now: now() });
      if (!parsed.ok) { log('study: unreadable answer', parsed.error, String(raw).slice(0, 120)); return { ok: false, error: parsed.error }; }
      // every answer checked by the maths engine before it is kept
      const checks = mathChecks(parsed.pack);
      const results = [];
      for (const c of checks) {
        const r = d.math ? await d.math.solve(c.task, c.expr).catch(() => null) : null;
        results.push({ check: c, result: r });
      }
      const checked = applyChecks(parsed.pack, results);
      const id = studyId(picked ? `${l.bookId}:${l.sectionId || ''}` : title, grade);
      const pack = { ...checked.pack, id, asked: title, audio: [], ...(picked ? { from: { book: l.bookId, section: l.sectionId || '', pages: picked.pages } } : {}) };
      await write(pack);
      // a lesson being taught now stays on; the new one waits for its class (or his word)
      const taught = !off && active && active.id !== pack.id && now() - (active.usedAt || 0) < LESSON_MS ? active : null;
      if (taught) keepAudio(); else { off = false; chosenAt = 0; use(pack); }
      const verified = pack.solutions.filter((s) => s.verified).length;
      log('study: ready', `«${pack.title}»`, `${pack.lines.length} lines, ${pack.solutions.length} solutions (${verified} checked, ${checked.dropped} wrong dropped)`, `${Math.round((now() - t0) / 1000)} s`);
      return { ok: true, id, title: pack.title, lines: pack.lines.length, solutions: pack.solutions.length, verified, dropped: checked.dropped, ms: now() - t0, ...(taught ? { waits: taught.title } : {}) };
    } catch (err) {
      log('study failed', String(err?.message || err).slice(0, 160));
      return { ok: false, error: 'failed' };
    } finally { working = null; }
  }

  /**
   * Makes the voice of a pack's lines ahead, a line at a time, waiting while he is speaking or a
   * reply is being said. Stops at the first failure (no internet, the month's characters used up,
   * the voice still loading) and goes on next time.
   * @returns {Promise<{made: number, ready: number, total: number}>}
   */
  async function render(id, { gapMs = 400, waitMs = 4000, maxWaits = 150 } = {}) {
    await load();
    const pack = packs.get(id || active?.id);
    const out = { made: 0, ready: 0, total: 0 };
    if (!pack || !d.voice?.render || rendering) return out;
    rendering = true;
    try {
      const lines = renderOrder(pack);
      out.total = lines.length;
      const keys = new Set(pack.audio || []);
      let waits = 0;
      for (const line of lines) {
        while (d.busy?.() && waits < maxWaits) { waits += 1; await sleep(waitMs); }
        const r = await d.voice.render(line).catch(() => ({ ok: false }));
        if (!r?.ok) break;
        for (const k of r.keys || []) keys.add(k);
        out.ready += 1;
        if (r.made) { out.made += r.made; await sleep(gapMs); }
      }
      pack.audio = [...keys];
      await write(pack);
      keepAudio();
      log('study: voice made ahead', `«${pack.title}»`, `${out.ready}/${out.total} lines ready (${out.made} new pieces)`);
      return out;
    } finally { rendering = false; }
  }

  /**
   * In class: the prepared line for this sentence, or null.
   * @param {string} text @param {{period?: string}} [o] period: the class now, from the timetable
   */
  function match(text, o = {}) {
    if (!lessonFor(o.period) || !index.length) return null;
    const m = matchStudy(index, text);
    if (m) { log('study: answered from the lesson studied', `«${String(text).slice(0, 60)}» → ${m.line.id}`); active.usedAt = now(); saveState(); }
    return m;
  }

  /**
   * A live answer in class joins the lesson in use (see learnedLine), and its voice is made later
   * in the quiet, so the next class hears it at once.
   */
  let learnTimer = null;
  async function learn(text, reply, period = '') {
    if (!lessonFor(period)) return null;
    const n = (active.learnedN || 0) + 1;
    const line = learnedLine(active, text, reply, n);
    if (!line) return null;
    const pack = active;
    pack.learnedN = n;
    const learned = pack.lines.filter((l) => l.learned);
    if (learned.length >= LEARNED_MAX) pack.lines = pack.lines.filter((l) => l !== learned[0]);
    pack.lines.push(line);
    await write(pack);
    use(pack, { quiet: true });
    log('study: learned a live answer', `«${String(text).slice(0, 60)}»`, line.id);
    clearTimeout(learnTimer);
    learnTimer = setTimeout(() => { render(pack.id).catch(() => {}); }, 90 * 1000);
    learnTimer.unref?.();
    return line;
  }

  return {
    load,
    prepare,
    learn,
    render,
    match,
    get working() { return working; },
    get active() { return active; },
    get off() { return off; },
    /** The line the live mind gets with every sentence while a studied lesson is in use. */
    summary: (period = '') => { const p = lessonFor(period); return p ? packSummary(p) : ''; },
    async list() {
      await load();
      return [...packs.values()].sort((a, b) => (b.madeAt || 0) - (a.madeAt || 0)).map((p) => ({
        id: p.id, title: p.title, grade: p.grade || '', madeAt: p.madeAt, lines: p.lines.length, solutions: p.solutions.length, from: p.from || null,
        verified: p.solutions.filter((s) => s.verified).length, audio: (p.audio || []).length, active: p.id === active?.id,
      }));
    },
    async get(id) { await load(); return packs.get(String(id)) || null; },
    async choose(title) {
      await load();
      const p = findPack([...packs.values()], title);
      if (p) choose(p);
      return p;
    },
    async setOff(v = true) { await load(); off = Boolean(v); await saveState(); },
    /** The lesson in use, chosen by its id (the panel's ▶ button). */
    async useId(id) {
      await load();
      const p = packs.get(String(id));
      if (p) choose(p);
      return Boolean(p);
    },
    /** The teacher's verdict on one line: approved (may be said), rejected (never), or back to the default. */
    async review(id, lineId, verdict) {
      await load();
      const p = packs.get(String(id));
      const line = p?.lines.find((l) => l.id === lineId);
      if (!line) return false;
      line.approved = verdict === true ? true : verdict === false ? false : null;
      await write(p);
      if (active?.id === p.id) use(p, { quiet: true });
      return true;
    },
    async remove(id) {
      await load();
      if (!packs.has(String(id))) return false;
      packs.delete(String(id));
      await unlink(join(d.dir, `${id}.json`)).catch(() => {});
      if (active?.id === id) { active = null; index = []; await saveState(); }
      keepAudio();
      return true;
    },
  };
}
