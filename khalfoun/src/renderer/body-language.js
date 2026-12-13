// Sentence-level body language for the page (3.19): when a sentence is said, its gesture plays
// (Claude's [gesture:…] tag, or one chosen from the words) and his eyes go where [look:…] says,
// timed to the moment the voice reaches that sentence. Without a voice, it plays when the
// sentence is shown. On the flat 2D body only tags and the strong gestures play (counting,
// welcome, celebrate, wait), so the old drawing does not become restless.

import { createGestureChooser, isStrongGesture } from '../core/gesture-cues.js';
import { extractActs } from '../core/acts.js';
import { estimateSeconds } from '../core/visemes-ar.js';
import { normalize } from '../core/arabic.js';

const splitSentences = (t) => String(t || '').split(/(?<=[.!?؟…\n])\s*/).map((s) => s.trim()).filter(Boolean);

/**
 * d: { character (the avatar), lookPoint(id) → {x, y}|null, note(text), now() → seconds,
 *      timer(fn, ms) (setTimeout), random,
 *      feel(feeling) (3.26: a feeling written anywhere in the sentence, or an emoji's),
 *      play(move) (3.26: «*يحك راسه*» → the animator's move) }.
 */
export function createBodyLanguage(d) {
  const now = d.now || (() => performance.now() / 1000);
  const timer = d.timer || ((fn, ms) => setTimeout(fn, ms));
  const chooser = createGestureChooser({ random: d.random });
  const pending = []; // tagged sentences waiting for the voice: {key, gestures, looks, at}

  function act(text, tags = {}) {
    const ch = d.character;
    // 3.26: the feeling first (his face turns as the sentence starts), then a written action
    const feeling = (tags.feelings || [])[0];
    if (feeling) d.feel?.(feeling);
    const move = (tags.moves || [])[0];
    if (move && d.play && d.play(move) !== false) { d.note?.(`body: move ${move}`); return; } // the move is the body language here
    const flat = ch.kind === '2d';
    const choice = chooser.choose(text, { tags: tags.gestures || [], now: now() });
    const light = d.level?.() === 'light'; // 3.26 «الحركة: خفيفة»: only what Claude asked for
    if (choice && (choice.why === 'tag' || (!light && (!flat || isStrongGesture(choice.name))))) {
      if (ch.gesture(choice.name)) d.note?.(`body: ${choice.name} (${choice.why})`);
    }
    for (const id of tags.looks || []) {
      if (id === 'class') continue; // the default: his eyes come back to the class on their own
      const p = d.lookPoint?.(id);
      if (p) ch.lookAtPoint(p.x, p.y, { hold: 1.8 });
    }
  }

  return {
    /**
     * A sentence of a reply (Claude's text, maybe with tags). spoken: the voice will say it (its
     * body language then waits for the voice). Returns the text without tags.
     */
    sentence(raw, { spoken = false } = {}) {
      const { text, gestures, looks, feelings, moves } = extractActs(raw);
      if (!text && !gestures.length && !looks.length && !feelings.length && !moves.length) return '';
      if (spoken && text) {
        pending.push({ key: normalize(text), gestures, looks, feelings, moves, at: now() });
        while (pending.length > 12 || (pending[0] && now() - pending[0].at > 60)) pending.shift();
      } else act(text, { gestures, looks, feelings, moves });
      return text;
    },
    /** The voice starts saying a piece (one or more sentences): each one's gesture on its own word. */
    speaking(chunk) {
      let before = '';
      for (const s of splitSentences(chunk)) {
        const key = normalize(s);
        const i = key ? pending.findIndex((p) => p.key && (p.key.includes(key) || key.includes(p.key))) : -1;
        const tags = i >= 0 ? pending.splice(i, 1)[0] : {};
        const delay = Math.min(15000, estimateSeconds(before) * 1000);
        if (delay < 60) act(s, tags); else timer(() => act(s, tags), delay);
        before += ` ${s}`;
      }
    },
    get pending() { return pending.length; },
  };
}
