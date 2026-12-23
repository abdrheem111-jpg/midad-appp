// 3.39 «بصمة صوتك»: turns a piece of speech into a voice print (512 numbers) with a small
// speaker model (CAM++ by 3D-Speaker, Apache-2.0) run by sherpa-onnx, in its own thread.
// The sound is not kept; only the numbers go back. Nothing touches the network.
'use strict';
const { parentPort, workerData } = require('node:worker_threads');

let ex = null;
let loadError = '';

function load() {
  if (ex || loadError) return ex;
  try {
    const sherpa = require('sherpa-onnx-node');
    ex = new sherpa.SpeakerEmbeddingExtractor({ model: workerData.model, numThreads: 1, provider: 'cpu', debug: false });
  } catch (err) {
    loadError = String(err && err.message || err).slice(0, 160);
  }
  return ex;
}

parentPort.on('message', (m) => {
  const t0 = Date.now();
  const engine = load();
  if (!engine) { parentPort.postMessage({ id: m.id, ok: false, error: `load: ${loadError}` }); return; }
  try {
    const out = [];
    for (const s of m.pieces) {
      const st = engine.createStream();
      st.acceptWaveform({ samples: s, sampleRate: m.rate });
      st.inputFinished();
      if (!engine.isReady(st)) continue;
      out.push(Array.from(engine.compute(st, false))); // (false: inside Electron the engine may not lend its own memory, «External buffers are not allowed»)
    }
    parentPort.postMessage({ id: m.id, ok: true, vectors: out, ms: Date.now() - t0 });
  } catch (err) {
    parentPort.postMessage({ id: m.id, ok: false, error: String(err && err.message || err).slice(0, 160) });
  }
});
