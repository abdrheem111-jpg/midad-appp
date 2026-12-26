// Sentence-level body language for the page (3.19): when a sentence is said, its gesture plays
// (Claude's [gesture:…] tag, or one chosen from the words) and his eyes go where [look:…] says,
// timed to the moment the voice reaches that sentence. Without a voice, it plays when the
// sentence is shown. On the flat 2D body only tags and the strong gestures play (counting,
// welcome, celebrate, wait), so the old drawing does not become restless.

import { createGestureChooser, isStrongGesture } from '../core/gesture-cues.js';
import { extractActs } from '../core/acts.js';
import { estimateSeconds } from '../core/visemes-ar.js';
import { normalize } from '../core/arabic.js';
import { accentsOf } from '../core/accents.js';

const splitSentences = (t) => String(t || '').split(/(?<=[.!?؟…\n])\s*/).map((s) => s.trim()).filter(Boolean);

/**
 * d: { character (the avatar), lookPoint(id) → {x, y}|null, note(text), now() → seconds,
 *      timer(fn, ms) (setTimeout), random,
 *      feel(feeling) (3.26: a feeling written anywhere in the sentence, or an emoji's),
 *      play(move) (3.26: «*يحك راسه*» → the animator's move),
 *      cue(text) (5.7: the talking body's cue for the sentence, timed with its sound),
 *      accent(name) (5.7: a nod/shake/tilt/lean/lift just before a word that matters, core/accents.js) }.
 */
export function createBodyLanguage(d) {
  const now = d.now || (() => performance.now() / 1000);
  const timer = d.timer || ((fn, ms) => setTimeout(fn, ms));
  let quiets = 0; // moves set before the last quiet() are not played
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
    /**
     * The voice starts saying a piece (one or more sentences): each one's gesture on its own word.
     * 5.7: called when the piece really sounds (voice-out's onWindow), with its length (durMs), so
     * the times are stretched to the real voice; and each sentence gets its talking cue and its
     * accents just before the words that matter.
     */
    speaking(chunk, { durMs = 0 } = {}) {
      const sentences = splitSentences(chunk);
      const est = estimateSeconds(sentences.join(' ')) * 1000;
      const k = durMs > 0 && est > 0 ? Math.min(2.2, Math.max(0.45, durMs / est)) : 1;
      const lively = d.level?.() !== 'light';
      const mine = quiets;
      let before = '';
      for (const s of sentences) {
        const key = normalize(s);
        let i = key ? pending.findIndex((p) => p.key && (p.key.includes(key) || key.includes(p.key))) : -1;
        // the voice may say a sentence in other words than were written (numbers read out, a
        // fixed pronunciation): sentences are said in order, so the oldest one waiting is it
        if (i < 0 && pending.length && now() - pending[0].at < 20) i = 0;
        const tags = i >= 0 ? pending.splice(i, 1)[0] : {};
        const delay = Math.min(15000, estimateSeconds(before) * 1000 * k);
        const start = () => { if (mine === quiets) { d.cue?.(s); act(s, tags); } };
        if (delay < 60) start(); else timer(start, delay);
        if (lively && d.accent) {
          for (const a of accentsOf(s)) {
            const at = delay + a.at * 1000 * k;
            if (at < 15000) timer(() => { if (mine === quiets) d.accent(a.name); }, Math.max(0, at));
          }
        }
        before += ` ${s}`;
      }
    },
    /** His voice ended or was stopped: the moves of what was not said are not played (forget: nor kept for later). */
    quiet(forget = false) { quiets += 1; if (forget) pending.length = 0; },
    get pending() { return pending.length; },
  };
}
