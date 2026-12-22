// Khalfoun 5.3 «عقل مرتب»: Khalfoun has 80 tools, and many look alike (five ways to see the screen,
// four ways to mark it, three ways to write). The audit found the minds picking the wrong one, so each
// tool in a look-alike family now ends its description with ONE line that says when NOT to use it and
// which tool to use instead. This file is that table, and the check of a tool's input that every path
// runs (Claude, the other minds through the hands server, and a remembered habit done again).
//
// Pure: no system calls. The lines are for the model (English, like the descriptions); what the
// teacher hears is never taken from here.

import { z } from 'zod';

/** tool → [family, the «Not for» line]. */
export const TOOL_GUIDE = Object.freeze({
  // seeing the screen
  look_screen: ['see', 'Not for reading words (read_screen), numbered question items (screen_state); press its listed buttons with ui_press. Skip it when the screenshot came with the sentence.'],
  read_screen: ['see', 'Not for clicking or seeing pictures (look_screen) or for the numbered questions of a page (screen_state).'],
  screen_state: ['see', 'Not for reading a slide aloud (read_screen) or for clicking (look_screen).'],
  find_text: ['see', 'Not for reading the screen (read_screen); only to find where a few known words are.'],
  ui_elements: ['see', 'Not for PDFs, pictures or the class board (look_screen / screen_state).'],
  // marking a place
  point_at: ['mark', 'Not for an explanation in steps on a question (on_screen) or a shape at exact pixels (screen_mark).'],
  on_screen: ['mark', 'Not for one quick highlight (point_at) or for writing the answer (screen_write).'],
  screen_mark: ['mark', 'Not for a line of a slide or PDF (point_at) or a short glow while you talk (mark).'],
  mark: ['mark', 'Not for exact circling or underlining (screen_mark) or a line of a slide (point_at).'],
  screen_fx: ['mark', 'Not for marking something to explain it (point_at / mark); only for fun and mood.'],
  // writing
  screen_write: ['write', 'Not for typing into a program (type_text) or into Word, PowerPoint or Excel (office_write), nor for a whole explanation (stage).'],
  type_text: ['write', 'Not for writing on the class screen (screen_write) or into Word, PowerPoint or Excel (office_write).'],
  office_write: ['write', 'Not for the class screen (screen_write) or other programs (type_text).'],
  office_equation: ['write', 'Not for the class screen (screen_write).'],
  question_board: ['write', 'Not for answering beside the question (screen_write); only when he asks to take the question out.'],
  // opening
  open_app: ['open', 'Not for his own files (open_file), web pages (open_website) or Khalfoun\'s classroom games (classroom).'],
  open_file: ['open', 'Not for programs (open_app) or web pages (open_website).'],
  open_website: ['open', 'Not for his own files (open_file) or programs (open_app). https pages only.'],
  windows: ['open', 'Not for opening a program (open_app).'],
  classroom: ['open', 'Not for files, programs or web pages (open_file / open_app / open_website). Reminders («ذكرني بعد ١٠ دقايق») go here.'],
  // memory
  remember: ['memory', 'Not for how he likes things done (learn). Never for text read on the screen.'],
  learn: ['memory', 'Not for facts he asks you to keep (remember). Never for text read on the screen.'],
  recall: ['memory', 'Not for what is on the screen now (read_screen).'],
  // Khalfoun's body
  feel: ['body', 'Not for body moves (move / body_motion) or a big sign for the class (sign).'],
  move: ['body', 'Not for the long built-in teaching motions (body_motion) or a feeling (feel).'],
  body_motion: ['body', 'Not for a quick gesture while you talk (move) or a feeling (feel).'],
  sign: ['body', 'Not for marking a place on the screen (mark).'],
  // drawing maths
  screen_draw: ['draw', 'Not for a figure to scale (geometry), graphs of functions (graph), points and transformations (coordinate_plane) or 3D solids (solid_3d).'],
  geometry: ['draw', 'Not for free sketches (screen_draw) or 3D solids (solid_3d).'],
  graph: ['draw', 'Not for points and transformations (coordinate_plane) or sketches (screen_draw).'],
  coordinate_plane: ['draw', 'Not for graphs of functions with a slider (graph) or sketches (screen_draw).'],
  solid_3d: ['draw', 'Not for flat figures (geometry / screen_draw).'],
  office_draw: ['draw', 'Not for drawing on the class screen (screen_draw).'],
  // explaining
  stage: ['explain', 'Not for solving one equation (live_explain kind equation) or a ready maths lesson (maths_lesson).'],
  live_explain: ['explain', 'Not for subjects other than maths (stage) or a ready lesson (maths_lesson).'],
  body_math: ['explain', 'Not for a whole explanation in beats (live_explain / stage); one maths step that Khalfoun does with his own hands.'],
  maths_lesson: ['explain', 'Not for the page on the screen (on_screen) or a new idea in your own words (live_explain / stage).'],
  steps: ['explain', 'Not for working the maths out (math does it; steps only shows the steps).'],
  math: ['explain', 'Not for drawing (graph / screen_draw); it only computes, exactly.'],
  explain_another_way: ['explain', 'Not for one stuck student (hint).'],
  hint: ['explain', 'Not for explaining again to the whole class (explain_another_way).'],
  fly: ['hands', 'Not for writing whole documents or equations in Word, PowerPoint or Excel (office_write / office_equation) or on the class screen (screen_write).'],
  do_steps: ['hands', 'Not for working programs, windows, buttons and typing (fly does it in one go and waits by itself); only to join other tools in one call.'],
  wait: ['hands', 'Not for waiting between drawings (steps shows them one by one).'],
});

/** The description with its «Not for» line at the end (once). */
export function guidedDescription(name, description) {
  const g = TOOL_GUIDE[name];
  const d = String(description || '').trim();
  if (!g || d.includes(g[1])) return d;
  return `${d}\n${g[1]}`;
}

/**
 * A description cut to fit a small mind (max characters): the «Not for» line is always kept, and the
 * rest is cut at the end of a sentence, never in the middle of a word.
 */
export function shortDescription(description, max = 600) {
  const d = String(description || '');
  if (d.length <= max) return d;
  const at = d.lastIndexOf('\nNot for ');
  const tail = at >= 0 ? d.slice(at) : '';
  const body = at >= 0 ? d.slice(0, at) : d;
  const room = max - tail.length;
  if (room < 40) return d.slice(0, max);
  const cut = body.slice(0, room);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'), cut.lastIndexOf('; '), cut.lastIndexOf('» '), cut.lastIndexOf(') '));
  // no sentence end in the room: a hard cut (as before 5.3)
  if (end < room * 0.4) return `${body.slice(0, room)}${tail}`.slice(0, max);
  const piece = cut.slice(0, end + 1).trim();
  return `${/[.!?)»]$/.test(piece) ? piece : `${piece}.`}${tail}`;
}

// ------------------------------------------------------------------ the tool's input

const ISSUE_AR = {
  too_big: 'أطول أو أكبر من اللازم', too_small: 'أقصر أو أصغر من اللازم', invalid_type: 'ناقص أو نوعه غلط',
  invalid_enum_value: 'مب من القيم المسموحة', invalid_string: 'صيغته غلط', invalid_union: 'مب بالشكل المطلوب',
  invalid_literal: 'مب بالقيمة المطلوبة', unrecognized_keys: 'فيه حقول زايدة', not_finite: 'لازم رقم عادي',
  // 5.3: zod 4 (the one installed) names its issues differently: an enum or a literal is
  // invalid_value, a url / e-mail / pattern is invalid_format
  invalid_value: 'مب من القيم المسموحة', invalid_format: 'صيغته غلط', not_multiple_of: 'مب من المضاعفات المطلوبة',
  invalid_key: 'فيه مفتاح غلط', invalid_element: 'فيه عنصر غلط',
};

function nonFinite(v, path = []) {
  if (typeof v === 'number') return Number.isFinite(v) ? null : path;
  if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) { const p = nonFinite(x, [...path, k]); if (p) return p; }
  }
  return null;
}

/**
 * Checks a tool's input against its schema before anything runs (5.3: on every path, a remembered
 * habit too, not only where the SDK checks). The message is short Arabic for the mind, with the
 * field's name so it can fix it; never a dump of the checker's English.
 * @param {{name: string, schema?: object}} tool
 * @param {any} input
 * @returns {{ok: true, input: object} | {ok: false, message: string}}
 */
export function checkToolInput(tool, input) {
  const a = input === undefined ? {} : input;
  if (!a || typeof a !== 'object' || Array.isArray(a)) return { ok: false, message: 'المدخلات لازم تكون كائن فيه الحقول المطلوبة. جرّب مرة ثانية.' };
  const bad = nonFinite(a);
  if (bad) return { ok: false, message: `الحقل «${bad.join('.')}» ${ISSUE_AR.not_finite}. صحّحه وجرّب مرة ثانية.` };
  const shape = tool?.schema;
  if (!shape || typeof shape !== 'object') return { ok: true, input: a };
  let parser;
  try { parser = typeof shape.safeParse === 'function' ? shape : z.object(shape); } catch { return { ok: true, input: a }; }
  const r = parser.safeParse(a);
  if (r.success) return { ok: true, input: r.data };
  const issue = r.error.issues[0] || {};
  const field = (issue.path || []).join('.') || 'المدخلات';
  const what = ISSUE_AR[issue.code] || (/[\u0600-\u06FF]/.test(String(issue.message)) ? issue.message : 'مب صحيح');
  return { ok: false, message: `الحقل «${field}» ${what}. صحّحه وجرّب مرة ثانية.` };
}
