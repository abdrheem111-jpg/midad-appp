// Sentence-level body language for the page (3.19): when a sentence is said, its gesture plays
// (Claude's [gesture:…] tag, or one chosen from the words) and his eyes go where [look:…] says,
// timed to the moment the voice reaches that sentence. Without a voice, it plays when the
// sentence is shown. On the flat 2D body only tags and the strong gestures play (counting,
// welcome, celebrate, wait), so the old drawing does not become restless.

import { createGestureChooser, extractBodyTags, isStrongGesture } from '../core/gesture-cues.js';
import { estimateSeconds } from '../core/visemes-ar.js';
import { normalize } from '../core/arabic.js';

const splitSentences = (t) => String(t || '').split(/(?<=[.!?؟…\n])\s*/).map((s) => s.trim()).filter(Boolean);

/**
 * d: { character (the avatar), lookPoint(id) → {x, y}|null, note(text), now() → seconds,
 *      timer(fn, ms) (setTimeout), random }.
 */
export function createBodyLanguage(d) {
  const now = d.now || (() => performance.now() / 1000);
  const timer = d.timer || ((fn, ms) => setTimeout(fn, ms));
  const chooser = createGestureChooser({ random: d.random });
  const pending = []; // tagged sentences waiting for the voice: {key, gestures, looks, at}

  function act(text, tags = {}) {
    const ch = d.character;
    const flat = ch.kind === '2d';
    const choice = chooser.choose(text, { tags: tags.gestures || [], now: now() });
    if (choice && (!flat || choice.why === 'tag' || isStrongGesture(choice.name))) {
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
      const { text, gestures, looks } = extractBodyTags(raw);
      if (!text && !gestures.length && !looks.length) return '';
      if (spoken) {
        pending.push({ key: normalize(text), gestures, looks, at: now() });
        while (pending.length > 12 || (pending[0] && now() - pending[0].at > 60)) pending.shift();
      } else act(text, { gestures, looks });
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
