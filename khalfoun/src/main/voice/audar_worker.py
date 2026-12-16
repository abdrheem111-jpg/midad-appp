# Khalfoun 5.2: the Audar Gulf-Arabic voice (trial), made on this PC on the CPU.
# Audar-TTS-V1-Flash (GGUF, run with llama.cpp) writes speech as sound codes; NeuCodec turns the
# codes into a 24 kHz wave. Started by main/voice/audar-voice.js with fixed arguments (paths chosen
# by Khalfoun, never words from the user). Sentences come on stdin as JSON lines:
#   {"id": 3, "text": "...", "ref": "C:\\...\\ref-boy.wav", "ref_text": "..."}
#     -> {"id": 3, "ok": true, "file": "3.wav", "audio_s": 2.1, "took_s": 2.4}
# Everything stays on this computer. Output: 24 kHz, 16-bit mono WAV.
import json
import os
import re
import sys
import time
import wave

REF_SR = 16000
OUT_SR = 24000
STOP = '<|TARGET_CODES_END|>'
CODE_RE = re.compile(r'<\|speech_(\d+)\|>')


def say(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + '\n')
    sys.stdout.flush()


def build_prompt(ref_codes, ref_text, target_text):
    """The prompt Audar was trained on: the sample's words and codes, then the new words."""
    ref = ''.join('<|speech_%d|>' % int(c) for c in ref_codes)
    return ('user: Convert the text to speech:'
            '<|REF_TEXT_START|>%s<|REF_TEXT_END|>'
            '<|REF_SPEECH_START|>%s<|REF_SPEECH_END|>'
            '<|TARGET_TEXT_START|>%s<|TARGET_TEXT_END|>'
            '\nassistant:<|TARGET_CODES_START|>') % (ref_text, ref, target_text)


def parse_codes(text):
    """The sound codes in what the model wrote (up to the end mark)."""
    text = text.split(STOP, 1)[0]
    return [int(x) for x in CODE_RE.findall(text)]


def generate_codes(llm, tokens, end_id, max_tokens=2048):
    """Samples sound codes one token at a time. Each token is read with its special form shown, so
    the <|speech_N|> marks are never hidden by the library's plain-text output."""
    codes = []
    piece = {}
    n = 0
    for t in llm.generate(tokens, top_k=40, top_p=0.9, temp=1.0, repeat_penalty=1.1, reset=True):
        if t == end_id or t == llm.token_eos():
            break
        if t not in piece:
            m = CODE_RE.search(llm.detokenize([t], special=True).decode('utf-8', 'ignore'))
            piece[t] = int(m.group(1)) if m else None
        if piece[t] is not None:
            codes.append(piece[t])
        n += 1
        if n >= max_tokens:
            break
    return codes


def clean_text(text):
    """One line, no control characters, no marks the prompt uses."""
    text = re.sub(r'<\|[^|>]*\|>', ' ', str(text))
    text = re.sub(r'[\x00-\x1f]+', ' ', text)
    return re.sub(r'\s+', ' ', text).strip()[:400]


def write_wav(path, a):
    import numpy as np
    a = np.asarray(a, dtype=np.float32).reshape(-1)
    peak = float(np.max(np.abs(a))) if a.size else 0.0
    if peak > 0:
        a = a * (0.89 / peak)
    f = min(len(a) // 4, int(OUT_SR * 0.04))
    if f > 0:
        a[-f:] *= np.linspace(1, 0, f)
    pcm = (np.clip(a, -1, 1) * 32767).astype('<i2').tobytes()
    tmp = path + '.part'
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(OUT_SR)
        w.writeframes(pcm)
    os.replace(tmp, path)


def main():
    args = sys.argv[1:]
    model_path = args[args.index('--model') + 1]
    out_dir = args[args.index('--out') + 1]
    os.makedirs(out_dir, exist_ok=True)
    import numpy as np
    import torch
    import librosa
    from llama_cpp import Llama
    from neucodec import NeuCodec
    threads = int(os.environ.get('KHALFOUN_THREADS', '0') or 0) or max(2, (os.cpu_count() or 4) - 2)
    torch.set_num_threads(threads)
    t0 = time.time()
    llm = Llama(model_path=model_path, n_ctx=4096, n_gpu_layers=0, n_threads=threads, verbose=False)
    codec = NeuCodec.from_pretrained('neuphonic/neucodec').eval()
    refs = {}
    end = llm.tokenize(STOP.encode('utf-8'), add_bos=False, special=True)
    end_id = end[0] if len(end) == 1 else -1

    def ref_codes(path):
        key = (path, os.path.getmtime(path))
        if key not in refs:
            a, _ = librosa.load(path, sr=REF_SR, mono=True)
            wav = torch.from_numpy(a.astype(np.float32))[None, None, :]
            with torch.inference_mode():
                refs[key] = codec.encode_code(wav).squeeze().tolist()
        return refs[key]

    say({'ready': True, 'load_s': round(time.time() - t0, 1), 'threads': threads, 'sr': OUT_SR})
    for raw in sys.stdin:
        raw = raw.strip()
        if not raw:
            continue
        jid = None
        try:
            job = json.loads(raw)
            jid = int(job['id'])
            text = clean_text(job['text'])
            ref = str(job['ref'])
            ref_text = clean_text(job['ref_text'])
            if not text:
                raise ValueError('empty')
        except Exception as e:  # noqa: BLE001
            say({'id': jid, 'ok': False, 'error': 'bad_job: %s' % e})
            continue
        try:
            t1 = time.time()
            prompt = build_prompt(ref_codes(ref), ref_text, text)
            tokens = llm.tokenize(prompt.encode('utf-8'), add_bos=False, special=True)
            codes = generate_codes(llm, tokens, end_id)
            if len(codes) < 10:
                raise ValueError('no speech came out')
            with torch.inference_mode():
                a = codec.decode_code(torch.tensor(codes)[None, None, :]).cpu().numpy()[0, 0, :]
            name = '%d.wav' % jid
            write_wav(os.path.join(out_dir, name), a)
            say({'id': jid, 'ok': True, 'file': name, 'audio_s': round(len(a) / OUT_SR, 2), 'took_s': round(time.time() - t1, 1)})
        except Exception as e:  # noqa: BLE001
            say({'id': jid, 'ok': False, 'error': str(e)[:200]})


if __name__ == '__main__':
    main()
