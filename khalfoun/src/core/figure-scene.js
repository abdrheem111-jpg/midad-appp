// Khalfoun 5.13: «figure», one scene for every drawing a grade 9 or 10 lesson needs and the older scenes
// do not have: a circle with its tangents, similar triangles, a region between lines, a histogram, a
// box plot, a tree of chances, a bearing. A lesson gives the parts with ITS numbers (in maths
// coordinates, y upwards) and the beats that bring them in; renderer/figure-painter.js draws them to scale.
// Pure: plain data in, beats out.

const AR = '٠١٢٣٤٥٦٧٨٩';
export const FIGURE_KIND = 'figure';
export const FIGURE_ITEMS = ['seg', 'poly', 'curve', 'pt', 'txt', 'circle', 'arc', 'ang', 'bar', 'tick', 'table', 'hop'];
export const FIGURE_COLORS = ['blue', 'red', 'green', 'orange', 'purple', 'teal', 'yellow', 'ink', 'dim'];

const fail = (error) => ({ ok: false, error });
/** A sentence for the bubble: Arabic digits, س and ص, a real minus. */
function said(s, o) {
  const t = String(s).replace(/(\d|\))n\b/g, '$1ن').replace(/\bn\b/g, 'ن').replace(/xy\b/g, 'س ص').replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/\*/g, '×').replace(/(\d)x\b/g, '$1س').replace(/(\d)y\b/g, '$1ص').replace(/\bx\b/g, 'س').replace(/\by\b/g, 'ص')
    .replace(/(^|[\s(،])-(?=[\dس])/g, '$1−').replace(/ - /g, ' − ');
  return o?.digits === 'latin' ? t : t.replace(/(\d)\.(\d)/g, '$1٫$2').replace(/[0-9]/g, (d) => AR[d]);
}
const pointsOf = (it) => (it.t === 'bar' ? [[it.x0, 0], [it.x1, it.h]] : it.t === 'hop' ? [[it.x0, it.y], [it.x1, it.y]] : Array.isArray(it.p?.[0]) ? it.p : it.p ? [it.p] : []);

/**
 * @param {{title?: string, view: number[], axes?: {x?: string, y?: string, sx?: number, sy?: number, xs?: (number|string)[][], grid?: boolean}|null, items: object[], beats: {say: string, ask?: string, upto: number, anim?: string}[]}} data
 *   view [x0, x1, y0, y1]; items: {t, c?, …}: seg {p:[a,b], dash?, w?, arrow?} · poly {p:[…], fill?} · curve {p:[…]} · pt {p, s?} · txt {p, s, size?} ·
 *   circle {p, r, fill?} · arc {p, r, a0, a1} · ang {p, a, b, s?, right?} · bar {x0, x1, h, s?} · tick {p:[a,b], n?} · table {p, w, h, rows} · hop {x0, x1, y, s?}
 */
export function buildFigureScene(data = {}, o = {}) {
  const view = (data.view || []).map(Number); const items = data.items || []; const plan = data.beats || [];
  if (view.length !== 4 || !view.every(Number.isFinite) || view[1] <= view[0] || view[3] <= view[2]) return fail('الرسمة: حدودها مو واضحة.');
  if (!items.length || items.length > 70) return fail('الرسمة: من ١ إلى ٧٠ جزء.');
  for (const it of items) {
    if (!FIGURE_ITEMS.includes(it.t)) return fail(`الرسمة: ما أعرف الجزء ${it.t}.`);
    if (!pointsOf(it).every((p) => p.length === 2 && p.every((v) => Number.isFinite(Number(v))))) return fail('الرسمة: نقطة ناقصة.');
    if ((it.t === 'circle' || it.t === 'arc') && !(Number(it.r) > 0)) return fail('الرسمة: نصف قطر ناقص.');
  }
  if (!plan.length || plan.length > 8) return fail('الرسمة: من خطوة إلى ٨ خطوات.');
  const beats = []; let from = 0;
  plan.forEach((b, i) => {
    const shown = Math.max(from, Math.min(items.length, i === plan.length - 1 ? items.length : Number(b.upto) || 0));
    const last = i === plan.length - 1;
    beats.push({
      op: last ? 'done' : 'draw', ms: 1500 + Math.min(1800, (shown - from) * 260), anim: b.anim || (i === 0 ? 'present' : last ? 'celebrate' : 'teacher_point'), ...(last ? { emotion: 'happy' } : {}),
      ...(b.ask ? { ask: said(b.ask, o).slice(0, 140) } : {}), say: said(b.say, o).slice(0, 140), state: { view, axes: data.axes || null, items, from, shown },
    });
    from = shown;
  });
  return { ok: true, kind: FIGURE_KIND, title: said(data.title || 'الرسمة', o), beats };
}
