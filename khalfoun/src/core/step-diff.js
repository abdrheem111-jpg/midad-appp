// What changed from one step of a solution to the next («٢س + ٣ = ١١» → «٢س = ٨»: the «٨»), so
// the new part can be pointed out to the class. Small and token based: numbers, letters and
// signs, compared with a longest-common-subsequence.

const MARKS = /[-]/g; // the raised/lowered markers of screen maths

/** Tokens of a line of maths: numbers (any digits, with a decimal point), letters, signs. */
export function mathTokens(text) {
  const t = String(text || '').replace(MARKS, '');
  return t.match(/[0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?|[\p{L}]|[^\s\p{L}0-9٠-٩]/gu) || [];
}

/**
 * @returns {{tokens: {text: string, changed: boolean}[], changed: string}} the next line's tokens,
 *   each marked new or kept, and the new ones joined (empty when nothing is new).
 */
export function diffSteps(prev, next) {
  const a = mathTokens(prev); const b = mathTokens(next);
  const n = a.length; const m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const keep = new Array(m).fill(false);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[i] === b[j]) { keep[j] = true; i += 1; j += 1; } else if (L[i + 1][j] >= L[i][j + 1]) i += 1; else j += 1;
  }
  const tokens = b.map((text, k) => ({ text, changed: !keep[k] }));
  // the changed pieces, kept in order, runs joined («٨» or «÷ ٢»)
  const runs = [];
  let run = [];
  tokens.forEach((tk) => { if (tk.changed) run.push(tk.text); else if (run.length) { runs.push(run.join(' ')); run = []; } });
  if (run.length) runs.push(run.join(' '));
  return { tokens, changed: n ? runs.join(' … ') : '' };
}

/** The main line of each step of a deck: the first text item of its drawing. */
export function stepLines(steps) {
  return (steps || []).map((s) => {
    // a step line is typeset maths (3.4: type 'math' with its expression) or plain text
    const t = (s.shapes || s.items || []).find((sh) => sh && ((sh.type === 'math' && sh.expr) || (sh.type === 'text' && sh.text)));
    return t ? String(t.type === 'math' ? t.expr : t.text) : '';
  });
}
