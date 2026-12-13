// Khalfoun 3.27: «مئات الحركات» — the verbs things on the explanation stage can act out.
// A stage beat (core/stage-script.js) may carry `do: [{verb, id, to?, with?, dir?, together?}]`.
// Claude (or a catalogue template, core/anim-catalog.js) writes these as DATA from a closed list,
// never code; this module validates them and turns each one into a pure frame function: where the
// thing is (dx, dy), how big (s, sx), how turned (r) and how visible (a) at progress t (0..1).
//
// Three families:
//   • in place (the thing comes back to rest): bounce, jump, shake, wiggle, pulse, heartbeat, spin,
//     flip, nod, shiver, float, zoom, blink, wobble, tada, grow, shrink;
//   • toward another thing and back: visit, hit (lunge, «the crocodile eats»), orbit;
//   • changes the stage (the next beats keep it): swap, move (into another container, or beside
//     another thing), merge (flies into a thing and is gone), exit (flies off), enter / drop (how a
//     newly added thing arrives), and over a container's items: count (one by one), wave.
//
// The painter (renderer/stage.js) asks frameOf() every frame; the builder asks cleanDo() once.

import { clamp01, lerp, sub, ease, easeOut, bump } from './ease.js';

const TAU = Math.PI * 2;

export const IN_PLACE = ['bounce', 'jump', 'shake', 'wiggle', 'pulse', 'heartbeat', 'spin', 'flip', 'nod', 'shiver', 'float', 'zoom', 'blink', 'wobble', 'tada', 'grow', 'shrink'];
export const TOWARD = ['visit', 'hit', 'orbit'];
export const CHANGE = ['swap', 'move', 'merge', 'exit'];
export const ARRIVE = ['enter', 'drop'];
export const GROUP = ['count', 'wave'];
export const VERBS = [...IN_PLACE, ...TOWARD, ...CHANGE, ...ARRIVE, ...GROUP];
export const DIRS = ['left', 'right', 'up', 'down'];

/** Arabic names (the gallery, the tool's description, the tests). */
export const VERB_NAMES = {
  bounce: 'ينطّ', jump: 'يقفز', shake: 'يهتز', wiggle: 'يتمايل', pulse: 'ينبض', heartbeat: 'دقة قلب', spin: 'يلف', flip: 'ينقلب',
  nod: 'يهز راسه', shiver: 'يرجف', float: 'يطفو', zoom: 'يكبر قدامهم', blink: 'يرمش', wobble: 'يترنح', tada: 'تادا!', grow: 'يكبر',
  shrink: 'يصغر', visit: 'يروح له ويرجع', hit: 'ينقض عليه', orbit: 'يدور حوله', swap: 'يتبادلون', move: 'ينتقل', merge: 'يندمج',
  exit: 'يطلع برا', enter: 'يدخل', drop: 'يطيح من فوق', count: 'يعد واحد واحد', wave: 'موجة',
};

/** How long one verb takes at normal speed (ms). */
export const VERB_MS = {
  bounce: 900, jump: 900, shake: 700, wiggle: 800, pulse: 650, heartbeat: 900, spin: 900, flip: 800, nod: 700, shiver: 700,
  float: 1200, zoom: 1500, blink: 700, wobble: 900, tada: 1000, grow: 1300, shrink: 1300, visit: 1300, hit: 1000, orbit: 1800,
  swap: 1200, move: 1200, merge: 1100, exit: 900, enter: 0, drop: 0, count: 450, wave: 380,
};

/** At most this many verbs on one beat, and at most this many moving at the same time. */
export const DO_LIMITS = { perBeat: 8, together: 3, group: 14 };

const ID = /^[\p{L}\p{N}_-]{1,24}$/u;
const cleanId = (v) => (typeof v === 'string' || typeof v === 'number') && ID.test(String(v).trim()) ? String(v).trim() : '';

/**
 * Validates a beat's `do` list. `ctx` knows the stage: has(id), isItem(id), isContainer(id),
 * itemsOf(id), itemType(id) (what a container holds), typeOf(id), added (ids this beat brings).
 * @returns {{moves: object[], dropped: string[]}} moves keep their written order; GROUP verbs are
 *   expanded to one move per item, and every move gets a time window [t0, t1] inside the beat's
 *   motion (0..1), filled in by schedule().
 */
export function cleanDo(raw, ctx) {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  const moves = []; const dropped = [];
  const busy = new Set(); // things already leaving or swapped this beat
  for (const d of list.slice(0, DO_LIMITS.perBeat)) {
    if (!d || typeof d !== 'object') continue;
    const verb = typeof d.verb === 'string' ? d.verb.trim() : '';
    if (!VERBS.includes(verb)) { dropped.push(`unknown verb ${String(d.verb).slice(0, 20)}`); continue; }
    const id = cleanId(d.id);
    if (!id || !ctx.has(id)) { dropped.push(`${verb}: ${id || '?'} is not on the stage`); continue; }
    if (busy.has(id)) { dropped.push(`${verb}: ${id} already moves away`); continue; }
    const together = d.together === true;
    const to = cleanId(d.to ?? d.into ?? d.with);
    const m = { verb, id, together };
    if (TOWARD.includes(verb)) {
      if (!to || to === id || !ctx.has(to)) { dropped.push(`${verb}: needs to (a thing on the stage)`); continue; }
      m.to = to;
    } else if (verb === 'swap') {
      if (!to || to === id || !ctx.has(to) || busy.has(to)) { dropped.push('swap: needs with (another thing on the stage)'); continue; }
      if (ctx.isItem(id) !== ctx.isItem(to) || (ctx.isItem(id) && ctx.typeOf(id) !== ctx.typeOf(to))) { dropped.push(`swap: ${id} and ${to} are not the same kind`); continue; }
      m.to = to; busy.add(id); busy.add(to);
    } else if (verb === 'move') {
      if (!to || to === id || !ctx.has(to)) { dropped.push('move: needs to (a container or a thing)'); continue; }
      if (ctx.isItem(id)) {
        if (!ctx.isContainer(to) || ctx.itemType(to) !== ctx.typeOf(id)) { dropped.push(`move: ${to} cannot hold ${id}`); continue; }
        if (ctx.parentOf(id) === to) { dropped.push(`move: ${id} is already in ${to}`); continue; }
      } else if (ctx.isItem(to) || ctx.typeOf(id) === 'arrow' || ctx.typeOf(to) === 'arrow') { dropped.push('move: a thing moves beside another thing'); continue; }
      m.to = to; busy.add(id);
    } else if (verb === 'merge') {
      if (!to || to === id || !ctx.has(to) || ctx.parentOf(to) === id) { dropped.push('merge: needs into (another thing on the stage)'); continue; }
      m.to = to; busy.add(id);
    } else if (verb === 'exit') {
      m.dir = DIRS.includes(d.dir) ? d.dir : 'right'; busy.add(id);
    } else if (ARRIVE.includes(verb)) {
      if (!ctx.added.includes(id)) { dropped.push(`${verb}: ${id} must be added on this beat`); continue; }
      if (verb === 'enter') m.dir = DIRS.includes(d.dir ?? d.from) ? (d.dir ?? d.from) : 'right';
    } else if (GROUP.includes(verb)) {
      if (!ctx.isContainer(id)) { dropped.push(`${verb}: ${id} is not a container`); continue; }
      let items = ctx.itemsOf(id);
      const n = Number(d.n);
      if (Number.isFinite(n) && n >= 1) items = items.slice(0, Math.round(n));
      items = items.slice(0, DO_LIMITS.group);
      if (!items.length) { dropped.push(`${verb}: ${id} is empty`); continue; }
      items.forEach((it, k) => moves.push({ verb: verb === 'count' ? 'pulse' : 'jump', id: it, group: verb, k, of: items.length, together: k === 0 ? together : false, chain: k > 0 }));
      continue;
    }
    moves.push(m);
  }
  return { moves: schedule(moves), dropped };
}

/**
 * Gives every move its window inside the beat's motion (0..1). Moves play one after another;
 * `together: true` joins the previous move; group items overlap a little (a wave). Arrivals
 * (enter/drop) take no window: they follow the thing's own appearing.
 */
export function schedule(moves) {
  const timed = moves.filter((m) => !ARRIVE.includes(m.verb));
  // slots: groups of moves that start together
  const slots = [];
  for (const m of timed) {
    if (m.together && slots.length && slots[slots.length - 1].length < DO_LIMITS.together) slots[slots.length - 1].push(m);
    else slots.push([m]);
  }
  const lenOf = (slot) => Math.max(...slot.map((m) => (m.chain || m.group ? VERB_MS[m.verb === 'pulse' ? 'count' : 'wave'] : VERB_MS[m.verb])));
  const total = slots.reduce((s, slot) => s + lenOf(slot), 0) || 1;
  let at = 0;
  for (const slot of slots) {
    const len = lenOf(slot);
    const t0 = at / total; const t1 = (at + len) / total;
    for (const m of slot) {
      const grouped = m.chain || m.group;
      // a group item lasts a bit longer than its slot so the wave overlaps
      m.t0 = t0; m.t1 = grouped ? Math.min(1, t0 + (t1 - t0) * 1.8) : t1;
    }
    at += len;
  }
  for (const m of moves) if (ARRIVE.includes(m.verb)) { m.t0 = 0; m.t1 = 1; }
  return moves;
}

/** The motion's length at normal speed (ms) for a beat's moves. */
export function movesMs(moves) {
  let ms = 0; let last = null;
  for (const m of moves || []) {
    if (ARRIVE.includes(m.verb)) continue;
    const len = m.chain || m.group ? VERB_MS[m.group || 'wave'] : VERB_MS[m.verb] || 800;
    if (m.together && last) { last.len = Math.max(last.len, len); continue; }
    last = { len }; ms += len;
  }
  return ms;
}

/** Which things change place on this beat, and which leave (for the builder and the painter). */
export const changesPlace = (m) => m.verb === 'swap' || m.verb === 'move';
export const leaves = (m) => m.verb === 'merge' || m.verb === 'exit';

// ------------------------------------------------------------------ the frames

const REST = Object.freeze({ dx: 0, dy: 0, s: 1, sx: 1, r: 0, a: 1 });
const center = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/**
 * The frame of a move at its own progress t (0..1).
 * g: {r: the thing's rect at rest, to?: the target's rect, F: the stage's font unit, W, H: the stage}.
 * Arrivals use the thing's appearing progress as t. Returns {dx, dy, s, sx, r, a}.
 */
export function frameOf(m, t, g) {
  const T = clamp01(t);
  const F = g.F || 16;
  const f = { ...REST };
  if (!m) return f;
  const fade = 1 - T; // in-place verbs calm down as they end
  switch (m.verb) {
    case 'bounce': f.dy = -F * 1.2 * Math.abs(Math.sin(T * TAU)) * (1 - T * 0.45); break;
    case 'jump': {
      const air = sub(T, 0.18, 0.82);
      f.dy = -F * 2.2 * bump(air);
      f.s = 1 - 0.1 * bump(sub(T, 0, 0.18)) - 0.08 * bump(sub(T, 0.82, 1));
      break;
    }
    case 'shake': f.dx = F * 0.5 * Math.sin(T * 6 * TAU) * fade; break;
    case 'wiggle': f.r = 0.2 * Math.sin(T * 4 * TAU) * fade; break;
    case 'pulse': f.s = 1 + 0.2 * bump(T); break;
    case 'heartbeat': f.s = 1 + 0.16 * (bump(sub(T, 0, 0.3)) + bump(sub(T, 0.35, 0.65))); break;
    case 'spin': f.r = TAU * ease(T); break;
    case 'flip': f.sx = Math.cos(TAU * ease(T)); if (Math.abs(f.sx) < 0.02) f.sx = 0.02; break;
    case 'nod': f.dy = F * 0.4 * Math.sin(T * 2 * TAU) * fade; break;
    case 'shiver': { const calm = Math.min(1, 6 * T, 6 * fade); f.dx = F * 0.15 * Math.sin(T * 20 * TAU) * calm; f.dy = F * 0.06 * Math.sin(T * 17 * TAU) * calm; break; }
    case 'float': f.dy = -F * 0.9 * bump(T); f.r = 0.05 * Math.sin(T * TAU); break;
    case 'blink': f.a = clamp01(1 - 0.85 * bump(sub(T, 0, 0.3)) - 0.85 * bump(sub(T, 0.45, 0.75))); break;
    case 'wobble': f.r = 0.13 * Math.sin(T * 3 * TAU) * fade; f.dx = F * 0.3 * Math.sin(T * 3 * TAU) * fade; break;
    case 'tada': {
      const sq = sub(T, 0, 0.2);
      f.s = T < 0.2 ? 1 - 0.1 * bump(sq) : 1 + 0.12 * bump(sub(T, 0.2, 1));
      f.r = T < 0.2 ? 0 : 0.09 * Math.sin(T * 5 * TAU) * (1 - sub(T, 0.2, 1));
      break;
    }
    case 'grow': f.s = 1 + 0.4 * easeOut(sub(T, 0, 0.35)) * (1 - ease(sub(T, 0.75, 1))); break;
    case 'shrink': f.s = 1 - 0.35 * easeOut(sub(T, 0, 0.35)) * (1 - ease(sub(T, 0.75, 1))); break;
    case 'zoom': {
      // comes forward to the middle of the stage, big, then goes back
      const k = easeOut(sub(T, 0, 0.3)) * (1 - ease(sub(T, 0.72, 1)));
      const c = center(g.r);
      f.dx = ((g.W || 0) / 2 - c.x) * 0.6 * k; f.dy = ((g.H || 0) / 2 - c.y) * 0.6 * k;
      f.s = 1 + 0.6 * k;
      break;
    }
    case 'visit': case 'hit': {
      if (!g.to) break;
      const a = center(g.r); const b = center(g.to);
      const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      // stop at the target's edge (it touches, never covers it)
      const reach = Math.max(0, dist - (Math.min(g.to.w, g.to.h) / 2 + Math.min(g.r.w, g.r.h) / 2) * 0.55);
      const ux = (b.x - a.x) / dist; const uy = (b.y - a.y) / dist;
      let k;
      if (m.verb === 'visit') { k = ease(sub(T, 0, 0.4)) * (1 - ease(sub(T, 0.62, 1))); f.dy = -F * 0.8 * bump(sub(T, 0, 0.4)); }
      else {
        // a step back to wind up, a fast lunge, a little hold, back home
        const wind = -0.12 * bump(sub(T, 0, 0.22));
        k = T < 0.22 ? wind : easeOut(sub(T, 0.22, 0.42)) * (1 - ease(sub(T, 0.6, 1)));
        f.s = 1 + 0.15 * bump(sub(T, 0.38, 0.6));
      }
      f.dx += ux * reach * k; f.dy += uy * reach * k;
      break;
    }
    case 'orbit': {
      if (!g.to) break;
      const a = center(g.r); const b = center(g.to);
      const R = Math.max(g.to.w, g.to.h) * 0.62 + Math.min(g.r.w, g.r.h) * 0.4;
      const w = ease(sub(T, 0, 0.15)) * (1 - ease(sub(T, 0.85, 1)));
      const ang = -Math.PI / 2 + TAU * sub(T, 0.08, 0.92);
      const px = b.x + R * Math.cos(ang); const py = b.y + R * Math.sin(ang);
      f.dx = (px - a.x) * w; f.dy = (py - a.y) * w; f.s = 1 - 0.25 * w;
      break;
    }
    case 'merge': {
      if (!g.to) break;
      // g.r is where it was; it flies into the target and is gone
      const a = center(g.r); const b = center(g.to);
      const k = ease(sub(T, 0.1, 0.85));
      f.dx = (b.x - a.x) * k; f.dy = (b.y - a.y) * k - F * 1.4 * bump(k);
      f.s = 1 - 0.65 * ease(sub(T, 0.5, 1)); f.a = 1 - sub(T, 0.75, 1);
      break;
    }
    case 'exit': {
      const k = ease(sub(T, 0.15, 1)) ** 1.4;
      const back = -0.08 * bump(sub(T, 0, 0.15)); // a little wind-up first
      const off = offstage(m.dir, g);
      f.dx = off.x * (k + back); f.dy = off.y * (k + back); f.a = 1 - sub(T, 0.7, 1);
      break;
    }
    case 'enter': {
      const k = 1 - easeOut(clamp01(T * 1.4));
      const off = offstage(m.dir, g);
      f.dx = off.x * k; f.dy = off.y * k; f.a = clamp01(T * 3);
      break;
    }
    case 'drop': {
      // falls from above the stage and lands with a bounce and a squash
      const land = 0.55;
      const fall = clamp01(T / land);
      const start = -(g.r.y + g.r.h + F);
      f.dy = T < land ? start * (1 - fall * fall) : -F * 0.7 * bump(sub(T, land, 0.8)) - F * 0.25 * bump(sub(T, 0.8, 0.95));
      f.s = T >= land ? 1 - 0.08 * bump(sub(T, land, land + 0.1)) : 1;
      f.a = clamp01(T * 6);
      break;
    }
    case 'swap': case 'move': {
      // the painter already slides the thing from its old place to its new one (lerp of the rects);
      // here only the arc: a hop over the others (swap: one goes over, the other under)
      const h = Math.min(F * 3, Math.max(F, (g.dist || 0) * 0.25));
      f.dy = (m.under ? 1 : -1) * h * bump(ease(T));
      break;
    }
    default: break;
  }
  return f;
}

/** How far a thing travels to leave (or come from) one side of the stage. */
function offstage(dir, g) {
  const r = g.r; const W = g.W || 1000; const H = g.H || 700;
  switch (dir) {
    case 'left': return { x: -(r.x + r.w + 20), y: 0 };
    case 'up': return { x: 0, y: -(r.y + r.h + 20) };
    case 'down': return { x: 0, y: H - r.y + 20 };
    default: return { x: W - r.x + 20, y: 0 };
  }
}

/** A rect seen through a frame (translated, scaled about its centre). */
export function applyFrame(r, f) {
  if (!r || !f) return r;
  if (f.dx === 0 && f.dy === 0 && f.s === 1 && (f.sx ?? 1) === 1) return r;
  const c = center(r);
  const w = r.w * f.s * Math.abs(f.sx ?? 1); const h = r.h * f.s;
  return { ...r, x: c.x + f.dx - w / 2, y: c.y + f.dy - h / 2, w, h };
}

/** Two frames together (a thing can move and pulse on the same beat). */
export function combine(a, b) {
  if (!a) return b; if (!b) return a;
  return { dx: a.dx + b.dx, dy: a.dy + b.dy, s: a.s * b.s, sx: (a.sx ?? 1) * (b.sx ?? 1), r: a.r + b.r, a: a.a * b.a };
}

/** Is the frame at rest (nothing to transform)? */
const near = (v, w) => Math.abs(v - w) < 1e-6;
export const atRest = (f) => !f || (near(f.dx, 0) && near(f.dy, 0) && near(f.s, 1) && near(f.sx ?? 1, 1) && near(Math.cos(f.r), 1) && near(f.a, 1));

export { lerp };
