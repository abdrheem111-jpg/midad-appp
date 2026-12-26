// Big signs and stamps for the class: «✔ صح» stamped on the screen, «🤫 هدوء», «⏰ خلص الوقت»,
// «٣ ٢ ١ يلا!», a trophy, «💯»… each pops in with its own little sound, stays a moment, and goes.
// And marks on a piece of the screen: a glowing frame, a marker underline, a hand-drawn circle,
// a big arrow, a stamp right on a student's answer.

import { normalize } from '../core/arabic.js';

const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/** name → [big symbol, words, colour, sound, style] */
export const SIGNS = Object.freeze({
  correct: ['✔', 'صح', '#1e8449', 'ding', 'stamp'],
  wrong: ['✘', 'مو هذا… جرّب مرة ثانية', '#b03a2e', 'hmm', 'stamp'], // kind: no shaming a student in front of the class
  excellent: ['🌟', 'ممتاز!', '#e67e22', 'yay', 'pop'],
  great: ['😍', 'رائع!', '#8e44ad', 'yay', 'pop'],
  well_done: ['👏', 'أحسنت!', '#1D70B8', 'yay', 'pop'],
  genius: ['🧠', 'عبقري!', '#16a085', 'sparkle', 'pop'],
  hundred: ['💯', 'مية من مية', '#c0392b', 'yay', 'pop'],
  fire: ['🔥', 'نار!', '#e74c3c', 'sparkle', 'pop'],
  star: ['⭐', 'نجمة!', '#f1c40f', 'sparkle', 'pop'],
  trophy: ['🏆', 'البطل!', '#d4a017', 'yay', 'rise'],
  medal: ['🥇', 'المركز الأول', '#d4a017', 'yay', 'rise'],
  crown: ['👑', 'ملك الصف!', '#d4a017', 'yay', 'rise'],
  level_up: ['⬆️', 'مستوى جديد!', '#27ae60', 'chime', 'rise'],
  try_again: ['💪', 'حاول مرة ثانية', '#1D70B8', 'boing', 'pop'],
  almost: ['🤏', 'قريب!', '#e67e22', 'hmm', 'pop'],
  oops: ['🙈', 'أوبس!', '#e67e22', 'boing', 'shake'],
  think: ['🤔', 'فكّر شوي…', '#7f8c8d', 'hmm', 'pop'],
  idea: ['💡', 'فكرة!', '#f1c40f', 'chime', 'pop'],
  question: ['❓', 'سؤال!', '#8e44ad', 'chime', 'pop'],
  quiet: ['🤫', 'هدوء', '#34495e', 'whistle', 'pop'],
  attention: ['⚠️', 'انتبهوا!', '#e67e22', 'ding', 'shake'],
  eyes: ['👀', 'ركّزوا هنا', '#1D70B8', 'ding', 'pop'],
  stop: ['✋', 'وقف!', '#c0392b', 'thud', 'stamp'],
  time_up: ['⏰', 'خلص الوقت!', '#c0392b', 'gasp', 'shake'],
  go: ['🚀', 'يلا!', '#27ae60', 'yay', 'rise'],
  next: ['➡️', 'التالي', '#1D70B8', 'pop', 'slide'],
  homework: ['📚', 'الواجب', '#8e44ad', 'chime', 'pop'],
  break_time: ['☕', 'استراحة', '#a0522d', 'chime', 'pop'],
  group_work: ['👥', 'عمل جماعي', '#16a085', 'chime', 'pop'],
  pairs: ['🤝', 'ثنائيات', '#16a085', 'chime', 'pop'],
  hands_up: ['🙋', 'ارفعوا أيديكم', '#1D70B8', 'ding', 'rise'],
  wow: ['😮', 'واو!', '#8e44ad', 'gasp', 'pop'],
  welcome: ['👋', 'هلا والله!', '#1D70B8', 'chime', 'pop'],
  bye: ['👋', 'مع السلامة', '#7f8c8d', 'chime', 'pop'],
  heart: ['❤️', 'نحبكم!', '#e74c3c', 'sparkle', 'pop'],
  drumroll: ['🥁', 'والفائز هو…', '#2c3e50', 'tick', 'shake'],
  // the maths class (3.3)
  think_time: ['⏳', 'وقت تفكير', '#1f6f8b', 'chime', 'count'],
  step_by_step: ['🪜', 'خطوة خطوة', '#1D70B8', 'chime', 'pop'],
  check: ['🔍', 'تحقق من جوابك', '#6c3483', 'ding', 'pop'],
  pens_down: ['✏️', 'أقلام فوق', '#2c3e50', 'whistle', 'stamp'],
  partial: ['👍', 'الفكرة صح… كمّل', '#117864', 'chime', 'pop'],
  discuss: ['🗣️', 'ناقش زميلك', '#16a085', 'chime', 'pop'],
  countdown: ['', '', '#c0392b', 'tick', 'count'],
});

// more ways to say a sign (normalized, whole words)
const ALIASES = {
  correct: ['صح', 'صحيح', 'جواب صح'], wrong: ['خطا', 'غلط', 'جواب غلط'], excellent: ['ممتاز'], great: ['رائع', 'روعه'],
  well_done: ['احسنت', 'برافو'], genius: ['عبقري'], hundred: ['ميه من ميه', 'مية من مية', '100'], star: ['نجمه'],
  level_up: ['مستوي جديد', 'ترقيه'], think: ['فكر', 'فكروا', 'فكر شوي'], question: ['سوال'], eyes: ['ركزوا', 'ركزوا هنا', 'عيون'],
  pairs: ['ثنائيات', 'ثنائي', 'ازواج'], drumroll: ['طبله', 'والفايز هو', 'الفايز'], try_again: ['حاول مره ثانيه', 'حاول'],
  think_time: ['وقت تفكير', 'وقت التفكير'], step_by_step: ['خطوه خطوه'], check: ['تحقق', 'تحقق من جوابك', 'تاكد'],
  pens_down: ['اقلام فوق', 'الاقلام فوق', 'نزلوا الاقلام'], partial: ['الفكره صح', 'قريب كمل', 'كمل'], discuss: ['ناقش زميلك', 'ناقشوا', 'نقاش'],
};
const NOT = /(?:^|\s)(?:مو|مب|ما|مش|غير|ليس|مهو)\s+$/;
const words = (t) => ` ${normalize(t).replace(/[!…؟?.،,]/g, ' ').replace(/\s+/g, ' ').trim()} `;

/** The sign meant by some Arabic words («حط إشارة ممتاز»), or null. «مو صح» is «wrong», never «correct». */
export function signFromWords(text) {
  const t = words(text);
  let best = null; let bestLen = 0; let negated = false;
  for (const [name, v] of Object.entries(SIGNS)) {
    const names = [...(ALIASES[name] || []), v[1]].filter(Boolean).map((p) => words(p).trim()).filter((p) => p.length >= 2);
    for (const p of names) {
      const at = t.indexOf(` ${p} `);
      if (at < 0 || p.length <= bestLen) continue;
      best = name; bestLen = p.length; negated = NOT.test(t.slice(0, at + 1));
    }
  }
  if (!best) return null;
  if (negated) return best === 'correct' ? 'wrong' : best === 'wrong' ? 'correct' : null;
  return best;
}

/** White or near-black words, whichever reads better on the sign's colour (projectors wash colours out). */
export function inkFor(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  const lin = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.05) ? '#ffffff' : '#1b1b1b';
}
export function contrast(a, b) {
  const lum = (hex) => { const n = parseInt(String(hex).slice(1), 16); const lin = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

export const MARKS = ['glow', 'underline', 'circle', 'arrow', 'stamp_correct', 'stamp_wrong', 'box', 'spotlight'];

export class Signs {
  /** @param {{sound?: (name: string) => void}} d */
  constructor(parent, d = {}) { this.parent = parent; this.d = d; this.current = null; this.timer = null; }

  /** Whatever was on: gone, and its ticking stopped (a new sign never plays over an old countdown). */
  clear() {
    clearTimeout(this.timer); this.timer = null;
    this.current?.remove(); this.current = null;
  }

  /**
   * A big sign in the middle of the screen (or at {x,y}).
   * @param {string} name one of SIGNS
   * @param {{text?: string, x?: number, y?: number, seconds?: number}} [o]
   */
  show(name, o = {}) {
    const s = SIGNS[name];
    if (!s) return false;
    const [sym, words, color, sound, style] = s;
    this.clear();
    if (name === 'think_time') return this.countdown({ from: Math.max(10, Math.min(180, Math.round(o.seconds || 30))), text: o.text || '⏰ خلص الوقت', label: '⏳ وقت تفكير', quietTicks: true, color });
    if (style === 'count') return this.countdown(o);
    const box = el('div', `sign sign-${style}`);
    box.style.setProperty('--c', color);
    box.style.setProperty('--ink', inkFor(color));
    if (Number.isFinite(o.x) && Number.isFinite(o.y)) { box.style.left = `${o.x}px`; box.style.top = `${o.y}px`; box.classList.add('at'); }
    box.append(el('div', 'sign-sym', sym), el('div', 'sign-words', o.text || words));
    this.parent.append(box);
    this.current = box;
    this.d.sound?.(sound);
    const ms = Math.max(1, Math.min(8, o.seconds || 2.2)) * 1000;
    this.timer = setTimeout(() => { box.classList.add('out'); setTimeout(() => box.remove(), 450); if (this.current === box) this.current = null; }, ms);
    return true;
  }

  /** ٣ … ٢ … ١ … يلا! */
  countdown(o = {}) {
    clearTimeout(this.timer);
    const from = Math.max(1, Math.min(o.quietTicks ? 180 : 10, o.from || 3));
    let n = from;
    const box = el('div', 'sign sign-count');
    if (o.color) { box.style.setProperty('--c', o.color); box.style.setProperty('--ink', inkFor(o.color)); }
    const num = el('div', 'sign-sym');
    if (o.label) box.append(el('div', 'sign-words', o.label));
    box.append(num);
    this.parent.append(box);
    this.current = box;
    const tickOnce = () => {
      if (this.current !== box) return; // replaced by another sign: this countdown is over
      if (n === 0) {
        num.textContent = o.text || 'يلا!'; box.classList.add('go'); this.d.sound?.(o.quietTicks ? 'gasp' : 'yay');
        this.timer = setTimeout(() => { box.classList.add('out'); setTimeout(() => box.remove(), 450); if (this.current === box) this.current = null; }, 1200);
        return;
      }
      num.textContent = n.toLocaleString('ar-EG');
      num.classList.remove('beat'); void num.offsetWidth; num.classList.add('beat');
      // a long thinking time ticks only in its last five seconds (sixty ticks would drive a class mad)
      if (!o.quietTicks || n <= 5) this.d.sound?.('tick');
      n -= 1;
      this.timer = setTimeout(tickOnce, o.quietTicks ? 1000 : 900);
    };
    tickOnce();
    return true;
  }

  /**
   * A mark on a piece of the screen (overlay pixels).
   * @param {string} kind one of MARKS
   * @param {{x: number, y: number, w: number, h: number}} r
   */
  mark(kind, r, { seconds = 4, color = '#f2b705' } = {}) {
    if (!MARKS.includes(kind) || ![r?.x, r?.y, r?.w, r?.h].every(Number.isFinite)) return false;
    const m = el('div', `mark mark-${kind}`);
    Object.assign(m.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    m.style.setProperty('--c', color);
    if (kind === 'circle') {
      m.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M50 4 C82 3 97 26 96 52 C95 80 72 97 48 96 C22 95 3 76 4 49 C5 24 24 6 56 5" /></svg>';
    } else if (kind === 'arrow') {
      m.textContent = '⬅️';
    } else if (kind === 'stamp_correct' || kind === 'stamp_wrong') {
      m.textContent = kind === 'stamp_correct' ? '✔' : '✘';
      m.style.setProperty('--c', kind === 'stamp_correct' ? '#1e8449' : '#c0392b');
      this.d.sound?.(kind === 'stamp_correct' ? 'ding' : 'aww');
    }
    this.parent.append(m);
    setTimeout(() => { m.classList.add('out'); setTimeout(() => m.remove(), 450); }, Math.max(1, Math.min(30, seconds)) * 1000);
    return true;
  }
}
