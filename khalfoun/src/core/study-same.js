// 5.12 review: when a question is surely the prepared one, and when a prepared sentence says the
// answer that was proved. A sentence becomes a list in the order said: numbers, maths signs («+»
// and «زائد» are one), the unknown, and every word that carries meaning. Two questions are the same
// only when their lists are equal; anything else goes to the live mind. Pure.

import { normalize, parseNumberToken } from './arabic.js';

const SUPER = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
// the written signs as words that normalize() keeps
const SIGN = { '+': 'opadd', '-': 'opsub', '×': 'opmul', '/': 'opdiv', '=': 'opeq', '^': 'oppow', '√': 'oproot', '<': 'oplt', '>': 'opgt', '≤': 'ople', '≥': 'opge', '(': 'opin', ')': 'opout', '%': 'oppct', '|': 'opbar', '±': 'oppm' };
const TOK = new Map([...Object.entries(SIGN).map(([s, w]) => [w, s]),
  ['زايد', '+'], ['موجب', '+'], ['ناقص', '-'], ['سالب', '-'], ['ضرب', '×'], ['مضروب', '×'], ['قسمه', '/'], ['تقسيم', '/'], ['مقسوم', '/'],
  ['يساوي', '='], ['تساوي', '='], ['اس', '^'], ['جذر', '√'], ['س', 'x'], ['ص', 'y'], ['ع', 'z'], ['x', 'x'], ['y', 'y'], ['z', 'z']]);
const POWER = new Map([['تربيع', '2'], ['تكعيب', '3']]);
const PART = new Map([['نص', '2'], ['نصف', '2'], ['ثلث', '3'], ['ربع', '4']]);
const PARTS = new Map([['انصاف', '2'], ['اثلاث', '3'], ['ارباع', '4'], ['اخماس', '5'], ['اسداس', '6'], ['اسباع', '7'], ['اثمان', '8'], ['اتساع', '9'], ['اعشار', '10']]);
// words that change nothing in a question, and the ways to ask one thing
const EMPTY = new Set(['يا', 'خلفون', 'خلفان', 'سمحت', 'ممكن', 'طيب', 'زين', 'يعني', 'الحين', 'الحينه', 'شوي', 'بس', 'ترا', 'تري', 'اوكي', 'تمام', 'اه', 'ايه', 'ام', 'امم', 'هو', 'هي', 'لي', 'لنا', 'اللي', 'الي']);
const ASK = new Map([['ايش', 'وش'], ['شو', 'وش'], ['ويش', 'وش'], ['لماذا', 'ليش'], ['ليه', 'ليش'], ['شلون', 'كيف'], ['عطني', 'عط'], ['عطنا', 'عط'], ['اعطني', 'عط'], ['اعطنا', 'عط'], ['هات', 'عط']]);

const isNum = (t) => /^\d/.test(t || '');
const isOperand = (t) => isNum(t) || /^[xyz)]$/.test(t || '');

const HUNDREDS = /^(ثلاث|اربع|خمس|ست|سبع|ثمان|تسع)(?:ميه|مايه)$/;
const BIG = new Map([['ميتين', 200], ['مايتين', 200], ['الف', 1000], ['الفين', 2000], ['الاف', 1000], ['مليون', 1000000]]);
const wordNumber = (w) => parseNumberToken(w) ?? BIG.get(w) ?? (HUNDREDS.test(w) ? parseNumberToken(HUNDREDS.exec(w)[1]) * 100 : null);

/** The number a word holds, with a joined «و/ب/ل/ف» before it: «وعشرين», «لأربعة». */
function numberIn(w) {
  const v = wordNumber(w);
  if (v !== null) return { v, joined: '' };
  const m = /^([وبلف])(.{2,})$/.exec(w);
  const rest = m ? wordNumber(m[2]) : null;
  return rest === null || rest === undefined ? null : { v: rest, joined: m[1] };
}

/**
 * The sentence as an ordered list. Numbers are digits («خمسة وعشرين» → 25, «ثلاثة أرباع» → 3 / 4),
 * signs are one character, an unknown is x/y/z, «|» stands between two values («أو», «و»), the rest
 * are words without «ال».
 * @param {string} text
 * @returns {string[]}
 */
export function saidList(text) {
  let s = String(text || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/(\d)[٫.,](?=\d)/g, '$1opdot');
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => ` oppow ${[...m].map((c) => SUPER[c]).join('')} `).replace(/[*·]/g, '×').replace(/÷/g, '/').replace(/[−–—]/g, '-');
  s = s.replace(/[+\-×/=^√<>≤≥()%|±]/g, (c) => ` ${SIGN[c]} `);
  s = normalize(s).replace(/(^| )لو سمحت(?= |$)/g, '$1').replace(/(\d)(?!opdot)(?=\p{L})/gu, '$1 ').replace(/(?<!opdot|\d)(\d)/gu, ' $1').replace(/opdot/g, '.');
  const words = s.split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < words.length; i += 1) {
    let w = words[i];
    if (EMPTY.has(w)) continue;
    if (/^\d+\.\d+$/.test(w)) { out.push(w); continue; }
    const n = numberIn(w);
    if (n) {
      let { v } = n;
      const next = words[i + 1] || '';
      const tens = next === 'و' ? parseNumberToken(words[i + 2]) : numberIn(next)?.joined === 'و' ? numberIn(next).v : null;
      if (v < 10 && tens >= 20 && tens < 100 && tens % 10 === 0) { v += tens; i += next === 'و' ? 2 : 1; } // «خمسة وعشرين»
      else if (v < 10 && /^عشره?$/.test(next)) { v += 10; i += 1; } // «خمسة عشر»
      else if (v >= 100 && v < 1000 && v % 100 === 0 && numberIn(next)?.joined === 'و' && numberIn(next).v < 100) { v += numberIn(next).v; i += 1; } // «مية وثمانين»
      if (n.joined === 'و') out.push('|');
      out.push(/^(خمس|سبع|تسع|عشر)$/.test(w) ? `${v}?` : String(v)); // «أقرب عشر» may be a tenth, not ten
      continue;
    }
    const joined = /^و(.{2,})$/.exec(w)?.[1];
    if (joined && (TOK.has(joined) || PART.has(joined))) { out.push('|'); w = joined; }
    if (PART.has(w)) { out.push('1', '/', PART.get(w)); continue; }
    if (w === 'ثلثين') { out.push('2', '/', '3'); continue; }
    if (PARTS.has(w) && isNum(out.at(-1))) { out.push('/', PARTS.get(w)); continue; }
    if (POWER.has(w)) { out.push('^', POWER.get(w)); continue; }
    if (w === 'او' || w === 'و') { out.push('|'); continue; }
    if (TOK.has(w)) { if (!(TOK.get(w) === '/' && out.at(-1) === '/')) out.push(TOK.get(w)); continue; }
    // «في» and «على» are times and over only between two values («خمسة في أربعة», «سالب في سالب»)
    if (w === 'في' || w === 'علي') {
      const before = out.at(-1);
      const after = saidList(words.slice(i + 1, i + 2).join(' '))[0];
      if (before === '/' || before === '×') continue; // «ضرب في», «قسمة على»
      if ((isOperand(before) || before === '-' || before === '+') && (isOperand(after) || after === '-' || after === '+' || after === '(')) { out.push(w === 'في' ? '×' : '/'); continue; }
    }
    if (w === 'ما' && !out.length && /^(هو|هي|معني|الفرق|المقصود)$/.test(words[i + 1] || '')) { out.push('وش'); continue; }
    const bare = w.length > 4 && /^[وفبك]ال/.test(w) ? w.slice(3) : w.length > 3 && w.startsWith('ال') ? w.slice(2) : w;
    out.push(ASK.get(w) || (w[0] === 'و' && bare !== w ? `و${bare}` : bare));
  }
  return out;
}

/** The numbers of a sentence, in no order (is it the same problem?). */
export const numbersOf = (list) => list.filter(isNum).sort().join(',');

/** Whether a sentence holds a number, in digits or in words, or a named part («نص», «خمسة أرباع»). */
export const hasNumber = (text) => saidList(text).some(isNum);

// what was said as a list of values: the sign before a value, «٥/٤», and «اثنين ونص» also as 2.5
function values(list) {
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    if (!isNum(list[i])) continue;
    if (/[xyz(^]/.test(list[i + 1] || '') || list[i - 1] === '^' || list[i - 1] === '√') { out.push({ v: null, end: i }); continue; } // «٢س»: a part, not a value
    let v = Number(list[i]);
    const minus = list[i - 1] === '-' && !isOperand(list[i - 2]);
    let end = i;
    if (list[i + 1] === '/' && isNum(list[i + 2])) { v /= Number(list[i + 2]); end = i + 2; }
    const mixed = Number.isInteger(v) && list[end + 1] === '|' && list[end + 2] === '1' && list[end + 3] === '/' ? v + 1 / Number(list[end + 4]) : null;
    out.push({ v: minus ? -v : v, ...(mixed === null ? {} : { mixed: minus ? -mixed : mixed, mixedEnd: end + 4 }), end });
    i = end;
  }
  return out;
}

const RESULT = /(يساوي|تساوي|يطلع|تطلع|طلع|الجواب|الناتج|النتيجه|يصير|تصير|يعطينا| الحل )/;

/** Whether a prepared sentence tells the class a result (a question at its end does not). */
export function givesResult(say, kind) {
  const told = String(say || '').split(/(?<=[.!؟?:])\s+/).filter((p) => !/[؟?]\s*$/.test(p)).join(' ');
  if (!hasNumber(told)) return false;
  return kind === 'answer' || kind === 'example' || told.includes('=') || RESULT.test(` ${normalize(told)} `);
}

const near = (a, b) => a !== null && a !== undefined && Math.abs(a - b) < 1e-9;

/** Whether the sentence says the proved answer («x=3, x=-3», «5/4», «(x-2)*(x-3)») and ends with it. */
export function saysAnswer(say, answer) {
  const said = saidList(say);
  const parts = String(answer || '').split(/\s*(?:,|،|\bor\b|أو)\s*/).map((p) => p.replace(/^\s*[a-z]\s*=\s*/i, '').trim()).filter(Boolean);
  if (!parts.length) return false;
  const want = parts.map((p) => { const m = /^(-?)\(?(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?\)?$/.exec(p); return m ? (m[1] ? -1 : 1) * (Number(m[2]) / Number(m[3] || 1)) : null; });
  if (!want.includes(null)) {
    const all = values(said);
    const last = all.at(-1);
    if (!last || said.slice(last.end + 1).some((t) => /^[xyz^√]$/.test(t))) return false;
    const has = (v) => all.some((x) => near(x.v, v) || near(x.mixed, v));
    const ends = (v) => near(last.v, v) || all.some((x) => near(x.mixed, v) && x.mixedEnd >= last.end);
    return want.every(has) && want.some(ends);
  }
  // letters in the answer: the same terms and signs in the same order, at the end of the sentence
  if (parts.length > 1) return false;
  const terms = (list) => list.filter((t) => isNum(t) || /^[xyz+\-/^√]$/.test(t)).join(' ');
  const end = terms(saidList(parts[0]));
  return Boolean(end) && ` ${terms(said)}`.endsWith(` ${end}`);
}
