// Draws the typeset maths of core/math-layout.js: on a canvas (the screen ink, the steps, the
// graph labels) or as an inline SVG (the question board, the quiz, the panels). One layout, two
// painters, so the screen and the boards always show the same maths.

import { edgeFor } from '../core/colours.js';
import { parseDisplay, layout, diffSteps, isMathy, mathPlain } from '../core/math-layout.js';

export const MATH_FONT = "'Tajawal', 'Segoe UI', 'Cambria Math', Tahoma, sans-serif";
const HL_TEXT = '#C2410C'; // the part that changed in a step: a strong orange, readable from the back
const HL_BACK = 'rgba(255, 210, 90, 0.42)';
const SVG_NS = 'http://www.w3.org/2000/svg';

/** The teacher's choices (settings → كتابة الرياضيات). */
let prefs = { dir: 'rtl', minusSide: 'auto', digits: 'arabic', mixed: false };
export function setMathPrefs(p = {}) {
  prefs = {
    dir: p.dir === 'ltr' ? 'ltr' : 'rtl',
    minusSide: ['left', 'right'].includes(p.minusSide) ? p.minusSide : 'auto',
    digits: p.digits === 'latin' ? 'latin' : 'arabic',
    mixed: Boolean(p.mixed),
  };
  return prefs;
}
export const mathPrefs = () => ({ ...prefs });

let mctx = null;
/** Text widths with the real font (the same one the painters use). */
export function measureText(text, size, role = '') {
  mctx ??= document.createElement('canvas').getContext('2d');
  mctx.font = `700 ${Math.round(size * 100) / 100}px ${MATH_FONT}`;
  mctx.direction = role === 'text' || role === 'fn' ? 'rtl' : 'ltr';
  return mctx.measureText(text).width;
}

/**
 * Parses and lays out a line. `prev` (the step before) colours what changed.
 * @returns {{ok: boolean, maths: boolean, words: number, tree: object, box: object}}
 */
export function mathBox(src, o = {}) {
  const p = { ...prefs, ...o };
  const parsed = parseDisplay(src);
  const highlight = o.prev ? diffSteps(o.prev, parsed.tree) : new Set();
  const box = layout(parsed.tree, { dir: p.dir, digits: p.digits, minusSide: p.minusSide, mixed: p.mixed, size: p.size || 40, measure: o.measure || measureText, highlight });
  const m = isMathy(parsed.tree);
  return { ok: parsed.ok, maths: parsed.ok && m.maths, words: m.words, tree: parsed.tree, box };
}

/** Is this line maths worth typesetting (not a sentence with a number in it)? */
export function looksTypesettable(src) {
  const r = mathBox(src, { size: 10, measure: (t, s) => String(t).length * s * 0.5 });
  return r.maths && r.words <= 4;
}

/**
 * Paints a laid-out box on a canvas. (x, y): the box's left edge and its baseline.
 * reveal (0..1) uncovers it in reading order, like a pen writing.
 */
export function drawCanvas(ctx, box, x, y, { color = '#1D70B8', halo = true, reveal = 1, hlColor = HL_TEXT, hlBack = HL_BACK } = {}) {
  ctx.save();
  if (reveal < 1) {
    const w = (box.w + 20) * Math.max(0, reveal);
    ctx.beginPath();
    if (box.dir === 'rtl') ctx.rect(x + box.w + 10 - w, y - box.asc - 10, w, box.asc + box.desc + 20);
    else ctx.rect(x - 10, y - box.asc - 10, w, box.asc + box.desc + 20);
    ctx.clip();
  }
  for (const h of box.hls) {
    ctx.fillStyle = hlBack;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x + h.x, y + h.y, h.w, h.h, Math.min(12, h.h / 4)); else ctx.rect(x + h.x, y + h.y, h.w, h.h);
    ctx.fill();
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
  const passes = halo ? ['halo', 'ink'] : ['ink'];
  for (const pass of passes) {
    for (const it of box.items) {
      const c = it.hl ? hlColor : color;
      if (it.k === 't') {
        ctx.font = `700 ${Math.round(it.size * 100) / 100}px ${MATH_FONT}`;
        ctx.direction = it.rtl ? 'rtl' : 'ltr';
        const cx = x + it.x + it.w / 2; const cy = y + it.y;
        if (pass === 'halo') { ctx.lineWidth = Math.max(3, it.size / 7); ctx.strokeStyle = edgeFor(c); ctx.strokeText(it.s, cx, cy); } else { ctx.fillStyle = c; ctx.fillText(it.s, cx, cy); }
      } else if (it.k === 'r') {
        if (pass === 'halo') { ctx.fillStyle = edgeFor(c); ctx.fillRect(x + it.x - 2, y + it.y - 2, it.w + 4, it.h + 4); } else { ctx.fillStyle = c; ctx.fillRect(x + it.x, y + it.y, it.w, it.h); }
      } else if (it.k === 'p') {
        ctx.beginPath();
        it.pts.forEach(([px, py], i) => (i ? ctx.lineTo(x + px, y + py) : ctx.moveTo(x + px, y + py)));
        if (pass === 'halo') { ctx.lineWidth = it.lw + Math.max(3, box.size / 9); ctx.strokeStyle = edgeFor(c); } else { ctx.lineWidth = it.lw; ctx.strokeStyle = c; }
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/**
 * The box as an inline SVG that grows with the surrounding text: laid out at `base` px and sized
 * in em, so it follows the font size of wherever it is put.
 */
export function toSVG(box, { color = 'currentColor', hlColor = HL_TEXT, hlBack = HL_BACK, base = 100, label = '' } = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const h = box.asc + box.desc;
  const pad = base * 0.04;
  svg.setAttribute('viewBox', `${-pad} ${-box.asc - pad} ${box.w + pad * 2} ${h + pad * 2}`);
  svg.setAttribute('width', `${(box.w + pad * 2) / base}em`);
  svg.setAttribute('height', `${(h + pad * 2) / base}em`);
  svg.setAttribute('class', 'km-svg');
  svg.setAttribute('role', 'img');
  if (label) svg.setAttribute('aria-label', label);
  svg.style.verticalAlign = `${-(box.desc + pad) / base}em`;
  svg.style.overflow = 'visible';
  const add = (tag, attrs) => { const e = document.createElementNS(SVG_NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); svg.append(e); return e; };
  for (const b of box.hls) add('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: Math.min(12, b.h / 4), fill: hlBack, class: 'km-hl' });
  for (const it of box.items) {
    const c = it.hl ? hlColor : color;
    if (it.k === 't') {
      const t = add('text', { x: it.x + it.w / 2, y: it.y, 'text-anchor': 'middle', 'font-size': it.size, 'font-weight': 700, 'font-family': MATH_FONT, fill: c, direction: it.rtl ? 'rtl' : 'ltr', class: `km-${it.role}` });
      t.textContent = it.s;
    } else if (it.k === 'r') add('rect', { x: it.x, y: it.y, width: it.w, height: it.h, fill: c, class: 'km-bar' });
    else if (it.k === 'p') add('polyline', { points: it.pts.map(([px, py]) => `${px.toFixed(2)},${py.toFixed(2)}`).join(' '), fill: 'none', stroke: c, 'stroke-width': it.lw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'km-path' });
  }
  return svg;
}

/** One maths line as an inline element (isolated from the sentence around it). */
export function mathElement(src, o = {}) {
  const r = mathBox(src, { ...o, size: 100 });
  const span = document.createElement('span');
  span.className = 'km-math';
  span.dir = r.box.dir;
  span.append(toSVG(r.box, { label: mathPlain(r.tree, { digits: o.digits || prefs.digits }) }));
  return span;
}

// characters a maths piece is made of (the unknowns only when they stand alone or touch digits)
const MATH_WORD = /^[0-9٠-٩٫.+\-−–×÷*/^=<>≤≥≠≈±√()|²³¹⁰⁴-⁹°π∞[\]a-zA-Zسصعأبجكمن-،,]+$/;
const OPERATORY = /[+\-−–×÷*/^=<>≤≥≠≈±√²³⁰-⁹]/;
const FN_WORDS = new Set(['جا', 'جتا', 'ظا', 'لو', 'لن', 'جذر']);

function isMathWord(w) {
  if (!MATH_WORD.test(w)) return false;
  const letters = w.replace(/[^A-Za-zء-ي]/g, '');
  if (/[ء-ي]{2,}/.test(w)) return false; // an Arabic word, not س or ص
  if (/[A-Za-z]{3,}/.test(letters) && !/sqrt|sin|cos|tan|log|pi/i.test(letters)) return false;
  return true;
}

/**
 * A sentence with maths in it («حل المعادلة: ٢س + ٣ = ١١») as a fragment: the words stay text
 * (with the teacher's digits), every maths piece becomes typeset maths.
 */
export function mathHTML(text, o = {}) {
  const frag = document.createDocumentFragment();
  const digits = o.digits || prefs.digits;
  const plain = (t) => (digits === 'latin' ? t : String(t).replace(/(\d)\.(\d)/g, '$1٫$2').replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]).replace(/[-]/g, ''));
  let txt = ''; let run = ''; let pend = '';
  const flushText = () => { if (txt) frag.append(plain(txt)); txt = ''; };
  const endRun = () => {
    const sep = /\s*[،,]+$/.exec(run)?.[0] || ''; // a list comma after the maths stays text
    if (sep) { run = run.slice(0, -sep.length); pend = sep + pend; }
    if (run) {
      const r = mathBox(run, { size: 10, measure: (t, z) => String(t).length * z * 0.5 });
      if (r.maths && (OPERATORY.test(run) || /جا|جتا|ظا|لو|لن|√/.test(run))) { flushText(); frag.append(mathElement(run, o)); } else txt += r.ok ? mathPlain(r.tree, { digits }) : run; // «2x» alone: ٢س
    }
    run = ''; txt += pend; pend = '';
  };
  for (const part of String(text ?? '').split(/(\s+)/).filter(Boolean)) {
    if (/^\s+$/.test(part)) { if (run) pend += part; else txt += part; continue; }
    const lead = /^[«"]+/.exec(part)?.[0] || '';
    const rest = part.slice(lead.length);
    const tail = /[»":؟?!.،,]+$/.exec(rest)?.[0] || '';
    const core = rest.slice(0, rest.length - tail.length);
    if (run && /^[،,]$/.test(part)) { run += pend + part; pend = ''; continue; } // «س ≥ ٢ ، ]−∞ ، ٤]» stays one piece
    if (core && (isMathWord(core) || FN_WORDS.has(core))) {
      if (lead) { endRun(); txt += lead; } else if (run) { run += pend; pend = ''; }
      run += core;
      if (tail) { endRun(); txt += tail; }
    } else { endRun(); txt += part; }
  }
  endRun();
  flushText();
  return frag;
}
