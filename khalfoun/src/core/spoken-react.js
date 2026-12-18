// Khalfoun 4.6 «صوت حي مثل Muse»: the voice answers at once and keeps talking while it works.
//  • The spoken reaction fits what the teacher asked («خلنا نحسبها سوا» for a sum, «أبشر» for a
//    command), not only a general «لحظة…». It is said ~700 ms after he stops talking, only when
//    no real sentence is ready yet.
//  • While Khalfoun works (writes on the screen, opens a file, looks at the screen) and has been
//    quiet for a moment, he says in a few words what he is doing («أكتبها جنب السؤال…»), never
//    twice in a row and never over his own answer.
// The lines live in the reply bank (situations 'voice_react_*' and 'voice_do_*'), so they are made
// ahead in the cloud voice's cache and in the teacher's own voice library, like the waiting phrases.

import { TEMPLATES } from './templates/ar-om.js';
import { pickWaiting } from './waiting-phrases.js';

/** A tool name, mapped to what is said while it runs. Tools not listed are done silently. */
const DOING = {
  write: ['screen_write', 'screen_draw', 'on_screen', 'screen_mark', 'mark', 'office_write', 'office_equation', 'question_board', 'coordinate_plane', 'graph', 'geometry'],
  look: ['look_screen', 'read_screen', 'find_text', 'describe_scene', 'ui_elements'],
  open: ['open_app', 'open_file', 'open_website', 'windows'],
  hands: ['click', 'type_text', 'press_keys', 'drag', 'scroll', 'do_steps', 'ui_press', 'ui_fill', 'press_named', 'move_mouse'],
  prepare: ['lesson_prep', 'quiz_make', 'unit_plan', 'three_levels', 'print_levels', 'school_template', 'office_pdf', 'weekly_report', 'parent_messages', 'slide', 'escape_room'],
};
const GROUP_OF = new Map(Object.entries(DOING).flatMap(([g, names]) => names.map((n) => [n, g])));

/** The quiet before a «what I'm doing» line, and the gap between two of them. */
export const NARRATE_QUIET_MS = 1800;
export const NARRATE_GAP_MS = 7000;

function linesOf(situation) {
  return TEMPLATES.filter((t) => t.s === situation).map((t) => t.t);
}

function pick(list, last, random) {
  const pool = list.length > 1 ? list.filter((l) => l !== last) : list;
  return pool.length ? pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))] : null;
}

/**
 * The spoken reaction for what the teacher asked.
 * @param {string} kind from quickReaction (solve, explain, draw, prepare, command, find, any)
 * @param {string|null} [last] the line said last time (never twice in a row)
 * @returns {string|null}
 */
export function spokenReaction(kind, last = null, random = Math.random) {
  const own = linesOf(`voice_react_${kind}`);
  if (own.length) return pick(own, last, random);
  return pickWaiting(last, random);
}

/** Which «doing» line a tool gets, or null for a tool that is done without words. */
export function doingGroup(toolName) {
  return GROUP_OF.get(String(toolName || '')) || null;
}

/** A short line for what the tool does («أكتبها على الشاشة…»), or null. */
export function narrationFor(toolName, last = null, random = Math.random) {
  const g = doingGroup(toolName);
  return g ? pick(linesOf(`voice_do_${g}`), last, random) : null;
}

/**
 * Whether a «doing» line may be said now: he is not talking, has been quiet a moment, and did not
 * just say one.
 * @param {{now: number, speaking?: boolean, lastTalkAt?: number, lastNarrateAt?: number}} s
 */
export function shouldNarrate({ now, speaking = false, lastTalkAt = 0, lastNarrateAt = 0 }) {
  if (speaking) return false;
  if (now - (lastTalkAt || 0) < NARRATE_QUIET_MS) return false;
  return now - (lastNarrateAt || 0) >= NARRATE_GAP_MS;
}
