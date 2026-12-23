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
# each tone is looked for where the page's clock says it must be, counted from the first one
starts = [i for i in range(1, len(is_tone) - 8) if is_tone[i] and not is_tone[i - 1] and is_tone[i:i + 5].all() and not loud[max(0, i - 25):i].any()]
asked = [r for r in rows if r.get('beep')]
print('tones', len(starts), 'asked', len(asked), 'recorded', round(len(x) / SR), 's')
sf.write(os.path.join(out, 'whole.flac'), x, SR)
def lined(first):
    got = []
    for r in asked:
        want = first + (r['beep'] - asked[0]['beep']) / 10
        near = [s for s in starts if abs(s - want) <= 60]
        got.append(min(near, key=lambda s: abs(s - want)) if near else None)
    return got
best = max((lined(s) for s in starts), key=lambda g: sum(v is not None for v in g), default=[])
for k, r in enumerate(asked):
    if not best or best[k] is None:
        print('no tone for', r.get('voice'), r.get('id')); continue
    if r.get('error'):
        print('error', r['error']); continue
    b = best[k]
    f = np.flatnonzero(loud[b + 12:b + 700])
    if not len(f):
        print('silent', r['voice'], r['id']); continue
    first = b + 12 + int(f[0]); heard = (first - b) * 10 - (r['at'] - r['beep'])
    end = first + int(((r.get('last') or [[r['end'] - 1300]])[0][0] - heard + 800) / 10)  # a little after the last word began
    q = np.flatnonzero(loud[first:end]); stop = first + int(q[-1]) + 1
    name = '_'.join([r['voice'].replace('Microsoft ', '').split(' Online')[0].replace(' ', ''), r['lang'], f"r{r['rate']}p{r['pitch']}", r['id']])
    seg = x[max(0, first - 4) * n:(stop + 15) * n]
    res.append({'name': name, 'voice': r['voice'], 'lang': r['lang'], 'rate': r['rate'], 'pitch': r['pitch'], 'id': r['id'], 'onstart_ms': r['start'], 'heard_ms': int(heard), 'said_s': round((stop - first) / 100, 2), 'end_ms': r['end'], 'peak': round(float(np.abs(seg).max()), 3)})
    print(json.dumps(res[-1], ensure_ascii=False))
    sf.write(os.path.join(out, name + '.flac'), seg, SR)
json.dump(res, open(os.path.join(out, 'heard.json'), 'w'), ensure_ascii=False, indent=1)
