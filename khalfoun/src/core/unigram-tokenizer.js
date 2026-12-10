// The SentencePiece «unigram» tokenizer of XLM-RoBERTa models (multilingual-e5-small), read
// from the model's own tokenizer.json, so the meaning model runs with onnxruntime-web alone
// (no transformers.js, which would bring a native onnxruntime). Viterbi over the pieces' log
// probabilities; <s> … </s> around; unknown letters become <unk>. Pure.

const SP = '▁';

export class UnigramTokenizer {
  /** @param {object} json the parsed tokenizer.json */
  constructor(json) {
    const m = json?.model;
    if (!m || m.type !== 'Unigram' || !Array.isArray(m.vocab)) throw new Error('not a unigram tokenizer');
    this.pieces = new Map();
    this.maxLen = 1;
    let min = 0;
    m.vocab.forEach(([piece, score], id) => {
      if (!this.pieces.has(piece)) this.pieces.set(piece, { id, score: Number(score) });
      if (piece.length > this.maxLen) this.maxLen = Math.min(piece.length, 48);
      if (score < min) min = score;
    });
    this.unkId = Number.isInteger(m.unk_id) ? m.unk_id : this.pieces.get('<unk>')?.id ?? 3;
    this.unkScore = min - 10;
    this.bos = this.pieces.get('<s>')?.id ?? 0;
    this.eos = this.pieces.get('</s>')?.id ?? 2;
  }

  /** Best split of one word (already starting with ▁) into piece ids. */
  word(w) {
    const chars = Array.from(w);
    const n = chars.length;
    const best = new Array(n + 1).fill(-Infinity);
    const back = new Array(n + 1);
    best[0] = 0;
    for (let i = 0; i < n; i += 1) {
      if (best[i] === -Infinity) continue;
      let piece = '';
      for (let j = i; j < Math.min(n, i + this.maxLen); j += 1) {
        piece += chars[j];
        const p = this.pieces.get(piece);
        if (p && best[i] + p.score > best[j + 1]) { best[j + 1] = best[i] + p.score; back[j + 1] = { from: i, id: p.id }; }
      }
      // a letter no piece covers: <unk>, so the path always goes on
      if (best[i] + this.unkScore > best[i + 1]) { best[i + 1] = best[i] + this.unkScore; back[i + 1] = { from: i, id: this.unkId }; }
    }
    const ids = [];
    for (let k = n; k > 0; k = back[k].from) ids.push(back[k].id);
    return ids.reverse();
  }

  /** Text → ids with <s> and </s>, at most `max` long. */
  encode(text, { max = 256 } = {}) {
    const clean = String(text || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
    const ids = [this.bos];
    for (const w of clean ? clean.split(' ') : []) {
      for (const id of this.word(SP + w)) { if (ids.length >= max - 1) break; ids.push(id); }
      if (ids.length >= max - 1) break;
    }
    ids.push(this.eos);
    return ids;
  }
}
