// Khalfoun 4.9 «شرح أوضح وحركات متنوعة»: a gentle pass over a stage script the brain wrote
// (core/stage-script.js) before it plays, so every explanation keeps the rules that make it clear
// to a class, even when the brain forgets them:
//   • one idea per beat: a long sentence is split into two beats (the picture comes with the first,
//     the second points back at it with a glow), so the class never listens to a paragraph;
//   • every beat moves something: a beat that only talks gets a small motion on the last thing on
//     the board, chosen from a varied list, so the board is never still while he talks;
//   • no motion three times in a row: a verb repeated on three beats is swapped for a cousin;
//   • his body talks too: a beat with no gesture gets one, in turn (explain, point, present, idea),
//     and the last beat closes with a presenting gesture.
// Hand-made catalogue templates are already checked and are not passed through here.
//
// Pure: script in, {script, changes} out; the input is not modified.

import { IN_PLACE } from './motion-verbs.js';

export const LONG_SAY_WORDS = 24;
export const IDLE_VERBS = Object.freeze(['pulse', 'nod', 'wiggle', 'float', 'heartbeat', 'blink', 'bounce', 'wobble']);
export const BEAT_GESTURES = Object.freeze(['explain_hands', 'point', 'present', 'idea']);
const COUSINS = { bounce: 'jump', jump: 'bounce', shake: 'shiver', shiver: 'wiggle', wiggle: 'wobble', wobble: 'nod', pulse: 'heartbeat', heartbeat: 'pulse', spin: 'flip', flip: 'spin', nod: 'blink', blink: 'nod', float: 'grow', zoom: 'tada', tada: 'zoom', grow: 'pulse', shrink: 'pulse' };

const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean);
const visual = (b) => (Array.isArray(b.add) && b.add.length) || (Array.isArray(b.do) && b.do.length) || (Array.isArray(b.mark) && b.mark.length) || (Array.isArray(b.remove) && b.remove.length) || b.clear || Boolean(b.act);
const firstVerb = (b) => (Array.isArray(b.do) && b.do[0] && typeof b.do[0] === 'object' ? b.do[0].verb : null);

/** Splits a long sentence near its middle, at a sentence end or a comma when there is one. */
export function splitSay(say) {
  const w = words(say);
  if (w.length <= LONG_SAY_WORDS) return null;
  const mid = Math.floor(w.length / 2);
  let cut = -1;
  for (let d = 0; d <= mid - 4 && cut < 0; d += 1) {
    for (const i of [mid + d, mid - d]) if (i > 3 && i < w.length - 3 && /[.!؟?،,؛:]$/.test(w[i - 1])) { cut = i; break; }
  }
  if (cut < 0) cut = mid;
  return [w.slice(0, cut).join(' '), w.slice(cut).join(' ')];
}

/** One idea per beat: a beat with a long sentence becomes two (the second points back at what the first brought). */
export function splitBeat(raw) {
  if (!raw || typeof raw !== 'object') return [raw];
  const parts = typeof raw.say === 'string' && !raw.ask ? splitSay(raw.say) : null;
  if (!parts) return [{ ...raw }];
  const back = (Array.isArray(raw.add) ? raw.add : []).map((e) => e && e.id).filter(Boolean).slice(0, 2);
  return [{ ...raw, say: parts[0] }, { say: parts[1], ...(back.length ? { mark: back.map((id) => ({ id, style: 'glow' })) } : {}) }];
}

/**
 * @param {{title?: string, subject?: string, beats: object[]}} script
 * @returns {{script: object, changes: {split: number, moved: number, varied: number, gestures: number}, from: number[]}}
 *   from: which beat of the script each beat came from
 */
export function clarify(script) {
  const changes = { split: 0, moved: 0, varied: 0, gestures: 0 };
  if (!script || !Array.isArray(script.beats)) return { script, changes, from: [] };
  const out = []; const from = [];
  // 1) one idea per beat
  script.beats.forEach((raw, i) => {
    const two = splitBeat(raw);
    for (const b of two) { out.push(b); from.push(i); }
    if (two.length > 1) changes.split += 1;
  });
  // 2) every beat moves something, with varied motions; 3) no verb three times in a row; 4) gestures
  let lastId = null; let idle = 0; let g = 0;
  const recent = [];
  out.forEach((b, i) => {
    if (!b || typeof b !== 'object') return;
    for (const e of Array.isArray(b.add) ? b.add : []) if (e && e.id && !e.in) lastId = String(e.id);
    if (i > 0 && !visual(b) && lastId) {
      b.do = [{ verb: IDLE_VERBS[idle % IDLE_VERBS.length], id: lastId }];
      idle += 1; changes.moved += 1;
    }
    const v = firstVerb(b);
    if (v && recent.length >= 2 && recent[recent.length - 1] === v && recent[recent.length - 2] === v && IN_PLACE.includes(v) && COUSINS[v]) {
      b.do = [{ ...b.do[0], verb: COUSINS[v] }, ...b.do.slice(1)];
      changes.varied += 1;
    }
    recent.push(firstVerb(b));
    if (!b.gesture && typeof b.say === 'string' && b.say.trim()) {
      b.gesture = i === out.length - 1 && out.length > 2 ? 'present' : BEAT_GESTURES[g % BEAT_GESTURES.length];
      g += 1; changes.gestures += 1;
    }
  });
  return { script: { ...script, beats: out }, changes, from };
}

/** One line for the brain about what was tidied (empty when nothing). */
export function clarifyNote(c) {
  const bits = [];
  if (c.split) bits.push(`قسمت ${c.split} جملة طويلة لخطوتين`);
  if (c.moved) bits.push(`حركت شي في ${c.moved} خطوة كانت ساكتة`);
  if (c.varied) bits.push(`نوّعت ${c.varied} حركة مكررة`);
  return bits.length ? ` (للوضوح: ${bits.join('، ')}.)` : '';
}
