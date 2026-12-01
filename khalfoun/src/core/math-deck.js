// A verified solution (from the maths engine) laid out as steps on the screen: one typeset line per
// step (stacked fractions, raised powers, a real root sign), every «=» in one column, the part that
// changed from the step before coloured, the reason under it in «اشرح لي» mode, and a number line
// for an inequality. Coordinates are in look_screen picture pixels (the tools map them to the
// overlay), inside `o.box` when given (a lesson board lays steps out in its own area).

import { parseDisplay, layout, alignSteps } from './math-layout.js';

/**
 * @param {{answer: string, steps: {expr: string, why?: string}[], line?: {at: number, dir: string, closed: boolean}, check?: string}} r
 * @param {{show?: 'steps'|'answer', explain?: boolean, size: {width: number, height: number}, box?: {x: number, y: number, w: number, h: number}, dir?: 'rtl'|'ltr', digits?: 'arabic'|'latin'}} o
 * @returns {{items: object[], say: string}[]}
 */
export function mathDeck(r, o = {}) {
  const W = o.size?.width || 1568; const H = o.size?.height || 882;
  const B = o.box && o.box.w > 0 && o.box.h > 0 ? o.box : { x: 0, y: 0, w: W, h: H };
  const rows = o.show === 'answer' ? [{ expr: r.answer, why: '' }] : (r.steps || []).slice(0, 14);
  const dir = o.dir === 'ltr' ? 'ltr' : 'rtl';
  const digits = o.digits === 'latin' ? 'latin' : 'arabic';
  // each line's height as typeset (a fraction is taller than a plain line), at a trial size
  const trial = 40;
  const boxes = rows.map((st) => layout(parseDisplay(st.expr).tree, { size: trial, dir, digits }));
  const reason = o.explain ? 0.95 : 0;
  const heights = boxes.map((b, i) => (b.asc + b.desc) / trial + 0.45 + (o.explain && rows[i].why ? reason : 0));
  const extra = r.line ? 2.4 : 0;
  const totalEm = heights.reduce((a, h) => a + h, 0) + extra;
  const widest = Math.max(1, ...boxes.map((b) => b.w / trial));
  // big enough for the back of the class, small enough to fit the area
  // lined up on «=», the lines span more than the widest one alone: that span must fit across the area
  const anchored = boxes.filter((b) => b.anchor !== null && b.anchor !== undefined);
  const spanEm = anchored.length ? (Math.max(...anchored.map((b) => b.anchor)) + Math.max(...anchored.map((b) => b.w - b.anchor))) / trial : 0;
  const across = Math.max(widest, spanEm);
  const size = Math.round(Math.max(18, Math.min(56, (B.h * 0.8) / Math.max(1, totalEm), (B.w * 0.9) / across)));
  const scaled = boxes.map((b) => ({ ...b, w: (b.w * size) / trial, anchor: b.anchor === null ? null : (b.anchor * size) / trial }));
  const cx = Math.round(B.x + B.w * 0.5);
  const lefts = alignSteps(scaled, cx);
  let y = Math.round(B.y + Math.max(B.h * 0.1, size * 0.9));
  const deck = rows.map((st, i) => {
    const b = boxes[i];
    const asc = (b.asc * size) / trial; const desc = (b.desc * size) / trial;
    y += Math.round(asc - size * 0.3); // y is the maths axis (where «=» sits)
    const x = scaled[i].anchor === null ? cx : Math.round(lefts[i] + scaled[i].anchor);
    const item = { type: 'math', x, y, expr: st.expr, size, align: scaled[i].anchor === null ? 'center' : 'eq' };
    if (i > 0 && o.show !== 'answer') item.prev = rows[i - 1].expr;
    const items = [item];
    y += Math.round(desc + size * 0.3);
    if (o.explain && st.why) {
      items.push({ type: 'text', x: cx, y: y + Math.round(size * 0.55), text: `(${st.why})`, size: Math.round(size * 0.64), color: '#4b5563' }); // the reason under a step: readable from the back
      y += Math.round(size * reason);
    }
    y += Math.round(size * 0.45);
    const last = i === rows.length - 1;
    const say = o.show === 'answer' ? r.answer : (st.why && st.why !== 'المسألة' ? `${st.why}${last && r.answer ? `. ${r.answer}` : ''}` : (i === 0 ? 'هذي المسألة' : ''));
    return { items, say };
  });
  if (r.line && o.show !== 'answer' && deck.length) {
    const at = Number(r.line.at);
    const from = Math.floor(at) - 5; const to = Math.ceil(at) + 5;
    deck.push({
      items: [{ type: 'numberline', x1: Math.round(B.x + B.w * (o.box ? 0.06 : 0.22)), x2: Math.round(B.x + B.w * (o.box ? 0.94 : 0.78)), y: y + 30, from, to, step: 1, ray: { at, dir: r.line.dir, closed: r.line.closed } }],
      say: r.line.closed ? 'على خط الأعداد: النقطة مليانة لأنها داخلة في الحل' : 'على خط الأعداد: النقطة فاضية لأنها مو داخلة في الحل',
    });
  }
  return deck;
}
