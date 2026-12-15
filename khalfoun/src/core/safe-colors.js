// 3.31: colours that colour-blind students can tell apart. About 1 boy in 12 does not see red and
// green as different, so Khalfoun draws with the Okabe–Ito palette (Okabe & Ito, «Color
// Universal Design», 2008: published colours, free to use), and keeps a number, a word or a shape
// next to each colour so the colour is never the only clue. The old bright colours stay
// available («ألوان عادية»).

/** Okabe–Ito, by the colour names Khalfoun's drawings already use. Yellow is the darker orange:
 * Okabe–Ito's pale yellow is unreadable on a white page under a projector. */
export const SAFE = Object.freeze({
  red: '#D55E00', // vermillion
  blue: '#0072B2',
  green: '#009E73', // bluish green
  yellow: '#E69F00',
  orange: '#E69F00',
  purple: '#CC79A7', // reddish purple
  teal: '#56B4E9', // sky blue
  black: '#000000',
});

/** Pairs a drawing puts next to each other (the wheel, the triangle sides): never the same hex. */
export const SAFE_SERIES = Object.freeze(['#D55E00', '#0072B2', '#009E73', '#E69F00', '#CC79A7', '#56B4E9']);

/** The safe hex for a colour name or a hex from the old palette's names; unknown ones pass through. */
export function safeHex(name, fallback) {
  return SAFE[String(name || '').toLowerCase()] || fallback || String(name || '');
}

// ---------------------------------------------------------------- checks (used by the tests)

const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const unlin = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
export function rgb(hex) {
  const h = String(hex).replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

/** WCAG 2 contrast ratio between two colours (1 to 21). */
export function contrast(a, b) {
  const L = (hex) => { const [r, g, bl] = rgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const [x, y] = [L(a), L(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// Machado, Oliveira & Fernandes 2009, severity 1.0 (in linear RGB)
const CVD = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
};
/** How a colour looks to someone with protanopia / deuteranopia / tritanopia. */
export function simulate(hex, kind) {
  const m = CVD[kind];
  const v = rgb(hex).map(lin);
  return `#${m.map((row) => unlin(row[0] * v[0] + row[1] * v[1] + row[2] * v[2]).toString(16).padStart(2, '0')).join('')}`;
}

function lab(hex) {
  const [r, g, b] = rgb(hex).map(lin);
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/** CIE76 ΔE: about 2 is barely seen, above 20 is clearly another colour. */
export function deltaE(a, b) {
  const p = lab(a); const q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** «ألوان آمنة» / «ألوان عادية»: true / false; null for any other sentence. */
export function colorsCommand(text) {
  const t = String(text || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/[!؟?.،,]/g, '').replace(/\s+/g, ' ').trim().replace(/^يا خلفون\s*/, '');
  if (/^(?:الوان (?:امنه|واضحه لعمى الالوان|لعمى الالوان)|وضع عمى الالوان)$/.test(t)) return true;
  if (/^(?:الوان عاديه|رجع الالوان|الالوان القديمه)$/.test(t)) return false;
  return null;
}
