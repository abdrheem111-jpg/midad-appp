"""Real Omani speech for the ears check: clips of Omani (acx) speakers from Meta's Omnilingual ASR
corpus (CC-BY-4.0). Writes clean/NNN.wav, noisy/NNN.wav (class babble under the voice) and refs.json."""
import json, os, re, sys, io
import numpy as np, soundfile as sf
import pyarrow.parquet as pq
from huggingface_hub import HfApi, hf_hub_download
REPO = 'facebook/omnilingual-asr-corpus'
out = sys.argv[1]; want = int(sys.argv[2]) if len(sys.argv) > 2 else 120
os.makedirs(f'{out}/clean', exist_ok=True); os.makedirs(f'{out}/noisy', exist_ok=True)
files = [f for f in HfApi().list_repo_files(REPO, repo_type='dataset') if '/acx_Arab/' in f or '/adf_Arab/' in f]
print('files', files)
rows = []
LIMIT = float(sys.argv[3]) if len(sys.argv) > 3 else 29.0
for f in sorted(files):
    if 'acx_Arab' not in f: continue
    p = hf_hub_download(REPO, f, repo_type='dataset')
    t = pq.read_table(p)
    print(f, t.num_rows, t.column_names)
    split = os.path.basename(f).split('-')[0]
    for r in t.to_pylist():
        rows.append((split, r))
def clean(s):
    s = re.sub(r'<[^>]*>', ' ', s or '')
    return re.sub(r'\s+', ' ', s).strip()
def load(a):
    b = a['bytes'] if isinstance(a, dict) else a
    x, sr = sf.read(io.BytesIO(b), dtype='float32', always_2d=False)
    if x.ndim > 1: x = x.mean(axis=1)
    return x, sr
spk = {}
pick = []
import collections
byspk = collections.Counter(r.get('speaker_id') for _, r in rows)
print('speakers', len(byspk), byspk.most_common(40))
alld = sorted(float(r.get('duration') or 0) for _, r in rows)
print('duration deciles', [round(alld[int(len(alld) * q / 10)], 1) for q in range(10)], round(alld[-1], 1))
rng = np.random.default_rng(516)
order = rng.permutation(len(rows))
durs = []
seen = set()
import hashlib
hashes = [hashlib.md5(r['audio']['bytes'] if isinstance(r['audio'], dict) else r['audio']).hexdigest() for _, r in rows]
print('different recordings', len(set(hashes)), 'different texts', len(set(r['raw_text'] for _, r in rows)))
for i in order:
    split, r = rows[i]
    d = float(r.get('duration') or 0)
    durs.append(d)
    ref = clean(r['raw_text'])
    if not (2.0 <= d <= LIMIT) or '<unintelligible>' in (r['raw_text'] or '') or len(ref.split()) < 3: continue
    if hashes[i] in seen: continue
    seen.add(hashes[i])
    s = r.get('speaker_id')
    if spk.get(s, 0) >= max(2, -(-want // max(1, len(byspk)))): continue
    spk[s] = spk.get(s, 0) + 1
    pick.append((split, r, ref))
    if len(pick) >= want: break
print('rows', len(rows), 'speakers in the pick', len(spk), 'median seconds of all', float(np.median(durs)))
others = [rows[i][1] for i in order[-60:]]
def to16(x, sr):
    if sr == 16000: return x
    import soxr
    return soxr.resample(x, sr, 16000)
bab = np.zeros(16000 * 40, dtype='float32')
for k in range(12):
    parts = []; n = 0
    while n < len(bab):
        x, sr = load(others[(k * 7 + len(parts)) % len(others)]['audio']); x = to16(x, sr)
        x = x / (np.sqrt(np.mean(x ** 2)) + 1e-6) * 0.03
        parts.append(x); n += len(x)
    bab += np.concatenate(parts)[:len(bab)]
refs = []
for n, (split, r, ref) in enumerate(pick):
    x, sr = load(r['audio']); x = to16(x, sr)
    peak = np.max(np.abs(x)) + 1e-6
    x = x * min(1.0, 0.9 / peak)
    sf.write(f'{out}/clean/{n:03d}.wav', x, 16000, subtype='PCM_16')
    off = int(rng.integers(0, len(bab) - len(x) - 1))
    b = bab[off:off + len(x)]
    snr = 8.0
    g = np.sqrt(np.mean(x ** 2)) / (np.sqrt(np.mean(b ** 2)) + 1e-9) / (10 ** (snr / 20))
    y = x + b * g; y = y * min(1.0, 0.95 / (np.max(np.abs(y)) + 1e-6))
    sf.write(f'{out}/noisy/{n:03d}.wav', y, 16000, subtype='PCM_16')
    refs.append({'n': n, 'ref': ref, 's': round(len(x) / 16000, 2), 'spk': str(r.get('speaker_id'))[:12], 'split': split, 'sr': sr, 'ask': (r.get('prompt') or '')[:90]})
json.dump(refs, open(f'{out}/refs.json', 'w'), ensure_ascii=False)
for r in refs: print('REF ' + json.dumps(r, ensure_ascii=False))
