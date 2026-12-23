// 3.25: makes speech with sherpa-onnx in its own thread (local-voice.js sends one sentence at a
// time). The model is loaded once, on the first sentence. Nothing here touches the network.
'use strict';
const { parentPort, workerData } = require('node:worker_threads');
const path = require('node:path');
const os = require('node:os');

let tts = null;
let loadError = '';

function load() {
  if (tts || loadError) return tts;
  try {
    const sherpa = require('sherpa-onnx-node');
    const f = (n) => path.join(workerData.dir, n);
    const threads = Math.max(1, Math.min(4, workerData.threads || Math.max(1, (os.cpus()?.length || 2) - 1)));
    tts = new sherpa.OfflineTts({
      model: {
        supertonic: {
          durationPredictor: f('duration_predictor.int8.onnx'),
          textEncoder: f('text_encoder.int8.onnx'),
          vectorEstimator: f('vector_estimator.int8.onnx'),
          vocoder: f('vocoder.int8.onnx'),
          ttsJson: f('tts.json'),
          unicodeIndexer: f('unicode_indexer.bin'),
          voiceStyle: f('voice.bin'),
        },
        numThreads: threads,
        provider: 'cpu',
        debug: false,
      },
      maxNumSentences: 1,
    });
  } catch (err) {
    loadError = String(err && err.message || err).slice(0, 160);
  }
  return tts;
}

parentPort.on('message', (m) => {
  const t0 = Date.now();
  const engine = load();
  if (!engine) { parentPort.postMessage({ id: m.id, ok: false, error: `load: ${loadError}` }); return; }
  try {
    const out = engine.generate({
      text: m.text,
      enableExternalBuffer: false, // 5.17: inside Electron the engine may not lend its own memory («External buffers are not allowed»): every sentence failed there
      generationConfig: { sid: m.sid | 0, speed: m.speed || 1, numSteps: m.steps || 8, extra: { lang: 'ar' } },
    });
    const samples = Float32Array.from(out.samples);
    parentPort.postMessage({ id: m.id, ok: true, samples, sampleRate: out.sampleRate, ms: Date.now() - t0 }, [samples.buffer]);
  } catch (err) {
    parentPort.postMessage({ id: m.id, ok: false, error: String(err && err.message || err).slice(0, 160) });
  }
});
