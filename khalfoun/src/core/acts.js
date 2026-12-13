// 3.26 «حي»: what Claude writes for his body, never for his voice. Besides the [gesture:…] and
// [look:…] tags (gesture-cues.js), a reply may carry:
//   • a feeling anywhere, not only at the start: «… [laughing] صدق!» → his face changes there;
//   • an action between stars or brackets: «*يحك راسه*», «(يضحك)» → a move, never read aloud;
//   • an emoji: 👍 😂 🤔 😮 👏 🎉 🤷 💡 … → a gesture and a feeling (the emoji stays in the bubble,
//     the voice never says it);
//   • [pause:0.8] → a short silence (dropped from the text; the voice pauses at the comma it leaves).
// Pure: the page plays what comes back at the moment the voice reaches the sentence.

import { extractBodyTags } from './gesture-cues.js';
import { FEELINGS } from './claude-persona.js';

/** Emoji → [gesture or '', feeling or '']. */
export const EMOJI_ACTS = {
  '👍': ['nod', 'happy'], '👌': ['nod', 'happy'], '😂': ['', 'laughing'], '🤣': ['', 'laughing'], '😄': ['', 'happy'],
  '😁': ['', 'happy'], '😊': ['', 'happy'], '🙂': ['', 'calm'], '🤔': ['think', 'thinking'], '😮': ['', 'surprised'],
  '😲': ['', 'surprised'], '🤯': ['', 'surprised'], '👏': ['celebrate', 'proud'], '🎉': ['celebrate', 'excited'],
  '🥳': ['celebrate', 'excited'], '🤷': ['shrug', 'curious'], '💡': ['present', 'excited'], '👋': ['welcome', 'happy'],
  '🙏': ['', 'love'], '❤️': ['', 'love'], '😅': ['', 'shy'], '😳': ['', 'shy'], '😢': ['', 'sad'], '😔': ['', 'sorry'],
  '😴': ['', 'tired'], '🥱': ['', 'tired'], '✋': ['wait', ''], '☝️': ['count_1', ''], '👉': ['point', ''], '💪': ['', 'proud'],
};

/** Action words (normalised Arabic, no tashkeel) → the move the 2D/3D animator plays. */
const ACTION_MOVES = [
  [/يضحك|ضحك|يقهقه|ههه/, 'laugh', 'laughing'],
  [/يبتسم|ابتسام/, '', 'happy'],
  [/يفكر|تفكير|يتامل/, 'think', 'thinking'],
  [/يحك\s*راس|يحك\s*رأس/, 'scratch', 'thinking'],
  [/يصفق|تصفيق/, 'clap', 'proud'],
  [/يرقص|يتراقص/, 'dance', 'excited'],
  [/ينط|يقفز|يتنطط/, 'jump', 'excited'],
  [/يلوح|يأشر|يأشّر|يسلم/, 'wave', 'happy'],
  [/يهز\s*راس|يهز\s*رأس|يومي/, 'nod', 'calm'],
  [/يتنهد|تنهيد/, 'tired', 'tired'],
  [/يتثاوب/, 'yawn', 'tired'],
  [/يستحي|مستحي|يخجل/, 'shy', 'shy'],
  [/يتفاجا|يتفاجأ|منصدم|مندهش/, 'amazed', 'surprised'],
  [/يغمز/, 'wink', 'happy'],
  [/يكتب/, 'write', 'focused'],
  [/يشرب/, 'coffee', 'calm'],
];

const EMOJI_RE = /(?:❤️|☝️|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]️?)/gu;
// a short action: 1–4 words between * * or ( ), Arabic only, so «(س + ٣)» or «(مثلاً)» stays maths/text
const STAR_RE = /\*\s*([ء-ي٠-٩ ]{2,30}?)\s*\*/g;
const PAREN_RE = /[(（]\s*([ء-ي ]{2,30}?)\s*[)）]/g;
const FEELING_RE = /\[\s*([a-z]+)\s*\]/gi;
const PAUSE_RE = /\[\s*pause\s*:\s*\d+(?:\.\d+)?\s*\]/gi;

const strip = (s) => String(s || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').trim();

/** «يحك راسه» → {move, feeling} when it reads as an action, else null. */
export function actionOf(words) {
  const w = strip(words);
  if (!w || w.split(/\s+/).length > 4) return null;
  for (const [re, move, feeling] of ACTION_MOVES) if (re.test(w)) return { move, feeling };
  return null;
}

/**
 * One sentence of a reply → the words to show and say, and what his body does with them.
 * @returns {{text: string, gestures: string[], looks: string[], feelings: string[], moves: string[], pauses: number}}
 */
export function extractActs(raw) {
  const feelings = [];
  const moves = [];
  const extraGestures = [];
  let pauses = 0;
  const addFeeling = (f) => { if (f && FEELINGS.includes(f) && !feelings.includes(f)) feelings.push(f); };
  const addMove = (m) => { if (m && !moves.includes(m)) moves.push(m); };
  let t = String(raw || '');
  t = t.replace(PAUSE_RE, () => { pauses += 1; return '، '; });
  const fromAction = (m, words) => {
    const a = actionOf(words);
    if (!a) return m;
    addMove(a.move);
    addFeeling(a.feeling);
    return ' ';
  };
  t = t.replace(STAR_RE, fromAction).replace(PAREN_RE, fromAction);
  // feelings in brackets anywhere ([gesture:…] / [look:…] have a colon, so they are not caught)
  t = t.replace(FEELING_RE, (m, f) => {
    addFeeling(f.toLowerCase()); // an unknown one is dropped too: a tag is never read aloud
    return ' ';
  });
  for (const e of t.match(EMOJI_RE) || []) {
    const act = EMOJI_ACTS[e] || EMOJI_ACTS[e.replace(/️/g, '')];
    if (!act) continue;
    if (act[0] && !extraGestures.includes(act[0])) extraGestures.push(act[0]);
    addFeeling(act[1]);
  }
  const body = extractBodyTags(t);
  const gestures = [...body.gestures];
  for (const g of extraGestures) if (!gestures.includes(g)) gestures.push(g);
  const text = body.text.replace(/\s*،\s*(?=[.!?؟]|$)/g, '').replace(/^\s*،\s*/, '').replace(/[ \t]{2,}/g, ' ').trim();
  return { text, gestures, looks: body.looks, feelings, moves, pauses };
}
