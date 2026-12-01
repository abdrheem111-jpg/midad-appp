# Khalfoun: the teacher's own voice, made on this PC (Chatterbox Multilingual on the CPU).
# Started by main/voice/my-voice.js with fixed arguments (paths chosen by Khalfoun, never words
# from the user). Sentences come on stdin as JSON lines and never touch a command line:
#   {"id": 3, "text": "..."}          -> {"id": 3, "ok": true, "file": "3.wav", "audio_s": 2.1, "took_s": 18.4}
# The voice is kept on this computer. Output: 24 kHz, 16-bit mono WAV.
import json
import os
import sys
import time
import wave

import numpy as np


def say(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + '\n')
    sys.stdout.flush()


def clean_tail(a, sr, text, gap_s=0.38, fade_s=0.06):
    """Cut the mumbling the model sometimes adds after the sentence; trim and fade the ends."""
    a = np.asarray(a, dtype=np.float32).reshape(-1)
    hop = int(sr * 0.02)
    k = len(a) // hop
    if k < 10:
        return a
    r = np.sqrt(np.mean(a[:k * hop].reshape(k, hop) ** 2, axis=1))
    db = 20 * np.log10(r + 1e-9)
    thr = np.percentile(db, 95) - 32
    voiced = db > thr
    idx = np.where(voiced)[0]
    if not idx.size:
        return a
    start = max(0, idx[0] - 4)
    letters = sum(ch.isalpha() for ch in text)
    est = max(0.9, letters / 12.5)  # seconds a sentence this long usually takes
    need = int(gap_s / 0.02)
    end = k
    run = 0
    for i in range(idx[0], k):
        if voiced[i]:
            run = 0
            continue
        run += 1
        if run >= need and (i - run + 1) * 0.02 >= 0.55 * est:
            end = i - run + 1 + 6  # keep 120 ms of the fall
            break
    if end == k and k * 0.02 > 2.2 * est:  # no clear gap: stop at a quiet frame near 1.6 x the estimate
        j = int(1.6 * est / 0.02)
        end = j + int(np.argmin(db[j:min(k, j + 25)]))
    out = a[start * hop:min(len(a), end * hop)].copy()
    f = min(len(out) // 4, int(sr * fade_s))
    if f > 0:
        out[-f:] *= np.linspace(1, 0, f) ** 2
        g = min(f, 120)
        out[:g] *= np.linspace(0, 1, g)
    return out


def write_wav(path, a, sr):
    peak = float(np.max(np.abs(a))) if a.size else 0.0
    if peak > 0:
        a = a * (0.89 / peak)
    pcm = (np.clip(a, -1, 1) * 32767).astype('<i2').tobytes()
    tmp = path + '.part'
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm)
    os.replace(tmp, path)


def resample(a, sr, to):
    if sr == to:
        return a
    n = int(round(len(a) * to / sr))
    return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)


def main():
    args = sys.argv[1:]
    ref = args[args.index('--ref') + 1]
    out_dir = args[args.index('--out') + 1]
    os.makedirs(out_dir, exist_ok=True)
    import torch
    threads = int(os.environ.get('KHALFOUN_THREADS', '0') or 0) or max(2, (os.cpu_count() or 4) - 2)
    torch.set_num_threads(threads)
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    t0 = time.time()
    model = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
    model.prepare_conditionals(ref, exaggeration=0.5)
    say({'ready': True, 'load_s': round(time.time() - t0, 1), 'threads': threads, 'sr': 24000})
    for raw in sys.stdin:
        raw = raw.strip()
        if not raw:
            continue
        try:
            job = json.loads(raw)
            jid = int(job['id'])
            text = str(job['text'])[:400]
        except Exception as e:  # noqa: BLE001
            say({'ok': False, 'error': 'bad_job: %s' % e})
            continue
        try:
            t1 = time.time()
            with torch.inference_mode():
                wav = model.generate(text, language_id='ar', exaggeration=0.5, cfg_weight=0.5, temperature=0.7)
            a = wav.squeeze().detach().cpu().numpy().astype(np.float32)
            a = clean_tail(a, model.sr, text)
            a = resample(a, model.sr, 24000)
            name = '%d.wav' % jid
            write_wav(os.path.join(out_dir, name), a, 24000)
            say({'id': jid, 'ok': True, 'file': name, 'audio_s': round(len(a) / 24000, 2), 'took_s': round(time.time() - t1, 1)})
        except Exception as e:  # noqa: BLE001
            say({'id': jid, 'ok': False, 'error': str(e)[:200]})


if __name__ == '__main__':
    main()
