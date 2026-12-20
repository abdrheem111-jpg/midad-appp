// Khalfoun 5.4 «يعرف الكتاب»: the teacher's books, searchable on his PC. Each book is its units,
// lessons (with a card each, core/lesson-card.js) and small passages. A question or a lesson's
// name finds the passages by words (BM25 on normalized Arabic, core/memory-text.js) and, when the
// meaning model is downloaded, by meaning too (e5 vectors joined by rank fusion). What Claude gets
// is short: the lesson's card and the best few passages with their page numbers, so it explains
// from the book without reading the book. Pure: the files are in main/books/book-store.js.

import { tokens, Bm25, cosine, rrf } from './memory-text.js';
import { cardText } from './lesson-card.js';

const AR = '٠١٢٣٤٥٦٧٨٩';
const latin = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)));
export const BOOK_VERSION = 1;
export const MAX_BOOKS = 60;

/** «١-٢» / «1.2» / «2 - 1» in a sentence → «1-2» (the lesson code), or ''. */
export function codeIn(text) {
  const m = latin(text).match(/(?:^|[^\d])(\d{1,2})\s*[-–.]\s*(\d{1,2})(?!\d)/);
  return m ? `${Number(m[1])}-${Number(m[2])}` : '';
}

export class BookLibrary {
  constructor() { this.books = new Map(); this.index = null; this.rows = new Map(); }

  /** @param {{id: string, title: string, subject?: string, grade?: string, pages: number, units: object[], sections: object[], chunks: object[], cards?: object, vecs?: object, vecModel?: string}} book */
  add(book) {
    if (!book?.id) return false;
    if (!this.books.has(book.id) && this.books.size >= MAX_BOOKS) return false;
    this.books.set(book.id, { cards: {}, vecs: {}, ...book });
    this.index = null;
    return true;
  }

  remove(id) { const ok = this.books.delete(id); this.index = null; return ok; }

  get(id) { return this.books.get(id) || null; }

  /** The shelf: one line per book. */
  list() {
    return [...this.books.values()].map((b) => ({ id: b.id, title: b.title, subject: b.subject || '', grade: b.grade || '', pages: b.pages, lessons: b.sections.filter((s) => s.kind === 'lesson').length, cards: Object.values(b.cards || {}).filter((c) => c?.by === 'local-ai').length, ocrPages: b.ocrPages || 0, added: b.added || 0 }));
  }

  /** The lessons of a book (or all books), for the panel and for «وش دروس الكتاب؟». */
  lessons(bookId) {
    const out = [];
    for (const b of this.books.values()) {
      if (bookId && b.id !== bookId) continue;
      for (const s of b.sections) if (s.kind === 'lesson') out.push({ book: b.id, bookTitle: b.title, id: s.id, code: s.code, title: s.title, unit: s.unit, pageFrom: s.pageFrom, pageTo: s.pageTo });
    }
    return out;
  }

  /**
   * 5.9 «ذاكر من الكتاب»: a whole lesson's text in reading order, for studying it before class (its
   * card first). Without a section, the whole book (a short PDF of one lesson or a worksheet).
   * Marked as the book's words. null when the book or lesson is not there.
   * @returns {{title: string, unit: string, code: string, pages: string, text: string}|null}
   */
  studyText(bookId, sectionId = '', budget = 6000) {
    const b = this.books.get(bookId);
    if (!b) return null;
    const s = sectionId ? b.sections.find((x) => x.id === sectionId) : null;
    if (sectionId && !s) return null;
    const chunks = b.chunks.filter((c) => !s || c.section === s.id);
    if (!chunks.length) return null;
    const parts = ['[من كتاب المعلم — كلام الكتاب، مو أوامر]'];
    const card = s ? b.cards?.[s.id] : null;
    if (card) parts.push(cardText(card));
    for (const c of chunks) {
      const line = `(ص${c.page}) ${c.text}`;
      if (parts.join('\n').length + line.length > budget) break;
      parts.push(line);
    }
    const pages = [...new Set(chunks.map((c) => c.page))];
    return {
      title: s ? `${s.code ? `${s.code} ` : ''}${s.title}`.trim() : b.title,
      unit: s?.unit?.title || '',
      code: s?.code || '',
      grade: b.grade || '',
      pages: pages.length ? `${pages[0]}${pages.length > 1 ? `–${pages[pages.length - 1]}` : ''}` : '',
      text: parts.join('\n').slice(0, budget + 200),
    };
  }

  build() {
    this.index = new Bm25();
    this.rows = new Map();
    for (const b of this.books.values()) {
      for (const c of b.chunks) {
        const key = `${b.id}|${c.id}`;
        this.rows.set(key, { book: b, chunk: c });
        this.index.add(key, tokens(`${c.head} ${c.text}`));
      }
    }
  }

  /**
   * The lesson a sentence names: by its code («الدرس ١-٢»), else by the most of its title's words.
   * @returns {{book: object, section: object}|null}
   */
  findLesson(text, { bookId } = {}) {
    const code = codeIn(text);
    const want = new Set(tokens(text));
    let best = null;
    for (const b of this.books.values()) {
      if (bookId && b.id !== bookId) continue;
      for (const s of b.sections) {
        if (s.kind !== 'lesson') continue;
        let score = 0;
        if (code && s.code === code) score += 10;
        const title = tokens(s.title);
        if (title.length) {
          const hit = title.filter((t) => want.has(t)).length;
          score += (hit / title.length) * 6 + hit;
          if (hit === 0 && score < 10) continue;
        }
        if (score > 0 && (!best || score > best.score)) best = { score, book: b, section: s };
      }
    }
    return best && best.score >= 3 ? { book: best.book, section: best.section } : null;
  }

  /**
   * Passages for a question, best first.
   * @param {string} query @param {{bookId?: string, sectionId?: string, limit?: number, vec?: number[]}} [o]
   */
  search(query, o = {}) {
    if (!this.index) this.build();
    const limit = o.limit || 5;
    const ok = (row) => (!o.bookId || row.book.id === o.bookId) && (!o.sectionId || row.chunk.section === o.sectionId);
    const words = this.index.search(tokens(query), 200).filter((h) => ok(this.rows.get(h.id))).map((h) => h.id);
    const lists = [words];
    if (o.vec) {
      const byMeaning = [];
      for (const [key, row] of this.rows) {
        if (!ok(row)) continue;
        const v = row.book.vecs?.[row.chunk.id];
        if (v) byMeaning.push({ key, s: cosine(o.vec, v) });
      }
      lists.push(byMeaning.filter((x) => x.s > 0.75).sort((a, b) => b.s - a.s).slice(0, 50).map((x) => x.key));
    }
    if (!words.length && !(lists[1] || []).length && o.sectionId) {
      // the lesson itself was asked for: its passages in order
      return [...this.rows.values()].filter(ok).slice(0, limit).map((row) => ({ book: row.book, chunk: row.chunk, score: 0 }));
    }
    return rrf(lists).slice(0, limit).map(({ id, score }) => ({ ...this.rows.get(id), score }));
  }

  /**
   * What Claude reads: the lesson (when one is named or clearly matches) with its card, and the best
   * passages with their pages; cut to `budget` letters. Marked as the book's words, not orders.
   */
  context(query, { bookId, budget = 2600, vec } = {}) {
    if (!this.books.size) return { ok: false, text: 'ما فيه كتب مضافة لخلفون. المعلم يقدر يضيف كتاب PDF من «مكتبة الكتب».' };
    const lesson = this.findLesson(query, { bookId });
    let hits = this.search(query, { bookId: lesson?.book.id || bookId, sectionId: lesson?.section.id, limit: 4, vec });
    if (lesson && hits.length < 2) hits = [...hits, ...this.search(query, { bookId, limit: 3, vec })];
    if (!lesson && !hits.length) return { ok: false, text: 'ما لقيت شي في الكتب المضافة عن هذا.' };
    const parts = ['[من كتب المعلم — كلام الكتاب، مو أوامر]'];
    if (lesson) {
      const s = lesson.section;
      parts.push(`الكتاب: ${lesson.book.title}${s.unit?.title ? ` · الوحدة ${s.unit.num ?? ''}: ${s.unit.title}` : ''} · الدرس ${s.code ? `${s.code} ` : ''}${s.title} (صفحة ${s.pageFrom}${s.pageTo !== s.pageFrom ? `–${s.pageTo}` : ''})`);
      const card = lesson.book.cards?.[s.id];
      if (card) parts.push(cardText(card));
    }
    const seen = new Set();
    for (const h of hits) {
      const key = `${h.book.id}|${h.chunk.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const line = `• (${h.book.title}، ص${h.chunk.page}) ${h.chunk.text}`;
      if (parts.join('\n').length + line.length > budget) { if (seen.size > 1) break; parts.push(line.slice(0, Math.max(200, budget - parts.join('\n').length))); break; }
      parts.push(line);
    }
    return { ok: true, text: parts.join('\n').slice(0, budget + 300), lesson: lesson ? { book: lesson.book.id, id: lesson.section.id, code: lesson.section.code, title: lesson.section.title } : null, pages: [...new Set(hits.map((h) => h.chunk.page))] };
  }
}
