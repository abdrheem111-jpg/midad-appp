// 5.18: does the pen's orders (core/ink-orders.js) on the screen: writes in any colour and size, draws,
// marks a word where it is, and changes what is already there. No model and no internet; the place is
// where he said, else under what was just written, else an empty spot of the page when it is known quickly.
// Kept out of overlay.js so it can be tested in Node with stand-ins.

import { shadeOf } from '../core/colours.js';
import { placeAnswer } from '../core/free-space.js';
import { looksLikeMath, spokenMath } from '../core/office-math.js';
import { mathText } from '../core/math-sketch.js';
import { looksTypesettable } from './math-render.js';

/** How long the page may take to say where it is empty; after that it is written at the top. */
export const PLACE_MS = 450;
/** Lines written this soon after each other go one under the other. */
export const UNDER_MS = 120000;
const MARGIN = 28;

/**
 * @param {{ink: object, digits: () => string, screenState?: (o: object) => Promise<any>, find?: (text: string) => Promise<{x:number,y:number,w:number,h:number}[]>,
 *   penSet?: (s: {color?: string, wide?: number}) => void, pen?: (hex: string) => void, now?: () => number, later?: Function, note?: (t: string) => void}} d
 *   find: a word's places on the screen; pen: Khalfoun takes his marker in this colour
 */
export function createInkOrders(d) {
  const now = d.now || (() => Date.now());
  const later = d.later || setTimeout;
  let last = null; // {items, size, color, at, target}: what was written last

  const alive = () => (last && now() - last.at < UNDER_MS && last.items.some((it) => d.ink.items.includes(it)) ? last : null);
  /** The middle of a w×h block at the place he named. */
  function spot(at, w, h) {
    const { ink } = d; const W = ink.w; const H = ink.h;
    if (at === 'mouse' && ink.pointer) return { x: ink.pointer.x, y: ink.pointer.y };
    const x = /right/.test(at) ? W - MARGIN - w / 2 : /left/.test(at) ? MARGIN + w / 2 : W / 2;
    const y = /top/.test(at) ? MARGIN + h / 2 : /bottom/.test(at) ? H - MARGIN - h / 2 : H / 2;
    return { x, y };
  }
  function under(prev, w, h) {
    const b = d.ink.boxOf(prev.items.filter((it) => d.ink.items.includes(it)));
    const y = b.y + b.h + h / 2 + 4;
    return y + h / 2 <= d.ink.h - 6 ? { x: Math.max(w / 2 + 6, Math.min(d.ink.w - w / 2 - 6, b.x + b.w / 2)), y } : null;
  }
  /**
   * «كمل جنبها»: after the last words, on the side Arabic goes on to; under them when there is no room.
   * They stand on one line: maths keeps its base line in y, words their middle (0.14 of the size above it).
   */
  function beside(prev, w, h, size, maths) {
    const b = d.ink.boxOf(prev.items.filter((it) => d.ink.items.includes(it)));
    const x = b.x - 14 - w / 2;
    const it = prev.items.at(-1); const line = it.kind === 'math' ? it.y : it.kind === 'text' ? it.y + it.size * 0.14 : b.y + b.h * 0.7;
    return x - w / 2 >= 6 ? { x, y: line - size * (maths ? 0.3 : 0.44) } : under(prev, w, h);
  }
  /** An empty place of the page, when its text is known in time. */
  async function empty(w, h) {
    if (!d.screenState) return null;
    const r = await Promise.race([Promise.resolve(d.screenState({ maxAge: 6000 })).catch(() => null), new Promise((ok) => { later(() => ok(null), PLACE_MS); })]);
    const items = r?.ok && r.state?.items ? r.state.items.filter((i) => i.ob).map((i) => ({ ...i, box: i.ob })) : null;
    if (!items?.length) return null;
    const own = d.ink.items.length ? d.ink.items.filter((it) => it.kind !== 'stroke' && !it.transient).slice(-24).map((it) => d.ink.boxOf([it])) : [];
    const p = placeAnswer({ view: { w: d.ink.w, h: d.ink.h }, need: { w, h }, state: { rtl: r.state.rtl, items, selection: null }, own });
    return p.covered > 0.25 ? null : { x: p.box.x + p.box.w / 2, y: p.box.y + p.box.h / 2, scale: p.scale };
  }

  /** Long words go on two or three lines, never off the screen. */
  function lines(text, size) {
    const max = Math.max(10, Math.floor((d.ink.w * 0.86) / (size * 0.5)));
    if (text.length <= max || looksLikeMath(text)) return [text];
    const out = ['']; for (const w of text.split(/\s+/)) { if (`${out.at(-1)} ${w}`.length > max && out.at(-1)) out.push(w); else out[out.length - 1] = `${out.at(-1)} ${w}`.trim(); }
    return out.slice(0, 6);
  }

  async function write(s) {
    const { ink } = d;
    const prev = alive();
    const said = looksLikeMath(s.text) ? spokenMath(s.text) : s.text;
    const auto = Math.max(36, Math.min(72, Math.round(ink.w / (Math.max(8, said.length) * 0.9))));
    let size = s.px ? s.size : Math.round((prev && !s.size ? prev.size : auto) * (s.size || 1));
    size = Math.max(14, Math.min(Math.round(ink.h * 0.4), size));
    const color = s.color || prev?.color || '#1D70B8';
    const list = lines(said, size);
    const w = Math.min(ink.w - 12, Math.max(...list.map((l) => l.length)) * size * 0.5 + 16); const h = list.length * size * 1.45;
    const at = s.at === 'beside' && prev ? beside(prev, w, h, size, looksTypesettable(list[0])) : s.at && !['under', 'beside'].includes(s.at) ? spot(s.at, w, h) : (prev && under(prev, w, h)) || (await empty(w, h));
    if (at?.scale && at.scale < 1 && !s.size) size = Math.max(18, Math.round(size * at.scale));
    d.pen?.(color);
    const lh = size * 1.45; const items = [];
    list.forEach((line, i) => {
      const p = at ? { x: at.x, y: at.y - ((list.length - 1) * lh) / 2 + i * lh } : null;
      const it = ink.write(mathText(line, { digits: d.digits() }), { color, size, at: p, anchor: 'center', raw: line, many: Boolean(s.many) });
      if (it) items.push(it);
    });
    if (!items.length) return { ok: false, handOff: true, why: 'nothing_to_write' };
    ink.bind(items);
    // the width was a guess: the real letters may reach over the edge
    ink.keepIn?.(items);
    last = { items, size, color: s.many ? prev?.color || null : color, at: now() };
    return { ok: true };
  }

  function shape(s) {
    const size = Math.min(220 * (s.size && !s.px ? s.size : 1), d.ink.h * 0.8);
    const wide = size * 1.15 * (s.count || 1);
    const at = s.at === 'under' ? alive() && under(alive(), wide, size) : s.at ? spot(s.at, wide, size) : null;
    d.pen?.(s.color || '#E63946');
    const items = d.ink.draw({ shape: s.shape, color: s.color || 'red', count: s.count || 1, text: s.text || '', at, scale: s.size && !s.px ? s.size : 1 });
    d.ink.bind(items);
    return { ok: items.length > 0 };
  }

  async function mark(s) {
    const boxes = d.find ? await d.find(s.text).catch(() => []) : [];
    if (!boxes?.length) return { ok: false, handOff: true, why: 'not_found' }; // the mind looks at the screen itself
    const color = s.color || (s.mark === 'highlight' ? '#F4C430' : '#E63946');
    d.pen?.(color);
    d.ink.bind(d.ink.mark(boxes, { mark: s.mark, color }));
    return { ok: true };
  }

  const changed = (n) => (n ? { ok: true } : { ok: false, handOff: true, why: 'nothing_there' });
  return {
    /** One step. Resolves {ok} or {ok: false, why, handOff?} like the pilot's own steps. */
    async do(s) { const r = await act(s); if (r?.ok) d.ink.usedAt = now(); return r; },
  };

  async function act(s) {
    switch (s?.do) {
      case 'write': return write(s);
      case 'shape': return shape(s);
      case 'mark': return mark(s);
      case 'colour': {
        const n = d.ink.recolor(s.which, s.many ? null : s.shade ? (hex) => shadeOf(hex, s.shade) : s.color);
        if (n && last && s.color) last.color = s.color;
        return changed(n);
      }
      case 'size': return changed(d.ink.resizeItems(s.which, s.factor));
      case 'move': return changed(d.ink.moveItems(s.which, s.at === 'mouse' && d.ink.pointer ? d.ink.pointer : s.at, Boolean(s.step)));
      case 'erase': return changed(d.ink.erase(s.which));
      case 'back': return changed(d.ink.bringBack());
      case 'pen': d.penSet?.(s); return { ok: true };
      default: return { ok: false, handOff: true, why: 'bad_step' };
    }
  }
}
