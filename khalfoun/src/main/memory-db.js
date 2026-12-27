// Khalfoun's long memory on the teacher's computer (3.14): one file in userData,
// khalfoun-memory.json, written atomically with daily backups (main/storage.js). Optionally
// encrypted with Windows' own protection (Electron safeStorage, like the cloud keys); a file
// this computer cannot open is kept aside and never overwritten.
//
// On the first run the old memory (memory.json: Claude's notes and past lessons, and
// teacher-notes.json) is copied in; the old files are only read. Every minute main calls
// tick(): a class period that ended gets its episode (the lesson's topics and students from
// the page, the teacher's own sentences, and a summary by Claude when linked, else offline).

import { readFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { JsonStore } from './storage.js';
import { MemoryStore } from '../core/memory-store.js';
import { endedClasses } from '../core/schedule.js';
import { classOf } from '../core/lesson-memory.js';
import { extractiveSummary, cleanSummary } from '../core/lesson-summary.js';

export const MEMORY_FILE = 'khalfoun-memory.json';
const MAX_SAID = 80;

/**
 * @param {{dir: string, safeStorage?: object, readLegacy?: () => Promise<object>, log?: Function,
 *   now?: () => number, summarize?: (ep: object) => Promise<string|null>}} o
 */
export async function openMemoryDb(o) {
  const log = o.log || (() => {});
  const now = o.now || (() => Date.now());
  const safe = o.safeStorage;
  const file = new JsonStore(o.dir, MEMORY_FILE, {}, { log });
  let locked = false;
  let data = await file.read();
  if (data?.enc === 'safeStorage') {
    try {
      data = JSON.parse(safe.decryptString(Buffer.from(String(data.data || ''), 'base64')));
    } catch (err) {
      // another computer or Windows user: keep it whole for a human, start a fresh file
      locked = true;
      const aside = join(o.dir, `khalfoun-memory.locked-${Date.now()}.json`);
      await rename(join(o.dir, MEMORY_FILE), aside).catch(() => {});
      log(`memory: the encrypted memory could not be opened on this computer (${err?.message || err}); kept as ${aside}`);
      data = {};
      file.goodRead = false; // the locked file is never copied over the backups
    }
  }
  const store = new MemoryStore(data, { now });
  let embedder = null;
  let summarize = o.summarize || (async () => null);

  // ----- saving (debounced; one write at a time)
  let timer = null;
  let writing = Promise.resolve();
  function payload() {
    const json = store.toJSON();
    if (store.meta.encrypt && safe?.isEncryptionAvailable?.()) {
      return { enc: 'safeStorage', v: 1, data: safe.encryptString(JSON.stringify(json)).toString('base64') };
    }
    return json;
  }
  function save(delay = 1500) {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; writing = file.write(payload()); }, delay);
    timer.unref?.();
  }
  async function flush() {
    if (timer) { clearTimeout(timer); timer = null; writing = file.write(payload()); }
    await writing;
  }

  // ----- first run: the old memory comes in (old files only read)
  if (!store.meta.migrated) {
    let old = {}; let notes = {};
    try { old = (await o.readLegacy?.()) || {}; } catch { old = {}; }
    try { notes = JSON.parse(await readFile(join(o.dir, 'teacher-notes.json'), 'utf8')); } catch { notes = {}; }
    const n = store.importLegacy(old, notes);
    store.meta.migrated = { at: now(), ...n };
    log('memory: first run of the long memory, copied from the old memory:', JSON.stringify(n));
    save(0);
  }

  // ----- meaning vectors (only when the model was downloaded)
  let embedding = null;
  async function embedPending() {
    if (!embedder) return 0;
    if (embedding) return embedding;
    const e = embedder;
    embedding = (async () => {
      let n = 0;
      for (const row of store.needsVector(e.name)) {
        if (embedder !== e) break;
        try { store.setVector(row.id, await e.embed(row.text, 'passage'), e.name); n += 1; } catch (err) { log('memory: embedding failed', String(err?.message || err).slice(0, 120)); break; }
        if (n % 20 === 0) await new Promise((r) => setImmediate(r)); // let the app breathe
      }
      if (n) save();
      return n;
    })().finally(() => { embedding = null; });
    return embedding;
  }
  const soon = () => { if (embedder) setTimeout(() => embedPending().catch(() => {}), 50).unref?.(); };

  async function queryVector(query) {
    if (!embedder || !String(query || '').trim()) return null;
    try {
      return await Promise.race([embedder.embed(query, 'query'), new Promise((r) => { setTimeout(() => r(null), 4000).unref?.(); })]);
    } catch { return null; }
  }

  // ----- the teacher's own sentences, kept for the lesson's episode
  const said = () => (Array.isArray(store.meta.said) ? store.meta.said : (store.meta.said = []));
  function takeSaid(from, to) {
    const list = said();
    const mine = list.filter((s) => s.t >= from && s.t <= to);
    store.meta.said = list.filter((s) => !mine.includes(s) && now() - s.t < 86400000);
    return mine.map((s) => s.text);
  }

  let cleared = 0; // a summary asked for before «انسَ كل شي» is not kept after it
  async function makeEpisode(ep) {
    const round = cleared;
    let summary = null;
    try { summary = cleanSummary(await summarize(ep)); } catch (err) { log('memory: summary by Claude failed', String(err?.message || err).slice(0, 120)); }
    if (round !== cleared) return null;
    const by = summary ? 'claude' : 'local';
    const made = store.addEpisode({ ...ep, summary: summary || extractiveSummary(ep), summaryBy: by });
    if (made) log('memory: lesson remembered', made.cls || made.period || '-', `(${by})`, `${made.topics.length} topics, ${made.snippets.length} sentences`);
    return made;
  }

  /**
   * Every minute: a class that ended gets its episode; lessons the page closed without a
   * timetable come in too. Returns the new episodes.
   * @param {{schedule?: object[], lessons?: {open?: object, episodes?: object[]}}} s
   */
  async function tick({ schedule = [], lessons = {} } = {}) {
    const made = [];
    const t = now();
    const done = store.meta.summarized && typeof store.meta.summarized === 'object' ? store.meta.summarized : (store.meta.summarized = {});
    const closed = Array.isArray(lessons?.episodes) ? lessons.episodes : [];
    const known = (start) => store.episodes.some((e) => e.start === start) || (Array.isArray(store.meta.gone) && store.meta.gone.includes(start)); // (gone: he deleted it)
    for (const p of endedClasses(schedule, t, { done })) {
      done[p.key] = true;
      const cls = classOf(p.period);
      const near = (l) => l && Array.isArray(l.topics) && classOf(l.period) === cls && Number(l.start) <= p.end + 5 * 60000 && Number(l.last ?? l.start) >= p.start - 10 * 60000;
      const lesson = [...closed].reverse().find(near) || (near(lessons?.open) ? lessons.open : null);
      const start = lesson ? Number(lesson.start) : p.start;
      if (known(start)) continue;
      const snippets = takeSaid(p.start - 5 * 60000, p.end + 5 * 60000);
      if (!lesson?.topics?.length && !snippets.length) continue;
      const ep = await makeEpisode({ kind: 'lesson', period: p.period, start, end: p.end, topics: lesson?.topics || [], students: lesson?.students || [], stop: lesson?.stop || '', snippets });
      if (ep) made.push(ep);
    }
    // lessons the page closed (a long quiet or a new period) that no period took
    for (const l of closed) {
      const start = Number(l?.start);
      if (!Number.isFinite(start) || !l.topics?.length || known(start)) continue;
      const end = Number(l.last ?? start);
      const ep = await makeEpisode({ kind: 'lesson', period: l.period || '', start, end, topics: l.topics, students: l.students || [], stop: l.stop || '', snippets: takeSaid(start - 60000, end + 60000) });
      if (ep) made.push(ep);
    }
    // a day's worth of handled period keys is enough
    for (const k of Object.keys(done)) if (!k.startsWith(new Date(t).toDateString())) delete done[k];
    if (made.length) { save(); soon(); }
    return made;
  }

  return {
    store,
    flush,
    embedPending,
    setEmbedder(e) { embedder = e || null; soon(); },
    setSummarizer(fn) { summarize = fn || (async () => null); },
    /** A new fact; the decision (add/update/noop) is returned. */
    remember(f) { const r = store.remember(f); if (r.op !== 'ignore') { save(0); soon(); } return r; }, // (at once: he may close him, or the PC, right after)
    forget(query) { const gone = store.forget(query); if (gone.length) save(0); return gone; },
    /** «انسَ كل شي»: the file, and the copies beside it. */
    async clear() {
      cleared += 1;
      store.clear();
      save(0); await flush(); await file.dropBackups();
      return true;
    },
    async recall({ query = '', from, to, limit = 8, history } = {}) {
      return store.search(query, { from, to, limit, history, vector: await queryVector(query), model: embedder?.name });
    },
    profile(opts) { return store.profile(opts); },
    said(text, period = '') {
      const s = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (s.length < 3) return;
      const list = said();
      while (list.length && now() - list[0].t > 86400000) list.shift(); // a day at most
      list.push({ t: now(), text: s, period: String(period || '').slice(0, 60) });
      if (list.length > MAX_SAID) list.splice(0, list.length - MAX_SAID);
      save(5000);
    },
    tick,
    edit(id, text) { const ok = store.edit(id, text); if (ok) { save(); soon(); } return ok; },
    pin(id, on) { const ok = store.pin(id, on); if (ok) save(); return ok; },
    remove(id) { const ok = store.remove(id); if (ok) save(0); return ok; },
    async setEncrypt(on) {
      if (on && !safe?.isEncryptionAvailable?.()) return false;
      store.meta.encrypt = Boolean(on);
      save(0);
      await flush();
      if (on) await file.dropBackups(); // the older copies beside it were readable
      return true;
    },
    list() {
      return {
        facts: store.facts.map(({ vec, vecModel, ...f }) => f).sort((a, b) => Number(b.pinned) - Number(a.pinned) || Number(a.to !== null) - Number(b.to !== null) || b.at - a.at),
        episodes: [...store.episodes].reverse().slice(0, 150).map(({ vec, vecModel, ...e }) => e),
        status: {
          facts: store.current().length, episodes: store.episodes.length, model: embedder?.name || null,
          encrypt: store.meta.encrypt === true, encryptAvailable: Boolean(safe?.isEncryptionAvailable?.()), migrated: Boolean(store.meta.migrated), locked,
        },
      };
    },
  };
}
