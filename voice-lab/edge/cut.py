"""Cuts the recorded sound of the Linux machine into one clip a sentence, and finds when each was really heard."""
import json, os, sys
import numpy as np, soundfile as sf
raw, t0, rows, out = sys.argv[1], float(sys.argv[2]), json.load(open(sys.argv[3])), sys.argv[4]
SR = 48000
x = np.fromfile(raw, dtype='<i2').astype(np.float32) / 32768
os.makedirs(out, exist_ok=True); res = []
for r in rows:
    if r.get('k') not in ('say', 'short', 'long', 'after-idle') or not r.get('end'):
        continue
    a = int((r['at'] / 1000 - t0) * SR); b = a + int((r['end'] + 400) / 1000 * SR)
    seg = x[max(0, a):b]
    if not len(seg):
        continue
    loud = np.abs(seg) > 0.01
    heard = int(np.argmax(loud) / SR * 1000) if loud.any() else None
    name = '-'.join(str(r.get(k, '')) for k in ('k', 'voice', 'id') if r.get(k)).replace(' ', '_').replace('/', '')
    res.append({'k': r['k'], 'voice': r.get('voice'), 'id': r.get('id'), 'onstart_ms': r['start'], 'heard_ms': heard, 'peak': round(float(np.abs(seg).max()), 3), 'end_ms': r['end']})
    print(json.dumps(res[-1], ensure_ascii=False))
    if heard is not None:
        i = max(0, int(heard / 1000 * SR) - 2400)
        sf.write(os.path.join(out, name + '.flac'), seg[i:], SR)
json.dump(res, open(os.path.join(out, 'heard.json'), 'w'), ensure_ascii=False, indent=1)
