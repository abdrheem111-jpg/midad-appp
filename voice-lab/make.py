"""The same class sentences in several free voices. Runs on GitHub's machine, saves flac + scores."""
import json, os, random, re, sys, time, traceback
import numpy as np, soundfile as sf, torch

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
S = json.load(open(os.path.join(HERE, 'sentences.json')))
T0 = time.time()
torch.set_num_threads(os.cpu_count() or 4)


def log(*a):
    print(f'[{time.time() - T0:6.0f}s]', *a, flush=True)


INTRO = 'هلا والله! أنا خلفون، صاحبكم في الصف. اليوم عندنا درس حلو، وبنضحك ونتعلم مع بعض. يلا، جاهزين؟'
DESIGN = [('teen', 'male, teenager', [1, 2, 3, 4]), ('young', 'male, young adult', [1, 2, 3, 4]), ('kid', 'male, child', [1, 2])]
# the samples Audar publishes with its own open model: made-up voices, with what they say
AUDAR = {
    'audar-male-1': ('samples/demo_male_1_ar.wav', 'لا يمكنني الانتظار لأخبرك — لقد أنجزنا المشروع أخيراً بعد كلّ هذا التعب، وصدّقني، إنه أجمل شعورٍ على الإطلاق!'),
    'audar-male-3': ('samples/demo_male_3_ar.wav', 'لحظة، حقاً؟ هل بنيتَ كلّ هذا بنفسك في يومين فقط؟ هذا مذهلٌ فعلاً — احكِ لي كلّ التفاصيل الآن!'),
}


def seed(n):
    random.seed(n); np.random.seed(n); torch.manual_seed(n)


def save(rel, x, sr):
    p = os.path.join(OUT, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
    sf.write(p, np.asarray(x, dtype=np.float32), sr)
    return p


from huggingface_hub import hf_hub_download, list_repo_files
from omnivoice import OmniVoice
model = OmniVoice.from_pretrained('k2-fsa/OmniVoice', device_map='cpu', dtype=torch.float32)
SR = model.sampling_rate
log('omnivoice ready', SR)

from faster_whisper import WhisperModel
asr = WhisperModel('large-v3-turbo', device='cpu', compute_type='int8', cpu_threads=os.cpu_count() or 4)
log('whisper ready')

utmos = None
try:
    from omnivoice.eval.models.utmos import UTMOS22Strong
    name = [n for n in list_repo_files('k2-fsa/TTS_eval_models') if n.endswith('utmos22_strong_step7459_v1.pt')][0]
    weights = torch.load(hf_hub_download('k2-fsa/TTS_eval_models', name), map_location='cpu', weights_only=True)
    m = UTMOS22Strong(); m.load_state_dict(weights); m.eval(); utmos = m
    log('utmos ready')
except Exception as e:
    log('no utmos:', repr(e)[:300])


def norm(t):
    t = re.sub('[ً-ْٰـ]', '', t)
    t = re.sub('[أإآ]', 'ا', t).replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
    return re.sub('[^ء-ي0-9]', '', t)


def cer(a, b):
    a, b = norm(a), norm(b); d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (x != y))
    return d[-1] / max(1, len(a))


def score(path, text):
    from omnivoice.eval.utils import load_eval_waveform
    wav = load_eval_waveform(path, 16000)
    segs, _ = asr.transcribe(wav.numpy(), language='ar', beam_size=5)  # samples, not a file: no video library needed
    heard = ' '.join(s.text.strip() for s in segs)
    r = {'cer': round(cer(text, heard), 3), 'heard': heard}
    if utmos is not None:
        with torch.no_grad():
            r['utmos'] = round(float(utmos(wav.unsqueeze(0), 16000)), 2)
    return r


rows = []


def add(voice, sid, take, path, text, secs, made):
    r = {'voice': voice, 'id': sid, 'take': take, 'file': os.path.relpath(path, OUT), 'secs': round(secs, 2), 'made_s': round(made, 1), **score(path, text)}
    rows.append(r)
    with open(os.path.join(OUT, 'scores.json'), 'w') as f:
        json.dump(rows, f, ensure_ascii=False, indent=1)
    log(voice, sid, take, 'cer', r['cer'], 'utmos', r.get('utmos'), r['secs'], 's made in', r['made_s'], '|', r['heard'][:90])
    return r


# today's voice, for the same scores
for s in S:
    p = os.path.join(HERE, 'today', s['id'] + '.flac')
    add('today', s['id'], 0, p, s['say'], sf.info(p).duration, 0)

# 1) invented voices: described in words, no recording of anyone
refs = {}
for name, how, seeds in DESIGN:
    for n in seeds:
        try:
            seed(n); t = time.time()
            x = model.generate(text=INTRO, language='acx', instruct=how, num_step=32)[0]
            p = save(f'refs/{name}-{n}.flac', x, SR)
            refs[f'{name}-{n}'] = (p, INTRO, add(f'{name}-{n}', 'intro', 0, p, INTRO, len(x) / SR, time.time() - t))
        except Exception:
            traceback.print_exc()

# 2) Audar's published made-up voices
for name, (f, text) in AUDAR.items():
    try:
        x, sr = sf.read(hf_hub_download('audarai/Audar-TTS-V1-Flash', f), dtype='float32')
        x = x if x.ndim == 1 else x.mean(1)
        p = save(f'refs/{name}.flac', x, sr)
        refs[name] = (p, text, add(name, 'ref', 0, p, text, len(x) / sr, 0))
    except Exception:
        traceback.print_exc()

# the clearest two of each invented kind go on; Audar's always do
go = [n for n in refs if n.startswith('audar')]
for name, _, _ in DESIGN:
    mine = [n for n in refs if n.startswith(name + '-')]
    go += sorted(mine, key=lambda n: (round(refs[n][2]['cer'], 1), -(refs[n][2].get('utmos') or 0)))[:2]
log('going on with', go)
for n in go:
    path, text, _ = refs[n]
    try:
        prompt = model.create_voice_clone_prompt(ref_audio=path, ref_text=text)
    except Exception:
        traceback.print_exc()
        continue
    for s in S:
        for take in (1, 2):
            if time.time() - T0 > 65 * 60:
                log('out of time'); sys.exit(0)
            try:
                seed(take * 100); t = time.time()
                x = model.generate(text=s['say'], language='acx', voice_clone_prompt=prompt, num_step=32)[0]
                p = save(f'{n}/{s["id"]}-{take}.flac', x, SR)
                add(n, s['id'], take, p, s['say'], len(x) / SR, time.time() - t)
            except Exception:
                traceback.print_exc()
log('done', len(rows))
