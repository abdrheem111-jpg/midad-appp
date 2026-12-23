"""The teacher's sentences for tools/self-hear-check.mjs, said by voices of Khalfoon's offline engine (Supertonic 3):
synthetic, not a teacher. Writes NAME.wav for each line of teacher.json."""
import json, os, sys
import numpy as np, soundfile as sf, sherpa_onnx, soxr
model, out = sys.argv[1:3]
f = lambda n: os.path.join(model, n)
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    supertonic=sherpa_onnx.OfflineTtsSupertonicModelConfig(duration_predictor=f('duration_predictor.int8.onnx'), text_encoder=f('text_encoder.int8.onnx'),
        vector_estimator=f('vector_estimator.int8.onnx'), vocoder=f('vocoder.int8.onnx'), tts_json=f('tts.json'), unicode_indexer=f('unicode_indexer.bin'), voice_style=f('voice.bin')),
    num_threads=1, provider='cpu')))
os.makedirs(out, exist_ok=True)
for name, (sid, said) in json.load(open(os.path.join(os.path.dirname(__file__), 'teacher.json'), encoding='utf8')).items():
    g = sherpa_onnx.GenerationConfig(); g.sid = sid; g.speed = 1.0; g.num_steps = 8; g.extra = {'lang': 'ar'}
    a = tts.generate(said, g)
    x = soxr.resample(np.asarray(a.samples, dtype='float32'), a.sample_rate, 48000)
    x = x / (np.max(np.abs(x)) + 1e-6) * 0.6
    sf.write(f'{out}/{name}.wav', x, 48000, subtype='PCM_16')
    print(name, said, round(len(x) / 48000, 2), 's')
