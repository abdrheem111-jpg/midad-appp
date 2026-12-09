// Khalfoun 3.13: a reply streamed by the Claude mind is cut into sentences as it arrives, so he
// starts speaking the first one at once instead of waiting for the whole reply.
//   • cut after . ! ? ؟ … once the next character shows the sentence really ended (a space or a
//     new line), and at a new line;
//   • a long «،» clause is cut too (the first one sooner, so he starts early);
//   • never inside a number (3.5), a list marker («1.»), brackets, $maths$ or `code`.
// Pure text, no timers: the page feeds it deltas and says each piece it returns.

const END = new Set(['.', '!', '?', '؟', '…']);
const COMMA = new Set(['،', ',']);
const OPEN = new Set(['(', '[', '{']);
const CLOSE = new Set([')', ']', '}']);
const SPACE = /\s/;
const HAS_WORD = /[\p{L}\p{N}]/u;
// «1.» «١.» «أ.» at the start of a piece: a list marker, not the end of a sentence
const MARKER = /^(?:[\d٠-٩]+|\p{L})\.$/u;

/**
 * @param {{firstClause?: number, clause?: number}} [o] how long a «،» clause must be before it is
 *   cut: the first piece of a reply, then the others
 */
export function createSentenceStream({ firstClause = 70, clause = 160 } = {}) {
  let buf = ''; // the raw text of the blocks streamed so far
  let cut = 0; // how much of buf was already given out
  let given = 0; // pieces given out (the first clause cut comes sooner)

  function scan() {
    const out = [];
    let depth = 0; let math = false; let code = false;
    for (let i = cut; i < buf.length; i += 1) {
      const ch = buf[i];
      if (ch === '`') { code = !code; continue; }
      if (code) continue;
      if (ch === '$') { math = !math; continue; }
      if (math) continue;
      if (OPEN.has(ch)) { depth += 1; continue; }
      if (CLOSE.has(ch)) { depth = Math.max(0, depth - 1); continue; }
      if (depth) continue;
      let end = -1;
      if (ch === '\n') end = i;
      else if (i + 1 < buf.length && SPACE.test(buf[i + 1])) {
        const piece = buf.slice(cut, i + 1).trim();
        if (END.has(ch) && !(ch === '.' && MARKER.test(piece))) end = i + 1;
        else if (COMMA.has(ch) && piece.length >= (given ? clause : firstClause)) end = i + 1;
      }
      if (end < 0) continue;
      const piece = buf.slice(cut, end).trim();
      if (!HAS_WORD.test(piece)) continue; // nothing to say yet: it joins the next piece
      out.push(piece);
      given += 1;
      cut = end;
    }
    return out;
  }

  return {
    /** A new piece of streamed text → the sentences now complete. */
    push(delta) {
      buf += String(delta || '');
      return scan();
    },
    /** Whatever is left (the reply ended). */
    flush() {
      const rest = buf.slice(cut).trim();
      cut = buf.length;
      return rest;
    },
    /**
     * A finished block of text (its deltas came before it): the part of it not said yet. A block
     * that was never streamed is returned whole (paths that do not stream work as before).
     */
    take(full) {
      const text = String(full || '');
      if (!(buf.startsWith(text) || text.startsWith(buf))) { buf = ''; cut = 0; return text.trim(); }
      const rest = cut >= text.length ? '' : text.slice(cut);
      buf = buf.length > text.length ? buf.slice(text.length) : '';
      cut = Math.max(0, cut - text.length);
      return rest.trim();
    },
    /** Forget everything (a new question, «وقف»). */
    reset() { buf = ''; cut = 0; given = 0; },
    get pending() { return buf.slice(cut); },
  };
}
