import test from 'node:test';
import assert from 'node:assert/strict';
import { UnigramTokenizer } from '../src/core/unigram-tokenizer.js';
import { Embedder, meanPool } from '../src/main/embedder.js';
import { EMBED_MODEL, setupEmbedModel, embedModelReady } from '../src/main/setup.js';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A tiny XLM-R style tokenizer.json: <s>=0 <pad>=1 </s>=2 <unk>=3, then pieces with log-probabilities.
const VOCAB = [['<s>', 0], ['<pad>', 0], ['</s>', 0], ['<unk>', 0], ['▁', -3], ['▁ال', -2], ['صف', -2.5], ['▁الصف', -2], ['▁العاشر', -2.2], ['عا', -4], ['شر', -4], ['▁query', -1], [':', -2], ['ا', -5], ['ل', -5], ['ص', -5], ['ف', -5], ['ع', -5], ['ر', -5], ['ش', -5]];
const TOK = { normalizer: { type: 'Precompiled' }, pre_tokenizer: { type: 'Metaspace', replacement: '▁', add_prefix_space: true }, model: { type: 'Unigram', unk_id: 3, vocab: VOCAB } };

test('tokenizer: XLM-R unigram picks the most likely pieces and adds <s> … </s>', () => {
  const t = new UnigramTokenizer(TOK);
  const ids = t.encode('الصف العاشر');
  assert.deepEqual(ids, [0, 7, 8, 2]);
  // no whole piece: falls back to smaller ones
  assert.deepEqual(t.encode('صف').slice(1, -1), [4, 6]);
  // an unknown letter is <unk>, never dropped silently
  assert.ok(t.encode('الصف ج').includes(3));
  // long input is cut, still closed with </s>
  const long = t.encode('الصف '.repeat(400), { max: 16 });
  assert.equal(long.length, 16);
  assert.equal(long.at(-1), 2);
});

test('tokenizer: refuses a tokenizer.json that is not a unigram model', () => {
  assert.throws(() => new UnigramTokenizer({ model: { type: 'BPE' } }), /unigram/);
});

test('embedder: mean pooling over the real tokens, then unit length', () => {
  // 1 sentence, 3 tokens (last is padding), 2 dims
  const v = meanPool(new Float32Array([1, 0, 3, 0, 100, 100]), [1, 1, 0], 3, 2);
  assert.deepEqual(Array.from(v).map((x) => Math.round(x * 1000) / 1000), [1, 0]);
});

test('embedder: «query:» / «passage:» prefixes, feeds only the inputs the model asks for', async () => {
  const seen = [];
  const fakeOrt = {
    Tensor: class { constructor(type, data, dims) { this.type = type; this.data = data; this.dims = dims; } },
    InferenceSession: { create: async () => ({
      inputNames: ['input_ids', 'attention_mask'],
      run: async (feeds) => {
        seen.push(feeds);
        const n = feeds.input_ids.dims[1];
        const data = new Float32Array(n * 4);
        for (let i = 0; i < n; i += 1) data[i * 4 + (Number(feeds.input_ids.data[i]) % 4)] = 1;
        return { last_hidden_state: { data, dims: [1, n, 4] } };
      },
    }) },
  };
  const e = await Embedder.load({ ort: fakeOrt, model: new Uint8Array([1]), tokenizer: TOK });
  const q = await e.embed('الصف العاشر', 'query');
  assert.equal(q.length, 4);
  assert.ok(Math.abs(Math.hypot(...q) - 1) < 1e-6);
  assert.deepEqual(Object.keys(seen[0]).sort(), ['attention_mask', 'input_ids']);
  assert.equal(seen[0].input_ids.type, 'int64');
  assert.equal(seen[0].input_ids.data[1], 11n, 'starts with ▁query');
  await e.embed('الصف', 'passage');
  assert.notEqual(seen[1].input_ids.data[1], 11n);
});

test('setup: the meaning model is MIT, from one fixed address, https only, hashes well-formed', () => {
  assert.equal(EMBED_MODEL.license, 'MIT');
  assert.match(EMBED_MODEL.id, /multilingual-e5-small/);
  assert.match(EMBED_MODEL.revision, /^[0-9a-f]{40}$|^main$/);
  for (const f of EMBED_MODEL.files) {
    assert.match(f.url, /^https:\/\/huggingface\.co\//);
    assert.ok(f.url.includes(`/resolve/${EMBED_MODEL.revision}/`));
    assert.ok(f.sha256 === null || /^[0-9a-f]{64}$/.test(f.sha256));
  }
});

test('setup: download is checked by SHA-256 (pinned, or declared by the server), a wrong file never lands', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'k-embed-'));
  try {
    const bytes = { 'model_quantized.onnx': Buffer.from('fake-onnx-model'), 'tokenizer.json': Buffer.from(JSON.stringify(TOK)) };
    const sha = (b) => createHash('sha256').update(b).digest('hex');
    const fetchFn = async (url, init = {}) => {
      const name = url.split('/').pop();
      const body = bytes[name];
      if (init.method === 'HEAD') return { ok: true, status: 200, headers: new Headers({ 'x-linked-etag': `"${sha(body)}"`, 'content-length': String(body.length) }) };
      return new Response(body, { status: 200, headers: { 'content-length': String(body.length) } });
    };
    const pins = { ...EMBED_MODEL, files: EMBED_MODEL.files.map((f) => ({ ...f, sha256: null })) };
    await setupEmbedModel({ dir, fetchFn, model: pins });
    assert.ok(await embedModelReady(dir, pins));
    assert.equal(String(await readFile(join(dir, 'tokenizer.json'))), JSON.stringify(TOK));
    // a pinned hash that does not match: refused, nothing left behind
    const dir2 = join(dir, 'b');
    const wrong = { ...EMBED_MODEL, files: EMBED_MODEL.files.map((f) => ({ ...f, sha256: 'a'.repeat(64) })) };
    await assert.rejects(setupEmbedModel({ dir: dir2, fetchFn, model: wrong }), /checksum/);
    assert.equal(await embedModelReady(dir2, wrong), false);
    // unpinned and the server declares no SHA-256: refused
    const bare = async (url, init = {}) => (init.method === 'HEAD' ? { ok: true, status: 200, headers: new Headers({ etag: '"abc"' }) } : fetchFn(url, init));
    await assert.rejects(setupEmbedModel({ dir: join(dir, 'c'), fetchFn: bare, model: pins }), /no_checksum/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
