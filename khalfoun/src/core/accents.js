// 5.7 «حي أكثر»: a small move of the head (and the free hand) just BEFORE a word that matters,
// the way a person nods into the number they are saying. Idea from Visi (github joshkim456/visi,
// MIT): «call the accent ahead of the word: the figure winds up first and the main movement lands
// on the word». Speakers' beats and nods start a little before the stressed syllable, never after.
//   nod   — a number, the answer after «يساوي», «صح»
//   shake — «لا / مب / مو / غلط»
//   tilt  — «يمكن / تقريباً», and the end of a question
//   lean  — «انتبهوا / شوفوا / ركزوا / مهم»
//   lift  — «ممتاز / أحسنت / برافو / يا سلام»
// At most two a sentence and never closer than GAP seconds: a constant bobbing head adds load.
// Pure: the times come from the text (core/visemes-ar.js estimateSeconds), unit-tested in Node.

import { normalize } from './arabic.js';
import { estimateSeconds } from './visemes-ar.js';

export const ACCENTS = Object.freeze(['nod', 'shake', 'tilt', 'lean', 'lift']);
/** Seconds from the call to the moment the main movement peaks (the word). */
export const ACCENT_LEAD = 0.25;
const GAP = 1.1;
const MAX = 2;

const WORDS = {
  shake: ['لا', 'مب', 'مو', 'مش', 'غلط', 'خطا', 'خطأ', 'ابدا'],
  tilt: ['يمكن', 'تقريبا', 'ربما', 'احتمال'],
  lean: ['انتبهوا', 'انتبه', 'انتبهي', 'شوفوا', 'شوف', 'شوفي', 'ركزوا', 'ركز', 'لاحظوا', 'لاحظ', 'مهم', 'المهم', 'تذكروا'],
  lift: ['ممتاز', 'احسنت', 'احسنتم', 'برافو', 'رائع', 'سلام', 'عفيه', 'كفو'],
  nod: ['صح', 'صحيح', 'بالضبط', 'تمام'],
};
const ANSWER_BEFORE = ['يساوي', 'تساوي', 'الجواب', 'النتيجه', 'الناتج', 'يطلع', 'تطلع'];
const NUMBER_WORDS = ['صفر', 'واحد', 'اثنين', 'ثنتين', 'ثلاث', 'ثلاثه', 'اربع', 'اربعه', 'خمس', 'خمسه', 'سته', 'ست', 'سبع', 'سبعه', 'ثمان', 'ثمانيه', 'تسع', 'تسعه', 'عشر', 'عشره', 'عشرين', 'مئه', 'ميه', 'نص', 'ربع'];
// stronger first when a sentence has more than MAX candidates
const RANK = { lean: 0, lift: 1, shake: 2, nod: 3, tilt: 4 };

const bare = (w) => normalize(w).trim();
const kindOf = (w) => {
  const n = normalize(w).trim();
  if (!n) return null;
  for (const [k, list] of Object.entries(WORDS)) if (list.includes(n)) return k;
  // «والمهم», «وانتبهوا»: a leading «و» is part of the word
  if (n.length > 3 && n.startsWith('و')) for (const [k, list] of Object.entries(WORDS)) if (k !== 'nod' && list.includes(n.slice(1))) return k;
  return null;
};
const isNumber = (w) => { const n = normalize(w).trim(); return /^\d+([.,]\d+)?$/.test(n) || NUMBER_WORDS.includes(n); };

/**
 * The accents of one spoken sentence: [{name, at}] where at is seconds from the start of the
 * sentence's sound at which to CALL the accent (its peak lands ACCENT_LEAD later, on the word).
 * @param {string} sentence
 * @param {{lead?: number, max?: number}} [o]
 */
export function accentsOf(sentence, { lead = ACCENT_LEAD, max = MAX } = {}) {
  const text = String(sentence || '').trim();
  if (!text) return [];
  const parts = text.split(/(\s+)/);
  const found = [];
  let before = '';
  let prev = '';
  let numberNodded = false;
  for (const part of parts) {
    if (!part.trim()) { before += part; continue; }
    const word = part.replace(/[^\p{L}\p{N}.,]/gu, '');
    const at = Math.max(0, estimateSeconds(before) - lead);
    let name = kindOf(word);
    if (!name && isNumber(word) && (!numberNodded || ANSWER_BEFORE.includes(bare(prev)))) { name = 'nod'; numberNodded = true; }
    if (name) found.push({ name, at, i: found.length });
    before += part;
    if (word) prev = word;
  }
  // a question ends with a small tilt: «what do you think?»
  if (/[؟?]\s*$/.test(text) && !found.some((a) => a.name === 'tilt')) {
    const lastWord = text.replace(/[؟?\s]+$/, '').split(/\s+/).pop() || '';
    found.push({ name: 'tilt', at: Math.max(0, estimateSeconds(text.slice(0, text.lastIndexOf(lastWord))) - lead), i: found.length });
  }
  // keep the strongest, then in time order, never two closer than GAP
  const picked = [];
  for (const a of [...found].sort((x, y) => RANK[x.name] - RANK[y.name] || x.at - y.at)) {
    if (picked.length >= max) break;
    if (picked.some((p) => Math.abs(p.at - a.at) < GAP)) continue;
    picked.push(a);
  }
  return picked.sort((x, y) => x.at - y.at).map(({ name, at }) => ({ name, at: Math.round(at * 1000) / 1000 }));
}

const bell = (u) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2);
/** How long each accent moves (seconds, from the call). */
export const ACCENT_SECONDS = Object.freeze({ nod: 0.6, shake: 0.75, tilt: 1.0, lean: 0.9, lift: 0.8 });

/**
 * The pose an accent adds at time u seconds after its call (degrees / px like renderer/animations.js),
 * or null when it is over. A short wind-up the other way first (anticipation), then the main move
 * peaking at ACCENT_LEAD. energy (0.5..1.5) scales it; arms only when the body is free.
 */
export function accentPose(name, u, { energy = 1, free = true } = {}) {
  const dur = ACCENT_SECONDS[name];
  if (!dur || !(u >= 0) || u >= dur) return null;
  const e = Math.max(0.4, Math.min(1.6, Number(energy) || 1));
  const wind = u < 0.14 ? bell(u / 0.14) : 0; // 0 → 0.14 s: the wind-up
  const main = bell((u - 0.1) / (dur - 0.1)); // peaks a little after ACCENT_LEAD
  const out = {};
  if (name === 'nod') { out.headY = (-1.2 * wind + 4.5 * main) * e; out.headRot = -1.5 * main * e; if (free) out.armL = 10 * main * e; }
  if (name === 'shake') { const d = Math.max(0, 1 - u / dur); out.headRot = Math.sin(u * Math.PI * 2 / 0.28) * 7 * d * e * (u < 0.05 ? u / 0.05 : 1); }
  if (name === 'tilt') { out.headRot = (-1.5 * wind + 8 * main) * e; out.bodyRot = 1.6 * main * e; }
  if (name === 'lean') { out.headY = (-1 * wind + 3 * main) * e; out.bodyY = 1.2 * main * e; if (free) { out.armL = 22 * main * e; out.armR = 16 * main * e; } }
  if (name === 'lift') { out.bodyY = (1.5 * wind - 3.5 * main) * e; out.headRot = -3 * main * e; if (free) out.armL = 48 * main * e; }
  return out;
}
