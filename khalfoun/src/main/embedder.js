// Khalfoun's «meaning» search (optional): multilingual-e5-small (MIT) on the CPU through
// onnxruntime-web — already shipped for the ear — in the main process. Texts become 384-number
// vectors (mean of the token vectors, unit length); e5 wants «query: » before a question and
// «passage: » before what is stored. The model is downloaded only by the teacher's button
// (main/setup.js EMBED_MODEL); without it the memory searches by words alone.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { UnigramTokenizer } from '../core/unigram-tokenizer.js';

/** Mean of the token vectors where mask is 1, then L2-normalized. */
export function meanPool(data, mask, n, d) {
  const out = new Float32Array(d);
  let count = 0;
  for (let i = 0; i < n; i += 1) {
    if (!mask[i]) continue;
    count += 1;
    for (let k = 0; k < d; k += 1) out[k] += data[i * d + k];
  }
  let norm = 0;
  for (let k = 0; k < d; k += 1) { out[k] /= count || 1; norm += out[k] * out[k]; }
  norm = Math.sqrt(norm) || 1;
  for (let k = 0; k < d; k += 1) out[k] /= norm;
  return out;
}

export class Embedder {
  constructor(ort, session, tokenizer, name = 'e5-small') { this.ort = ort; this.session = session; this.tok = tokenizer; this.name = name; this.queue = Promise.resolve(); }

  /** @param {{ort: object, model: Uint8Array, tokenizer: object, name?: string}} o */
  static async load(o) {
    const session = await o.ort.InferenceSession.create(o.model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    return new Embedder(o.ort, session, new UnigramTokenizer(o.tokenizer), o.name);
  }

  /** From the downloaded files; null when they are not there or broken. */
  static async fromDir(dir, loadOrt, name) {
    try {
      const [model, tok] = await Promise.all([readFile(join(dir, 'model_quantized.onnx')), readFile(join(dir, 'tokenizer.json'), 'utf8')]);
      return await Embedder.load({ ort: await loadOrt(), model, tokenizer: JSON.parse(tok), name });
    } catch { return null; }
  }

  /** One text → a unit vector (plain array). Runs one at a time. */
  embed(text, kind = 'passage') {
    const job = this.queue.then(() => this.run(`${kind === 'query' ? 'query' : 'passage'}: ${String(text || '').slice(0, 1200)}`));
    this.queue = job.catch(() => {});
    return job;
  }

  async run(text) {
    const ids = this.tok.encode(text, { max: 256 });
    const n = ids.length;
    const T = this.ort.Tensor;
    const all = {
      input_ids: new T('int64', BigInt64Array.from(ids, BigInt), [1, n]),
      attention_mask: new T('int64', new BigInt64Array(n).fill(1n), [1, n]),
      token_type_ids: new T('int64', new BigInt64Array(n), [1, n]),
    };
    const feeds = {};
    for (const k of this.session.inputNames || Object.keys(all)) if (all[k]) feeds[k] = all[k];
    const out = await this.session.run(feeds);
    const h = out.last_hidden_state || out[Object.keys(out)[0]];
    const d = h.dims[2];
    return Array.from(meanPool(h.data, new Array(n).fill(1), n, d));
  }
}
