// Khalfoun 5.13 «خلفون حي»: the director. Nobody names a move: for every step of an explanation the
// director reads what the step brings, marks, moves, asks and says, looks at where things stand, and
// decides what Khalfoun does, when, and how much. It works for any lesson because it only needs boxes
// and words (./teach.js has the actions; ./moves has the maths moves a step may name in `act`).
//
// Why it does not get too much (the research notes: decoration that keeps moving hurts learning):
//   • one real action per step, tied to what the step says; the rest of the time he stands still, breathes
//     and looks at the class;
//   • big actions (a rope, a crank, pushing) at most every third step, never twice in a row the same one;
//   • when the board is full he only points; while the class is asked he waits;
//   • he never ends a step standing on what the class has to read.
//
// Pure: no DOM. Used by renderer/alive/teacher.js and tests/alive-stage-513.test.js.

import { clamp } from '../arm-ik.js';
import { dirOf } from '../stage-script.js';
import { sense, words, plain, mood, isAnswer, grows, askKind } from './sense.js';
import { ENTER, CALL, MANY, MARK, POINT, ASK, GONE, SAY, TALK, follow, dropStick, touch } from './teach.js';

export const LEVELS = Object.freeze({ off: 0, calm: 1, normal: 2 });

// ------------------------------------------------------------------ from the card's pixels to his world
const TALL = 0.4; // he is 40% of the card's height
const FLOOR = 46; // units of floor under his feet
/** His size on a card of cw × ch pixels, the floor, and the field left for the content (he keeps a strip on his side). */
export function placeOn(cw, ch, rtl = true) {
  const sc = (TALL * ch) / 250; const floor = FLOOR * sc; const strip = 172 * sc; const field = { x: rtl ? strip : 0, y: 0, w: cw - strip, h: ch - floor * 1.12 };
  return { cw, ch, sc, floor, field, rtl, side: rtl ? -1 : 1, W: cw / sc, H: ch / sc, view: { x: 0, y: ch / sc / 2 - FLOOR, w: cw / sc, h: ch / sc }, ux: (x) => (x + field.x - cw / 2) / sc, uy: (y) => (ch - floor - y - field.y) / sc };
}
/** The box of a thing for pointing at it: a pin with its label, a word with its tag, an event with its dot. */
export function hitBox(e, r) {
  if (!r) return null;
  if (e?.type === 'pin' && r.label) return { x: Math.min(r.x, r.label.x), y: Math.min(r.y, r.label.y), w: Math.max(r.x + r.w, r.label.x + r.label.w) - Math.min(r.x, r.label.x), h: Math.max(r.y + r.h, r.label.y + r.label.h) - Math.min(r.y, r.label.y) };
  if (e?.type === 'word' && r.tagBox) return { x: r.x, y: r.y, w: r.w, h: r.tagBox.y + Math.min(r.tagBox.h, r.h * 0.77) - r.y };
  if (e?.type === 'event' && r.dot) return { x: r.x, y: Math.min(r.y, r.dot[1] - 6), w: r.w, h: Math.max(r.y + r.h, r.dot[1] + 6) - Math.min(r.y, r.dot[1] - 6) };
  // a long slanted part of a figure (the hypotenuse): its middle and its label, not the whole triangle
  if (e?.type === 'part' && r.hit) { const b = r.base || r; const k = b.w ? r.w / b.w : 1; return { x: r.x + (r.hit.x - b.x) * k, y: r.y + (r.hit.y - b.y) * k, w: r.hit.w * k, h: r.hit.h * k }; }
  return r;
}
/** The things on the board as boxes in his units, from the painter's layout of a state. */
export function boxesOf(state, rects, P) {
  const out = new Map(); if (!state) return out;
  for (const id of state.order) {
    const e = state.objs[id]; if (!e) continue; let r = rects.get(id); if (e.type === 'arrow') { if (!r?.line) continue; const [x1, y1, x2, y2] = r.line; r = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1) || 4, h: Math.abs(y2 - y1) || 4 }; }
    if (!r || !(r.w > 0)) continue; r = hitBox(e, r); const text = e.text || e.when || e.place || '';
    out.set(id, { id, type: e.type, in: e.in || null, x: P.ux(r.x + r.w / 2), y: P.uy(r.y + r.h / 2), w: r.w / P.sc, h: r.h / P.sc, text, sub: e.sub || e.tag || '', ltr: e.type === 'math' ? !P.rtl : dirOf(text || 'ا') === 'ltr', solid: e.type !== 'arrow' });
  }
  return out;
}

// ------------------------------------------------------------------ what his body can say, from the words
export const cuesOf = sense;
const norm = (w) => plain(w).replace(/[^\p{L}\p{N}٫.]/gu, '');
/** Gestures that can bring a thing by themselves: the thing appears as the hands make the meaning. */
const BRINGS = new Set(['flip', 'swap', 'gather', 'take', 'times', 'half', 'cut', 'equal', 'unequal', 'steady', 'versus', 'right', 'left', 'left_right', 'right_left', 'up', 'down', 'slope', 'vert', 'line', 'circle', 'near', 'long', 'angle', 'parallel', 'tri', 'frame', 'ball', 'big', 'small', 'hot', 'cold', 'water', 'none', 'no', 'yes', 'count', 'remain', 'fast', 'middle', 'open', 'close', 'stack', 'inside', 'either', 'heart']);
/** What fits beside something sad or sacred: he shows, writes and points; nothing is thrown, blown or danced. */
const QUIET = new Set(['conduct', 'write_it', 'pull_cord', 'unfold', 'stick_call', 'lift_up', 'conduct_all', 'tap_all', 'stick_tap', 'open_palm', 'step_and_look', 'sweep', 'wave_off', 'ear', 'open_arms', 'think_with_you', 'hands_behind', 'cheer_bow']);
const QUIET_SAY = new Set(['gather', 'take', 'times', 'half', 'cut', 'equal', 'unequal', 'steady', 'versus', 'right', 'left', 'up', 'down', 'count', 'tally', 'none', 'circle', 'remain', 'watch', 'hear', 'long', 'near', 'write', 'middle', 'open', 'close', 'stack', 'inside', 'either', 'inspect', 'search', 'heart']);
const only = (list, T) => { if (!T.quiet) return list; const q = list.filter((a) => QUIET.has(a.id)); return q.length ? q : list; };

/** The turns of a sentence (0..1): where a speaker's hand naturally opens. */
export function clauses(say) { const t = String(say || ''); const n = Array.from(t).length || 1; const out = [0]; let i = 0; let last = 0; for (const ch of t) { i += 1; if (/[،,:؛;.!؟?…]/.test(ch) && (i - last) > 11 && n - i > 8) { out.push(i / n); last = i; } } if (out.length < 2 && n > 46) out.push(0.5); return out; }
/** About how long he takes to say it (seconds). */
export const sayTime = (text) => (text ? clamp(0.3 + Array.from(String(text)).length * 0.066, 0.8, 14) : 0);
/** How much faster or slower than planned he acts, so a gesture meets its word: `share` of the line really takes `ms` to say. */
export const voicePace = (line, share, ms) => (line && ms > 0 && share > 0.08 ? clamp(((sayTime(line) - 0.3) * Math.min(1, share) * 1000) / ms, 0.72, 1.4) : 1);

// ------------------------------------------------------------------ choosing
const WANT = { // how well an entrance suits a kind of thing
  title: { pull_cord: 3.4, write_it: 3.2, conduct: 2.8, toss_up: 2.4, unfold: 3.4, from_cap: 3.2, snap: 2.4, catch_drop: 2.6 }, label: { write_it: 5, toss_up: 2.6, conduct: 3, snap: 2, pull_cord: 1, unfold: 3, from_cap: 2.4 }, math: { write_it: 5.4, toss_up: 2.4, pull_rope: 3, snap: 2, conduct: 2.4, pull_cord: 2, unfold: 2.6, catch_drop: 2.4, from_cap: 2.2, lasso: 2.6 },
  card: { toss_up: 3, carry_in: 4, push_in: 4, pull_rope: 3, blow_up: 3, snap: 2, pull_cord: 2, conduct: 1.6, unfold: 4, catch_drop: 3.4, from_cap: 3, lasso: 3.4 }, icon: { toss_up: 3.4, blow_up: 6, snap: 2.6, carry_in: 3.6, push_in: 3, conduct: 1.4, from_cap: 4, catch_drop: 4, lasso: 4 }, note: { toss_up: 3, snap: 2, conduct: 2, unfold: 4, from_cap: 3, catch_drop: 3, write_it: 3 },
  bars: { stomp_up: 5, conduct: 4, crank_up: 3 }, numberline: { conduct: 6, stomp_up: 2, pull_rope: 1 }, layers: { stomp_up: 4, crank_up: 4, conduct: 3 }, table: { crank_up: 4, conduct: 4, pull_rope: 4, pull_cord: 2 }, compare: { pull_rope: 4, conduct: 4, pull_cord: 3, crank_up: 2 },
  map: { pull_cord: 6, crank_up: 3, conduct: 2, pull_rope: 2 }, figure: { conduct: 4.6, pull_rope: 2.6, crank_up: 2, unfold: 3.4 }, sentence: { conduct: 4, pull_rope: 4, crank_up: 2 },
  tree: { conduct: 5, stomp_up: 3 }, cycle: { conduct: 5, crank_up: 2 }, timeline: { conduct: 5, pull_rope: 2 }, flow: { conduct: 5 }, list: { conduct: 5, pull_cord: 1 },
};
/** Can fly by itself: a thing alone on the board, or an item whose picture is only its own box. */
const movable = (q) => !q.in || ['step', 'item', 'point', 'row', 'card'].includes(q.type);
const FOR = { part: { stick_call: 3.6, seed: 2.4, dart: 1.4, clap_in: 1.6, whistle: 1.6 }, point: { snap: 2.6, toss_up: 2.6 }, pin: { dart: 5, stick_call: 3 }, event: { stick_call: 3.4, dart: 3 }, dot: { dart: 3.6, stick_call: 3 }, node: { seed: 4 }, bar: { lift_up: 4.4 }, layer: { lift_up: 3, clap_in: 3 }, step: { toss_up: 3.4, seed: 2.6 }, row: { snap: 3 } }; // what suits which item
const hash = (a, b) => { let h = 2166136261; for (const c of `${a}|${b}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };

function choose(list, score0, mem, seed, slow = null) {
  const score = slow ? (a) => score0(a) - slow(a) : score0; let best = null; let top = -1e9;
  for (const a of list) {
    const last = mem.used.get(a.id); const ago = last === undefined ? 99 : mem.i - last; const n = mem.count.get(a.id) || 0;
    const v = score(a) - (ago < 2 ? 4 : ago < 4 ? 2 : 0) - n * 0.8 + hash(`${seed}|${mem.i}`, a.id) * 1.4; if (v > top) { top = v; best = a; }
  }
  return best;
}
const spend = (mem, a) => { mem.used.set(a.id, mem.i); mem.count.set(a.id, (mem.count.get(a.id) || 0) + 1); if (a.energy >= 3) mem.lastBig = mem.i; mem.heat = mem.heat * 0.5 + a.energy; mem.log.push(a.id); };
export const newMemory = () => ({  i: -1, used: new Map(), count: new Map(), lastBig: -9, heat: 0, log: [], said: [], picks: [] });

// ------------------------------------------------------------------ the place
/** The context every action gets. */
function context(s, B) {
  const items = B.items; const side = B.side ?? s.D; const W = B.W; const H = B.H; const lim = W / 2 - 84; s.o.bound = lim;
  const body = (x) => [x - 46, x + 46, 0, 252]; const boxes = () => [...items.values()].filter((q) => q.solid !== false && !q.isContainerShell);
  const over = (x) => { const [a, b, c, d] = body(x); let m = 0; for (const q of boxes()) m += Math.max(0, Math.min(b, q.x + q.w / 2) - Math.max(a, q.x - q.w / 2)) * Math.max(0, Math.min(d, q.y + q.h / 2) - Math.max(c, q.y - q.h / 2)); return m; };
  const T = {
    D: s.D, side, W, H, items, home: side * lim, focus: null, stick: null, live: B.live || ((id) => { const q = items.get(id); return q ? [q.x, q.y] : null; }), calmless: B.level >= 2, over,
    ghost: (it) => s.ghost(it.id, it), mark: (it) => s.ghost(`mark:${it.id}`, it, { k: 0 }),
    /** Where to stand to work on point p: near enough, off what is read, not far to walk. */
    stand(_, p, { min = 60, max = 330 } = {}) { let best = s.x; let top = 1e9; for (let x = -lim; x <= lim; x += 24) { const d = Math.abs(p[0] - x); if (d > max || d < min) continue; const v = over(x) / 260 + Math.abs(x - s.x) * 0.26 + ((x - p[0]) * side > 0 ? 0 : 26); if (v < top) { top = v; best = x; } } return top === 1e9 ? clamp(p[0] + side * clamp(200, min, max), -lim, lim) : best; },
    /** Nothing else stands between his side and the thing's place at the height he works at. */
    pathFree(it) { const a = Math.min(side * lim, it.x); const b = Math.max(side * lim, it.x); return !boxes().some((q) => q.id !== it.id && q.in !== it.id && q.y - q.h / 2 < 250 && q.x + q.w / 2 > a && q.x - q.w / 2 < b); },
    /** Its row is free on the far side, where it slides in from. */
    edgeFree(it) { return !boxes().some((q) => q.id !== it.id && q.in !== it.id && (q.x - it.x) * side < 0 && Math.abs(q.y - it.y) < (q.h + it.h) / 2 - 6); },
  };
  return T;
}

/** A new step cuts into the one before: its tools go away and his hands come down, whatever was still planned. */
export function freshStep(s, t) {
  s.trim(t); for (const [id, q] of s.objs) { if (q.kind === 'ghost' || q.kind === 'none') { s.objs.delete(id); continue; } if (q.show.at(t)) s.hide(q, 0.14); }
  for (const k of ['R', 'L']) if (s.busy(k)) s.reach(k, 'rest', { d: 0.28, async: true, arc: 2 }); s.effort(0, 0.2); if (Math.abs(s.at('hip')) > 1 || Math.abs(s.at('lean')) > 0.02 || Math.abs(s.at('bow')) > 0.02) s.straight(0.25, { async: true });
}

// ------------------------------------------------------------------ one step
/**
 * Plans what he does in one step and writes it on the timeline from s.t on.
 * B: {beat (core/stage-script.js), items: Map(id → {id, type, x, y, w, h (stage units, y up), in?, text}), W, H, level, live}
 * mem: newMemory(), kept through the whole explanation.
 * Returns {did: [ids], end, enterEnd, marksEnd, why}.
 */
export function planBeat(s, B, mem) {
  mem.i += 1; const { beat, items } = B; const level = B.level ?? 2; const t0 = s.t; const T = context(s, B); const did = []; const n0 = mem.log.length; const D = sayTime(beat.say); const lead = B.beats === undefined ? 0 : mem.i / Math.max(1, B.beats - 1);
  if (level <= 0) return { did, end: t0, enterEnd: t0, why: 'off' };
  const it = (id) => items.get(id); T.focus = beat.point ? it(beat.point) : null; T.dense = items.size > 26; T.quiet = isQuiet(B, mem, beat.say); const cues = sense(beat.say, { subject: B.subject }); const used = new Set(); T.far = D < 3.4 ? 460 : 340; const onBoard = [...items.values()].filter((q) => !q.in && q.type !== 'arrow').length; const dense = items.size > 14 || onBoard > 6;
  const cap = level === 1 ? 1 : dense ? 1 : mem.i - mem.lastBig >= 3 && (D > 2 || mem.i === 0) && mem.heat < 4 ? 3 : mem.heat > 3.4 ? 1 : 2;
  const start = () => { s.look('class'); if (mem.i === 0 && Math.abs(s.x) > Math.abs(T.home) + 4) s.walk(T.home, { v: 'scurry', face: -T.side * 0.2 }); };
  if (!(beat.removed || []).length) start();

  // 1. what leaves, unless it acts its own way out
  const outIds = (beat.removed || []).filter((id) => !(beat.moves || []).some((m) => m.id === id)); const outs = outIds.map((id) => B.before?.get(id)).filter((q) => q && !q.in);
  if (outs.length) { const list = only(GONE.filter((a) => a.energy <= cap), T); const a = choose(list.length ? list : only(GONE, T), (q) => (outs.length > 2 ? q.energy : 2 - q.energy), mem, 'gone'); const keep = T.items; T.items = B.before; a.run(s, T, outs.slice(0, 8)); T.items = keep; spend(mem, a); did.push(a.id); }

  // 2. what comes, when his words name it
  const sayAt = (q) => { const f = [mention(beat.say, q.text), mention(beat.say, q.sub)].filter((x) => x !== null); return !f.length || !D ? 0 : t0 + Math.min(...f) * D; }; const until = (q, lead) => { const w = Math.min(sayAt(q) - lead, t0 + Math.min(D * 0.5, 2.2)) - s.t; if (w > 1.35 && level > 1) { mem.talkI = (mem.talkI ?? 0) + 1; const e = s.t + w; TALK[mem.talkI % TALK.length](s, near(s, T), T); s.t = Math.max(s.t, e); } else if (w > 0.2) s.wait(w); };
  const added = (beat.added || []).map(it).filter(Boolean); const arriving = new Set((beat.moves || []).filter((m) => ['enter', 'drop'].includes(m.verb)).map((m) => m.id));
  const tops = added.filter((q) => !q.in && q.type !== 'arrow' && !arriving.has(q.id)); const kids = added.filter((q) => q.in && !arriving.has(q.id)); const arrows = added.filter((q) => q.type === 'arrow');
  for (const q of [...kids, ...arrows]) T.ghost(q).c.k.v0 = 0; for (const q of tops) { const g = T.ghost(q); g.c.k.v0 = 0; g.waits = true; }
  /** The meaning the line opens with, when it is said while the thing is still arriving. */
  const early = (by) => { const L = cues.filter((c) => !used.has(c) && BRINGS.has(c.g) && c.k >= 2.55 && t0 + c.at * D < by && t0 + c.at * D > s.t - 1.1 && (mem.i - (mem.saidAt?.get(c.g) ?? -9) > (c.k >= 3 ? 1 : 2)) && (!T.quiet || QUIET_SAY.has(c.g))); return L.length ? L.reduce((m, c) => (c.k > m.k + 0.15 ? c : m)) : null; };
  const bring = (q, c) => { const w = t0 + c.at * D - 0.3 - s.t; if (w > 0.25) s.wait(Math.min(w, 1.6)); fresh(q); const g = T.ghost(q); g.c.k.v0 = 0; g.c.k.k = []; s.look([q.x, q.y, 0]); s.face(clamp(q.x - s.x, -1, 1) * 0.3, 0.2); g.c.k.to(s.t + 0.42, 1, 0.55, 'soft'); s.sfx('pop', 0.46); say(c); s.look([q.x, q.y, 0]); mem.used.set('bring', mem.i); };
  const say = (c) => { SAY[c.g](s, near(s, T), c.n ?? (c.g === 'slope' && /(سالب|ننزل|نازل|ينزل|تنزل)/.test(plain(beat.say)) ? -1 : undefined)); used.add(c); for (const o of cues) if (o.g === c.g) used.add(o); did.push(`say_${c.g}`); mem.log.push(`say_${c.g}`); mem.saidAt ??= new Map(); mem.saidAt.set(c.g, mem.i); mem.said.push(c.g); mem.said = mem.said.slice(-6); s.wait(0.1); };
  const enter = (q, max) => {
    const n = cues.find((x) => ['no', 'watch'].includes(x.g) && !used.has(x) && x.at * D < 0.9); if (n && D > 2.2 && !did.length && !T.quiet) say(n); // «لا!» first, then what is right comes in
    const c = early(t0 + Math.max(2.3, D * 0.55)); if (c && (q.type !== 'title' || c.k >= 2.85) && !(c.g === 'write')) { bring(q, c); return; }
    const fit = q.type === 'title' && !mem.i ? Object.keys(WANT.title).filter((id) => ENTER.find((x) => x.id === id)?.fits(q, T)) : []; const opener = fit.length ? fit[(B.seed || 0) % fit.length] : null; // every lesson opens its own way
    const heavy = cues.some((x) => x.g === 'heavy'); const big = grows(beat.say); const list = only(ENTER.filter((a) => a.energy <= Math.max(max, heavy ? 3 : 0) && a.fits(q, T) && (a.id !== 'blow_up' || (big && !heavy)) && !(heavy && ['toss_up', 'from_cap', 'snap', 'catch_drop'].includes(a.id))), T); const w = WANT[q.type] || WANT.card; const wr = cues.some((x) => x.g === 'write') ? 6 : 0;
    const a = choose(list.length ? list : [ENTER.find((x) => x.id === 'conduct')], (x) => (w[x.id] ?? 0) + (x.energy === 3 ? 1.2 : 0) + (x.id === 'write_it' ? wr : 0) + (opener === x.id ? 4 : 0), mem, q.type, (x) => Math.max(0, (x.cost ? x.cost(q, s, T) : 1.2) - (x.id === 'write_it' ? 0.6 : 0) + s.t - t0 + (beat.marked || []).length * 2 + kids.length * 0.4 - Math.max(D, 2) - 0.7) * 2.6); if (did.length || mem.i) until(q, Math.max(0.7, a.cost ? a.cost(q, s, T) * 0.7 : 0)); fresh(q); a.run(s, T, q); spend(mem, a); did.push(a.id);
  };
  /** One thing too many for a short line: it simply is there, he only looks at it. */
  const quietly = (q) => { fresh(q); const g = T.ghost(q); g.c.k.v0 = 0; g.c.k.k = []; s.look([q.x, q.y, 0]); g.c.k.to(s.t, 1, 0.5, 'soft'); s.sfx('pop'); s.wait(0.32); };
  const fresh = (q) => { const g = s.objs.get(q.id); if (g?.waits) { s.objs.delete(q.id); const h = T.ghost(q); h.t0 = Math.min(h.t0, t0); if (s.t > t0) { h.show.v0 = false; h.show.k = [{ t: s.t, v: true }]; } h.born = s.t; } };
  if (tops.length) {
    const bare = tops.filter((q) => ['sentence', 'list', 'flow', 'cycle', 'tree'].includes(q.type) && kids.some((x) => x.in === q.id)); for (const q of bare) { fresh(q); T.ghost(q).c.k.to(s.t, 1, 0.2); } // an empty holder: its items are the show
    const title = tops.find((q) => q.type === 'title'); const rest = tops.filter((q) => q !== title && !bare.includes(q)); if (title) enter(title, rest.length ? Math.min(cap, 2) : cap);
    const deal = rest.length > 2 ? rest.filter((q) => !['bars', 'tree', 'table', 'map', 'figure', 'cycle', 'timeline', 'flow', 'list', 'compare', 'layers', 'numberline', 'sentence'].includes(q.type)) : [];
    for (const [i, q] of rest.filter((x) => !deal.includes(x)).entries()) if (did.length > 1 && s.t - t0 > Math.max(D, 2) * 0.75) quietly(q); else enter(q, s.t - t0 > Math.max(D, 2) * 0.8 ? 1 : i || title ? Math.min(cap, title && !i ? cap : 1 + (i < 2 ? 1 : 0)) : cap);
    if (deal.length) many(deal);
  }
  function many(L) { const c = D >= 2.2 && !did.some((x) => x.startsWith('say_')) ? early(t0 + 1.2) : null; if (c && c.k >= 2.9) { const q = L[0]; if (L.length === 1) { bring(q, c); return; } say(c); }
    const tired = s.t - t0 > D * 0.75; const list = only(MANY.filter((a) => a.energy <= Math.max(1, cap) && a.fits(L, T) && (a.id !== 'deal' || L.every(movable)) && (!tired || a.id === 'conduct_all')), T); const a = choose(list, (x) => ({ stomp_all: 4, deal: L[0].in ? 1.5 : 4, conduct_all: 2.6, tap_all: L[0].type === 'part' || L[0].type === 'pin' ? 3.4 : 2.2, clap_all: L[0].type === 'part' ? 1.6 : 2.4 }[x.id] ?? 2), mem, L[0].type); for (const q of L) { fresh(q); q.at = sayAt(q); } const byTime = L.every((q) => q.at) ? [...L].sort((x, y) => x.at - y.at) : L; if (!L.every((q) => q.at)) for (const q of L) q.at = 0; a.run(s, T, byTime); spend(mem, a); did.push(a.id); }
  if (kids.length) { if (kids.length === 1 && !tops.length) { const q = kids[0]; const c = early(t0 + Math.max(2, D * 0.5)); if (c && c.k >= 2.55) bring(q, c); else { const list = only([...ENTER.filter((a) => ['conduct', 'snap', 'toss_up', 'from_cap'].includes(a.id)), ...CALL], T).filter((a) => a.energy <= cap && a.fits(q, T) && (!['toss_up', 'from_cap'].includes(a.id) || movable(q)) && (a.id !== 'stick_call' || Math.abs(T.stand(s, [q.x, q.y], { max: 330 }) - s.x) < 230)); const a = choose(list, (x) => FOR[q.type]?.[x.id] ?? ({ toss_up: 3 }[x.id] || 2.2), mem, q.type); until(q, a.energy > 1 ? 1 : 0.5); a.run(s, T, q); spend(mem, a); did.push(a.id); } } else many(kids.slice(0, 8)); for (const q of kids.slice(8)) T.ghost(q).c.k.to(s.t, 1, 0.5); }
  for (const [i, q] of arrows.entries()) { const g = T.ghost(q); g.c.k.to(s.t + i * 0.2, 1, 0.6, 'soft'); } if (arrows.length) { const a = arrows[0]; if (!did.length) { POINT[1].run(s, T, a); did.push('open_palm'); } else s.wait(0.3); }
  const enterEnd = s.t;

  // 3. marks
  for (const [i, m] of (beat.marked || []).entries()) { const q = it(m.id); if (!q) continue; if (m.own && s.t - t0 > Math.max(D, 2) * 0.8) { T.mark(q).c.k.to(s.t, 1, 0.5); touch(s, T, q); did.push(`touch:${q.id}`); } else if (i < 2 && MARK[m.style] && level > 0) { MARK[m.style](s, T, q); did.push(`mark_${m.style}`); mem.log.push(`mark_${m.style}`); } else T.mark(q).c.k.to(s.t, 1, 0.5); }

  // 4. things that act: his hand leads them
  const moves = beat.moves || []; const marksEnd = s.t; if (moves.length && B.moveTime && !(T.quiet && moves.every((m) => !m.to && !m.partner))) { const [m0, m1] = B.moveTime(marksEnd - t0); const M = moves.filter((m) => !m.partner).slice(0, 3); for (const m of M) { const a = t0 + m0 + (m1 - m0) * m.t0; const b = t0 + m0 + (m1 - m0) * m.t1; if (a > s.t) s.wait(a - s.t - 0.1 > 0 ? a - s.t - 0.1 : 0); if (b - s.t > 0.25) follow(s, T, m.id, b - s.t); } did.push('follow'); mem.log.push('follow'); }

  // 5. nothing came, was marked or moved: talk about the thing the step points at
  const upd = (beat.updated || []).map(it).filter(Boolean);
  if (!did.length || (upd.length && !tops.length && !kids.length && !(beat.marked || []).length && !did.includes('follow'))) {
    const q = upd[0] || T.focus; const strong = cues.find((c) => c.k >= 2.5 && !used.has(c));
    if (q && (upd.length || !strong || D > 3.4)) { const list = only(POINT.filter((a) => a.energy <= Math.max(1, cap) && a.fits(q, T)), T); const a = choose(list, (x) => ({ stick_tap: 3, open_palm: 2.4, step_and_look: 2, knock: 2.6, magnify: 2.2 }[x.id] || 1), mem, 'point'); a.run(s, T, q); spend(mem, a); did.push(a.id); }
  }
  if (T.stick) dropStick(s, T);

  // 6. his hands say the words
  clearWay(s, T); speak(s, T, beat, mem, { t0, D, level, did, cues, used });
  // 7. still: he looks at the thing, then at the class, and lets them read
  s.look(T.focus ? [T.focus.x, T.focus.y, 20] : 'class', { dt: 0.1 }); s.look('class', { dt: 1.1 }); s.mood(lead >= 1 ? 'proud' : 'happy');
  mem.heat *= 0.8; mem.picks.push({ i: mem.i, did: [...did], cap }); void n0;
  return { did, end: s.t, enterEnd, marksEnd, talk: D };
}
const STOP = /^(من|في|على|الي|عن|هذا|هذي|كل|هو|هي|مع|او|ثم|انا|اللي|بين|عند|the|and|for)$/;
/** When his words name a thing: 0..1 of the sentence, or null. */
export function mention(say, text) {
  const want = String(text || '').split(/[\s:،,()]+/).map(norm).map((w) => w.replace(/^ال/, '')).filter((w) => w.length > 1 && !STOP.test(w)).slice(0, 3); if (!want.length) return null;
  const words = String(say || '').split(/\s+/).filter(Boolean); const total = words.reduce((m, w) => m + w.length + 1, 0) || 1; let c = 0; const at = []; for (const raw of words) { const w = norm(raw); at.push([c / total, w, w.replace(/^[وفبلك]*(ال)?/, '')]); c += raw.length + 1; }
  for (const q of want) for (const [f, w, bare] of at) if (w === q || bare === q || (q.length > 3 && bare.startsWith(q))) return f; return null;
}
/**
 * The things on the board his words name, with the moment each is named: he points at a thing as he says it.
 * A word that stands on the board twice is only pointed at where the step is talking (its focus).
 */
export function named(say, items, { skip = new Set(), focus = null } = {}) {
  const W = words(say); const hits = []; const seen = new Map(); const bare = (text) => words(text).map((x) => x.b).filter((b) => !STOP.test(b) && (b.length > 1 || /\d/.test(b))); const here = (q) => focus && (q.id === focus.id || q.in === focus.id || (q.in && q.in === focus.in && focus.type !== 'word'));
  for (const q of items.values()) {
    if (q.type === 'arrow' || q.type === 'title') continue; const want = bare(q.text || ''); if (!want.length || want.length > 4) continue; const exact = q.type === 'word'; const key = want.join(' '); seen.set(key, (seen.get(key) || 0) + 1); if (skip.has(q.id)) continue; const found = want.map((b) => W.findIndex((x) => x.b === b || (!exact && b.length > 3 && x.b.length > 3 && !x.num && (x.b.startsWith(b) || b.startsWith(x.b))))); if (found.some((x) => x < 0)) continue;
    const a = Math.min(...found); const b = Math.max(...found); if (b - a > want.length + 3) continue; if (want.length === 1 && /^\d$/.test(want[0])) continue; hits.push({ q, i: a, at: W[a].at, n: want.length, key });
  }
  const fresh = [...skip].some((id) => { const q = items.get(id); return q && !q.in && bare(q.text || '').some((b) => hits.some((h) => h.key.split(' ').includes(b))); }); // the new card says the same word: he stays with the new one
  return hits.filter((h) => (seen.get(h.key) < 2 || here(h.q)) && !(fresh && h.n < 2) && !hits.some((o) => o !== h && Math.abs(o.i - h.i) < 2 && (o.n > h.n || (o.n === h.n && here(o.q) && !here(h.q))))).sort((a, b) => a.at - b.at);
}
/** A meaning where a line has one, the thing itself when he names it, small open hands at the turns; on time or not at all. */
function speak(s, T, beat, mem, { t0, D, level, did, cues = sense(beat.say), used = new Set() }) {
  const most = level === 1 ? 1 : D > 7.5 ? 3 : D > 3.6 ? 2 : 1; const free = near(s, T); const tEnd = t0 + D; const from = s.t; mem.saidAt ??= new Map(); const cand = [];
  const ago = (g) => { const i = mem.saidAt.get(g); return i === undefined ? 99 : mem.i - i; };
  for (const c of cues) { if (used.has(c) || c.k < 1.1) continue; if (T.quiet && !QUIET_SAY.has(c.g)) continue; if (ago(c.g) < (c.k >= 3 ? 1 : c.k >= 2.4 ? 3 : 6)) continue; cand.push({ at: t0 + c.at * D - 0.1, k: c.k - (ago(c.g) < 2 ? 0.5 : 0), c }); }
  const skip = new Set([...(beat.added || []), ...(beat.marked || []).map((m) => m.id), ...(beat.moves || []).map((m) => m.id)]); if (level > 1 && T.items.size && !T.items.has('busy')) { const L = named(beat.say, T.items, { skip, focus: T.focus }).filter((h, i, A) => !i || h.q !== A[i - 1].q); if (L.length > 1) cand.push({ at: t0 + L[0].at * D - 0.35, k: 2.85, run: L.slice(0, 5).map((h) => ({ q: h.q, at: t0 + h.at * D - 0.3 })) }); else if (L.length) cand.push({ at: t0 + L[0].at * D - 0.35, k: 2.75, q: L[0].q }); }
  const spoke = did.some((d) => /^(say_|mark_|touch|follow|write_it)/.test(d)); const reveal = Boolean(beat.ask); if (level > 1 && !(beat.marked || []).length) { const L = (beat.added || []).map((id) => T.items.get(id)).filter((q) => q && q.type !== 'title' && q.type !== 'arrow'); const kid = L.filter((q) => q.in); const q = kid.length === 1 ? kid[0] : L.length < 3 ? L.at(-1) : null; if (q && (reveal || !spoke || mem.i - (mem.lastShow ?? -9) > 1)) cand.push({ at: Math.max(from + (reveal ? 0.15 : 0.4), t0 + D * (reveal ? 0.3 : 0.5)), k: reveal ? 2.9 : 1.7, q, must: reveal || !spoke }); } // time left: he shows what just came
  if (T.focus && T.focus.id !== 'busy' && !skip.has(T.focus.id) && !did.length) cand.push({ at: t0 + D * 0.25, k: 1.9, q: T.focus });
  const plan = []; for (const x of cand.filter((x) => x.at > from - (x.k >= 2.9 ? 1.4 : 0.8) && (x.at < tEnd - 0.1 || (x.must && x.at < tEnd + 0.8))).sort((a, b) => b.k - a.k || a.at - b.at)) { if (plan.length >= most) break; const end = (q) => (q.run ? q.run.at(-1).at + 0.5 : q.at); if (plan.some((q) => (x.at < end(q) + 1.35 && end(x) > q.at - 1.35) || (q.c && x.c && q.c.g === x.c.g) || (q.q && q.q === x.q))) continue; plan.push(x); }
  if (level > 1) for (const q of clauses(beat.say)) { const want = t0 + 0.1 + q * D; if (want < from + 0.15 || want > tEnd - 0.7 || plan.some((x) => Math.abs(x.at - want) < 1.6)) continue; plan.push({ at: want }); }
  plan.sort((a, b) => a.at - b.at);
  for (const q of plan) {
    if (q.at > s.t) s.wait(q.at - s.t); else if (s.t - q.at > 1.7) continue; if (T.stick && !q.q && !q.run) dropStick(s, T);
    if (q.c?.g === 'inspect') { const f = T.focus || T.items.get((beat.added || [])[0]); if (f) { POINT.find((x) => x.id === 'magnify').run(s, T, f); did.push('magnify'); mem.log.push('magnify'); } }
    else if (q.c) { const n = q.c.n ?? (q.c.g === 'slope' && /(سالب|ننزل|نازل|ينزل|تنزل)/.test(plain(beat.say)) ? -1 : undefined); SAY[q.c.g](s, free, n); did.push(`say_${q.c.g}`); mem.log.push(`say_${q.c.g}`); mem.saidAt.set(q.c.g, mem.i); mem.said.push(q.c.g); mem.said = mem.said.slice(-6); s.wait(0.2); }
    else if (q.run) { for (const h of q.run) { if (h.at > s.t) s.wait(h.at - s.t); touch(s, T, h.q, true); did.push(`touch:${h.q.id}`); mem.log.push('touch'); } }
    else if (q.q) { if ((beat.added || []).includes(q.q.id)) mem.lastShow = mem.i; mem.touchI = (mem.touchI ?? -1) + 1; touch(s, T, q.q, false, [0, 1, 2][mem.touchI % 3]); did.push(`touch:${q.q.id}`); mem.log.push('touch'); }
    else { mem.talkI = (mem.talkI ?? 0) + 1; TALK[mem.talkI % TALK.length](s, free, T); }
  }
  if (T.stick) dropStick(s, T);
}
const near = (s, T) => (T.side < 0 ? 'L' : 'R');
/** Off the things the class reads: he steps to the nearest clear place, his own side first. */
function clearWay(s, T) { s.straight(0.3, { async: true }); if (T.over(s.x) < 160 && Math.abs(s.x) <= Math.abs(T.home) + 6) { s.face(-T.side * 0.18, 0.3); return; } let best = T.home; let top = 1e9; const lim = Math.abs(T.home); for (let x = -lim; x <= lim; x += 20) { const v = T.over(x) / 14 + Math.abs(x - s.x) * 0.3 + Math.abs(x - T.home) * 0.05; if (v < top) { top = v; best = x; } } s.walk(best, { v: Math.abs(best - s.x) > 220 ? 'scurry' : 'go', face: -T.side * 0.18 }); }

/** What the whole explanation is about, for its mood: its title and what it opens with. */
export const aboutOf = (scene) => [scene?.title, scene?.question, scene?.beats?.[0]?.say].filter(Boolean).join(' — ');
/** Something sad or sacred: in this line, or what the whole explanation is about. */
function isQuiet(B, mem, say) { if (mem.quiet === undefined || B.about !== mem.about) { mem.about = B.about; mem.quiet = mood(B.about) !== null; } return mem.quiet || mood(say) !== null; }

/** The class is being asked: he asks and really waits (seconds: how long they have). */
export function planAsk(s, B, mem, seconds = 7) {
  if (B.stay) s.straight(0.3, { async: true });
  const T = context(s, B); T.focus = B.beat?.point ? B.items.get(B.beat.point) : null; if ((B.level ?? 2) <= 0) return { did: [] }; T.quiet = isQuiet(B, mem, B.beat?.ask); mem.askI = (mem.askI ?? -1) + 1; const list = only(ASK, T); const want = askKind(B.beat?.ask); const a = list.find((x) => x.id === want && mem.lastAsk !== x.id) || list[(mem.askI + (B.seed || 0)) % list.length]; mem.lastAsk = a.id; if (!B.stay && Math.abs(s.x - T.home) > 40) s.walk(T.home, { v: Math.abs(s.x - T.home) > 170 ? 'scurry' : 'go', face: 0 }); // the question stands in the middle: he waits at his own place
  const did = []; if (!B.stay && /(شوفوا|طالعوا|انظروا|لاحظوا|الجدول|الرسم|الخريطه|الصوره|الشكل|look at)/.test(plain(B.beat?.ask || ''))) { const big = [...B.items.values()].filter((q) => !q.in && !['title', 'arrow', 'label'].includes(q.type)); const q = T.focus || big.at(-1); if (q) { POINT.find((x) => x.id === 'open_palm').run(s, T, q); did.push('open_palm'); } }
  s.wait(0.05); a.run(s, T); mem.log.push(a.id); mem.picks.push({ i: mem.i + 1, did: [...did, a.id], ask: true }); void seconds; return { did: [...did, a.id], end: s.t };
}

// ------------------------------------------------------------------ the answer gets his pen
/**
 * Where an explanation reaches its result and nobody marked it, he marks it himself: a circle round a short
 * result, a line under a long one. The answer to each question he asked, and the last result of all (3 at most).
 * Works on a built scene (core/stage-script.js); the scene it returns is a new one.
 */
export function crownAnswers(scene) {
  const beats = scene?.beats || []; if (!beats.length || scene.kind && scene.kind !== 'stage') return scene; const put = new Map(); const ok = (e) => { const x = plain(e?.text || '').trim(); return e && ['math', 'note', 'label'].includes(e.type) && x.length < 34 && (/[=≈]\s*[-−]?[\d.,٫/س ]*\d/.test(x) || /^[-−]?\d[\d.,٫/]*\s*\S{0,8}$/.test(x)); };
  const res = (i) => { const b = beats[i]; if (b.act || (b.marked || []).length || beats.slice(0, i + 1).some((x) => (x.marked || []).length && x === beats[i - 1])) return null; const L = [...(b.added || []), ...(b.updated || [])].map((id) => b.state.objs[id]).filter(ok); return L.length === 1 && (isAnswer(b.say) || b.ask) ? L[0] : null; };
  let last = -1; for (let i = beats.length - 1; i >= Math.max(1, beats.length - 3); i -= 1) if (res(i)) { last = i; break; } if (last >= 0) put.set(last, res(last)); for (let i = 1; i < beats.length && put.size < 3; i += 1) if (beats[i].ask && !put.has(i) && !put.has(i - 1) && !put.has(i + 1)) { const e = res(i); if (e) put.set(i, e); }
  if (!put.size) return scene; const out = beats.map((b) => ({ ...b, state: { ...b.state, marks: { ...b.state.marks } } }));
  for (const [i, e] of put) { const style = String(e.text).replace(/\s/g, '').length <= 9 ? 'circle' : 'underline'; out[i].marked = [...(out[i].marked || []), { id: e.id, style, own: true }]; for (let j = i; j < out.length && out[j].state.order.includes(e.id); j += 1) { if (out[j].state.marks[e.id] && j > i) break; out[j].state.marks[e.id] = style; } }
  return { ...scene, beats: out };
}

// ------------------------------------------------------------------ the card's other scenes (bread, dates, the scale, the number line…)
/** The picture moves by itself there: he presents it, points at the busy place, says it with his hands, cheers at the end. */
export function planScene(s, B, mem) {
  mem.i += 1; const { beat } = B; const level = B.level ?? 2; const t0 = s.t; const T = context(s, B); const D = sayTime(beat.say); const did = []; if (level <= 0) return { did, end: t0 }; s.look('class'); if (mem.i === 0 && Math.abs(s.x) > Math.abs(T.home) + 4) s.walk(T.home, { v: 'scurry', face: -T.side * 0.2 });
  const p = T.live(); const it = { id: 'busy', type: 'card', x: p[0], y: p[1], w: 90, h: 70, text: '', solid: false }; T.items.set('busy', it); T.focus = it; const end = B.index >= B.beats - 1 && B.beats > 1; const anim = String(beat.anim || '');
  if (end || /celebrate|clap|dance|cheer/.test(anim)) { const a = CHEER[(mem.cheer = (mem.cheer ?? (B.seed || 0)) + 1) % CHEER.length]; a.run(s, T); did.push(a.id); mem.log.push(a.id); }
  else if (/think/.test(anim)) { SAY.think(s, near(s, T)); did.push('say_think'); s.wait(0.2); }
  else { const list = [SCENE_LEAD, ...POINT.filter((a) => ['open_palm', 'stick_tap'].includes(a.id))]; const a = choose(list, (x) => ({ lead: 3, open_palm: 2.6, stick_tap: mem.i % 3 === 2 ? 4 : 1.4 }[x.id]), mem, 'scene'); T.stand = () => T.home; a.run(s, T, it); spend(mem, a); did.push(a.id); if (T.stick) dropStick(s, T); }
  speak(s, T, beat, mem, { t0, D, level, did }); s.look([p[0], p[1], 20], { dt: 0.1 }); s.look('class', { dt: 1 }); mem.picks.push({ i: mem.i, did: [...did] }); return { did, end: s.t };
}
/** His open hand goes along with the picture while it moves. */
const SCENE_LEAD = { id: 'lead', ar: 'يمشّي يده مع الحركة', energy: 1, fits: () => true, run(s, T, it) { follow(s, T, it.id, 1.6); } };
export const CHEER = [
  { id: 'cheer_jump', ar: 'ينط ويرفع يدينه', run(s) { s.look('class').mood('laugh'); s.jump({ h: 44 }); s.mood('proud'); s.rest('B', 0.4); } },
  { id: 'cheer_clap', ar: 'يصفق للصف', run(s) { s.look('class').mood('laugh'); s.reach('B', { R: { chest: [-26, 24, 56] }, L: { chest: [26, 24, 56] } }, { d: 0.22, shape: 'flat' }); for (let i = 0; i < 4; i += 1) { s.hand.R.p.to(s.t, { chest: [-6, 26, 60] }, 0.08, 'in').to(s.t + 0.09, { chest: [-24, 24, 56] }, 0.1); s.hand.L.p.to(s.t, { chest: [6, 26, 60] }, 0.08, 'in').to(s.t + 0.09, { chest: [24, 24, 56] }, 0.1); s.sfx('crack', 0.08); s.c.hip.bump(s.t, 0.18, 3); s.wait(0.2); } s.mood('proud'); s.rest('B', 0.4); s.wait(0.2); } },
  { id: 'cheer_thumbs', ar: 'يرفع إبهامينه', run(s) { s.look('class').mood('proud'); s.c.hip.to(s.t, 8, 0.14).to(s.t + 0.15, 0, 0.16, 'back'); s.wait(0.12); s.reach('B', { R: { chest: [-52, 40, 48] }, L: { chest: [52, 40, 48] } }, { d: 0.2, shape: 'thumb', fingers: [0, 0.2, 1], e: 'back' }); s.nod(2); s.wait(0.8); s.rest('B', 0.4); } },
  { id: 'cheer_bow', ar: 'ينحني ويده على صدره', run(s) { s.look('class').mood('happy'); s.reach('R', { chest: [8, 6, 40] }, { d: 0.26, shape: 'flat' }); s.pose({ bow: 0.36 }, 0.36); s.wait(0.25); s.pose({ bow: 0 }, 0.36); s.rest('B', 0.36); } },
];
