// Khalfoun 4.9 «قراءة أدق»: Windows OCR reads most of a screen well, but a few lines come out
// broken: letters scattered one by one, Arabic and Latin glued inside one word, stray bars and
// tildes where a fraction line or a root was. Those few lines are exactly the ones the teacher
// points at («اشرح المعادلة»). So each read line gets a doubt score; the worst few are read a
// second time, cut out and enlarged 3×, and the better reading wins. Lines still doubtful are
// named to the brain, which then checks them in the picture instead of trusting the letters.
//
// Pure: strings in, numbers out.

const AR = /[؀-ۿ]/;
// letters only (a row of single digits «٣ ٤ ٥ ٦» is a table row, not letters scattered one by one)
const AR_LETTER = /[\u0621-\u064A\u0671-\u06D3]/;
const LAT = /[A-Za-z]/;
const STRAY = /[|¦~`^_\\{}\[\]<>«»•·■□▪◦]/g;

/**
 * How doubtful one OCR line is, 0 (clean) … 1 (garbage), with the reasons.
 * @param {string} text
 * @returns {{score: number, why: string[]}}
 */
export function lineDoubt(text) {
  const t = String(text || '').trim();
  const why = [];
  if (!t) return { score: 1, why: ['empty'] };
  const tokens = t.split(/\s+/);
  let score = 0;
  // letters scattered one by one («ا ل م ع ا د ل ة»)
  const singles = tokens.filter((w) => w.length === 1 && (AR_LETTER.test(w) || LAT.test(w))).length;
  if (tokens.length >= 3 && singles / tokens.length > 0.45) { score += 0.45; why.push('scattered'); }
  // Arabic and Latin letters inside one word («سx2ص»): OCR mixing its two engines
  const glued = tokens.filter((w) => AR.test(w) && LAT.test(w)).length;
  if (glued) { score += Math.min(0.4, 0.2 * glued); why.push('mixed'); }
  // stray marks where a fraction bar, a root or a box was
  const stray = (t.match(STRAY) || []).length;
  if (stray && stray / t.length > 0.06) { score += 0.3; why.push('marks'); }
  // a word of the same letter repeated («ااااا», «lllll»)
  if (tokens.some((w) => /(.)\1{3,}/u.test(w))) { score += 0.25; why.push('repeat'); }
  // almost nothing readable: few letters or digits compared with its length
  const good = (t.match(/[ء-ي٠-٩A-Za-z0-9]/g) || []).length;
  if (t.length >= 4 && good / t.replace(/\s/g, '').length < 0.5) { score += 0.35; why.push('noise'); }
  return { score: Math.min(1, Math.round(score * 100) / 100), why };
}

/** The doubtful lines worth a second look, worst first (only real lines, a few at most). */
export function doubtfulLines(lines, { max = 3, threshold = 0.35 } = {}) {
  return (lines || [])
    .map((l) => ({ line: l, d: lineDoubt(l.text) }))
    .filter((x) => x.d.score >= threshold && x.line.rect && x.line.rect.w >= 12 && x.line.rect.h >= 6)
    .sort((a, b) => b.d.score - a.d.score)
    .slice(0, max)
    .map((x) => ({ ...x.line, doubt: x.d.score, why: x.d.why }));
}

// the digits (in either script) and maths symbols of a reading, counted
const KEEP = /[0-9=+\-−×÷<>≤≥≠±²³√%]/g;
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
function keepCounts(s) {
  const m = new Map();
  for (const c of String(s || '').replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).match(KEEP) || []) m.set(c, (m.get(c) || 0) + 1);
  return m;
}
/** True when b lost a digit or a maths symbol that a had. */
export function losesNumbers(a, b) {
  const want = keepCounts(a); const got = keepCounts(b);
  for (const [c, n] of want) if ((got.get(c) || 0) < n) return true;
  return false;
}

/**
 * Of two readings of the same line, the one to keep (the second, enlarged one, only when it is
 * clearly better, and never when it lost a digit or a maths symbol: a table row read again into
 * fewer numbers is worse whatever its letters look like).
 */
export function betterReading(first, second) {
  const a = lineDoubt(first); const b = lineDoubt(second);
  if (!String(second || '').trim()) return first;
  if (losesNumbers(first, second)) return first;
  if (b.score + 0.1 <= a.score) return second;
  if (b.score <= a.score && String(second).replace(/\s/g, '').length > String(first).replace(/\s/g, '').length) return second;
  return first;
}

/** The rectangle to read again (picture pixels), with a little margin so no letter is cut. */
export function rereadRect(rect, { pad = 6, width = Infinity, height = Infinity } = {}) {
  const x = Math.max(0, rect.x - pad); const y = Math.max(0, rect.y - pad);
  return { x, y, w: Math.min(width - x, rect.w + 2 * pad), h: Math.min(height - y, rect.h + 2 * pad) };
}

/** The line the brain reads about the lines that are still unsure. */
export function doubtNote(ids) {
  if (!ids?.length) return '';
  return `سطور ما انقرت زين: ${ids.join('، ')}. لا تعتمد على حروفها: شوفها بالصورة (look_screen مع zoom على مكانها) قبل ما تشرحها أو تكتب منها.`;
}
