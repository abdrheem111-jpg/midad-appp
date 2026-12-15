// 3.38 «أذن الصف»: names the sounds of the room (laughing, clapping, chatter…) with a small
// audio-tagging model (CED tiny, Apache-2.0) run by sherpa-onnx, in its own thread. One second of
// sound in, the top labels out. Nothing is kept and nothing touches the network.
'use strict';
const { parentPort, workerData } = require('node:worker_threads');
const path = require('node:path');

let tagger = null;
let loadError = '';

function load() {
  if (tagger || loadError) return tagger;
  try {
    const sherpa = require('sherpa-onnx-node');
    const f = (n) => path.join(workerData.dir, n);
    tagger = new sherpa.AudioTagging({
      model: { ced: f('model.int8.onnx'), numThreads: 1, provider: 'cpu', debug: false },
      labels: f('class_labels_indices.csv'),
      topK: 8,
    });
  } catch (err) {
    loadError = String(err && err.message || err).slice(0, 160);
  }
  return tagger;
}

parentPort.on('message', (m) => {
  const t0 = Date.now();
  const engine = load();
  if (!engine) { parentPort.postMessage({ id: m.id, ok: false, error: `load: ${loadError}` }); return; }
  try {
    const stream = engine.createStream();
    stream.acceptWaveform({ samples: m.samples, sampleRate: 16000 });
    const events = engine.compute(stream).map((e) => ({ name: String(e.name), prob: Number(e.prob) }));
    parentPort.postMessage({ id: m.id, ok: true, events, ms: Date.now() - t0 });
  } catch (err) {
    parentPort.postMessage({ id: m.id, ok: false, error: String(err && err.message || err).slice(0, 160) });
  }
});
