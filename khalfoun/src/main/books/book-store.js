// Khalfoun 5.4 «يعرف الكتاب»: the teacher's books on his PC, in userData/books/ (one JSON file per
// book, a copy of nothing else: the PDF stays where he keeps it). Adding a book runs once, slowly
// and quietly: read the pages (pdf-read.js) → units, lessons, passages (core/book-structure.js) →
// a card per lesson written by the open model on the PC when it is installed (core/lesson-card.js)
// → meaning vectors when the meaning model is there. Then Claude asks `lookup` and gets a short
// block (core/book-library.js) instead of the pages, so the reading costs no Claude credit.

import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, stat, writeFile, rename } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { structureBook, chunkSection } from '../../core/book-structure.js';
import { BookLibrary, BOOK_VERSION } from '../../core/book-library.js';
import { cardPrompt, parseCard, extractiveCard } from '../../core/lesson-card.js';
import { readPdf } from './pdf-read.js';

export const MAX_BOOK_BYTES = 200 * 1024 * 1024;

const cleanTitle = (s) => String(s || '').replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

/**
 * @param {{dir: string, log?: Function, ocr?: (png: string) => Promise<string>,
 *   complete?: (req: {system: string, user: string, maxTokens?: number}) => Promise<string|null>,
 *   localReady?: () => Promise<boolean>, embed?: (text: string, kind?: string) => Promise<number[]|null>,
 *   embedName?: () => string, now?: () => number}} o
 */
export function createBookStore(o) {
  const dir = join(o.dir, 'books');
  const log = o.log || (() => {});
  const now = o.now || (() => Date.now());
  const lib = new BookLibrary();
  let loaded = null;
  let job = null; // one book at a time
  const progress = { busy: false, step: '', done: 0, total: 0, title: '' };

  const fileOf = (id) => join(dir, `${id}.json`);
  async function load() {
    loaded ||= (async () => {
      await mkdir(dir, { recursive: true });
      for (const f of await readdir(dir).catch(() => [])) {
        if (!/^[a-f0-9]{16}\.json$/.test(f)) continue;
        try {
          const b = JSON.parse(await readFile(join(dir, f), 'utf8'));
          if (b?.version === BOOK_VERSION && b.id) lib.add(b); else log('books: old or broken file kept aside', f);
        } catch (err) { log('books: a book file could not be read', f, String(err?.message || err)); }
      }
    })();
    return loaded;
  }
  async function save(book) {
    const tmp = `${fileOf(book.id)}.tmp`;
    await writeFile(tmp, JSON.stringify(book));
    await rename(tmp, fileOf(book.id));
  }

  /** Cards by the open model when it is installed, else from the lesson's sentences. */
  async function writeCards(book, { useModel = true, signal } = {}) {
    const lessons = book.sections.filter((s) => s.kind === 'lesson' || s.kind === 'unit');
    const model = useModel && o.complete && (await o.localReady?.().catch(() => false));
    let i = 0;
    for (const s of lessons) {
      if (signal?.aborted) throw new Error('cancelled');
      i += 1;
      Object.assign(progress, { step: model ? 'cards' : 'cards-quick', done: i, total: lessons.length });
      let card = null;
      if (model && s.paras.length) {
        try { card = parseCard(await o.complete({ ...cardPrompt(s, { subject: book.subject, grade: book.grade }), maxTokens: 700 })); } catch (err) { log('books: the local model failed on a lesson', String(err?.message || err).slice(0, 160)); }
      }
      book.cards[s.id] = card || extractiveCard(s);
    }
  }

  async function writeVectors(book, signal) {
    if (!o.embed) return;
    book.vecs = {};
    let i = 0;
    for (const c of book.chunks) {
      if (signal?.aborted) throw new Error('cancelled');
      i += 1;
      Object.assign(progress, { step: 'meaning', done: i, total: book.chunks.length });
      try { const v = await o.embed(`${c.head} ${c.text}`, 'passage'); if (v) book.vecs[c.id] = v.map((x) => Math.round(x * 1e4) / 1e4); } catch { break; }
    }
    book.vecModel = o.embedName?.() || '';
  }

  const api = {
    progress: () => ({ ...progress }),

    async list() { await load(); return lib.list(); },

    async lessons(bookId) { await load(); return lib.lessons(bookId); },

    /** 5.9: a lesson's (or a short book's) whole text, for studying it before class. */
    async studyText(bookId, sectionId) { await load(); return lib.studyText(bookId, sectionId); },

    /**
     * Adds a PDF (path on the PC). Re-adding the same file replaces its old reading.
     * @param {string} path @param {{subject?: string, grade?: string, title?: string, signal?: AbortSignal, onProgress?: Function}} [opt]
     */
    async addPdf(path, opt = {}) {
      await load();
      if (job) return { ok: false, error: 'busy' };
      job = (async () => {
        const st = await stat(path);
        if (st.size > MAX_BOOK_BYTES) return { ok: false, error: 'too_big' };
        const bytes = await readFile(path);
        const id = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
        Object.assign(progress, { busy: true, step: 'pages', done: 0, total: 0, title: opt.title || cleanTitle(basename(path)) });
        const read = await readPdf(bytes, { ocr: o.ocr, signal: opt.signal, onProgress: (p) => { Object.assign(progress, { step: 'pages', done: p.page, total: p.pages }); opt.onProgress?.(api.progress()); } });
        const { units, sections } = structureBook(read.pages);
        const chunks = sections.flatMap((s) => chunkSection(s));
        const book = {
          version: BOOK_VERSION, id, title: cleanTitle(opt.title || read.info.title || basename(path)), file: basename(path),
          subject: String(opt.subject || '').slice(0, 40), grade: String(opt.grade || '').slice(0, 20), pages: read.total,
          readPages: read.pages.length, ocrPages: read.pages.filter((p) => p.ocr).length, emptyPages: read.pages.filter((p) => p.empty).map((p) => p.n).slice(0, 400),
          units, sections, chunks, cards: {}, vecs: {}, added: now(),
        };
        if (!chunks.length) return { ok: false, error: read.pages.every((p) => p.empty) ? 'scanned_no_ocr' : 'no_text', pages: read.total };
        await writeCards(book, { signal: opt.signal });
        await writeVectors(book, opt.signal);
        await save(book);
        lib.add(book);
        log(`books: added «${book.title}» ${book.pages} pages, ${sections.filter((s) => s.kind === 'lesson').length} lessons, ${chunks.length} passages, ${book.ocrPages} read by OCR, ${book.emptyPages.length} empty`);
        return { ok: true, id, title: book.title, pages: book.pages, lessons: sections.filter((s) => s.kind === 'lesson').length, ocrPages: book.ocrPages, emptyPages: book.emptyPages.length, cards: Object.values(book.cards).filter((c) => c.by === 'local-ai').length };
      })().catch((err) => ({ ok: false, error: String(err?.message || err).slice(0, 200) })).finally(() => { job = null; Object.assign(progress, { busy: false, step: '', done: 0, total: 0 }); });
      return job;
    },

    /** Writes the cards again with the open model (after it was installed later). */
    async improve(id) {
      await load();
      const b = lib.get(id);
      if (!b) return { ok: false, error: 'not_found' };
      if (job) return { ok: false, error: 'busy' };
      job = (async () => {
        Object.assign(progress, { busy: true, title: b.title });
        await writeCards(b, {});
        await save(b);
        lib.add(b);
        return { ok: true, cards: Object.values(b.cards).filter((c) => c.by === 'local-ai').length };
      })().catch((err) => ({ ok: false, error: String(err?.message || err).slice(0, 200) })).finally(() => { job = null; Object.assign(progress, { busy: false, step: '', done: 0, total: 0 }); });
      return job;
    },

    async remove(id) {
      await load();
      if (!/^[a-f0-9]{16}$/.test(String(id))) return false;
      const ok = lib.remove(id);
      await rm(fileOf(id), { force: true });
      return ok;
    },

    async rename(id, { title, subject, grade } = {}) {
      await load();
      const b = lib.get(id);
      if (!b) return false;
      if (title) b.title = cleanTitle(title);
      if (subject != null) b.subject = String(subject).slice(0, 40);
      if (grade != null) b.grade = String(grade).slice(0, 20);
      await save(b);
      lib.add(b);
      return true;
    },

    /** For Claude: the lesson's card and passages for a question or a lesson's name. */
    async lookup(query, { bookId } = {}) {
      await load();
      let vec = null;
      if (o.embed && [...lib.books.values()].some((b) => b.vecModel)) { try { vec = await o.embed(query, 'query'); } catch { vec = null; } }
      return lib.context(String(query || '').slice(0, 300), { bookId, vec });
    },

    library: lib,
  };
  return api;
}
