"""Cuts the recorded sound into one clip a sentence. A short 3 kHz tone before each sentence, at a known
moment, lines the recording up with the page's clock, so the time to the first sound is a real one."""
import json, os, sys
import numpy as np, soundfile as sf
raw, t0, rows, out = sys.argv[1], float(sys.argv[2]), json.load(open(sys.argv[3])), sys.argv[4]
SR = 48000
x = np.fromfile(raw, dtype='<i2').astype(np.float32) / 32768
os.makedirs(out, exist_ok=True); res = []
n = 480  # 10 ms
fr = x[:len(x) // n * n].reshape(-1, n); w = np.hanning(n)
F = np.abs(np.fft.rfft(fr * w, axis=1)); tone = F[:, 30] / (F.sum(1) + 1e-6); rms = np.sqrt((fr ** 2).mean(1))
is_tone = (tone > 0.25) & (rms > 0.02)
loud = (rms > 0.008) & ~is_tone
for r in rows:
    if r.get('k') != 'say' or not r.get('beep') or r.get('error'):
        continue
    a = int((r['beep'] / 1000 - t0 - 0.5) * 100)
    hit = np.flatnonzero(is_tone[max(0, a):a + 400])
    if not len(hit):
        print('no tone for', r['voice'], r['id']); continue
    b = max(0, a) + int(hit[0])
    f = np.flatnonzero(loud[b + 12:b + 1200])
    if not len(f):
        print('silent', r['voice'], r['id']); continue
    first = b + 12 + int(f[0]); heard = (first - b) * 10 - (r['at'] - r['beep'])
    end = first + int((r['end'] + 600) / 10)
    q = np.flatnonzero(loud[first:end]); stop = first + int(q[-1]) + 1
    name = '_'.join([r['voice'].replace('Microsoft ', '').split(' Online')[0].replace(' ', ''), r['lang'], f"r{r['rate']}p{r['pitch']}", r['id']])
    seg = x[max(0, first - 4) * n:(stop + 15) * n]
    res.append({'name': name, 'voice': r['voice'], 'lang': r['lang'], 'rate': r['rate'], 'pitch': r['pitch'], 'id': r['id'], 'onstart_ms': r['start'], 'heard_ms': int(heard), 'said_s': round((stop - first) / 100, 2), 'end_ms': r['end'], 'peak': round(float(np.abs(seg).max()), 3)})
    print(json.dumps(res[-1], ensure_ascii=False))
    sf.write(os.path.join(out, name + '.flac'), seg, SR)
json.dump(res, open(os.path.join(out, 'heard.json'), 'w'), ensure_ascii=False, indent=1)
