// 3.39 «اختبار السمع العُماني» in main: the teacher's 60 recorded sentences (userData/ear-bench/NN.wav,
// his own voice, kept on this PC until he deletes them) heard by every engine Khalfoun can use now,
// and the board of their mistakes.

import { join } from 'node:path';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { OMANI_BENCH, benchBoard, boardText } from '../../core/ear-bench.js';

const clipName = (n) => `${String(n).padStart(2, '0')}.wav`;

/**
 * @param {{dir: string, engines: () => Record<string, (wav: Uint8Array) => Promise<{ok: boolean, text?: string, ms?: number, error?: string}>>, log?: Function}} d
 */
export function createEarBench(d) {
  const log = d.log || (() => {});
  let running = null;

  async function save(n, wav) {
    if (!Number.isInteger(n) || n < 1 || n > OMANI_BENCH.length) return { ok: false, error: 'bad_number' };
    const b = wav instanceof Uint8Array ? wav : null;
    if (!b || b.length < 44 || b.length > 4e6 || String.fromCharCode(...b.slice(0, 4)) !== 'RIFF') return { ok: false, error: 'not_wav' };
    await mkdir(d.dir, { recursive: true });
    await writeFile(join(d.dir, clipName(n)), b);
    return { ok: true };
  }

  async function recorded() {
    try { return (await readdir(d.dir)).filter((f) => /^\d\d\.wav$/.test(f)).map((f) => Number(f.slice(0, 2))).filter((n) => n >= 1 && n <= OMANI_BENCH.length).sort((a, b) => a - b); } catch { return []; }
  }

  async function run() {
    if (running) return running;
    running = (async () => {
      const list = await recorded();
      if (!list.length) return { ok: false, error: 'nothing_recorded' };
      const engines = Object.entries(d.engines() || {});
      if (!engines.length) return { ok: false, error: 'no_engine' };
      const results = [];
      for (const [engine, hear] of engines) {
        for (const n of list) {
          const wav = new Uint8Array(await readFile(join(d.dir, clipName(n))));
          const t0 = Date.now();
          let r;
          try { r = await hear(wav); } catch (err) { r = { ok: false, error: String(err?.message || err) }; }
          results.push(r?.ok ? { engine, n, text: String(r.text || ''), ms: Number.isFinite(r.ms) ? r.ms : Date.now() - t0 } : { engine, n, error: String(r?.error || 'failed').slice(0, 80) });
        }
      }
      const rows = benchBoard(results);
      await writeFile(join(d.dir, 'results.json'), JSON.stringify({ at: Date.now(), results }, null, 1));
      log('ear bench', rows.map((r) => `${r.engine} WER ${r.wer}% CER ${r.cer}%`).join(' | '));
      return { ok: true, sentences: list.length, rows, text: boardText(rows) };
    })();
    try { return await running; } finally { running = null; }
  }

  async function forget() { await rm(d.dir, { recursive: true, force: true }); return { ok: true }; }

  return { save, recorded, run, forget, sentences: OMANI_BENCH };
}
