# Khalfoun 3.3 — findings of the 10-specialist review

Ten read-only specialists audited 3.2.1 in parallel (maths, voice-in, voice-out/pronunciation, memory, signs/moves/effects, intelligence, screen vision, classroom layout, visual design, performance/stability). Each finding below was reproduced or traced in code by its specialist. IDs are used by the judge's plan.

## MATH
- M1 Trig in radians: «جا ٣٠» → −0.988; trig equations give long decimals. Fix: degrees for evaluate/solve/check (answers in [0°,360°)), radians stay for calculus; F(): sin→جا cos→جتا tan→ظا, log→لن, log/log(10)→لو.
- M2 Voice division never works: spoken-math matches «على» after light() turned ى→ي. Add نص/ثلث/ربع, «اس», «مية وخمسين».
- M3 Crashes: dependent/inconsistent systems (BooleanTrue .lhs), |x−3|=5 (symbol not real), symbolic coefficient (k x+3=7), compound inequality −2<2x+1<5.
- M4 Messy output: 0.5x → 1.00000000000000 (use rational=True/nsimplify); typed ² shows x^(2) + extra step; duplicate lines; evaluate shows result first.
- M5 Curriculum gaps: statistics (mean/median/mode/range/sd), fraction arithmetic with LCD steps, percentages.
- M6 Step clarity: real sign table for quadratic inequalities; elimination for systems; check all roots; stacked fractions in math-deck.

## VOICE IN
- V1 VAD never ends in steady class noise (noise floor frozen during speech) → 25 s clips; MIN_SENTENCE_MS includes pre-roll/hangover so bangs pass. Fix: voiced-time minimum, adaptive floor (min over 3 s), 8 s max outside session.
- V2 Streaming STT not bound to its segment: queued sentence A takes B's stream; dropped sentence leaves stream open → old command runs later. Fix: segment ids, cancel on drop.
- V3 False wake: student name «خلفان», and name anywhere in sentence. Fix: name only in first two words; «خلفان» only if ear confirms or no student named خلفان.
- V4 Hears his own voice as a command when barge-in active (clip started during his speech). Fix: drop clips that began while speaking unless ear heard name / phone mic.
- V5 Session mode: class chatter runs as commands with the regular brain («اكتب اسمك» types). Fix: in session without name, only fast commands or Claude-marked-addressed.
- V6 Dialect gaps: ويش/وش/ايش→شو normalisation; «عطني مؤقت», «نقي طالب», «ارقد», «اقلب الصفحة»; «شغل لي مؤقت» → open_unknown.
- V7 Speed: one-breath «يا خلفون افتح الحاسبة» transcribed twice; transcribe full clip once when ≤5 s.

## VOICE OUT / PRONUNCIATION
- P1 Order bug: spokenMath turns lone ص into «صاد» before expandShortForms: «١٠:٣٠ ص» → صاد; «ص ٢٣» → «صاد 23» (want صفحة). «أ. شاهر» → letter أ + pause. Fix: expandShortForms first; ص+digit→صفحة, أ./د. titles.
- P2 Powers/signs: «س^(-٢)» reads caret; «٣س-٢» minus not read after letter; 2x/٢أ spacing.
- P3 Fractions/dates: ½ ¾ ⅓ unread; mixed «٣ ١/٢»; «س/٢»; dates d/m/y read as fractions.
- P4 Number agreement: «٥ نجمة», «١ مرات» in templates (use countPhrase); voice «٣ دقايق» → ثلاث (feminine nouns 3–10).
- P5 Decimals «٣٫٥» → فاصلة; thousands separators; √ → «جذر», √(…) grouping.
- P6 SSML prosody by sentence type (! praise, ؟ question); Azure→local mid-reply voice jump.
- P7 Persian digits ۳۴; bubble tashkeel stripping inconsistent (overlay 400, 719).

## MEMORY
- R1 «وين وقفنا» returns another class's lesson: key = subject+time, fallback to last() of any class. Fix: key by class only; never fall back across classes.
- R2 «انسَ» wipes roster/timetable/stars (dialog says settings stay); cached lessons write back; teacher-notes not cleared. Fix: split «انسَ اللي تعلمته» vs «امسح بيانات الصف» (+second confirm), backup first.
- R3 Corrupt memory.json silently replaced by {} then saved → total loss. Fix: keep corrupt copy, load rolling .bak (daily, keep 7), log refusals.
- R4 teacher-notes.json non-atomic, concurrent writes; lesson-state.json too. Fix: JsonStore.
- R5 Deleting a note leaves claudeNotes copy sent to Claude every turn. Fix: one store, or show/delete both; voice «انسَ اللي قلته عن X».
- R6 Feature: per-class rosters/notes, «ملاحظة عن X», export, award() asks before adding unknown names. Minor: no will-quit flush of 700 ms save delay.

## SIGNS / MOVES / EFFECTS
- S1 Interrupted countdown keeps ticking (timer chain not cleared) → double tick tracks.
- S2 Voice signs: «مو صح» shows ✔; 7 signs unreachable by voice; partial normalisation. Fix: normalize both sides, whole words, negation, aliases.
- S3 18/36 signs below 4.5:1 contrast (white on yellow 1.66). Fix: dark text on light colours, bigger words, outline.
- S4 Missing maths signs: think_time (10–60 s ring), step_by_step, check, pens_down, partial, discuss.
- S5 Kinder wrong answer (no shaming red ✘ + «aww»); ordered PRAISE_TIERS.
- S6 .sign.at scale overwritten by keyframes (positioned signs full size); no reduced-motion. Minor: moveFromWords 2-letter matches; tickle sound orphan; Claude move tool accepts loop moves (walk, hold_up).

## INTELLIGENCE
- I1 Session mode: overheard chatter gets filler bubble + spoken «لحظة»; follow-up path omits session:true. Fix: no filler in session; local addressed-check.
- I2 Streaming deltas ignored; onEvent text skips speakable() → said twice with markdown. Fix: speak first clause early; dedupe normalized.
- I3 Prompt/tool contradictions: ask_user scope, feel tool extra call per reply, quiet token "" vs [quiet], mark vs screen_mark, «احسب» vs never compute; no hint-before-answer; answer key not stored (no tool).
- I4 Injection: OCR/web text unmarked in user turn; WebFetch any URL; learn/remember persist into system prompt. Fix: wrap untrusted, restrict WebFetch, toast learned notes.
- I5 Robustness: interrupt() unbounded; late result resolves next turn; 180 s timeout; global turnSteps.
- I6 Routing/context: open/close/greet/reminder/undo not fast; needsScreen fires on هذا/فوق; OCR uncapped; session grows all day.

## SCREEN VISION
- E1 Screenshot 1568×882 exceeds token budget → API downsizes → clicks off by ~7.7% (≈130 px). Fix: size so ceil(w/28)*ceil(h/28) ≤ 1568.
- E2 Privacy mask gaps (Meet in Chrome, Teams in Edge, PiP, WebView2) and fails open when win_list fails. Fix: patterns, fail closed, pad rects.
- E3 Question board never enlarges small crops; +/− no effect. Fix: scale to fit; one-tap enhance.
- E4 Hide-by-opacity flicker on every look; use setContentProtection around capture.
- E5 Second screen (projector extend) not handled; DPI awareness system-only.
- E6 OCR: single engine; merge ar+en; warn when Arabic OCR missing; upscale crops.

## CLASSROOM LAYOUT
- L1 Everything piles top-centre: timer under pen palette, qboard ✕ under palette, race/doc-bar/halt/TV bar same spot. Fix: status strip + tool rail.
- L2 No z-index scale (graph/qboard/doc all z2; confetti over graph; screen-fx over halt banner). Fix: layer tokens.
- L3 Panels land on Khalfoun's corner; class mode walks him to centre where panels go. Fix: stage zone excludes his corner.
- L4 Text too small for 8 m (bubble 17px, ltv-status 17, steps-chip 17, graph ticks 13, step explanation size*0.55, noise-label 12). Tokens --fs-teach max(40px,5.2vh), --fs-label max(26px,3.4vh).
- L5 Projector contrast: steps on desktop with thin outline; .dim opacity .45; ticks #555.
- L6 Off-screen at 1366×768/125%; quiz-board no max-height. Preview fake windows z-index misleads screenshots (preview-desktop.js:23).

## VISUAL DESIGN
- D1 Two design systems (warm paper+ink border vs plain white+blue); 76 hex colours, 21 font sizes. Proposed tokens (warm palette kept).
- D2 Quiz "right" by colour only; .dim unreadable.
- D3 Projection min font (11–13px labels).
- D4 Layer collisions (ink-bar over timer; bubble over guide panel).
- D5 Backing plate for screen maths; qboard text clipping.
- D6 Infinite loops of animation; reduced-motion incomplete. Also: wheel names upside down; RTL quiz arrows reversed; 12px status dot.

## PERFORMANCE / STABILITY
- F1 Frozen/crashed renderer keeps capturing the mouse over the full screen → laptop looks frozen. Fix: setIgnoreMouseEvents(true) on gone/unresponsive, forcefully crash + reload after 10 s, GPU child-process-gone.
- F2 60 fps loop never rests (asleep/idle/hidden). Fix: 15 fps idle, 4 fps asleep, stop hidden.
- F3 Stuck PowerShell helpers never restart (office-host, windows-watcher waiting forever, fgHelper late answers). Fix: kill+respawn on timeout.
- F4 Pyodide loads at start, never unloads (hundreds of MB). Fix: lazy + idle unload.
- F5 Claude process all day, session images pile up. Fix: idle close, fresh after ~20 images.
- F6 Main-thread work (ear ONNX 12×/s, lessonSnapshot every 3 s of 300 strokes, ink unbounded). Small: temp dir per watcher start; old ONNX sessions not released.
