// Presenting on the screen by voice, done at once on this PC (no Claude needed): «اقرا الشريحه»,
// «ظلل السطر الثاني», «حط سهم على المعادلة», «سلط الضوء على العنوان»… The words are matched
// after normalize(); the place comes from the screen's own text (core/screen-text.js).
// «اشرح الشريحه» needs a mind: with Claude on it goes to Claude (it reads the slide with
// read_screen), without it Khalfoun reads the slide aloud.
// The next / previous slide stay keys in core/keys.js («الشريحه الجايه»), done through
// PowerPoint itself by the executor when PowerPoint is in front.

import { normalize } from './arabic.js';

export const PRESENT_STYLES = ['highlight', 'underline', 'circle', 'box', 'glow', 'arrow', 'spotlight', 'zoom'];

const ORD = '(?:الاول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|الاخير|اول|ثاني|ثالث|رابع|خامس|اخر|\\d{1,2})';
const ORD_F = '(?:الاولي|الثانيه|الثالثه|الرابعه|الخامسه|الاخيره|اولي|ثانيه|ثالثه|\\d{1,2})';
// what may be pointed at by voice: a line, an equation, the title (single words go to «حط دايره على كلمة…»)
const TARGET = `((?:ال)?سطر ${ORD}|${ORD} سطر|(?:ال)?(?:معادله|مساله)(?: ${ORD_F})?|(?:اول|ثاني|اخر) (?:معادله|مساله)|(?:ال)?عنوان)`;
const VERBS = [
  ['(?:ظلل|ظلل لي|لون|علم|حدد)(?: علي)?', 'highlight'],
  ['(?:حط|سو|ارسم) (?:خط|سطر) (?:تحت|علي)|سطر تحت|خط تحت', 'underline'],
  ['(?:حط|سو|ارسم) (?:دايره|دائره|دوائر) (?:علي|حول)|دور علي|حوط(?: علي)?', 'circle'],
  ['(?:حط|سو) (?:مربع|اطار) (?:علي|حول)', 'box'],
  ['(?:حط|سو|ارسم) (?:سهم|اسهم) (?:علي|عند|يم)|اشر علي|وشر علي|اشر لي علي', 'arrow'],
  ['(?:سلط|حط) (?:الضو|الضوء|ضو|ضوء|الكشاف) علي|ركز (?:الضو|الضوء) علي', 'spotlight'],
  ['(?:كبر|كبر لي|قرب)(?: علي)?', 'zoom'],
];
const MARK_RES = VERBS.map(([v, style]) => [new RegExp(`^(?:يا خلفون )?(?:${v}) ${TARGET}(?: يا خلفون)?$`), style]);
const SLIDE = '(?:الشريحه|هالشريحه|هذي الشريحه|ذي الشريحه|السلايد|هالسلايد)';
const READ_RE = new RegExp(`^(?:يا خلفون )?(?:اقرا|اقرالي|اقرالنا|اقرا لي|اقرا لنا|اقرا علينا|اقرا للطلاب) (?:${SLIDE}|الشاشه|اللي (?:علي|في) الشاشه|اللي قدامك)(?: يا خلفون)?$`);
const EXPLAIN_RE = new RegExp(`^(?:يا خلفون )?(?:اشرح|اشرحلي|اشرحلنا|اشرح لي|اشرح لنا|اشرح للطلاب|فسر|فسر لنا) ${SLIDE}(?: يا خلفون)?$`);

/**
 * @param {string} text what the teacher said
 * @returns {{op: 'read'} | {op: 'explain'} | {op: 'mark', style: string, target: string} | null}
 */
export function presentCommand(text) {
  const n = normalize(String(text || '')).replace(/\s+/g, ' ').trim();
  if (!n || n.length > 80) return null;
  if (READ_RE.test(n)) return { op: 'read' };
  if (EXPLAIN_RE.test(n)) return { op: 'explain' };
  for (const [re, style] of MARK_RES) {
    const m = re.exec(n);
    if (m) return { op: 'mark', style, target: m[1] };
  }
  return null;
}

/** A request from the page, checked again in main before anything is read. */
export function cleanPresent(p) {
  if (!p || typeof p !== 'object') return null;
  if (p.op === 'read') return { op: 'read' };
  if (p.op === 'mark' && PRESENT_STYLES.includes(p.style) && typeof p.target === 'string' && p.target.trim() && p.target.length <= 60) return { op: 'mark', style: p.style, target: p.target.trim() };
  return null;
}

/**
 * «اقرا الشاشه» reads the window the teacher is working in, not everything behind it: the lines
 * whose middle is inside that window (same coordinates as the lines). With no window, or nothing
 * read inside it, every line stays.
 * @param {Array<{rect: {x: number, y: number, w: number, h: number}}>} lines
 * @param {{x: number, y: number, w: number, h: number}|null} win
 */
export function frontLines(lines, win) {
  const all = lines || [];
  if (!win || !(win.w > 40) || !(win.h > 40)) return all;
  const inside = all.filter((l) => { const cx = l.rect.x + l.rect.w / 2; const cy = l.rect.y + l.rect.h / 2; return cx >= win.x && cx <= win.x + win.w && cy >= win.y && cy <= win.y + win.h; });
  return inside.length ? inside : all;
}

/**
 * What Khalfoun says for «اقرا الشريحه»: the title, then the lines (never the speaker notes).
 * @param {{source?: string, slide?: {title?: string}, lines?: Array<{text: string, title?: boolean}>}} t ScreenText
 */
export function spokenText(t, max = 700) {
  const title = String(t?.slide?.title || '').trim();
  const lines = (t?.lines || []).filter((l) => !l.title && l.text && l.text.trim() !== title).map((l) => l.text.trim());
  const out = [title, ...lines].filter(Boolean).join('\n');
  return out.length > max ? `${out.slice(0, max).replace(/\s+\S*$/, '')}…` : out;
}
