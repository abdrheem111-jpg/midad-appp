"""The 60 Omani class sentences of core/ear-bench.js said by the ten voices of Khalfoon's offline engine
(Supertonic 3): synthetic voices, not a teacher. Writes cmd/NNN.wav, cmdnoisy/NNN.wav, cmd-refs.json."""
import json, os, re, sys
import numpy as np, soundfile as sf, sherpa_onnx, soxr
model, out, src = sys.argv[1:4]
part, parts = (int(x) for x in (sys.argv[4].split('/') if len(sys.argv) > 4 else (0, 1)))
js = open(src, encoding='utf8').read()
body = js[js.index('OMANI_BENCH = ['):js.index('];')]
sents = re.findall(r"^\s*'([^']+)',", body, re.M)
# his name the ways it is called in class (n >= 60)
sents += ['يا خلفون', 'خلفون', 'يا خلفون تسمعني', 'خلفون تعال', 'يا خلفون كم الساعة', 'خلفون اشرح هالمسألة', 'يا خلفون شغل المؤقت', 'هلا خلفون شو أخبارك',
          'خلفون افتح الآلة الحاسبة', 'يا خلفون وقف', 'خلفون عطني مثال ثاني', 'لو سمحت يا خلفون ارفع الصوت', 'يا خلفون اكتب بالأحمر', 'خلفون امسح السبورة',
          'يا خلفون حل المعادلة', 'خلفون روح يمين', 'يا خلفون اختار طالب', 'زين خلفون كمل', 'يا خلفون ارسم مثلث', 'خلفون سكر الصفحة']
# maths as a teacher says the letters (n >= 80): سين and صاد, not their single letter
sents += ['اثنين سين زائد ثلاثة يساوي أحد عشر', 'سين تربيع ناقص تسعة يساوي صفر', 'صاد يساوي اثنين سين ناقص واحد', 'مشتقة سين تكعيب ثلاثة سين تربيع', 'الجذر التربيعي لسين زائد واحد',
          'يا خلفون حل اثنين سين زائد خمسة يساوي ثلاثة عشر', 'خلفون اكتب سين أكبر من أو يساوي أربعة', 'جا ثلاثين درجة تساوي نص', 'نهاية واحد على سين لما سين تقترب من صفر', 'خلفون ارسم الدالة صاد يساوي سين تربيع']
f = lambda n: os.path.join(model, n)
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    supertonic=sherpa_onnx.OfflineTtsSupertonicModelConfig(duration_predictor=f('duration_predictor.int8.onnx'), text_encoder=f('text_encoder.int8.onnx'),
        vector_estimator=f('vector_estimator.int8.onnx'), vocoder=f('vocoder.int8.onnx'), tts_json=f('tts.json'), unicode_indexer=f('unicode_indexer.bin'), voice_style=f('voice.bin')),
    num_threads=1, provider='cpu')))
for k in ('cmd', 'cmdnoisy'): os.makedirs(f'{out}/{k}', exist_ok=True)
for n, s in enumerate(sents):
    if n % parts != part: continue
    g = sherpa_onnx.GenerationConfig(); g.sid = n % 10; g.speed = 0.95 + 0.05 * (n % 4); g.num_steps = 8; g.extra = {'lang': 'ar'}
    a = tts.generate(s, g)
    x = soxr.resample(np.asarray(a.samples, dtype='float32'), a.sample_rate, 16000)
    x = x / (np.max(np.abs(x)) + 1e-6) * 0.6
    x = np.concatenate([np.zeros(4800, 'float32'), x, np.zeros(9600, 'float32')])
    sf.write(f'{out}/cmd/{n:03d}.wav', x, 16000, subtype='PCM_16')
    print('REF', json.dumps({'n': n, 'ref': s, 's': 0, 'sid': n % 10}, ensure_ascii=False), flush=True)

# the same with the class talking behind him (six of the other sentences at once, 10 dB under)
if len(sys.argv) > 5:
    files = sorted(os.listdir(f'{out}/cmd')); xs = [sf.read(f'{out}/cmd/{f}', dtype='float32')[0] for f in files]
    rng = np.random.default_rng(5)
    for i, f in enumerate(files):
        x = xs[i]; b = np.zeros(len(x), 'float32')
        for k in range(6):
            o = xs[(i * 7 + 11 * k + 3) % len(xs)]; o = np.tile(o, len(x) // len(o) + 1)[:len(x)]; b += np.roll(o, int(rng.integers(0, len(x))))
        g = np.sqrt(np.mean(x ** 2)) / (np.sqrt(np.mean(b ** 2)) + 1e-9) / (10 ** (10 / 20))
        y = x + b * g; y = y * min(1.0, 0.95 / (np.max(np.abs(y)) + 1e-6))
        sf.write(f'{out}/cmdnoisy/{f}', y, 16000, subtype='PCM_16')
