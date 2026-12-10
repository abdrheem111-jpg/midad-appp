// Text tools for Khalfoun's memory: Arabic made comparable before indexing (core/arabic
// normalize: no diacritics, one alef, ه for ة, ي for ى; then a light stem), a small BM25
// keyword index, cosine similarity for meaning vectors, and reciprocal rank fusion that joins
// the two result lists. Pure, no system calls.

import { normalize } from './arabic.js';

const STOP = new Set(normalize([
  'في', 'من', 'على', 'عن', 'الى', 'إلى', 'مع', 'او', 'ثم', 'هو', 'هي', 'هم', 'انا', 'انت', 'احنا', 'نحن',
  'هذا', 'هذي', 'هذه', 'ذلك', 'اللي', 'الذي', 'التي', 'كان', 'كانت', 'يكون', 'قد', 'لقد', 'ما', 'لا', 'لم', 'لن',
  'وش', 'شو', 'ايش', 'قلت', 'لك', 'لي', 'قلتلك', 'تذكر', 'يا', 'خلفون', 'عن', 'شي', 'كل', 'بس', 'يعني', 'ان', 'إن', 'أن',
  'the', 'a', 'an', 'of', 'to', 'and', 'is', 'in',
].join(' ')).split(' '));

/** One word, lightly stemmed: «والطلاب» → «طلاب», «المدرسه» → «مدرس», «الصفوف» → «صفوف». */
export function stem(w) {
  let s = w;
  if (/^\d+$/.test(s) || s.length <= 2) return s;
  // prefixes: و / ف, then ب / ل / ك, then ال
  if (s.length > 3 && /^[وف]/.test(s)) s = s.slice(1);
  if (s.length > 4 && /^(بال|لل|كال|فال)/.test(s)) s = s.replace(/^(بال|كال|فال)/, '').replace(/^لل/, '');
  if (s.length > 3 && s.startsWith('ال')) s = s.slice(2);
  // suffixes
  if (s.length > 4 && /(ات|ين|ون|ان|ها|هم|كم|نا)$/.test(s)) s = s.slice(0, -2);
  else if (s.length > 3 && /[هي]$/.test(s)) s = s.slice(0, -1);
  return s;
}

/** Comparable words of a text (normalized, stemmed, no stop words). */
export function tokens(text) {
  const n = normalize(String(text || ''));
  if (!n) return [];
  return n.split(' ').filter((w) => w && !STOP.has(w)).map(stem).filter((w) => w.length > 1 || /\d/.test(w));
}

/** A small BM25 index over token lists. */
export class Bm25 {
  constructor({ k1 = 1.2, b = 0.75 } = {}) { this.k1 = k1; this.b = b; this.docs = new Map(); this.df = new Map(); this.total = 0; }

  add(id, toks) {
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    this.docs.set(id, { tf, len: toks.length });
    for (const t of tf.keys()) this.df.set(t, (this.df.get(t) || 0) + 1);
    this.total += toks.length;
  }

  /** Documents containing at least one query word, best first: [{id, score}]. */
  search(query, limit = 50) {
    const N = this.docs.size;
    if (!N || !query.length) return [];
    const avg = this.total / N || 1;
    const out = [];
    for (const [id, d] of this.docs) {
      let score = 0;
      for (const q of new Set(query)) {
        const f = d.tf.get(q);
        if (!f) continue;
        const df = this.df.get(q) || 0;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        score += idf * ((f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * d.len) / avg)));
      }
      if (score > 0) out.push({ id, score });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}

/** Cosine similarity; 0 for a missing or mismatched vector. */
export function cosine(a, b) {
  if (!a || !b || a.length !== b.length || !a.length) return 0;
  let dot = 0; let na = 0; let nb = 0;
  for (let i = 0; i < a.length; i += 1) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Reciprocal rank fusion of ranked id lists: [{id, score}], best first. */
export function rrf(lists, k = 60) {
  const score = new Map();
  for (const list of lists) list.forEach((id, i) => score.set(id, (score.get(id) || 0) + 1 / (k + i + 1)));
  return [...score].map(([id, s]) => ({ id, score: s })).sort((a, b) => b.score - a.score);
}
