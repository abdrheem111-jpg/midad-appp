// Khalfoun 3.17: the explanation stage's scene language — a live explanation of ANY lesson.
// Claude (or a built-in lesson) writes small JSON «beats»: a sentence to say, the things to add to
// the stage (from a fixed vocabulary), marks on things already there, the thing Khalfoun points at,
// a gesture and a feeling, and an optional question to the class with a pause. Never raw pixels:
// every place is a named slot, and core/stage-layout.js lays the stage out.
//
// This module is pure: it validates and normalizes beats one by one (a stream may stop anywhere;
// a bad part is dropped, the rest plays), reads beats out of a tool input that is still being
// written (createScriptStream), and turns them into the 3.16 live-explain scene shape
// ({kind: 'stage', beats: [{op, ms, say, anim, emotion, ask, state}]}), so the same card, voice
// controls («كمل / رجع / عيد / أسرع / أبطأ / وقف / سكر») and lesson board play it.

import { findPlace, inRegion } from './stage-maps.js';
import { cleanDo, movesMs, changesPlace, leaves } from './motion-verbs.js';
import { cleanFigure, cleanPart, partOn, mergeOver } from './stage-figures.js';

/** Standalone things. */
export const SOLO = ['title', 'label', 'card', 'icon', 'math', 'note', 'arrow'];
/** Containers → the item type they hold. */
export const CONTAINERS = {
  list: 'item', flow: 'step', cycle: 'step', timeline: 'event', tree: 'node', table: 'row', compare: 'point',
  bars: 'bar', numberline: 'dot', map: 'pin', layers: 'layer', sentence: 'word', figure: 'part',
};
export const ITEMS = [...new Set(Object.values(CONTAINERS))];
export const TYPES = [...SOLO, ...Object.keys(CONTAINERS), ...ITEMS];
/** The container a lone item creates when it comes without one. */
const ITEM_HOME = { item: 'list', step: 'flow', event: 'timeline', node: 'tree', row: 'table', point: 'compare', bar: 'bars', dot: 'numberline', pin: 'map', layer: 'layers', word: 'sentence', part: 'figure' };

export const SLOTS = ['auto', 'top', 'center', 'right', 'left', 'bottom', 'top-right', 'top-left', 'bottom-right', 'bottom-left'];
export const COLORS = ['blue', 'red', 'green', 'orange', 'purple', 'teal', 'pink', 'gold', 'gray', 'brown'];
export const MARKS = ['highlight', 'underline', 'circle', 'glow', 'check', 'cross'];
export const SUBJECTS = ['arabic', 'islamic', 'science', 'geography', 'history', 'social', 'english', 'math', 'other'];
/** The card's badge for each subject (the stage's own title says the lesson). */
export const SUBJECT_NAMES = {
  arabic: '📖 لغتي', islamic: '🕌 التربية الإسلامية', science: '🔬 العلوم', geography: '🗺️ الجغرافيا', history: '⏳ التاريخ',
  social: '🏛️ الدراسات الاجتماعية', english: '🔤 English', math: '➗ الرياضيات', other: '✨ شرح',
};
/** Grammar roles of a sentence's words → their colour (the same everywhere, so the class learns them). */
export const ROLES = {
  verb: 'red', subject: 'blue', object: 'green', particle: 'gray', genitive: 'orange', mubtada: 'teal', khabar: 'pink',
  adjective: 'purple', adverb: 'brown', other: 'gold',
};
export const ROLE_NAMES = { verb: 'فعل', subject: 'فاعل', object: 'مفعول به', particle: 'حرف', genitive: 'اسم مجرور', mubtada: 'مبتدأ', khabar: 'خبر', adjective: 'نعت', adverb: 'ظرف', other: '' };
/** Gestures Khalfoun may make on a beat (all in renderer/animations.js; checked by the tests). */
export const GESTURES = ['point', 'present', 'teacher_point', 'explain_hands', 'count_fingers', 'think', 'idea', 'lightbulb', 'amazed', 'celebrate', 'clap', 'nod',
  'thumbs_up', 'look_up', 'look_down', 'point_up', 'point_down', 'point_left', 'point_right', 'measure', 'read', 'magic', 'wave', 'shrug', 'happy', 'proud', 'write'];
/** Feelings → the bubble's mood. */
const EMOTION = { happy: 'happy', excited: 'excited', proud: 'proud', curious: 'curious', surprised: 'amazed', amazed: 'amazed', calm: 'calm', thinking: 'focused', focused: 'focused', love: 'grateful' };

export const LIMITS = { beats: 30, add: 8, items: 14, say: 220, ask: 120 };

// ------------------------------------------------------------------ small cleaners

const CTRL = /[\u0000-\u001f\u007f‎‏‪-‮⁦-⁩]/g;
/** Plain text for the stage: no control or bidi-override characters, no markup, one line, cut short. */
export function cleanText(v, max = 80) {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  let s = String(v).replace(CTRL, ' ').replace(/[<>]/g, ' ').replace(/[*_`#]+/g, '').replace(/\s+/g, ' ').trim();
  // Quran text is never generated: a verse in its ornate brackets is left out (persona: quote by sura and aya only)
  if (/[﴿﴾]/.test(s)) return '';
  if (Array.from(s).length > max) s = `${Array.from(s).slice(0, max - 1).join('').trim()}…`;
  return s;
}
const ICON = /\p{Extended_Pictographic}/u;
/** One emoji (with its joiners/variation selectors), or ''. */
export function cleanIcon(v) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s || s.length > 12 || !(ICON.test(s) || /^[\u{1F1E6}-\u{1F1FF}]{2}$/u.test(s)) || /[\p{L}\p{N}]/u.test(s.replace(/[\u{1F1E6}-\u{1F1FF}]/gu, ''))) return '';
  return s;
}
const ID = /^[\p{L}\p{N}_-]{1,24}$/u;
const cleanId = (v) => (typeof v === 'string' || typeof v === 'number') && ID.test(String(v).trim()) ? String(v).trim() : '';
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);
/** The text's direction: «ltr» when it starts with a Latin letter (an English word), else «rtl». */
export function dirOf(text) {
  const m = /[A-Za-zÀ-ÖØ-öø-ɏ]|[֐-ࣿיִ-﷿ﹰ-﻿]/.exec(String(text || ''));
  return m && /[A-Za-zÀ-ÖØ-öø-ɏ]/.test(m[0]) ? 'ltr' : 'rtl'; // (× and ÷ are not letters)
}

// ------------------------------------------------------------------ one element

/**
 * The fields of an element of a type, cleaned (unknown fields dropped). Null when it cannot be shown.
 * `ctx` knows the elements so far (ids → elements) for links (arrow, parent, in); note(why) keeps what was left out.
 */
function fieldsOf(type, raw, ctx) {
  const T = (k, max) => cleanText(raw[k], max);
  const e = {};
  switch (type) {
    case 'title': e.text = T('text', 60); if (!e.text) return null; break;
    case 'label': e.text = T('text', 90); e.size = pick(raw.size, ['s', 'm', 'l'], 'm'); if (!e.text) return null; break;
    case 'card': e.text = T('text', 50); e.sub = T('sub', 90); e.icon = cleanIcon(raw.icon); if (!e.text && !e.icon) return null; break;
    case 'icon': e.icon = cleanIcon(raw.icon); e.text = T('text', 30); if (!e.icon) return null; break;
    case 'math': e.text = T('text', 60); if (!e.text) return null; break;
    case 'note': e.text = T('text', 90); if (!e.text) return null; break;
    case 'arrow': {
      e.from = cleanId(raw.from); e.to = cleanId(raw.to); e.text = T('text', 24);
      if (!e.from || !e.to || e.from === e.to || !ctx.has(e.from) || !ctx.has(e.to)) return null;
      break;
    }
    case 'list': case 'flow': case 'cycle': case 'timeline': case 'tree': case 'sentence': e.title = T('title', 40); break;
    case 'table': {
      e.title = T('title', 40);
      e.cols = (Array.isArray(raw.cols) ? raw.cols : []).slice(0, 5).map((c) => cleanText(c, 24));
      if (!e.cols.length) return null; if (e.cols.every((c) => !c)) e.grid = true; // 5.13: no names on top = a plain grid (a net of squares, a times table)
      break;
    }
    case 'compare': e.title = T('title', 40); e.a = T('a', 30); e.b = T('b', 30); if (!e.a || !e.b) return null; break;
    case 'bars': e.title = T('title', 40); e.unit = T('unit', 10); e.max = num(raw.max, 0, 1e9); break;
    case 'numberline': {
      e.min = num(raw.min, -1000, 1000) ?? 0; e.max = num(raw.max, -1000, 1000) ?? 10;
      if (e.max <= e.min) return null;
      e.step = num(raw.step, 0.001, 1000) ?? null;
      if (!e.step || (e.max - e.min) / e.step > 30) e.step = niceStep(e.max - e.min);
      break;
    }
    case 'map': e.region = pick(raw.region, ['oman', 'world'], 'oman'); e.title = T('title', 40); break;
    case 'layers': e.style = pick(raw.style, ['rings', 'bands'], 'rings'); e.title = T('title', 40); break;
    case 'item': e.text = T('text', 70); e.icon = cleanIcon(raw.icon); if (!e.text) return null; break;
    case 'step': e.text = T('text', 36); e.sub = T('sub', 60); e.icon = cleanIcon(raw.icon); if (!e.text && !e.icon) return null; break;
    case 'event': e.when = T('when', 16); e.text = T('text', 50); e.icon = cleanIcon(raw.icon); if (!e.when || !e.text) return null; break;
    case 'node': e.text = T('text', 30); e.sub = T('sub', 50); e.parent = cleanId(raw.parent); if (!e.text) return null; break;
    case 'row': {
      e.cells = (Array.isArray(raw.cells) ? raw.cells : []).slice(0, 5).map((c) => cleanText(c, 30));
      if (!e.cells.length || e.cells.every((c) => !c)) return null;
      break;
    }
    case 'point': e.side = pick(raw.side, ['a', 'b'], null); e.text = T('text', 50); if (!e.side || !e.text) return null; break;
    case 'bar': e.text = T('text', 20); e.value = num(raw.value, 0, 1e9); if (!e.text || e.value === null) return null; break;
    case 'dot': e.at = num(raw.at, -1000, 1000); e.text = T('text', 16); if (e.at === null) return null; break;
    case 'pin': {
      e.place = T('place', 30); e.text = T('text', 30); e.icon = cleanIcon(raw.icon);
      const lon = num(raw.lon, -180, 180); const lat = num(raw.lat, -90, 90);
      if (lon !== null && lat !== null) { e.lon = lon; e.lat = lat; }
      if (!e.place && e.lon === undefined) return null;
      if (!e.text) e.text = e.place;
      break;
    }
    case 'layer': e.text = T('text', 24); e.sub = T('sub', 60); if (!e.text) return null; break;
    case 'word': {
      e.text = T('text', 20); e.tag = T('tag', 60);
      e.role = pick(raw.role, Object.keys(ROLES), null);
      if (!e.text) return null;
      break;
    }
    // 5.13: a drawn maths figure and its named parts (core/stage-figures.js knows the shapes)
    case 'figure': { const f = cleanFigure(raw, (k, max, v) => cleanText(v === undefined ? raw[k] : v, max), ctx.note); if (!f) return null; Object.assign(e, f); break; }
    case 'part': Object.assign(e, cleanPart(raw, T)); break;
    default: return null;
  }
  // how many items the container will hold (so its first items take their final places)
  if (['flow', 'cycle', 'timeline', 'layers', 'list'].includes(type)) { const k = num(raw.slots ?? raw.count, 2, 14); if (k) e.slots = Math.round(k); }
  if (raw.color !== undefined) e.color = pick(raw.color, COLORS, undefined);
  if (e.role && !e.color) e.color = ROLES[e.role];
  for (const k of Object.keys(e)) if (e[k] === '' || e[k] === undefined || e[k] === null) delete e[k];
  return e;
}

/** A round step for a number line from min to max (1, 2, 5, 10…). */
export function niceStep(span) {
  const raw = span / 10;
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  for (const m of [1, 2, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}

/** act: {id: 'op_take_from_both', line: '3x+5=20', …}: only short plain values pass. */
export function cleanAct(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a) || a.verb || typeof a.id !== 'string' || !/^[a-z][a-z0-9_]{3,40}$/.test(a.id)) return null;
  const val = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' ? v.slice(0, 60) : typeof v === 'boolean' ? v : Array.isArray(v) && d < 3 ? v.slice(0, 12).map((x) => val(x, d + 1)).filter((x) => x !== undefined) : undefined);
  const out = { id: a.id }; for (const [k, v] of Object.entries(a).slice(0, 12)) if (k !== 'id' && /^[a-zA-Z][a-zA-Z0-9]{0,15}$/.test(k)) { const x = val(v, 0); if (x !== undefined) out[k] = x; } return out;
}
// ------------------------------------------------------------------ the builder (beat by beat)

/**
 * Builds a stage scene beat by beat. add(raw) → the normalized beat or null (nothing usable).
 * @param {{anims?: Set<string>|string[], calm?: boolean}} [o]
 */
export function createStageBuilder(o = {}) {
  const els = new Map(); // id → element {id, type, in?, at?, near?, ...fields, n (order)}
  const order = []; // visible ids in order
  let marks = {}; // id → style
  let seq = 0; let made = 0;
  const beats = [];
  const dropped = [];
  const gestures = new Set(o.anims ? [...o.anims] : GESTURES);
  const ctx = { has: (id) => els.has(id) && order.includes(id), note: (why) => dropped.push(why) };
  let updatedNow = new Set();
  const newId = (type) => { let id; do { made += 1; id = `${type}${made}`; } while (els.has(id)); return id; };
  const lastHolding = (itemType) => { for (let i = order.length - 1; i >= 0; i -= 1) { const e = els.get(order[i]); if (CONTAINERS[e.type] === itemType) return e; } return null; };
  const itemsOf = (cid) => order.filter((id) => els.get(id).in === cid);

  /** One element from a beat's «add» (or null, with the reason kept). */
  function element(raw, added) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const type = TYPES.includes(raw.type) ? raw.type : null;
    if (!type) { dropped.push(`unknown type ${String(raw.type).slice(0, 20)}`); return null; }
    let id = cleanId(raw.id);
    // the same id again: an update of the same thing (new text or colour)
    if (id && els.has(id)) {
      const old = els.get(id);
      if (old.type !== type) { dropped.push(`id ${id} reused`); return null; }
      const drawn = type === 'figure' || type === 'part';
      const f = fieldsOf(type, drawn ? mergeOver(old, raw) : { ...old, ...raw }, ctx);
      if (!f) return null;
      if (type === 'part') { const on = partOn(els.get(old.in), f, ctx.note); if (!on) return null; f.on = on; }
      const upd = drawn ? { ...Object.fromEntries(['id', 'type', 'n', 'in', 'at', 'near'].filter((k) => old[k] !== undefined).map((k) => [k, old[k]])), ...f } : { ...old, ...f };
      els.set(id, upd);
      if (!order.includes(id)) { order.push(id); return upd; }
      updatedNow.add(id);
      return upd;
    }
    const f = fieldsOf(type, raw, ctx);
    if (!f) { dropped.push(`bad ${type}`); return null; }
    if (!id) id = newId(type);
    const e = { id, type, ...f, n: (seq += 1) };
    if (type === 'pin' && e.lon === undefined && !findPlace('oman', e.place) && !findPlace('world', e.place)) { dropped.push(`pin ${e.place} unknown`); return null; }
    if (ITEMS.includes(type)) {
      let home = cleanId(raw.in);
      const want = ITEM_HOME[type];
      const okHome = (h) => h && els.has(h) && order.includes(h) && CONTAINERS[els.get(h).type] === type;
      if (!okHome(home)) {
        // a lone item joins the last container that holds its kind, or brings one along
        const c = [...added].reverse().find((x) => CONTAINERS[x.type] === type) || lastHolding(type);
        if (c) home = c.id;
        else {
          const cRaw = { type: want };
          if (type === 'pin') cRaw.region = e.lon !== undefined ? (inRegion('oman', e.lon, e.lat) ? 'oman' : 'world') : (findPlace('oman', e.place) ? 'oman' : 'world');
          const cont = element(cRaw, added);
          if (!cont) return null;
          added.push(cont);
          home = cont.id;
        }
      }
      if (itemsOf(home).length >= LIMITS.items) { dropped.push(`${home} full`); return null; }
      e.in = home;
      const c = els.get(home);
      if (type === 'node' && e.parent && !(els.has(e.parent) && els.get(e.parent).in === home)) delete e.parent;
      if (type === 'part') { const on = partOn(c, e, ctx.note); if (!on) return null; e.on = on; }
      if (type === 'row' && c.cols) e.cells = e.cells.slice(0, c.cols.length);
      if (type === 'pin') {
        if (e.lon === undefined) { const at = findPlace(c.region, e.place); if (at) [e.lon, e.lat] = at; }
        if (!inRegion(c.region, e.lon, e.lat)) { dropped.push(`pin ${e.place || ''} not on the ${c.region} map`); return null; }
      }
    } else {
      e.at = pick(raw.at, SLOTS, 'auto');
      const near = cleanId(raw.near);
      if (near && ctx.has(near)) e.near = near;
    }
    els.set(id, e);
    order.push(id);
    return e;
  }

  /** Removes a thing (and what lives in it or points at it) from the stage; returns the ids gone. */
  function takeAway(id) {
    const gone = [id, ...order.filter((x) => els.get(x).in === id || els.get(x).from === id || els.get(x).to === id)];
    const out = [];
    for (const g of gone) { const i = order.indexOf(g); if (i >= 0) { order.splice(i, 1); out.push(g); delete marks[g]; } }
    return out;
  }

  /** A beat's `do`: validated verbs, and the stage changes they make (3.27). */
  function acts(raw, addedIds, removed) {
    if (raw === undefined || raw === null) return [];
    const t = (id) => els.get(id)?.type;
    const ctx2 = {
      has: (id) => els.has(id) && order.includes(id),
      typeOf: t,
      isItem: (id) => ITEMS.includes(t(id)),
      isContainer: (id) => Boolean(CONTAINERS[t(id)]),
      itemType: (id) => CONTAINERS[t(id)],
      itemsOf: (id) => itemsOf(id),
      parentOf: (id) => els.get(id)?.in,
      added: addedIds,
    };
    const { moves, dropped: bad } = cleanDo(raw, ctx2);
    dropped.push(...bad);
    const out = [];
    for (const m of moves) {
      if (m.verb === 'swap') {
        const a = els.get(m.id); const b = els.get(m.to);
        const ia = order.indexOf(m.id); const ib = order.indexOf(m.to);
        order[ia] = m.to; order[ib] = m.id;
        if (a.in || b.in) { els.set(m.id, { ...a, in: b.in }); els.set(m.to, { ...b, in: a.in }); }
        else {
          const nearOf = (x, self, other) => (x.near === self ? other : x.near);
          els.set(m.id, { ...a, at: b.at, near: nearOf(b, m.id, m.to) });
          els.set(m.to, { ...b, at: a.at, near: nearOf(a, m.to, m.id) });
          for (const id of [m.id, m.to]) if (!els.get(id).near) { const e = { ...els.get(id) }; delete e.near; els.set(id, e); }
        }
        out.push(m, { ...m, id: m.to, to: m.id, under: true, partner: true });
        continue;
      }
      if (m.verb === 'move') {
        const e = els.get(m.id);
        if (e.in) {
          if (itemsOf(m.to).length >= LIMITS.items) { dropped.push(`move: ${m.to} full`); continue; }
          els.set(m.id, { ...e, in: m.to });
        } else {
          const ne = { ...e, at: 'auto', near: m.to };
          els.set(m.id, ne);
        }
        // to the end of the reading order: it is placed after the thing it joins
        order.splice(order.indexOf(m.id), 1); order.push(m.id);
        out.push(m);
        continue;
      }
      if (leaves(m)) {
        removed.push(...takeAway(m.id));
        out.push(m);
        continue;
      }
      out.push(m);
    }
    // a «together» partner keeps its slot's window (swap's second half)
    for (let i = 1; i < out.length; i += 1) if (out[i].partner) { out[i].t0 = out[i - 1].t0; out[i].t1 = out[i - 1].t1; }
    return out.filter((m) => !changesPlace(m) || order.includes(m.id));
  }

  function add(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (beats.length >= LIMITS.beats) { dropped.push('too many beats'); return null; }
    const added = [];
    const removed = [];
    updatedNow = new Set();
    // removals first (a beat can clear a part of the stage and draw the next idea)
    for (const id of [].concat(raw.remove || []).map(cleanId).filter(Boolean)) {
      if (id === '*' || !els.has(id)) continue;
      const gone = [id, ...order.filter((x) => els.get(x).in === id || els.get(x).from === id || els.get(x).to === id)];
      for (const g of gone) { const i = order.indexOf(g); if (i >= 0) { order.splice(i, 1); removed.push(g); delete marks[g]; } }
    }
    if (raw.clear === true) { removed.push(...order.splice(0)); marks = {}; }
    const adds = Array.isArray(raw.add) ? raw.add : raw.add && typeof raw.add === 'object' ? [raw.add] : [];
    for (const a of adds.slice(0, LIMITS.add)) { const e = element(a, added); if (e && !added.includes(e) && !updatedNow.has(e.id)) added.push(e); }
    const updated = [...updatedNow];
    // marks on what is on the stage (or comes with this beat)
    const mk = [];
    const mraw = Array.isArray(raw.mark) ? raw.mark : raw.mark ? [raw.mark] : [];
    for (const m of mraw.slice(0, 6)) {
      const id = cleanId(typeof m === 'string' ? m : m?.id);
      const style = typeof m === 'string' ? 'highlight' : pick(m?.style, MARKS, 'highlight');
      if (id && order.includes(id)) { marks = { ...marks, [id]: style }; mk.push({ id, style }); }
    }
    for (const id of [].concat(raw.unmark || []).map(cleanId)) if (marks[id]) { marks = { ...marks }; delete marks[id]; }
    // 3.27 verbs: things act out the idea (and some change the stage: swap, move, merge, exit)
    const live = cleanAct(raw.act); // 5.13: one of his living maths moves with its numbers (checked where it is played)
    const moves = acts(raw.do ?? (live ? null : raw.act), added.map((e) => e.id), removed);
    const say = cleanText(raw.say, LIMITS.say);
    let point = cleanId(raw.point);
    if (point && !order.includes(point)) point = '';
    if (!point && updated.length) point = updated[0];
    if (!point && added.length) point = (added.find((e) => ITEMS.includes(e.type)) || added.find((e) => e.type !== 'arrow' && e.type !== 'title') || added[0]).id;
    if (!point && mk.length) point = mk[0].id;
    if (!point && moves.length) point = (moves.find((m) => !leaves(m) && order.includes(m.id)) || {}).id || '';
    const askRaw = raw.ask;
    const ask = cleanText(typeof askRaw === 'object' && askRaw ? askRaw.q ?? askRaw.text : askRaw, LIMITS.ask);
    const wait = num(typeof askRaw === 'object' && askRaw ? askRaw.wait : raw.wait, 2, 20);
    const g = raw.gesture ?? raw.anim;
    const anim = typeof g === 'string' && gestures.has(g) ? g : (added.length || point ? 'present' : undefined);
    if (!say && !added.length && !updated.length && !mk.length && !removed.length && !ask && !moves.length && !live) return null;
    const hold = num(raw.hold, 0, 8);
    const plainGone = removed.filter((id) => !moves.some((m) => leaves(m) && m.id === id));
    const base = moves.length && !added.length && !updated.length && !mk.length && !plainGone.length ? 250 : beatMs(added, mk, plainGone, updated);
    const motion = movesMs(moves);
    const beat = {
      op: 'stage',
      ms: Math.min(9000, base + motion),
      say,
      ...(anim ? { anim } : {}),
      emotion: EMOTION[raw.emotion] || undefined,
      ...(ask ? { ask, ...(wait ? { askMs: wait * 1000 } : {}) } : {}),
      ...(hold ? { holdMs: hold * 1000 } : {}),
      ...(point ? { point } : {}),
      ...(live ? { act: live } : {}),
      added: added.map((e) => e.id),
      updated,
      removed,
      marked: mk,
      ...(moves.length ? { moves, motionFrom: motion ? +(base / (base + motion)).toFixed(3) : 1 } : {}),
      state: { order: [...order], marks: { ...marks }, objs: Object.fromEntries(order.map((id) => [id, els.get(id)])), v: beats.length },
    };
    if (!beat.emotion) delete beat.emotion;
    beats.push(beat);
    return beat;
  }

  return {
    add,
    get beats() { return beats; },
    get elements() { return els; },
    get dropped() { return dropped; },
  };
}

/** How long a beat's motion takes at normal speed: things appear one after another. */
export function beatMs(added, marks = [], removed = [], updated = []) {
  const heavy = added.filter((e) => CONTAINERS[e.type] || e.type === 'title').length;
  const ms = 650 + added.length * 420 + heavy * 250 + marks.length * 450 + updated.length * 350 + (removed.length ? 400 : 0);
  return Math.max(900, Math.min(4200, ms));
}

/**
 * A whole script → a live-explain scene. script: {title, subject?, beats: [...]}.
 * @returns {{ok: true, kind: 'stage', title, subject, beats, elements, dropped} | {ok: false, error}}
 */
export function buildStageScene(script, o = {}) {
  if (!script || typeof script !== 'object') return { ok: false, error: 'ما فيه شرح.' };
  const b = createStageBuilder(o);
  for (const raw of (Array.isArray(script.beats) ? script.beats : []).slice(0, LIMITS.beats)) b.add(withTitle(raw, script.title, b));
  if (!b.beats.length) return { ok: false, error: 'الشرح فاضي: ولا خطوة صالحة.' };
  return sceneOf(script, b);
}

/** The script's title goes on the stage with the first beat, unless that beat brings its own. */
export function withTitle(raw, title, b) {
  const text = cleanText(title, 60);
  if (!text || !raw || typeof raw !== 'object' || b.beats.length || [...b.elements.values()].some((e) => e.type === 'title')) return raw;
  const add = Array.isArray(raw.add) ? raw.add : [];
  if (add.some((e) => e?.type === 'title')) return raw;
  return { ...raw, add: [{ type: 'title', text }, ...add] };
}

/** The scene object around a builder (shared by the whole script and the stream). */
export function sceneOf(script, b) {
  return {
    ok: true, kind: 'stage', title: cleanText(script?.title, 60) || 'شرح', subject: pick(script?.subject, SUBJECTS, 'other'),
    beats: b.beats, elements: b.elements, builder: b, get dropped() { return b.dropped; },
  };
}

/** The ids of everything a beat brought or marked, plus their containers (for replay on a click). */
export function beatOfId(scene, id) {
  const beats = scene?.beats || [];
  for (let i = 0; i < beats.length; i += 1) if (beats[i].added?.includes(id) || beats[i].updated?.includes(id) || beats[i].marked?.some((m) => m.id === id)) return i;
  return -1;
}

// ------------------------------------------------------------------ reading a tool input as it streams

/**
 * Reads complete beats out of JSON that is still being written (Claude's tool input streams in
 * pieces: '{"title":"دورة الماء","beats":[{"say":"…","add":[…]},{"say":"…'). Each beat is given
 * once, as soon as its closing brace arrives; a broken beat is skipped.
 * push(chunk) → {title?: string, subject?: string, op?: string, beats: object[]}
 */
export function createScriptStream() {
  let buf = '';
  let i = 0; // scan position
  let inBeats = false; let started = -1; let depth = 0; let str = false; let esc = false;
  let title = null; let subject = null; let op = null;
  let gave = 0; let finished = false;
  const topString = (key) => {
    const m = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(buf.slice(0, buf.includes('"beats"') ? buf.indexOf('"beats"') : buf.length));
    if (!m) return null;
    try { return JSON.parse(`"${m[1]}"`); } catch { return null; }
  };
  return {
    push(chunk) {
      buf += String(chunk || '');
      const out = { beats: [] };
      if (!inBeats && !finished) {
        const k = /"beats"\s*:\s*\[/.exec(buf);
        if (k) { inBeats = true; i = k.index + k[0].length; }
      }
      if (title === null) { const t = topString('title'); if (t !== null) { title = t; out.title = t; } }
      if (subject === null) { const s = topString('subject'); if (s !== null) { subject = s; out.subject = s; } }
      if (op === null) { const s = topString('op'); if (s !== null) { op = s; out.op = s; } }
      if (!inBeats) return out;
      for (; i < buf.length; i += 1) {
        const ch = buf[i];
        if (str) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') str = false; continue; }
        if (ch === '"') { str = true; continue; }
        if (ch === '{') { if (depth === 0) started = i; depth += 1; } else if (ch === '}') {
          depth -= 1;
          if (depth === 0 && started >= 0) {
            try { out.beats.push(JSON.parse(buf.slice(started, i + 1))); gave += 1; } catch { /* a broken beat: skipped */ }
            started = -1;
          }
          if (depth < 0) depth = 0;
        } else if (ch === ']' && depth === 0) { inBeats = false; finished = true; i = buf.length; break; }
      }
      return out;
    },
    get given() { return gave; },
  };
}
