# Khalfoun 3.15 — natural conversation and barge-in (design)

Roadmap phase 9 (research doc section ٧ / المرحلة ٩). The user could not be asked; the calls below
are the builder's own and are marked as such.

## Intent
The teacher talks to Khalfoun like a person: a sentence ends shortly after he really stops
(not 650 ms+ later, not cut while he thinks mid-sentence), and he can interrupt Khalfoun while
Khalfoun speaks — Khalfoun stops at once and listens. Khalfoun's own voice from the speakers must
never interrupt him.

## Goals / non-goals / anti-goals
- Goals: on-device neural VAD (Silero v5), ~450 ms end of speech, a text rule that waits longer
  after Arabic words that mean "not done", barge-in after ~250 ms of the teacher's voice, stop
  words («خلاص/اسكت/بس») while he speaks, a settings switch (existing `bargeIn`), diag log lines.
- Non-goals: Smart Turn v3 (see below), changing speech recognition, voice output streaming
  (another agent), new UI beyond the existing switch.
- Anti-goals: Khalfoun interrupting himself (echo), CPU when the mic is off, sending more audio
  to the cloud than before.

## Approaches considered
1. **Silero v5 in the page (onnxruntime-web wasm, single thread) + pure endpointer/barge-in
   logic in `core/turn-taking.js` (chosen).** Same runtime and CSP path as the «يا خلفون» ear;
   ~1.6 ms per 32 ms frame in Node wasm; 2.3 MB MIT model can ship in `assets/vad/`.
2. TEN VAD (508 KB, faster end detection): needs its own wasm build / license review (Apache
   with extra terms); not on npm in a form we can pin here. Rejected for now.
3. Keep the energy VAD and only tune numbers: cannot tell a voice from a fan or a desk, so the
   end-of-speech cannot be shortened safely in a classroom. Kept only as the fallback.

Smart Turn v3 (BSD-2, ~8 MB, claims Arabic): not included. It needs Whisper log-mel features
(8 s window) re-implemented in JS, the model could not be fetched or verified in this sandbox
(Hugging Face blocked), and there is no Omani speech here to check that it does not cut the
teacher early. The text rule covers the common Arabic "not done" cases; Smart Turn stays a
roadmap item.

## Design
- `assets/vad/silero_vad.onnx` (Silero VAD v5, MIT, sha256 pinned in a test, NOTICE.md). Taken
  from the npm package `@ricky0123/vad-web@0.0.31` (`dist/silero_vad_v5.onnx`) because GitHub
  raw was not reachable.
- `renderer/silero-vad.js`: `SileroVad` (512-sample frames + 64-sample context + LSTM state,
  as the official wrapper) and `NeuralVad` (16 kHz in, 32 ms frames, pre-roll, segments out,
  per-frame callback, timing stats). The ONNX runtime is passed in (tests use Node's build).
- `core/turn-taking.js` (pure, tested):
  - `Endpointer`: hysteresis (start ≥ 0.5 for ~96 ms with an energy floor that adapts to the
    room, continue ≥ 0.35), end after `endMs` (450) of real silence, `extend(ms)` for the text
    rule, max length cut, `restart()`.
  - `turnHoldMs(text, {dictation})` / `isUnfinished`: trailing و/يعني/اللي/بس/ثم/لكن/عشان/في/
    على/من/الى/اذا…, a lone command verb («افتح», «اكتب»), an operator or a number in dictation →
    wait longer for the rest; otherwise 0.
  - `isStopWords(text)`: «خلاص», «اسكت», «بس», «وقف», «كفايه», «اص»… (normalised).
  - `BargeIn`: per 32 ms frame {mic level, speech prob, Khalfoun's output level}. Learns the echo
    coupling (mic/out) while he speaks (warm-up ~400 ms the first time, kept afterwards); a frame
    is the teacher only if prob ≥ 0.6 and mic > margin × coupling × (max output in the last
    250 ms, covering the echo delay) — or, with no output reference (Windows voice), above
    margin × his own echo baseline. Fires after 250 ms of such frames (short gaps forgiven).
- `WakeListener`: a 32 ms batching worklet processor; with `useNeural(vad)` the mic goes through
  Silero instead of the energy VAD (fallback when the model fails to load). `onFrame` feeds the
  barge-in detector; `restartSegment()` drops the echo before the interruption; `holdLonger(ms)`.
- `overlay.js` (small): loads the VAD with the ear's ORT; listening stays on while he speaks when
  the VAD is loaded and `bargeIn` is on; on barge-in: `voiceOut.stop()` (mouth closes),
  `present` gesture («تفضل»), status listening, a follow-up window so the next sentence needs no
  name, log `page: barge-in …`. A sentence during his speech that had some teacher voice but not
  enough to fire is checked for stop words. Session/dictation sentences whose text is unfinished
  are held and merged with the next one. Azure partials extend the endpointer.
- Logs: `page: vad ready …`, `page: vad: sentence … end after … ms silence`, periodic ms/frame,
  `page: barge-in …`.
- CPU: work only while the mic is open; one inference per 32 ms frame; worklet posts 32 ms
  batches instead of 128-sample chunks.
