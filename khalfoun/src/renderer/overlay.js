// The overlay page: puts the brain, the character, movement, voice and the
// panels together. Runs inside a transparent always-on-top window that lets
// clicks pass through everywhere except Khalfoun and his panels.

import { Brain } from '../core/brain.js';
import { createAvatar } from './avatar.js';
import { createTalkGestures } from '../core/talk-gestures.js';
import { createBodyLanguage } from './body-language.js';
import { Animator, EMOTION_ANIMATION } from './animations.js';
import { Motion } from './motion.js';
import { visiblePlatforms } from './platforms.js';
import { Recorder } from './recorder.js';
import { WakeListener, setMicChoice } from './wake-listener.js';
import { findWakeWord } from '../core/wake.js';
import { recognize, phraseKey, splitCommands } from '../core/intents.js';
import { parsePressCommand } from '../core/ui-resolve.js';
import { decide } from '../core/permissions.js';
import { toArabicDigits } from '../core/arabic.js';
import { DesktopWatcher } from '../core/desktop.js';
import { VoiceOut } from './voice-out.js';
import { EdgeSynth } from './edge-synth.js'; // 5.17
import { withoutOwnWords, missedOverHim } from '../core/own-echo.js'; // 5.17
import { getBridge } from './bridge.js';
import { SoundPlayer, ANIMATION_SOUND } from './sounds.js';
import { Effects } from './effects.js';
import { NameWheel, RaceBoard, NoiseGauge, CameraPanel, VoiceTestPanel } from './classroom-ui.js';
import { EarTrainerPanel } from './ear-ui.js';
import { EarStream, EarTrigger } from './ear-model.js';
import { TurnTaking } from './turn-ui.js';
import { SILERO_URL, SileroVad, pressVad } from './silero-vad.js';
import { isStopWords, quietsHim, turnHoldMs } from '../core/turn-taking.js';
import { isOrderBefore, orderToHim, toSomeoneElse } from '../core/for-him.js';
import { LiveEar } from './live-ear.js'; // 5.16
import { TurnGate, commandKind, forbids } from '../core/turn-gate.js';
import { failLine } from '../core/mind-rules.js';
import { ScreenFx } from './screen-fx.js';
import { CameraPick } from './camera-pick.js';
import { StepsDeck, stepWord } from './steps.js';
import { DocView } from './doc-view.js';
import { GraphPanel } from './graph-panel.js';
import { SolidView } from './solid-view.js';
import { PlaneView } from './plane-view.js';
import { parsePlane } from '../core/plane-intents.js';
import { coord as planeCoord, num as planeNum } from '../core/transform2d.js';
import { parseSolid } from '../core/solid-intents.js';
import { LiveExplain } from './live-explain.js';
import { BodyMathCard } from './body-math-card.js';
import { parseMovesRequest, cleanMove } from '../core/body-math.js';
import { sfxPlan } from '../core/alive/sfx.js'; // 5.13 the little sounds of the living teacher
import { parseLiveRequest, liveControl, closesIt, cardOrder } from '../core/live-intents.js';
// 3.23 «اللقطة»: «عرض خلفون», his short show for the class
import { isShowcaseAsk } from '../core/showcase.js';
import { ShowcasePlayer } from './showcase-player.js';
import { parseStageRequest } from '../core/stage-intents.js';
import { catalogScript, galleryScript } from '../core/anim-catalog.js';
import { AUDAR_CLOUD_ERRORS, AUDAR_CLOUD_STEPS } from '../core/audar-cloud.js';
import { LESSONS } from '../core/stage-lessons.js';
import { LessonLibrary } from './lesson-library.js';
import { parseLessonRequest } from '../core/lesson-intents.js';
import { BookTalk } from './book-talk.js'; // 5.13 the grade 9 and 10 books
import { SOLID_NAMES } from '../core/solid3d.js';
import { SafetyUi } from './safety-ui.js';
import { createPilotUi, planDoor } from './pilot-ui.js';
import { runSpeedTest, wantsSpeedTest } from './speed-test.js';
import { QuizBoard } from './quiz-board.js';
import { GameShowBoard } from './game-show.js';
import { mathsRound } from '../core/class-quiz.js';
import { parseQuizCommand } from '../core/quiz-show.js';
import { parseCurriculumAsk, lookup as curriculumLookup, addressOf, UNCERTAIN_TOPICS, gradeIn } from '../core/curriculum-om.js';
import { parseStudyCommand } from '../core/study-pack.js';
import { Attendance } from '../core/attendance.js';
import { noteResults as noteWarmup, pickWarmup, markShown, parseWarmupAsk, classKey } from '../core/warmup.js';
import { TEMPLATES as LESSON_TEMPLATES } from '../core/maths-lessons.js';
import { QuestionBoard } from './question-board.js';
import { LessonBoard } from './board.js';
import { parseBoard } from '../core/board-intents.js';
import { withLastAnswer } from '../core/results-memory.js';
import { LivePick } from './live-pick.js';
import { frameInterval } from './frame-rate.js';
import { PronFix, wordAtPoint } from './pron-fix.js';
import { blurFaces } from './face-blur.js';
import { Signs, SIGNS, signFromWords } from './signs.js';
import { MORE_ANIMATIONS } from './animations-more.js';
import { ANIMATIONS } from './animations.js';
import { MemoryPanel } from './memory-panel.js';
import { PersonaState } from '../core/persona-state.js';
import { pronounceCommand, howDoYouSay, wordKey } from '../core/pronounce.js';
import { LessonMemory, asksWhereWeStopped } from '../core/lesson-memory.js';
import { parseRememberCmd } from '../core/recall.js';
import { currentClass } from '../core/schedule.js';
import { Suggester, LessonWatch, momentFromWords, routineCommand, routinePattern, dictionaryCommand, applyDictionary } from '../core/proactive.js';
import { fastPlan, isFast } from '../core/fast-layer.js';
import { notJustThat } from '../core/quick-plan.js';
import { notAnOrderNow, parseOrder, saidToPupils } from '../core/pilot.js';
import { FirstAudio, speechEndedAt, SentenceTimes } from '../core/latency.js';
import { seriousReason, seriousCommand } from '../core/serious-guard.js';
import { colorsCommand } from '../core/safe-colors.js';
import { useSafeColors } from './maths-painters.js';
import { mathCommand } from '../core/spoken-math.js';
import { knownSum } from '../core/known-sums.js'; // 5.13
import { rightWay } from '../core/right-way.js';
import { classSaid } from '../core/class-said.js'; // 5.13
import { isKnowledgeAsk } from '../core/question-key.js'; // 5.13
import { presentCommand } from '../core/present.js';
import { mathDeck } from '../core/math-deck.js';
import { cleanSketch, mathText } from '../core/math-sketch.js';
import { setMathPrefs, mathHTML } from './math-render.js';
import { GUIDE } from '../core/guide.js';
import { STAR_MILESTONES as STAR_STEPS } from '../core/classfun.js';
import { InkLayer } from './ink.js';
import { hexOf } from '../core/colours.js';
import { createInkOrders } from './ink-orders.js';
import { normalize } from '../core/arabic.js';
import { MindClient, FEELING_LOOK, yesNo } from './mind-ui.js';
import { createRoomEarLoop } from './room-ear-loop.js';
import { waitTimeMs } from '../core/spontaneous.js';
import { createBackchannel } from '../core/listen-backchannel.js';
import { remoteKeyFrom, REMOTE_REFUSAL } from '../core/remote-keys.js';
import { stripTashkeel } from '../core/speech-text.js';
import { settingsVoice } from '../core/settings-trim.js';
import { bubbleLabel } from '../core/bubble-pref.js';
import { KEY_PAGES, catchHint } from '../core/key-links.js';
import { memoryVoice } from './memory-voice.js';
import { createScreenUi } from './screen-ui.js';

const CHAR_W = 170;
const CHAR_H = 209;
const PREVIEW_TASKBAR = 44;
const IDLE_ANIMS = ['look_around', 'whistle', 'stretch', 'adjust', 'peek', 'sneeze', 'flex', 'yawn', 'scratch', 'spin', 'coffee', 'cheeky', 'think', 'read', 'sway', 'tiptoe', 'bounce', 'fan', 'shrug', 'idea', 'read_glasses', 'wink', 'stargaze', 'look_up', 'wiggle', 'hiccup', 'calculate'];

const $ = (id) => document.getElementById(id);
const bridge = getBridge();
const isPreview = bridge.platform === 'preview';
if (isPreview) document.documentElement.classList.add('preview');

const els = {
  stage: $('stage'), bubble: $('bubble'), bubbleText: $('bubble-text'), command: $('command'), input: $('command-input'),
  mic: $('mic'), micLevel: $('mic-level'), onboarding: $('onboarding'), settings: $('settings'), ear: $('ear'), dictation: $('dictation'), timer: $('timer'),
};

const workArea = () => ({ width: window.innerWidth, height: window.innerHeight - (isPreview ? PREVIEW_TASKBAR : 0) });

let brain;
let voiceAvailable = false;
let cloudInfo = { claude: false, azure: false, use: {} }; // the person's own cloud keys (status only)
// Claude is the only mind (the Ollama model and the Gemini brain were removed in 4.1).
const claudeOnly = () => brain?.memory.data.mind === 'claude';
let followUntil = 0; // after he answers, a follow-up needs no «يا خلفون» for a few seconds
// He starts as the 2D drawing (instant) and becomes 3D once the settings are read (avatar.js).
const character = createAvatar(els.stage, {
  log: (t) => bridge.note?.(t),
  loadVrm: () => (bridge.avatar?.load ? bridge.avatar.load() : Promise.resolve(null)),
  allowSoftware: new URLSearchParams(location.search).has('softgl'), // browser UI checks only
  play: (n) => animator.play(n), // 3.19: gestures on the flat body play the nearest animation
});
const avatarWanted = (d) => {
  const forced = new URLSearchParams(location.search).get('avatar');
  return ['2d', '3d', 'vrm'].includes(forced) ? forced : ['2d', '3d', 'vrm'].includes(d?.avatar) ? d.avatar : '3d';
};
const animator = new Animator();
// body language while he speaks: hand beats on his voice, a nod, a sway, a cue per sentence
const talkGestures = createTalkGestures();
// 3.19: a meaningful gesture per sentence (Claude's [gesture:…] tags or the words) and [look:…]
const bodyLanguage = createBodyLanguage({
  character, note: (t) => bridge.note?.(t), lookPoint: (id) => lookPoint(id),
  // 3.26: a feeling written mid-sentence or an emoji turns his face; «*يحك راسه*» plays the move
  feel: (f) => { const look = FEELING_LOOK[f]; if (look) character.setEmotion({ emotion: look[0], intensity: 2 }); },
  play: (move) => animator.play(move),
  level: () => character.motionLevel,
  cue: (t) => talkGestures.cue(t), // 5.7: the sentence's cue when it really sounds
  accent: (name) => talkGestures.accent(name), // 5.7: a nod/shake/tilt just before a word that matters
});
/** Where a [look:…] target is on the screen (CSS px). */
function lookPoint(id) {
  const st = els.stage?.getBoundingClientRect();
  const cx = st ? st.left + st.width / 2 : innerWidth / 2;
  const cy = st ? st.top + st.height * 0.3 : innerHeight / 2;
  if (id === 'board') {
    const o = lessonBoard?.state?.objects?.filter((x) => x.rect && !x.hidden && !x.thumb).pop();
    if (o) { const r = lessonBoard.px(o.rect); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }
    return { x: innerWidth / 2, y: innerHeight * 0.4 };
  }
  if (id === 'screen') return { x: innerWidth / 2, y: innerHeight / 2 };
  if (id === 'teacher') return { x: innerWidth / 2, y: innerHeight - 20 };
  if (id === 'up') return { x: cx + 60, y: cy - 400 };
  if (id === 'down') return { x: cx, y: cy + 400 };
  if (id === 'left') return { x: cx - 500, y: cy };
  if (id === 'right') return { x: cx + 500, y: cy };
  return null;
}
const motion = new Motion(workArea(), { width: CHAR_W, height: CHAR_H });
const recorder = new Recorder();
const sounds = new SoundPlayer({ enabled: false });
// Classroom joy: screen effects, the name wheel, the camel race and the noise meter.
const effects = new Effects(document.body);
const wheel = new NameWheel(document.body);
const raceBoard = new RaceBoard(document.body);
const noise = new NoiseGauge(document.body);
const CLASS_SCALE = 1.9; // «وضع الصف»: big enough for the back row on a projector
let classMode = false;
// Writing and drawing on the screen (voice, or the teacher's own pen).
let lessonBoard = null; // the lesson board (layouts, moving things, the results record): made once the panels exist
const ink = new InkLayer({ onChange: (on) => { if (!on) setInteractive(false); }, onClear: () => lessonBoard?.inkCleared(), onStroke: (pts) => screenUi?.inked?.(pts) });
/** The teacher's digits for maths on the screen (settings → كتابة الرياضيات). */
const mathDigits = () => (brain?.memory?.data?.digits === 'latin' ? 'latin' : 'arabic');
/** How maths is written (direction, the minus sign, digits), applied to every painter at once. */
function applyMathPrefs() {
  const d = brain?.memory?.data || {};
  setMathPrefs({ dir: d.mathDir, minusSide: d.minusSide, digits: mathDigits() });
  ink.redraw();
}
// The voice session: after «يا خلفون», every sentence is a command until «خلاص» or a quiet spell.
let sessionUntil = 0;
let waitingQueue = false; // a queued command waits for the step before it (a file, an answer) to finish
// 5.3 one job at a time (core/turn-gate.js, the rule is written there): a stop word stops every job
// at once, a correction replaces the job being done, any other command waits its turn, and the
// same words heard twice are done once. Jobs: the mind's turns and local actions on the PC.
let hearingKey = null; // the words of the sentence being handled now (its local action carries them)
let ownJob = null; // the job whose own step is being handled now (the mind's classroom tool): its action is part of it
const gate = new TurnGate({ note: (t) => bridge.note?.(t), onCancel: (job, why) => stopWork(why) });
/** Everything the stopped job still had going: the mind, his voice, the countdown, the plan's next parts. */
function stopWork(why) {
  bridge.note?.(`stop work (${why})`);
  // «وقف» stops a live explanation too (a correction or a stuck job does not)
  if (!/^(?:replaced|took too long)/.test(String(why))) holdCard();
  mind?.cancel?.();
  voiceOut.stop();
  safety.cancel();
  safety.steps?.(null);
  pilotUi?.stop(); // 5.13
  waitingQueue = false;
  if (brain) brain.queue = [];
  turn?.clearHeld?.();
  // 5.3: a job let go because it never ended is said in one short line (never silence)
  if (why === 'took too long') handle({ say: failLine('timeout'), situation: 'job_overdue' });
}

// ------------------------------------------------------------------ bubble

let bubbleTimer = null;
let typeTimer = null;
let bubbleUntil = 0;
let bubbleShownAt = -1e9; // his little chatter sounds follow a new bubble for a moment

let framesThisSecond = 0; // drawing health, reported in the diagnostics log

/** @param {number} [keep] 3.13: characters already shown (a streamed reply grows: they stay, the rest types on) */
let lastAsked = null; // 5.8: the newest line, so a question asked while the bubble is off still shows with its buttons
function showBubble(text, mood, long = false, keep = 0, force = false) {
  lastAsked = { text, mood };
  // 5.8 «خبّي الفقاعة» (button, badge, settings, voice or phone): he still acts and talks, without the box of words
  if (bubbleHidden && !force) {
    if (!els.bubble.hidden && performance.now() > bubbleUntil && $('bubble-choices').hidden) els.bubble.hidden = true;
    return;
  }
  clearTimeout(bubbleTimer);
  clearInterval(typeTimer);
  els.bubble.hidden = false;
  els.bubble.className = `bubble mood-${mood || 'calm'}${long ? ' long' : ''}`;
  // restart the pop animation (not when a streamed reply just grows)
  if (!keep) void els.bubble.offsetWidth;
  const chars = Array.from(String(text || ''));
  const full = chars.join('');
  els.bubble.setAttribute('aria-label', full);
  // Typewriter driven by the clock, not by counting timer ticks, so a slowed-down
  // timer can never leave the bubble empty; when the page cannot animate, the
  // whole sentence appears at once.
  const started = performance.now() - Math.max(0, Number(keep) || 0) * 15;
  const reveal = () => {
    const shown = document.hidden ? chars.length : Math.min(chars.length, Math.ceil((performance.now() - started) / 15) + 1);
    els.bubbleText.textContent = shown >= chars.length ? full : chars.slice(0, shown).join('');
    if (shown >= chars.length) clearInterval(typeTimer);
  };
  reveal();
  typeTimer = setInterval(reveal, 30);
  setTimeout(() => { if (els.bubbleText.textContent !== full && !els.bubble.hidden && els.bubble.getAttribute('aria-label') === full) { clearInterval(typeTimer); els.bubbleText.textContent = full; } }, chars.length * 15 + 400);
  bubbleShownAt = performance.now();
  if (!voiceOut.enabled) sounds.babble(full, mood);
  // Long answers (summaries, questions) stay up longer; a click on the bubble closes it.
  const ms = Math.min(long ? 60000 : 10000, 2200 + chars.length * 65);
  bubbleUntil = performance.now() + ms;
  bubbleTimer = setTimeout(hideBubble, ms);
  // One health check per bubble for the diagnostics log.
  setTimeout(() => {
    const r = els.bubble.getBoundingClientRect();
    const cs = getComputedStyle(els.bubbleText);
    bridge.note?.(`bubble «${full.slice(0, 60)}» shows ${Array.from(els.bubbleText.textContent).length}/${chars.length} chars, visible=${!els.bubble.hidden}, page=${document.visibilityState}, frames/s=${framesThisSecond}, box=${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}, color=${cs.color}, font=${cs.fontFamily.split(',')[0]} ${cs.fontSize}`);
  }, 1500);
}

/** Presenting on the screen by voice: read the slide aloud, or mark a line where it is. */
async function localPresent(pc, t) {
  bridge.note?.(`heard «${t}» → present ${pc.op}${pc.style ? ` ${pc.style} «${pc.target}»` : ''}`);
  const r = await bridge.screen.present(pc.op === 'mark' ? pc : { op: 'read' }).catch(() => null);
  if (!r?.ok) {
    // not found by the local reading: Claude looks at the picture when it is on
    if (pc.op === 'mark' && mind?.on) { mind.ask(t, { via: 'voice' }); return; }
    showBubble(r?.error === 'level_too_low' ? 'أحتاج صلاحية أعلى عشان أقرأ الشاشة (من الإعدادات).' : r?.error === 'not_found' ? 'ما لقيته في الشاشة 🤔' : 'ما قدرت أقرأ الشاشة الحين.', 'sorry', true);
    return;
  }
  if (pc.op !== 'mark') {
    const said = r.text || 'ما فيه كلام مكتوب في الشاشة.';
    showBubble(said, 'calm', true);
    if (voiceOut.enabled && r.text) voiceOut.speak(r.text);
    return;
  }
  animator.play('point');
  if (['highlight', 'underline', 'circle'].includes(pc.style)) ink.mark([r.rect], { mark: pc.style, color: pc.style === 'highlight' ? 'yellow' : 'red' });
  else if (pc.style === 'zoom') {
    const snap = await bridge.screen.region?.(r.rect).catch(() => null);
    if (snap?.ok) screenFx.play({ op: 'region', effect: 'zoom', rect: snap.rect || r.rect, image: snap.image, hold: 7 }).catch(() => {});
  } else signs.mark(pc.style, r.rect, { seconds: pc.style === 'spotlight' ? 8 : 4 });
}

/** 5.4: a button pressed by its name, on the PC; anything unclear goes on to Claude (or is said plainly). */
async function localPress(press, t, opts = {}) {
  // checked here first, then again in the main process (the executor)
  if (!decide({ type: 'ui_do', params: { index: 0, op: 'invoke' } }, brain.memory.data).allowed) {
    showBubble('أحتاج صلاحية أعلى عشان أضغط الأزرار (من الإعدادات).', 'sorry', true);
    return;
  }
  bridge.note?.(`heard «${t}» → press «${press.name || press.roleWord}»${press.ordinal != null ? ` #${press.ordinal}` : ''}`);
  setInteractive(false);
  const r = await bridge.hands.pressNamed(t).catch(() => null);
  if (r?.ok) { animator.play('point'); showBubble(r.op === 'focus' ? `حطيت المؤشر في «${r.name}» ✍️` : `ضغطت «${r.name}» 👍`, 'happy'); return; }
  if (r?.why === 'secure') { showBubble('هذي خانة كلمة سر، ما ألمسها أبداً. اكتبها بنفسك 🔒', 'calm', true); return; }
  // Claude reads the screen and asks the teacher before a risky one
  if (r?.handOff !== false && mind?.on) { hear(t, { ...opts, noPress: true }); return; }
  if (r?.why === 'risky') { showBubble(`«${r.name}» يرسل أو يحذف شي وما ينرد، فما أضغطه بالأمر السريع. اضغطه بنفسك لو متأكد.`, 'calm', true); return; }
  if (r?.why === 'ambiguous') { showBubble(`فيه أكثر من واحد: ${(r.choices || []).map((c) => `«${c}»`).join(' و')}. قول اسمه كامل.`, 'thinking', true); return; }
  if (r?.why === 'not_found') { showBubble('ما لقيت هالزر في النافذة اللي قدام 🤔', 'sorry', true); return; }
  if (r?.why === 'level_too_low') { showBubble('أحتاج صلاحية أعلى عشان أضغط الأزرار (من الإعدادات).', 'sorry', true); return; }
  if (r?.why === 'unsupported') { hear(t, { ...opts, noPress: true }); return; }
  showBubble('ما قدرت أضغطه الحين.', 'sorry', true);
}

function hideBubble() {
  clearInterval(typeTimer);
  els.bubble.hidden = true;
  bubbleUntil = 0;
}

// ----------------------------------------------------------------- replies

let mind = null; // the Claude mind (MindClient), when the teacher linked his Claude subscription
let lastReply = null; // for automated checks
const recentSituations = []; // for automated checks

let lastPickAt = 0;
let liveStateNow = 'off'; // the live camera pick's state, for the phone's buttons
let conceptTimer = null;
/** 3.22: a reply that waits for Khalfoun to finish talking instead of cutting him (a reminder). */
const politely = (reply) => (reply ? { ...reply, polite: true } : reply);

function handle(reply) {
  if (!reply) return;
  if (['pick_result', 'pick_new_round', 'wheel_result'].includes(reply.situation)) { lastPickAt = Date.now(); const who = brain.room().picked.at(-1); if (who) remember('student', who); }
  if (reply.situation === 'award_ok') { const e = brain.room().log.at(-1); if (e?.k === 'star') remember('student', e.n); }
  if (reply.situation === 'celebrate' || reply.effect === 'fireworks') setStatus('celebrating');
  // The wheel spins first; the name is said when it stops.
  if (reply.wheel) {
    const spinning = reply.wheel;
    animator.play('spin');
    sounds.effect('giggle');
    wheel.spin(spinning, { reduced: effects.reduced }).then(() => handle({ ...reply, wheel: null, effect: reply.effect || 'confetti' }));
    lastReply = reply;
    return;
  }
  lastReply = reply;
  recentSituations.push(reply.situation);
  if (recentSituations.length > 20) recentSituations.shift();
  if (reply.emotion) character.setEmotion(reply.emotion);
  if (reply.costume !== undefined) character.setCostume(reply.costume);
  // 5.8 «رجّع الفقاعة»: on before the line is shown; «خبّي الفقاعة»: the line shows, then it goes
  if (reply.behavior === 'bubble:on') setBubbleHidden(false, { via: 'voice' });
  if (reply.behavior === 'bubble:off' && !voiceOut.enabled) reply = { ...reply, say: BUBBLE_SILENT_LINE, long: true };
  if (reply.say) {
    showBubble(reply.say, reply.emotion?.emotion, reply.long);
    if (voiceOut.enabled && !recorder.active && !reply.quiet) voiceOut.speak(reply.say, { priority: reply.polite ? 'polite' : 'normal' });
  }
  const anim = reply.animation || EMOTION_ANIMATION[reply.emotion?.emotion];
  if (anim && anim !== 'sleep') animator.play(anim);
  if (reply.situation === 'sounds_on' || reply.situation === 'sounds_off') sounds.setEnabled(brain.memory.data.sounds !== false);
  if (anim && ANIMATION_SOUND[anim]) setTimeout(() => sounds.effect(ANIMATION_SOUND[anim], reply.emotion?.emotion), 120);
  switch (reply.behavior) {
    case 'come': motion.come(); break;
    case 'away': motion.goAway(); break;
    case 'sleep': motion.sleep(); break;
    case 'wake': motion.wake(); break;
    case 'dance': if (!reply.animation || reply.animation === 'dance') animator.play(Math.random() < 0.5 ? 'cane_dance' : 'dance', 4.8); else animator.play(reply.animation, 4.8); break;
    case 'jump': animator.play('jump'); break;
    case 'stop': motion.stop(); animator.stop(); break;
    case 'move:right': motion.free(); motion.step(260); break;
    case 'move:left': motion.free(); motion.step(-260); break;
    case 'move:edge_right': motion.free(); motion.toEdge(1); break;
    case 'move:edge_left': motion.free(); motion.toEdge(-1); break;
    case 'move:center': motion.free(); motion.goToX(window.innerWidth / 2); break;
    case 'move:run': motion.free(); motion.toEdge(motion.center < window.innerWidth / 2 ? 1 : -1); break;
    case 'move:mouse': motion.free(); motion.goToX(lastMouseX ?? window.innerWidth / 2); break;
    case 'move:up': if (!motion.climbUp()) handle(brain.reply('move_up_none')); break;
    case 'move:down': if (!motion.climbDown()) handle(brain.reply('move_down_none')); break;
    case 'move:stay': motion.stay(); break;
    case 'move:free': motion.free(); break;
    case 'move:turn': motion.turn(); character.setFacing(motion.facing); break;
    case 'look_window': lookAtWindow(reply.windowRect || lastNoticed?.rect); break;
    case 'game:chase': startChase(); break;
    case 'game:hide': startHide(); break;
    case 'speak:on':
      voiceOut.setEnabled(true);
      if (!voiceOut.available && !voiceOut.far) { voiceOut.setEnabled(false); brain.memory.set({ speak: false }); setTimeout(() => handle(brain.reply('speak_missing')), 1800); }
      else voiceOut.speak(reply.say);
      break;
    case 'speak:off': voiceOut.setEnabled(false); break;
    case 'bubble:off': setBubbleHidden(true, { keepCurrent: true, via: 'voice' }); break;
    case 'drumroll': sounds.effect('giggle'); setTimeout(() => sounds.effect('yay'), 500); break;
    case 'star': sounds.effect('sparkle'); break;
    case 'timer:stop': stopTimer(); break;
    case 'dictation_on': els.dictation.hidden = false; updateWake(); break;
    case 'dictation_off': els.dictation.hidden = true; updateWake(); break;
    case 'open_settings': openSettings(String(reply.situation || '').startsWith('setup_hint') ? 'setup' : null); break;
    case 'voice_test': openVoiceTest(); break;
    case 'walk_windows': walkTour(); break;
    case 'guide': openGuide(); break;
    default:
      if (String(reply.behavior || '').startsWith('timer:')) startTimer(Number(reply.behavior.slice(6)));
      break;
  }
  if (reply.effect) playEffect(reply.effect);
  // He picks up his marker when he writes or draws (on the screen or into a document).
  const writing = (reply.ink && !reply.ink.clear) || /^office_(put|equation|draw|circle)$/.test(reply.action?.type || '');
  if (writing) {
    character.setPenColor(reply.ink?.marks || reply.ink?.shape ? hexOf(reply.ink.color, '#E63946') : hexOf(reply.ink?.color, '#1D70B8'));
    animator.play('write');
  }
  if (reply.penStyle?.color) character.setPenColor(hexOf(reply.penStyle.color, '#1D70B8'));
  if (reply.ink) {
    if (reply.ink.clear) { ink.clear(); screenFx.clear(); screenUi.clear(); graphPanel.close(); solidView.close(); planeView.close(); bookPlane.close(); liveExplain.close(); bodyMath.close(); } // «امسح الشاشه»: all he drew, the 3D card and the graph too
    else if (reply.ink.marks) ink.mark(reply.ink.marks, reply.ink);
    else if (reply.ink.text) ink.write(reply.ink.text);
    else if (reply.ink.shape) ink.draw(reply.ink);
  }
  if (reply.pen !== undefined) {
    if (reply.pen && !ink.pen) ink.setPen(true); else if (!reply.pen) ink.setPen(false);
    if (reply.penStyle) ink.setStyle(reply.penStyle);
    if (reply.pen) { closeCommand(); setInteractive(true); }
  }
  if (reply.compose) runCompose(reply.compose);
  if (reply.race !== undefined) raceBoard.show(reply.race, () => { brain.race = null; });
  if (reply.noise === true) startNoise();
  else if (reply.noise === false) noise.stop();
  if (reply.classMode !== undefined) setClassMode(reply.classMode);
  if (reply.camera) { closeSettings(); closeCommand(); hideGuide(); voiceTest.close(); cameraPanel.show(reply.camera.mode); }
  if (reply.action) runAction(reply.action);
  // «افتح الحاسبة وبعدين المفكرة»: the next command follows after a short pause.
  // The next queued command waits for this one's action or writing to finish.
  if (reply.more) {
    if (reply.action || reply.compose) waitingQueue = true;
    else setTimeout(gate.guard(() => handle(brain.continueQueue())), 1600); // 5.3: not after «وقف»
  }
}

// ------------------------------------------------------- speaking voice

// his pronunciation: the built-in dictionary plus the teacher's own corrections (core/pronounce.js)
const voiceOut = new VoiceOut({ lexicon: () => brain?.memory?.data?.pronounce || {} });
// Playful effects on any piece of the screen (a question crumpled into a ball…).
const screenFx = new ScreenFx(document.body, { celebrate: (kind) => { if (kind === 'pop') sounds.now('pop'); }, enabled: () => brain?.memory?.data?.fxEnabled !== false });
// While he speaks, the always-on listener pauses so he does not hear himself.
// While he speaks, his own voice must not come back as a command (also through the phone).
// Khalfoun 3: when he can tell the teacher apart from his own voice (the phone's microphone near
// the teacher, or his own ear trained on the teacher's call), he keeps listening so the teacher
// can interrupt him (barge-in); otherwise listening pauses as before.
// Khalfoun 3.15: with the Silero voice model loaded he also tells the teacher's voice from his own
// echo on the computer's microphone (renderer/turn-ui.js), so listening stays on while he talks.
let turn = null;
const canBargeIn = () => brain?.memory?.data?.bargeIn !== false && (phoneLive() || ear?.mode === 'on' || Boolean(turn?.ready));
voiceOut.onStart = () => { turn?.begin(); setStatus('speaking'); if ((wake.active || wake.external) && !canBargeIn()) wake.pause(); };
voiceOut.onEnd = () => { character.setTalk?.(0); if (statusNow === 'speaking') setStatus('idle'); if (voiceOut.farWords(Date.now() - 4000) && !turn?.teacherFirst) wake.restartSegment?.(); if ((wake.active || wake.external) && wake.paused) wake.resume(); };
// lip sync: the mouth follows the loudness of his real voice
let lipCtx = null;
voiceOut.lipSync = (audio) => {
  try {
    lipCtx ??= new AudioContext();
    const src = lipCtx.createMediaElementSource(audio);
    const an = lipCtx.createAnalyser(); an.fftSize = 512;
    src.connect(an); an.connect(lipCtx.destination);
    const buf = new Uint8Array(an.fftSize);
    const step = () => {
      if (audio.ended || audio.paused && audio.currentTime > 0) { character.setTalk?.(0); return; }
      an.getByteTimeDomainData(buf);
      let sum = 0; for (const v of buf) { const x = (v - 128) / 128; sum += x * x; }
      character.setTalk?.(Math.min(1, Math.sqrt(sum / buf.length) * 5));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  } catch { /* the sound plays without lip sync */ }
};
// the cloud voice plays through one analyser (voice-out.js): the mouth follows it
voiceOut.onLevel = (v) => character.setTalk?.(v);
// 5.7: the body language of a piece starts when the piece really sounds (onWindow, below). It used
// to start on onText, which only speak() calls and before the audio has come: the mind's streamed
// replies (queue()) never got their [gesture:…]/[look:…] or their cue, and the rest came early.
voiceOut.feelingNow = () => character.emotion?.emotion || ''; // 3.19: the feeling on his face colours the voice
voiceOut.onCloudFail = (err) => bridge.note?.(`voice failed (${err}): another voice carries on, or the rest of this reply stays in the bubble`);
// 5.17 «صوت أونلاين»: عبدالله, said by Edge (main/voice/edge-voice.js); main says when he can speak
if (bridge.edgeVoice) {
  voiceOut.far = new EdgeSynth({ say: (id, text) => bridge.edgeVoice.say(id, text), hush: () => bridge.edgeVoice.hush(), onReady: () => { applyCloud(); if (panelsOpen()) renderVoiceService(); } });
  bridge.edgeVoice.ready().then((ok) => voiceOut.far.event({ t: 'ready', ok })).catch(() => {});
}
// 3.13: the mouth shapes come from the words he says (core/visemes-ar.js) × loudness, for every voice
voiceOut.onViseme = (w) => character.setViseme?.(w, 0.2);
// 3.13: the time from the end of the teacher's sentence to his first sound, in the latency log
const firstAudio = new FirstAudio();
// 3.31: the ten moments of the sentence being answered, one log line when his voice starts
let times = null;
voiceOut.onPieceStart = (info) => {
  const ms = firstAudio.sound(Date.now());
  if (times && times.mark('play')) { bridge.note?.(`times: ${times.line()}`); times = null; }
  if (ms === null) return;
  noteMetric('first_audio', ms);
  bridge.note?.(`voice: first sound ${ms} ms after the teacher stopped (${info?.filler ? 'waiting phrase' : 'reply'})`);
};
voiceOut.onWord = () => { character.setTalk?.(0.6); setTimeout(() => character.setTalk?.(0.15), 110); setTimeout(() => character.setTalk?.(0), 220); };

// -------------------------------------------------------- classroom joy

function playEffect(name) {
  if (!effects.play(name)) return;
  if (name === 'none') return;
  if (name === 'fireworks' || name === 'national') { sounds.effect('gasp'); setTimeout(() => sounds.effect('sparkle'), 900); }
  else if (name === 'confetti' || name === 'balloons') sounds.effect('yay');
  else sounds.effect('sparkle');
}

async function startNoise() {
  const ok = await noise.start({
    onEvent: (e) => {
      if (e === 'quiet') handle(brain.event('noise_quiet', {}));
      else handle(brain.event('noise_loud', { level: e }));
    },
    // His own voice and his little sounds must not count as the class.
    paused: () => voiceOut.speaking || recorder.active || (sounds.enabled && performance.now() - bubbleShownAt < 2500),
    onClose: () => { brain.noiseOn = false; },
  });
  if (!ok) { brain.noiseOn = false; handle(brain.event('mic_error')); }
}

/** «وضع الصف»: Khalfoun grows and stands in the middle where the whole class sees him. */
function setClassMode(on) {
  classMode = Boolean(on);
  document.documentElement.classList.toggle('classmode', classMode);
  clearTimeout(setClassMode.timer);
  if (classMode) {
    motion.come();
    setClassMode.timer = setTimeout(() => { if (classMode) motion.stay(); }, 2600);
  } else {
    motion.free();
  }
}

/** «تمشى»: a little tour on top of the open windows, then back to the floor. */
function walkTour() {
  clearInterval(walkTour.timer);
  motion.free();
  let steps = 0;
  const go = () => {
    steps += 1;
    if (steps > 8 || motion.mode === 'drag') { clearInterval(walkTour.timer); if (motion.support) motion.climbDown(); return; }
    if (steps % 3 === 0 && motion.support) motion.climbDown();
    else if (!motion.climbUp()) motion.step((Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 220));
  };
  go();
  walkTour.timer = setInterval(go, 4200);
}

const cameraPanel = new CameraPanel({
  solve: async (image, mode) => {
    if (typeof bridge.camera !== 'function') return { ok: false, error: 'no_cloud' };
    // «شو تشوف»: a photo of the class — the faces are blurred here, before it goes to the brain
    if (mode === 'look') {
      try { image = (await blurFaces(image, { session: () => cameraPick.d.session(), Tensor: () => ortMod.Tensor })).image; }
      catch (err) { bridge.note?.(`face blur failed: ${err?.message || err}`); return { ok: false, error: 'blur_failed' }; }
    }
    return bridge.camera({ image, mode });
  },
  onResult: (res) => handle(brain.event('camera_result', res)),
  onOpen: () => setInteractive(true),
  onClose: () => {},
});

const voiceTest = new VoiceTestPanel({
  record: () => recorder.record((level) => els.micLevel.style.setProperty('--level', String(1 + level * 0.6)), { maxMs: 12000 }),
  transcribe: (wav) => bridge.transcribe(wav, 'command'),
  recognize: (text) => recognize(text),
  onDone: (score) => handle(brain.event('voice_test_done', { score })),
  onOpen: () => setInteractive(true),
  onClose: () => {},
  note: (t) => bridge.note?.(t),
});

// ---------------------------------------------------------------- the phone's control buttons
let bubbleHidden = false;
let phoneMuted = false;
let voiceBeforeMute = null;
const stepsDeck = new StepsDeck({
  ink,
  say: (t) => { showBubble(stripTashkeel(t), 'focused'); if (voiceOut.enabled) voiceOut.speak(t); },
  onChange: (st) => {
    lessonBoard?.onSteps(st);
    pushPhoneState(); bridge.steps?.keys(st.active);
    // all the steps shown: a little later, a quiet idea (a check question)
    if (st.active && st.steps > 1 && st.step >= st.steps && !conceptTimer) conceptTimer = setTimeout(() => { conceptTimer = null; offerSuggestion('concept_done'); }, 25000);
  },
});
const docView = new DocView(document.body);

// ---------------------------------------------------------------- Khalfoun 3: safety, speed, recovery
const safety = new SafetyUi(document.body, {
  answer: (id, ok) => bridge.safety?.answer?.(id, ok),
  onInteractive: (on) => { if (on) setInteractive(true); else if (!panelsOpen()) setInteractive(false); },
  note: (t) => bridge.note?.(t),
  onStop: () => { const busy = mind?.busy; if (gate.busy) gate.cancel('stop button'); else mind?.stopNow?.(); if (busy) showBubble('وقفت 👍', 'calm'); },
});
// 5.13 «الطيّار»: orders for the computer understood here are done here, and may start while he talks
const pilotOn = () => Boolean(bridge.pilot) && bridge.platform === 'win32' && brain?.memory?.data?.pilot !== false;
// 5.18: the pen's own orders («اكتب على الشاشة … بلون فستقي»، «خلها أغمق»، «حطها فوق»)
const inkOrders = createInkOrders({
  ink, digits: mathDigits, note: (t) => bridge.note?.(t), screenState: bridge.screen?.state ? (o) => bridge.screen.state(o) : null,
  find: async (text) => { const r = await bridge.runAction({ type: 'find_on_screen', params: { text } }); return r?.ok ? r.data?.boxes || [] : []; },
  pen: (hex) => { character.setPenColor(hex); animator.play('write'); },
  penSet: (s) => { if (s.color) character.setPenColor(s.color); ink.setStyle({ color: s.color || null, width: s.wide ? Math.max(2, Math.round((ink.style?.width || 5) * s.wide)) : null }); },
});
const quickDoor = planDoor(bridge.pilot);
const pilotUi = bridge.pilot ? createPilotUi({
  plan: quickDoor.plan, think: (on) => setStatus(on ? 'thinking' : 'idle'), penNow: () => ink.items.slice(-4).map((i) => `${i.kind} «${String(i.text || i.src || i.shape || '').slice(0, 40)}» ${i.color || ''}`).join(' | '),
  learned: { all: () => brain?.memory?.data?.orders || [], keep: (orders) => brain.memory.set({ orders }) },
  ink: (s) => inkOrders.do(s), inkState: () => ({ there: ink.hasInk, at: ink.usedAt }),
  pilot: bridge.pilot, gate, steps: (p) => safety.steps(p), note: (t) => bridge.note?.(t),
  show: (t, mood, long) => showBubble(t === 'تم 👍' && waits() ? 'تم 👍 والشرح واقف، قول «كمل» لما تجهز.' : t, mood, long),
  away: () => holdCard({ away: true }),
  local: (t) => handle(brain.hear(t)),
  toMind: (t, opts) => hear(t, { ...opts, noPress: true }),
  mindOn: () => Boolean(mind?.on), asking: () => Boolean(mind?.question), value: (t) => brain.typedValue(t, Date.now()),
  askFirst: () => brain?.memory?.data?.askFirst === true,
  // his program gets the mouse and the keyboard back before anything is done in it
  ready: () => { if (!els.command.hidden) closeCommand({ forceGiveBack: true }); if (!ink.pen && !panelsOpen()) setInteractive(false); },
  perched: () => Boolean(motion.support),
  // (his voice is not known until the sentence ends: with the voice lock on, nothing starts early)
  early: () => pilotOn() && brain.memory.data.pilotEarly !== false && !gate.busy && !mind?.busy && !mind?.question && !brain.dictation && !haltedUi && !recording && !turn?.held && !voicePrintState.lockOn && !voicePrintState.ownerOn,
  onDone: (kind, opts) => { ownOpenAt = Date.now(); if (opts.quietIfUnknown) keepListening(); if (kind === 'first') { animator.play('point'); noteLatency(opts.road === 'plan' ? 'plan' : 'pilot', opts); } else if (!opts.road) noteLatency('pilot_all', opts); },
}) : null;
// 5.18 «اختبر سرعتك»: a minute, on his own computer (speed-test.js)
let mindActs = null; let measuring = false;
async function measureSpeed() {
  if (measuring) return; measuring = true;
  try {
    await runSpeedTest({
      step: (s) => bridge.pilot.step(s), begin: () => { closeCommand({ forceGiveBack: true }); setInteractive(false); bridge.pilot.begin(); }, plan: mind?.on ? quickDoor.plan : null,
      ask: mind?.on ? (text) => new Promise((ok) => { const end = setTimeout(() => { mindActs = null; ok(null); }, 40000); mindActs = (ms) => { mindActs = null; clearTimeout(end); setTimeout(() => ok(ms), 2500); }; mind.ask(text, { via: 'typed', silent: true }); }) : null,
      show: (x, long) => showBubble(x, 'happy', long), note: (l) => bridge.note?.(l),
    });
  } finally { measuring = false; }
}
// 5.14: an explanation and an order for the computer in the same minute
let held = null; // the explanation that stands still because he was stopped, talked over or taken to another program
let heldAway = false; // … taken to another program
const heldCard = () => Boolean(held && liveExplain.open && liveExplain.scene === held && liveExplain.paused);
const waits = () => heldCard() || Boolean(screenUi.layer.open && screenUi.layer.paused); // (on his card, or drawn on the page itself)
/**
 * The explanation waits for «كمل» instead of talking over what comes: he was told to stop, the teacher talked over him,
 * or he goes to another program (away). @param {{cut?: boolean, away?: boolean}} [o] cut: his sentence was cut just now
 * @returns {boolean} it was running
 */
function holdCard({ cut = false, away = false } = {}) {
  const card = liveExplain.open && !liveExplain.paused && liveExplain.running; const page = screenUi.layer.running && !screenUi.layer.paused;
  if (!card && !page) return false;
  if (page) screenUi.layer.pause(cut);
  if (card) { held = liveExplain.scene; heldAway = away; liveExplain.pause(cut); }
  voiceOut.stop();
  bridge.note?.(`the explanation waits: ${away ? 'he went to another program' : 'he was stopped'}`);
  return true;
}
const tellHeld = () => showBubble(`الشرح واقف 👍 قول «${inSession() ? 'كمل' : 'يا خلفون كمل'}» لما تجهز.`, 'calm');
/** Told to stop («وقف / خلاص / اسكت»): true when an explanation waits because of it (stopped: his work and voice are stopped already). */
function hushCard(stopped = false) {
  if (!holdCard() && !(stopped && waits())) return false;
  tellHeld(); return true;
}
// The sentence being heard now is the one that made the explanation wait (it was said over him): «كمل» in it means
// «go on from here», in a later sentence «say what was cut again».
let overAt = 0;
const overHim = () => Date.now() - overAt < 8000;
/** The teacher talks over his explanation, or pressed a button to talk. */
function cardTalkedOver(cut = false) { if (holdCard({ cut })) overAt = Date.now(); }
/** That sentence is over: if the explanation still waits and nothing was shown since, he says how to go on. */
function cardHeardOut() {
  const at = overAt; overAt = 0;
  if (at && waits() && performance.now() - bubbleShownAt > Date.now() - at) tellHeld();
}
/** «كمل» after that: a step that was cut is said again from its start; a question to the class goes on waiting. */
function takeUpCard() {
  held = null; const p = liveExplain.phase;
  if (p === 'play' || p === 'hold') return liveExplain.replay();
  if (p === 'ask' && !heldAway) return liveExplain.next(); // (stopped while the class was thinking: the answer; stopped in the question: the question again)
  return p === 'wait' ? liveExplain.next() : liveExplain.resume();
}
/** His cards that are open now, and when the newest of them came up («سكرها» is about what came up last). */
const hisCards = () => [liveExplain, bodyMath, solidView, planeView, bookPlane, graphPanel, docView, questionBoard, quizBoard, gameShow].filter((c) => c.open);
let cardsWere = []; let cardAt = -1e9;
function noteCards() {
  const nowOpen = hisCards(); const fresh = nowOpen.filter((c) => !cardsWere.includes(c));
  if (fresh.length) cardAt = Date.now();
  cardsWere = [...nowOpen.filter((c) => cardsWere.includes(c)), ...fresh];
}
const cardIsIt = () => cardsWere.length > 0 && !(pilotUi && pilotUi.cameUp > cardAt);
/** What he said to the open explanation. */
function toCard(lc) {
  if (lc === 'close' && !liveExplain.open) { cardsWere.at(-1)?.close(); return; }
  cardAt = Date.now();
  if (heldCard() && overHim() && lc === 'next') { liveExplain.cut = false; liveExplain.next(); return; }
  if (heldCard() && lc === 'next') takeUpCard(); else if (lc === 'pause') { holdCard(); if (liveExplain.paused) tellHeld(); } else liveExplain.control(lc);
  if (heldCard() && overHim() && /^(?:faster|slower)$/.test(lc)) takeUpCard();
}
/** @param {boolean} many only an order of two parts or more (said before the class features look at the words) */
function flyOrder(t, opts, g, many) {
  if (!pilotUi || !pilotOn() || opts.local || opts.noPress || opts.routineStep || haltedUi) return false;
  const fast = many ? null : recognize(t); if (isFast(fast) && !notJustThat(t, fast, opts.session && !opts.typed)) { pilotUi.letGo(); return false; }
  if (forbids(t)) { if (!many) pilotUi.letGo(); return false; } // «لا تسكر الوورد»: never read without its «لا»
  const said = g.kind === 'correction' ? t.replace(/^\s*(?:يا خلفون\s+)?(?:(?:لا|لاء|قصدي|أقصد|اقصد)[\s،,]+)+/, '') : t; // «لا، افتح الإكسل»
  if (!pilotUi.take(said, opts, { many, key: g.key, supersede: g.kind === 'correction' || Boolean(mind?.question) })) return false;
  followUntil = Date.now() + 9000;
  return true;
}
const quizBoard = new QuizBoard(document.body, {
  celebrate: () => effects.play('confetti'),
  say: (t) => { if (voiceOut.enabled) voiceOut.speak(t); showBubble(t, 'happy'); },
  write: (t) => mathHTML(String(t ?? ''), { digits: mathDigits() }), // maths typeset as in the book (powers stay powers)
  onOpen: () => { closeCommand(); setInteractive(true); },
  onClose: () => { if (!panelsOpen()) setInteractive(false); },
});
// 3.28 «مسابقة خلفون»: the game show that collects answers (teams or raised hands)
const gameShow = new GameShowBoard(document.body, {
  say: (t) => { if (voiceOut.enabled) voiceOut.speak(t); showBubble(t, 'happy'); },
  sound: (n) => { if (!phoneMuted && fxOn()) sounds.now(n); },
  celebrate: () => effects.play('confetti'),
  react: (r) => { const look = FEELING_LOOK[r.emotion]; if (look) character.setEmotion({ emotion: look[0], intensity: 2 }); if (r.gesture) character.gesture?.(r.gesture); },
  explain: (x) => {
    quizWrongAt = Date.now();
    roomLoop.policy.wrong(quizWrongAt);
    gameShow.close();
    if (!mind?.on) { showBubble(`الجواب الصح «${x.right}»${x.wrong ? `، مو «${x.wrong}»` : ''}. خلونا نراجعها مع المعلم 💡`, 'calm', true); return; }
    mind.ask(`[مسابقة: أكثر الصف اختار جواب غلط] اشرح للصف بالمسرح (stage، خطوات قصيرة، وحركات إذا تفيد) ليش الجواب الصح «${x.right}» في السؤال «${x.q}»${x.wrong ? `، وليش «${x.wrong}» غلط${x.why ? ` (${x.why})` : ''}` : ''}.`, { via: 'typed' });
  },
  onRight: () => {},
  onDone: (r) => {
    remember('topic', `مسابقة: ${r.title}${r.average !== null ? ` (معدل الصح ${r.average}٪)` : ''}`); lastQuizResults = r;
    // 3.30: what this class got wrong waits for «مراجعة أول الحصة» (class-level, no names)
    try { brain.memory.set({ warmup: noteWarmup(brain.memory.data.warmup || {}, classKey(periodNow()), r, Date.now()) }); } catch { /* memory not ready */ }
  },
  write: (t) => mathHTML(String(t ?? ''), { digits: mathDigits() }),
  calm: () => character.motionLevel === 'low' || matchMedia('(prefers-reduced-motion: reduce)').matches,
  onOpen: () => { closeCommand(); setInteractive(true); },
  onClose: () => { if (!panelsOpen()) setInteractive(false); },
});
let lastQuizResults = null;
const fxOn = () => brain?.memory?.data?.fxEnabled !== false;
/** «ابدأ مسابقة فرق»: a maths round here (no Claude), or Claude writes one from the lesson. */
function startGame(cmd, said) {
  bridge.note?.(`heard «${said}» → game show (${cmd.teams ? `${cmd.teams} teams` : 'hands'}${cmd.subject ? `, ${cmd.subject}` : ''})`);
  if (cmd.subject !== 'maths' && mind?.on) {
    mind.ask(`[مسابقة للصف] سو مسابقة ${cmd.about ? `عن «${cmd.about}»` : 'من الدرس الحالي'} (٥ أسئلة) بأداة quiz_make مع mode: "collect"${cmd.teams ? ` و teams: ${cmd.teams}` : ' و teams: 0 (برفع الإيد)'}، ولكل خيار غلط why قصير يقول ليش ممكن الطالب يختاره.`, { via: 'typed' });
    return;
  }
  const level = cmd.level || brain.memory.data.quizLevel || 2;
  gameShow.show({ title: 'مسابقة رياضيات ⚡', questions: mathsRound({ level, n: 5 }), teams: cmd.teams, seconds: level >= 4 ? 30 : 20 });
}
// the big library: signs and stamps, marks on the screen, and Khalfoun's many moves
const signs = new Signs(document.body, { sound: (n) => { if (!phoneMuted) sounds.now(n); } });
/** «سو حركة الصقر» / «حركة روبوت»: a move found by its Arabic words or its name. */
function moveFromWords(words) {
  const w = normalize(words);
  for (const [name, a] of Object.entries(MORE_ANIMATIONS)) { const ar = normalize(a.ar.replace(/[^\u0600-\u06FF\s]/g, '')); if (ar && (ar.includes(w) || w.includes(ar))) return name; }
  return ANIMATIONS[words] ? words : null;
}
// the question board: a question alone on a white page, big and clear, for explaining
const questionBoard = new QuestionBoard(document.body, {
  grab: (r) => (bridge.screen?.region ? bridge.screen.region(r) : Promise.resolve({ ok: false })),
  write: (t) => mathHTML(String(t ?? ''), { digits: mathDigits() }), // maths typeset as in the book (powers stay powers)
  pen: (on) => { ink.setPen(on); if (on) setInteractive(true); else if (!panelsOpen()) setInteractive(false); },
  retype: (image) => {
    const m = /^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(image || '');
    if (!m || !mind?.on) { showBubble('أحتاج مخ Claude عشان أكتبه نظيف.', 'sorry'); return; }
    showBubble('أكتبه لك بخط واضح… ✍️', 'focused');
    mind.ask('[صورة سؤال على سبورة الأسئلة] اكتب نص السؤال بالضبط مثل ما هو (بدون حل) بأداة question_board مع text فقط. الرياضيات بالشكل العادي (x و y و ^ للأسس).', { via: 'typed', silent: true, image: { data: m[2], mime: m[1] } });
  },
  onOpen: () => { closeCommand(); setInteractive(true); },
  onClose: () => { if (!panelsOpen() && !ink.pen) setInteractive(false); },
  note: (t) => bridge.note?.(t),
});
async function pickQuestion() {
  showBubble('ارسم مربع حول السؤال بالماوس ✍️', 'happy');
  const ok = await questionBoard.pick();
  if (ok) { showBubble('هذا السؤال على السبورة. القلم جاهز للشرح ✎', 'happy'); questionBoard.d.pen(true); }
  else if (!questionBoard.open) setInteractive(false);
}
/** The teacher's private inbox on his phone (suggestions, gradings to approve, a quiz to show). */
async function toInbox(it) { const r = await bridge.inbox?.add?.(it); return r?.id || null; }
function onInboxAct(ev) {
  bridge.note?.(`inbox: ${ev.kind} → ${ev.action}`);
  if (ev.kind === 'quiz' && ev.action === 'show') { if (ev.data?.mode === 'collect') gameShow.show(ev.data); else quizBoard.show(ev.data); }
  else if (ev.kind === 'grade' && ev.action === 'approve' && ev.data) {
    const room = brain.room();
    if (ev.data.student) room.note(ev.data.student, 'grade', Date.now(), { score: ev.data.score, total: ev.data.total });
    brain.saveRoom(room);
    const m = lessonWatch.grade(Number(ev.data.score), Number(ev.data.total));
    if (m) offerSuggestion(m);
  } else if (ev.kind === 'suggest' && ev.action === 'do' && ev.data?.say) hear(ev.data.say, { typed: true });
  else if (ev.kind === 'routine' && ev.action === 'save' && ev.data) saveRoutine(ev.data.name, ev.data.steps);
}
/** «صدّر تقرير المشاركة»: the week in Excel (Documents\خلفون). */
async function exportWeeklyReport() {
  const room = brain.room();
  const r = await bridge.report?.weekly?.({ room: room.toJSON(), attendance: new Attendance(brain.memory.data.attendance || {}).forClass(room.cls).toJSON() });
  if (r?.ok) showBubble(`جهزت تقرير المشاركة في Excel 📊\n${r.summary}`, 'happy', true);
  else showBubble(r?.error === 'no_students' ? 'ما عندي أسماء طلاب بعد. قول لي «أسماء الطلاب: …».' : 'ما قدرت أجهز التقرير.', 'sorry', true);
  return r;
}
// ----- Khalfoun 3: quiet suggestions, routines, the dialect dictionary, the memory screen
const memoryPanel = new MemoryPanel(document.body, {
  getData: () => brain.memory.data, setData: (patch) => brain.memory.set(patch), bridge,
  onOpen: () => { closeCommand(); setInteractive(true); },
  onClose: () => { if (!panelsOpen()) setInteractive(false); },
  dropLesson: (start) => { const lm = lessonMem(); lm.episodes = lm.episodes.filter((e) => e.start !== start); brain.memory.set({ lessons: lm.toJSON() }); },
});
const suggester = new Suggester({ enabled: () => brain.memory.data.suggestions !== false, everyMin: () => brain.memory.data.suggestEvery || 10 });
const lessonWatch = new LessonWatch();
let suggestIcon = null;
/** A suggestion: on the teacher's phone, and a small silent 💡 on the screen (never spoken). */
async function offerSuggestion(moment) {
  const s = suggester.moment(moment);
  if (!s) return;
  bridge.note?.(`suggestion: ${moment}`);
  await toInbox(s);
  suggestIcon?.remove();
  suggestIcon = document.createElement('button');
  suggestIcon.className = 'suggest-icon fx-ui'; suggestIcon.type = 'button'; suggestIcon.textContent = '💡'; suggestIcon.title = s.title;
  suggestIcon.addEventListener('click', () => {
    document.querySelector('.suggest-card')?.remove();
    const card = document.createElement('div'); card.className = 'suggest-card fx-ui';
    const b = document.createElement('b'); b.textContent = s.title; const p = document.createElement('p'); p.textContent = s.body;
    const row = document.createElement('div'); row.className = 'row';
    const go = document.createElement('button'); go.className = 'go'; go.textContent = 'سوّه'; go.addEventListener('click', () => { card.remove(); suggestIcon?.remove(); suggestIcon = null; hear(s.data.say, { typed: true }); });
    const no = document.createElement('button'); no.textContent = 'لا شكراً'; no.addEventListener('click', () => { card.remove(); suggestIcon?.remove(); suggestIcon = null; });
    row.append(go, no); card.append(b, p, row); document.body.append(card);
  });
  document.body.append(suggestIcon);
  setTimeout(() => { suggestIcon?.remove(); suggestIcon = null; }, 4 * 60000); // goes by itself
}
// routines he records by voice (`voiceRoutines`, by name; the brain's own `routines` are the daily habits)
let recording = null; // { name, steps, at }
/** The recording ends without «خلاص الروتين» (his listening ended, five quiet minutes): what he gave is kept, and he says so. */
function closeRecording() {
  const r = recording; recording = null;
  if (!r?.steps.length) return '';
  saveRoutine(r.name, r.steps);
  return `حفظت روتين «${r.name}» (${r.steps.length.toLocaleString('ar-EG')} خطوات).`;
}
setInterval(() => { if (recording && !inSession() && Date.now() - recording.at > 5 * 60000) { const line = closeRecording(); if (line) showBubble(line, 'calm', true); } }, 5000);
function saveRoutine(name, steps) {
  const key = normalize(name);
  brain.memory.set({ voiceRoutines: { ...(brain.memory.data.voiceRoutines || {}), [key]: { name, steps: steps.slice(0, 12), at: Date.now() } } });
  return key;
}
/**
 * «لما أقول بداية الحصة: افتح العرض وبعدين شغل مؤقت ٤٠ دقيقة»: when the small rules do not know a step and his hands do,
 * it is kept as a routine of that name; «انس كلمة بداية الحصة» takes it away. @returns {boolean} done here
 */
function teachRoutine({ intent, slots }) {
  const all = brain.memory.data.voiceRoutines || {}; const key = normalize(slots.phrase || '');
  if (intent === 'forget_phrase') {
    if (!key || !Object.hasOwn(all, key)) return false;
    const left = { ...all }; delete left[key]; brain.memory.set({ voiceRoutines: left }); showBubble(`نسيت «${slots.phrase}».`, 'calm'); return true;
  }
  const steps = splitCommands(slots.command || '', { force: true });
  const known = (s) => !/^(?:unknown|open_unknown|teach|repeat|empty|call)$/.test(recognize(s).intent);
  const hands = (s) => { const o = parseOrder(s, { named: true }); return Boolean(o?.steps?.length && !o.rest && !o.steps.some((x) => x.soft)); };
  if (!key || !steps.length || steps.every(known) || !steps.every((s) => known(s) || hands(s))) return false;
  saveRoutine(slots.phrase, steps);
  showBubble(`حفظتها 👍 قل «${slots.phrase}» وأسوي: ${steps.join('، وبعدين ')}.`, 'happy', true); return true;
}
let routineRunning = false;
/** Stop words over him: the work stops, and a routine between two steps too. */
function stopJobs(why) { if (gate.busy || routineRunning) gate.cancel(why); }
/**
 * «وقف» and the timer on the screen: when the timer is all that runs, it is what he means; beside other work (and for
 * «خلاص», which only ends his listening) the pupils' time goes on, and he says so.
 * @returns {string} the words to add ('' without a timer)
 */
function timerOnStop(isIt) {
  if (!timerEnd) return '';
  if (!isIt) return 'والمؤقت مكمل ⏱ قول «وقف المؤقت» لو ما تبغاه.';
  stopTimer();
  return 'وقفت المؤقت ⏱';
}
async function runRoutine(key) {
  const r = (brain.memory.data.voiceRoutines || {})[key];
  if (!r || routineRunning) return;
  routineRunning = true;
  bridge.note?.(`routine «${r.name}»: ${r.steps.length} steps`);
  showBubble(`أبدأ «${r.name}» (${r.steps.length.toLocaleString('ar-EG')} خطوات)`, 'happy');
  const stops = gate.stops;
  try {
    for (const step of r.steps) {
      if (gate.stops !== stops || haltedUi) { bridge.note?.(`routine «${r.name}» stopped before «${step}»`); break; } // «وقف», ✋, the red key
      hear(step, { typed: true, routineStep: true });
      const t0 = Date.now();
      await new Promise((res) => setTimeout(res, 700));
      // (he spoke over him: his words are heard before the next step says anything)
      while ((mind?.busy || gate.busy || (turn?.bargedAt && turn.now() - turn.bargedAt < 4000)) && Date.now() - t0 < 40000) await new Promise((res) => setTimeout(res, 300));
    }
  } finally { routineRunning = false; }
}
function rememberCommand(text) {
  const hist = [...(brain.memory.data.cmdHistory || []), { text: String(text).slice(0, 120), at: Date.now() }].slice(-200);
  brain.memory.set({ cmdHistory: hist });
  const p = routinePattern(hist);
  if (!p) return;
  const key = p.steps.map(normalize).join(' | ');
  const offered = brain.memory.data.routinesOffered || [];
  if (offered.includes(key) || Object.values(brain.memory.data.voiceRoutines || {}).some((r) => r.steps.map(normalize).join(' | ') === key)) return;
  brain.memory.set({ routinesOffered: [...offered, key].slice(-50) });
  const name = (brain.memory.data.voiceRoutines || {})[normalize('ابدأ الحصة')] ? `روتين ${(Object.keys(brain.memory.data.voiceRoutines || {}).length + 1).toLocaleString('ar-EG')}` : 'ابدأ الحصة';
  toInbox({ kind: 'routine', title: '💡 لاحظت أوامر تسويها مع بعض', body: `${p.steps.join(' ← ')}\nأحفظها روتين باسم «${name}»؟ بعدها تقول «${name}» وتتنفذ كلها.`, actions: [{ id: 'save', label: 'احفظه', main: true }, { id: 'dismiss', label: 'لا' }], data: { name, steps: p.steps } });
}
let haltedUi = false;
function setHalted(on) {
  if (on) lessonBoard?.setMoving?.(false); // the stop always gives the mouse back (move mode too)
  haltedUi = on;
  safety.halt(on);
  setStatus(on ? 'halted' : 'idle');
  if (on) {
    gate.cancel('emergency'); stopWork('emergency'); cameraPick.close(); stopTimer();
    if (recorder.active) recorder.stop();
    if (wake.active) wake.stop();
    endSession?.('emergency');
  } else updateWake();
  pushPhoneState();
}
function setFx(on) {
  brain.memory.set({ fxEnabled: on });
  if (!on) screenFx.clear();
  showBubble(on ? 'رجعت المؤثرات ✨' : 'وقّفت المؤثرات لين تقول لي «رجّع المؤثرات».', 'calm');
  pushPhoneState();
}
/**
 * «تراجع»: Khalfoun's last action (typing, a window made small, tidying files), else the last drawing, else Ctrl+Z in his program.
 * @param {boolean} [his] surely said to Khalfoun (his name, a button, typed): in class without it nothing is pressed
 */
async function smartUndo(his = true) {
  const r = await bridge.safety?.undo?.();
  if (r?.ok) { // (Ctrl+Z goes to the program in front: what it took back there is not known, so only that is said)
    const where = { WINWORD: ' في الوورد', POWERPNT: ' في البوربوينت', EXCEL: ' في الإكسل' }[String(r.data?.process || '').replace(/\.exe$/i, '').toUpperCase()] || '';
    showBubble(r.data?.keys ? `سويت تراجع${where} ↶` : 'رجّعتها مثل ما كانت ↶', 'calm'); return;
  }
  if (graphPanel.open) { graphPanel.close(); return; }
  if (liveExplain.open) { liveExplain.close(); return; }
  if (bookPlane.open && bookPlane.undoTransform()) { showBubble('رجّعت الشكل مثل ما كان ↶', 'calm'); return; }
  if (bookPlane.open) { bookPlane.close(); return; }
  if (planeView.open && planeView.undoTransform()) { showBubble('رجّعت الشكل مثل ما كان ↶', 'calm'); return; }
  if (solidView.open) { solidView.close(); return; }
  if (planeView.open) { planeView.close(); return; }
  if (ink.hasInk) { ink.undo(); return; }
  if (r?.error === 'idle' && his && pilotUi && pilotOn() && pilotUi.take('تراجع', { typed: true })) return;
  if (r?.data?.from === 'excel') { showBubble('ما أقدر أرجّع اللي سويته في الإكسل. لو تبي اللي قبله: افتح آخر نسخة محفوظة من الملف.', 'calm'); return; }
  if (r?.data?.from === 'new_file') { showBubble('هذا ملف جديد. سكّره بدون حفظ أو احذفه لو ما تريده.', 'calm'); return; }
  showBubble(r?.data?.from === 'file_do' ? 'نسخت الملف بس، والأصلي في مكانه. ما فيه شي أرجّعه.' : 'ما فيه شي أتراجع عنه الحين.', 'calm');
}
let liveAsk = 0; // the explanations that had to wait for the maths engine: only the newest one is shown
/** A live explanation asked by voice: the balance takes its steps from the maths engine (or the same solving offline). */
async function startLiveExplain(lr, said) {
  bridge.note?.(`heard «${said}» → live explain ${lr.kind}`);
  let p = { kind: lr.kind, data: lr.data };
  if (lr.kind === 'balance' || lr.kind === 'equation') {
    if (/\^|²|³/.test(lr.equation)) { showBubble('الميزان للمعادلات من الدرجة الأولى. قول «حل …» وأحلها لك خطوة خطوة.', 'calm', true); return; }
    const mine = ++liveAsk; const was = liveExplain.showN; const ep = gate.epoch;
    setStatus('thinking');
    const r = await bridge.math?.solve?.('solve', lr.equation).catch(() => null);
    setStatus('idle');
    // the engine can take a minute after the start: meanwhile he asked for something else, or said «وقف»
    if (mine !== liveAsk || was !== liveExplain.showN || ep !== gate.epoch) { bridge.note?.(`live explain ${lr.equation}: not wanted any more`); return; }
    p = { kind: lr.kind, equation: lr.equation, steps: r?.ok ? r.steps : undefined };
  }
  let out;
  try { out = liveExplain.explain(p); } catch (err) { bridge.note?.(`live explain failed: ${err?.message || err}`); out = { ok: false }; }
  if (!out.ok) { showBubble(out.error || 'ما قدرت أشرحها كذا.', 'sorry', true); return; }
  remember('topic', `شرح حي: ${out.title || lr.kind}`);
}
/** 3.17: a built-in stage lesson (core/stage-lessons.js) on the live card. */
function startStage(key, said) {
  bridge.note?.(`heard «${said}» → stage lesson ${key}`);
  const out = liveExplain.explain({ kind: 'stage', lesson: key });
  if (!out.ok) { showBubble(out.error || 'ما قدرت أعرض الدرس.', 'sorry', true); return; }
  remember('topic', `شرح على المسرح: ${LESSONS[key]?.title || key}`);
}
/** 3.27: a ready animated explanation from the catalogue, or the whole library («وريني الأنميشنات»). */
function startTemplate(id, said) {
  const script = id ? catalogScript(id) : galleryScript();
  bridge.note?.(`heard «${said}» → ${id ? `animation ${id}` : 'animation gallery'}`);
  const out = script ? liveExplain.explain({ kind: 'stage', script }) : { ok: false };
  if (!out.ok) { showBubble(out.error || 'ما قدرت أعرض الحركة.', 'sorry', true); return; }
  remember('topic', `شرح متحرك: ${script.title}`);
}
/** A maths command solved here: the verified steps go on the screen, the teacher moves through them. */
async function localMath(mc, said, opts = {}) {
  bridge.note?.(`heard «${said}» → maths engine (${mc.task}: ${mc.expr})`);
  setStatus('thinking');
  const stops = gate.stops;
  const r = await Promise.resolve(bridge.math.solve(mc.task, mc.expr)).catch((err) => ({ ok: false, error: 'محرك الرياضيات ما رد', detail: String(err?.message || err) }));
  if (statusNow === 'thinking') setStatus('idle');
  if (gate.stops !== stops) { bridge.note?.('maths engine: he said stop, its answer is not shown'); return; }
  if (!r?.ok) {
    // the engine could not read it: Claude (if on) gets the sentence as it was said
    if (mind?.on) hear(said, { ...opts, local: false, typed: true, noMath: true });
    else showBubble(`ما قدرت أحلها: ${r?.error || ''}`, 'sorry', true);
    return;
  }
  const digits = brain.memory.data.digits === 'latin' ? 'latin' : 'arabic';
  const box = lessonBoard?.stepsBox() || null; // the lesson board's steps zone, if a layout is chosen
  const deck = mathDeck(r, { show: 'steps', explain: mc.explain, size: { width: innerWidth, height: innerHeight }, dir: brain.memory.data.mathDir, digits, ...(box ? { box } : {}) });
  const steps = deck.map((st) => ({
    shapes: cleanSketch(st.items, { pt: (x, y) => ({ x: Math.round(x), y: Math.round(y) }), len: (v) => Math.round(v), digits }),
    say: st.say ? mathText(st.say, { digits, office: true }) : '',
  }));
  lessonBoard?.beforeSteps({ expr: mc.expr, task: mc.task, answer: r.answer, laidOut: Boolean(box) });
  stepsDeck.start({ title: '', color: 'blue', steps });
  remember('topic', `${{ solve: 'حل', factor: 'تحليل', simplify: 'تبسيط', derivative: 'اشتقاق', integral: 'تكامل', evaluate: 'حساب' }[mc.task] || 'حل'} ${said.replace(/^(?:يا خلفون\s+)?(?:اشرح لي\s+)?(?:حل|حلل|بسط|احسب|اشتق|كامل)\s+/, '')}`);
  noteLatency('local', opts);
}
/** The times the teacher's PC really takes (settings → القياسات). */
function noteMetric(kind, ms) { if (Number.isFinite(ms) && ms >= 0) bridge.metrics?.note?.(kind, ms); }
function noteLatency(kind, opts) { if (opts?.t0) noteMetric(kind, Date.now() - opts.t0); }
/** Khalfoun's state, shown as a small dot on him (يسمع، يفكر، ينفذ، يتكلم، يحتفل، محتار، نايم). */
const persona = new PersonaState();
// ----- Khalfoun 3.1: he remembers the lessons (what was taught, who took part, where we stopped)
let lessons = null;
const periodNow = () => { try { return currentClass(brain.memory.data.schedule || [], Date.now()); } catch { return ''; } };
// 3.31 «حارس الجد»: «وضع جاد» from the teacher, a running quiz, a religion lesson, a student's mistake just now
let seriousManual = false;
let quizWrongAt = 0;
// 3.39 «بصمة صوتك»: the two voice options as main reports them, and the check of one sentence's voice
let voicePrintState = {};
const noteVoice = (wav) => ((voicePrintState.ownerOn || voicePrintState.lockOn) && bridge.voicePrint?.note ? bridge.voicePrint.note(wav).catch(() => null) : Promise.resolve(null));
// 3.38 «أذن الصف»: laughing, clapping and chatter heard on this PC (off unless he turns it on)
let roomHumorCap = 2; // after two jokes nobody laughed at, he jokes less this lesson
let roomPeriod = '';
const roomLoop = createRoomEarLoop({
  tag: (smp) => (bridge.roomEar?.tag ? bridge.roomEar.tag(smp) : Promise.resolve({ ok: false })),
  enabled: () => brain?.memory?.data?.roomEar === true && Boolean(bridge.roomEar),
  act: (a) => {
    const p = periodNow();
    if (p !== roomPeriod) { roomPeriod = p; roomLoop.policy.lesson(); roomHumorCap = 2; }
    const serious = Boolean(seriousNow());
    roomLoop.policy.setSerious(serious);
    bridge.note?.(`room ear: ${a.do}`);
    if (a.do === 'laugh') bridge.learn?.laugh?.(true); else if (a.do === 'less_humor') bridge.learn?.laugh?.(false); // 5.13: what makes this class laugh is remembered
    if (a.do === 'laugh' && !serious) setTimeout(() => { sounds.effect('giggle'); character.setEmotion({ emotion: 'happy', intensity: 2 }); }, a.delayMs);
    else if (a.do === 'protect' || a.do === 'settle') { showBubble(a.say, 'calm'); if (voiceOut.enabled && !voiceOut.speaking) voiceOut.speak(a.say); }
    else if (a.do === 'bow' && !voiceOut.speaking) animator.play('bow');
    else if (a.do === 'less_humor') roomHumorCap = 0;
  },
});
const seriousNow = () => seriousReason({ manual: seriousManual, subject: periodNow(), quizOn: Boolean(gameShow?.open), wrongAt: quizWrongAt });
function lessonMem() { lessons ??= new LessonMemory(brain.memory.data.lessons || {}); return lessons; }
function remember(kind, text) {
  const lm = lessonMem();
  lm.note(kind, text, periodNow());
  brain.memory.set({ lessons: lm.toJSON() });
}
let statusNow = 'idle';
function setStatus(st) {
  const r = persona.set(st);
  statusNow = persona.state;
  const dot = document.querySelector('.status-dot');
  if (dot) { dot.dataset.s = statusNow; dot.title = r.name; }
  // the state's look (not over a celebration or a walk already playing)
  if (r.changed && r.anim && !['speaking', 'idle'].includes(statusNow)) { try { animator.play(r.anim); } catch { /* unknown move */ } }
}
setInterval(() => { const r = persona.tick(); if (r.changed) setStatus('sleeping'); if (lessons) { const before = lessons.open; lessons.tick(); if (before && !lessons.open) brain.memory.set({ lessons: lessons.toJSON() }); } }, 60000);
// The lesson's state is saved every few seconds; after a crash (or a restart) it comes back.
function lessonSnapshot() {
  const own = stepsDeck.ownItems();
  const qImage = questionBoard.open && !questionBoard.text && (questionBoard.image || '').length < 600000 ? questionBoard.image : null;
  return {
    ink: ink.items.filter((it) => !own.has(it) && !it.transient).slice(-300),
    steps: stepsDeck.snapshot(),
    graph: graphPanel.open ? graphPanel.spec || null : null,
    solid: solidView.open ? solidView.state() : null,
    board: lessonBoard?.snapshot() || null,
    qboard: questionBoard.open && (questionBoard.text || qImage) ? { text: questionBoard.text || '', title: questionBoard.title || '', ...(qImage ? { image: qImage } : {}) } : null,
    muted: phoneMuted, bubbleHidden,
  };
}
let lessonSaved = '';
setInterval(() => {
  try {
    const st = lessonSnapshot();
    const j = JSON.stringify(st);
    if (j !== lessonSaved) { lessonSaved = j; bridge.lesson?.save?.(st); }
  } catch { /* never in the way */ }
}, 3000);
async function restoreLesson() {
  const saved = await bridge.lesson?.load?.();
  const st = saved?.state;
  if (!st) return false;
  let any = false;
  // the board first (where things were, the results record), then the panels report to it
  if (st.board && lessonBoard?.restore(st.board)) any = any || Boolean(st.board.results?.items?.length);
  if (Array.isArray(st.ink) && st.ink.length) { ink.items.push(...st.ink); ink.redraw(); any = true; }
  if (st.steps && stepsDeck.restore(st.steps)) any = true;
  if (st.graph && graphPanel.show(st.graph).ok) any = true;
  if (st.solid?.solid) { const { unfolded, ...spec } = st.solid; if (solidView.show({ ...spec, animate: 'none' }).ok) { any = true; if (unfolded) solidView.unfold(true); } }
  if (st.qboard && (st.qboard.text || st.qboard.image) && questionBoard.show({ text: st.qboard.text || undefined, image: st.qboard.image, title: st.qboard.title || '' })) any = true;
  lessonBoard?.apply();
  if (st.muted) setMuted(true);
  // 5.8: the bubble's state is his setting now (kept in his memory), not the lesson's
  if (any) { bridge.note?.('lesson state restored'); showBubble('رجعت لوين كنا في الحصة 👍', 'calm'); }
  return any;
}
const graphPanel = new GraphPanel(document.body);
// 3D solids on a card (core/solid3d.js + renderer/solid-view.js); the lesson board places it
const solidView = new SolidView({ parent: document.body, digits: () => mathDigits(), calm: () => brain?.memory?.data?.fxEnabled === false });
// the coordinate plane, 2D and 3D, with animated transformations (core/transform2d.js + renderer/plane-view.js)
const planeView = new PlaneView({ parent: document.body, digits: () => mathDigits(), calm: () => brain?.memory?.data?.fxEnabled === false });
// the same drawing on the book's own plane (the PDF on the screen): not a card, the board never moves it
const bookPlane = new PlaneView({ parent: document.body, digits: () => mathDigits(), calm: () => brain?.memory?.data?.fxEnabled === false });
/**
 * Khalfoun turns to the thing on the card he is talking about (x, y: screen pixels) and points
 * there. A body that can aim its arm (character.pointAt, open palm) does; otherwise he looks at it and,
 * unless the beat has its own gesture, plays the pointing move towards it.
 */
function stagePoint(x, y, o = {}) {
  const r = els.stage?.getBoundingClientRect();
  if (!r) return;
  const hx = r.left + r.width / 2; const hy = r.top + r.height * 0.3;
  try { character.lookAt?.(((x - hx) / 350) * (motion?.facing || 1), (y - hy) / 300, 2.2); } catch { /* no eyes */ }
  if (typeof character.pointAt === 'function') { try { character.pointAt(x, y, { palm: true }); return; } catch { /* falls back */ } }
  const own = o.gesture && !/^point|^present$|^teacher_point$/.test(o.gesture);
  if (own) return; // the beat's own gesture (a celebration, a shrug…) is already playing
  try { animator.play(y < r.top - 80 ? 'point_up' : x < hx ? 'point_left' : 'point_right'); } catch { /* no move */ }
}
// 3.16: live explanations (core/live-scenes.js + renderer/live-explain.js); Khalfoun talks, points and reacts with each beat
let cardLine = -1; // which of his sentences is the card's (voiceOut.seq): ⏸ and ✕ stop that one only
const liveExplain = new LiveExplain({
  parent: document.body, digits: () => mathDigits(), calm: () => brain?.memory?.data?.fxEnabled === false,
  // 3.23: the beat's motion waits for his voice to start (the promise), so they move together
  say: (text, mood) => { if (!liveExplain.teacher) showBubble(text, mood || 'happy', true); if (!voiceOut.enabled || !voiceOut.speak(text)) return null; cardLine = voiceOut.seq; return voiceOut.started(); },
  hush: () => { if (voiceOut.seq !== cardLine || !(voiceOut.speaking || voiceOut.farBusy)) return false; voiceOut.stop(); return true; },
  prefetch: (lines) => { if (voiceOut.enabled) voiceOut.prefetch(lines); },
  play: (n) => { try { animator.play(n); } catch { /* unknown move */ } },
  pointAt: (x, y, o = {}) => stagePoint(x, y, o),
  sound: (n, o = {}) => (o.alive ? sounds.playPlan?.(sfxPlan(n)) : sounds.now?.(n)),
  talking: () => Boolean(voiceOut.enabled && voiceOut.speaking),
  note: (t) => bridge.note?.(t),
  // 5.13 «خلفون حي»: while a card is open he is inside it, explaining with his whole body; «الحركة: خفيفة» keeps him calm
  level: () => (character.motionLevel === 'light' ? 1 : 2),
  // 5.14: he explains, and the keyboard is the teacher's again at once (the box kept it for twenty seconds:
  // the next slide's key, or his words in Word, went into the box)
  opened: () => { if (!els.command.hidden && !els.input.value) closeCommand({ forceGiveBack: true }); },
  living: (on) => { document.body.classList.toggle('living-card', on); bridge.note?.(on ? 'living: his body is in the card' : 'living: his body left the card'); },
  software: () => /[?&]soft(?:gl|live)\b/.test(location.search), // checks only (softlive: his body in the card alone, not the desktop's 3D)
});
// 5.6 «خلفون يشتغل بيده»: a small Khalfoun's body does the maths on a card (renderer/body-math-card.js)
const bodyMath = new BodyMathCard({
  parent: document.body, calm: () => brain?.memory?.data?.fxEnabled === false,
  say: (text, o = {}) => { showBubble(text, 'happy', !o.quick); if (!o.quick && voiceOut.enabled) voiceOut.speak(text); },
  play: (n) => { try { animator.play(n); } catch { /* unknown move */ } },
  note: (t) => bridge.note?.(t),
});
/** 5.13: the same maths moves by his living body (core/alive); false when only the older card has the move. */
function livingBody(p = {}) {
  const op = p.op || 'show'; let ok = false;
  const his = liveExplain.scene?.kind === 'living'; if (op === 'close') { if (his) return liveExplain.close(); } else if (op === 'replay') { if (his) { liveExplain.restart(); return true; } } else if (op === 'gallery') ok = liveExplain.explain({ kind: 'gallery' }).ok;
  else if (op === 'show' && liveExplain.canLive()) { const c = cleanMove(p); ok = c.ok && liveExplain.explain({ kind: 'body', spec: c.spec }).ok; }
  if (ok) bodyMath.close(); return ok; // one of them on the screen, not both
}
// 3.23: the big captions light up with each piece of his voice
voiceOut.onWindow = (w) => {
  try { liveExplain.voiceWindow(w); } catch { /* the card is closed */ }
  // 5.7: his body with each piece of his voice, stretched to how long the voice really takes
  const say = () => { try { bodyLanguage.speaking(w.text, { durMs: w.dur }); } catch { /* never in the way */ } };
  const seq = voiceOut.seq; // stopped before this piece sounds: no move for it
  if (w?.text) { if (w.inMs > 30) setTimeout(() => { if (seq === voiceOut.seq) say(); }, w.inMs); else say(); }
};
const voiceEnds = voiceOut.onEnd;
voiceOut.onEnd = () => { bodyLanguage.quiet(); voiceEnds(); }; // his hands stop with his voice
const showcase = new ShowcasePlayer({
  liveExplain, parent: document.body, digits: () => mathDigits(), calm: () => brain?.memory?.data?.fxEnabled === false,
  say: (text, mood) => { showBubble(text, mood || 'happy', true); return Boolean(voiceOut.enabled && voiceOut.speak(text)); },
  play: (n) => { try { animator.play(n); } catch { /* unknown move */ } },
  speaking: () => Boolean(voiceOut.enabled && voiceOut.speaking),
  prefetch: (lines) => { if (voiceOut.enabled) voiceOut.prefetch(lines); },
  note: (t) => bridge.note?.(t),
});
// 3.18: the maths lesson library (core/maths-lessons.js + renderer/lesson-library.js), played in the live card
const mathsLessons = new LessonLibrary({
  liveExplain, parent: document.body, digits: () => mathDigits(), calm: () => brain?.memory?.data?.fxEnabled === false,
  note: (t) => bridge.note?.(t), solve: (task, expr) => (bridge.math?.solve ? bridge.math.solve(task, expr) : Promise.resolve(null)),
  mine: (answer, way) => bookTalk.mine(answer, way), // 5.13: his own question, once Claude's answer agrees with the one worked out here
  get learn() { return bridge.learn; }, // 5.13: which way worked with his classes (when this copy keeps that memory)
});
// 5.13 «يتعلم المنهج»: the grade 9 and 10 books by address, by name, and his own questions, at once
const bookTalk = new BookTalk({
  lessons: mathsLessons, bubble: (...a) => showBubble(...a), choices: (labels, pick) => showChoices(labels, pick), remember: (k, t) => remember(k, t),
  note: (t) => bridge.note?.(t), period: () => gradeIn(periodNow()), stops: () => gate.stops, digits: () => mathDigits(),
});
// 3.20 the screen state: explaining on the page itself, «هذا», and knowing when to offer (renderer/screen-ui.js)
const screenUi = createScreenUi({
  bridge, get brain() { return brain; }, showBubble: (...a) => showBubble(...a), voiceOut, animator, motion, character, charW: CHAR_W,
  stage: () => els.stage?.getBoundingClientRect() || null, bubble: () => (els.bubble && !els.bubble.hidden ? els.bubble.getBoundingClientRect() : null),
  showChoices: (...a) => showChoices(...a), hideChoices: () => hideChoices(), hear: (t, o) => hear(t, o), mind: () => mind,
  // while dictating, the page changes with every word he says: nothing to offer, and his words are the dictation's
  busy: () => Boolean(mind?.busy || liveExplain.open || stepsDeck.active || panelsOpen() || ink.pen || brain?.dictation),
  dictating: () => Boolean(brain?.dictation),
  card: () => liveExplain.open, hold: () => hushCard(true), overHim: () => overHim(),
  speaking: () => Boolean(voiceOut.speaking || recorder.active || wake?.speaking), // never while the teacher (or Khalfoun) talks
  note: (t) => bridge.note?.(t),
});
lessonBoard = new LessonBoard(document.body, {
  ink, graphPanel, questionBoard, stepsDeck, solidView, planeView, liveExplain,
  // where Khalfoun stands now (he can be moved anywhere): drawings keep clear of him and his bubble
  keepClear: () => [els.stage?.getBoundingClientRect(), els.bubble && !els.bubble.hidden ? els.bubble.getBoundingClientRect() : null],
  write: (t) => (brain?.memory?.data?.digits === 'latin' ? t : mathText(t, { digits: 'arabic', office: true })),
  say: (t) => showBubble(t, 'happy'),
  note: (t) => bridge.note?.(t),
  setInteractive: (on) => setInteractive(on),
  panelsOpen: () => panelsOpen() || ink.pen,
  focus: () => bridge.focus?.(),
  giveBack: () => bridge.giveBack?.(),
  period: () => periodNow(),
  memory: { get data() { return brain?.memory?.data || {}; }, set: (patch) => brain?.memory?.set(patch) },
  point: () => { try { animator.play('point'); } catch { /* no move */ } },
  toCorner: (on) => {
    clearInterval(lessonBoard?.cornerTimer);
    if (!on) { motion.free(); return; }
    // he may be hopping or busy when the layout is chosen: try again until he is there (≤ 8 s)
    let tries = 0;
    const go = () => {
      tries += 1;
      if (motion.x <= 24 || tries > 16) { clearInterval(lessonBoard.cornerTimer); if (motion.x <= 24) motion.stay(); return; }
      if (!['walk', 'run', 'hop', 'drag', 'fall'].includes(motion.mode)) { motion.free(); motion.toEdge(-1); }
    };
    go();
    lessonBoard.cornerTimer = setInterval(go, 500);
  },
});
function pushPhoneState() {
  const st = stepsDeck?.state?.() || { step: 0, steps: 0 };
  bridge.phone?.state?.({ muted: phoneMuted, bubbleHidden, step: st.step, steps: st.steps, fxOff: brain?.memory?.data?.fxEnabled === false, live: liveStateNow });
}
function setMuted(on) {
  if (on === phoneMuted) return;
  phoneMuted = on;
  if (on) { voiceBeforeMute = voiceOut.enabled; voiceOut.stop(); voiceOut.setEnabled(false); }
  else voiceOut.setEnabled(voiceBeforeMute ?? Boolean(brain.memory.data.speak));
  els.stage?.classList.toggle('muted', on);
  pushPhoneState();
}
/**
 * 5.8: the speech bubble off or on, from anywhere (button, badge, settings, voice, phone), kept across restarts.
 * @param {{persist?: boolean, keepCurrent?: boolean, via?: string}} [opts] keepCurrent: the line that says so stays a moment
 */
function setBubbleHidden(on, opts = {}) {
  on = Boolean(on);
  const changed = on !== bubbleHidden;
  bubbleHidden = on;
  if (opts.persist !== false && brain?.memory && (brain.memory.data.bubbleOff === true) !== on) brain.memory.set({ bubbleOff: on });
  // a question waiting for his answer (its buttons) never disappears under him
  if (on && !opts.keepCurrent && $('bubble-choices').hidden) { clearTimeout(bubbleTimer); hideBubble(); }
  renderBubbleSwitch();
  pushPhoneState();
  if (changed) bridge.note?.(`speech bubble ${on ? 'off' : 'on'} (${opts.via || 'page'})`);
}
/** Turned off by a button: a short line says where it went (with no voice either, a warning instead). */
function toggleBubble(via) {
  const off = !bubbleHidden;
  if (!off) { setBubbleHidden(false, { via }); showBubble('رجعت الفقاعة 💬', 'happy'); return; }
  showBubble(voiceOut.enabled ? 'خبّيت الفقاعة 👌 ترجّعها من نفس الزر.' : BUBBLE_SILENT_LINE, 'calm', !voiceOut.enabled, 0, true);
  setBubbleHidden(true, { keepCurrent: true, via });
}
const BUBBLE_SILENT_LINE = 'خبّيت الفقاعة، بس صوتي مطفّي بعد، فما بتشوف ولا بتسمع ردودي. ترجّعها من زر 💬 جنب المايك، أو شغّل صوتي من الإعدادات.';
/** The button beside the microphone, the little badge on Khalfoun and the settings box, all showing one state. */
function renderBubbleSwitch() {
  const b = $('bubble-toggle');
  if (b) {
    b.setAttribute('aria-pressed', String(bubbleHidden));
    b.title = bubbleHidden ? 'فقاعة الكلام مخفية: اضغط ترجّعها' : 'خبّي فقاعة الكلام (يكمل بالصوت)';
  }
  if (els.stage) {
    els.stage.classList.toggle('bubble-off', bubbleHidden);
    let badge = els.stage.querySelector('.bubble-badge');
    if (!badge) {
      badge = document.createElement('button');
      badge.type = 'button';
      badge.className = 'bubble-badge';
      badge.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="bt-bubble" d="M5 4h14a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-8l-5 4v-4H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z"/><path class="bt-slash" d="M3.5 3.5l17 17"/></svg>';
      // the badge is on Khalfoun: a press here never starts dragging him
      badge.addEventListener('pointerdown', (e) => e.stopPropagation());
      badge.addEventListener('click', (e) => { e.stopPropagation(); toggleBubble('badge'); });
      els.stage.append(badge);
    }
    badge.hidden = !bubbleHidden;
    badge.title = 'فقاعة الكلام مخفية: اضغط ترجّعها';
    badge.setAttribute('aria-label', bubbleLabel(true));
  }
  if ($('st-bubble')) $('st-bubble').checked = !bubbleHidden;
}
function onPhoneCommand(name) {
  bridge.note?.(`phone button: ${name}`);
  const working = gate.busy || routineRunning || voiceOut.speaking;
  switch (name) {
    case 'undo': smartUndo(); break;
    case 'live_pick': case 'live_again': if (livePick.open) livePick.pick(); break;
    case 'live_back': livePick.zoomOut(); break;
    case 'live_stop': livePick.close(); break;
    case 'fx': setFx(brain.memory.data.fxEnabled === false); break;
    case 'hide': handle(brain.order('اختفي')); break;
    case 'cancel': safety.cancel(); break;
    case 'step_next': if (!stepsDeck.next()) showBubble('ما فيه خطوات الحين. قول لخلفون «حل المسألة خطوة خطوة».', 'calm'); break;
    case 'step_back': stepsDeck.back(); break;
    case 'board_move': lessonBoard?.setMoving(!lessonBoard.moving); break;
    case 'board_layout': { const order = ['free', 'split', 'three', 'focus', 'full']; const i = order.indexOf(lessonBoard?.state.layout); lessonBoard?.voice({ op: 'layout', layout: order[(i + 1) % order.length] }); break; }
    case 'mute': setMuted(!phoneMuted); break;
    case 'bubble': setBubbleHidden(!bubbleHidden, { via: 'phone' }); break;
    case 'random_student': handle(brain.order('اختار طالب عشوائي')); break;
    case 'timer_1': handle(brain.order('مؤقت دقيقة')); break;
    case 'timer_3': handle(brain.order('مؤقت ٣ دقايق')); break;
    case 'timer_5': handle(brain.order('مؤقت ٥ دقايق')); break;
    case 'celebrate': effects.play('confetti'); animator.play('celebrate'); break;
    case 'fireworks': effects.play('fireworks'); animator.play('celebrate'); break;
    case 'clear': ink.clear(); screenFx.clear(); screenUi.clear(); docView.close(); graphPanel.close(); solidView.close(); planeView.close(); bookPlane.close(); liveExplain.close(); stepsDeck.end(); break;
    case 'stop': gate.cancel('phone stop'); stopWork('phone stop'); cameraPick.close(); if (timerEnd) showBubble(timerOnStop(!working), 'calm'); break;
    default: break;
  }
  pushPhoneState();
}
const blobToBase64 = (blob) => new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1] || ''); r.onerror = () => resolve(''); r.readAsDataURL(blob); });
async function onPhonePhoto(purpose, bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const mime = b[0] === 0x89 ? 'image/png' : 'image/jpeg';
  const blob = new Blob([b], { type: mime });
  if (purpose === 'pick') { pickWithCamera({ blob }); return; }
  if (purpose === 'doc') { docView.show(blob); showBubble('هذا دفتر الطالب 📖 تقدر تكتب فوقه بالقلم، أو قول لي «علّق على الحل».', 'happy'); return; }
  if (!mind?.on) { showBubble('التصحيح بالصور يحتاج مخ Claude شغال من الإعدادات.', 'sorry', true); return; }
  const image = { data: await blobToBase64(blob), mime };
  if (purpose === 'lesson') {
    showBubble('شفت الصفحة 📘 أحضّر الدرس…', 'focused');
    mind.ask('[صورة صفحة من كتاب الطالب (المنهج العُماني) من جوال المعلم] حضّر درس منها بأداة lesson_prep: أهداف، خطوات عرض، أسئلة متدرجة (سهل ← صعب، تحقق من الرياضيات بأداة math)، وبطاقة خروج. رد بجملة قصيرة.', { via: 'typed', silent: true, image });
    return;
  }
  if (purpose === 'problem') {
    showBubble('شفت المسألة 🧮 لحظة أحلها…', 'focused');
    mind.ask('[صورة مسألة من كتاب أو دفتر، من جوال المعلم] اقرأ المسألة بدقة، وحلها بأداة math مع show:"steps" عشان تنعرض خطوة خطوة قدام الصف. إذا فيها أكثر من مسألة خذ الأولى وقل كم باقي.', { via: 'typed', image });
    return;
  }
  if (purpose === 'key') {
    mind.ask('[صورة نموذج الإجابة من جوال المعلم] احفظ الإجابات الصحيحة اللي في هالصورة عشان تصحّح عليها أوراق الطلاب الجاية. رد بجملة قصيرة: كم سؤال حفظت.', { via: 'typed', silent: true, image });
  } else {
    mind.ask('[صورة ورقة طالب من جوال المعلم] صحّحها: إذا حفظت نموذج إجابة صحّح عليه، وإلا حل الأسئلة بأداة math (لا تحسب من راسك). بعدين استعمل أداة grade_result (اسم الطالب إذا مكتوب، الدرجة، المجموع، وكل خطأ في سطر قصير مع الجواب الصحيح) عشان تطلع على جوال المعلم ويعتمدها. لا تعرض شي على شاشة الصف.', { via: 'typed', silent: true, image });
  }
}

// «اختار طالب بالكاميرا»: faces found on this computer, a light lands on one student.
let facesSession = null;
let ortMod = null;
const cameraPick = new CameraPick({
  session: async () => {
    ortMod = await loadOrt();
    facesSession ??= await ortMod.InferenceSession.create(new Uint8Array(await (await fetch(new URL('../../assets/faces/yunet-2023mar.onnx', import.meta.url))).arrayBuffer()), { executionProviders: ['wasm'] });
    return facesSession;
  },
  Tensor: () => ortMod.Tensor,
  level: () => brain.memory.data.pickLevel || 'high',
  cue: (n) => sounds.now(n === 'tick' ? 'tick' : 'yay'),
  celebrate: () => effects.play('confetti'),
  say: (t) => { if (voiceOut.enabled) voiceOut.speak(t); },
  onOpen: () => { closeCommand(); setInteractive(true); },
  onClose: () => { if (!panelsOpen()) setInteractive(false); },
  note: (t) => bridge.note?.(t),
});
// the live camera pick: the class live on a screen Khalfoun holds above his head
const livePick = new LivePick(document.body, {
  session: () => cameraPick.d.session(),
  Tensor: () => ortMod.Tensor,
  level: () => brain.memory.data.pickLevel || 'high',
  cue: (n) => { if (!phoneMuted) sounds.now(n === 'tick' ? 'tick' : 'yay'); },
  celebrate: () => effects.play('confetti'),
  say: (t) => { if (voiceOut.enabled) voiceOut.speak(t); showBubble(t, 'happy'); },
  note: (t) => bridge.note?.(t),
  stageRect: () => els.stage?.getBoundingClientRect() || null,
  // he keeps the screen up: a short move (a cheer) may pass, then his arms go back up
  hold: (on) => {
    if (on) { const p = animator.playing; if (!p || p === 'hold_up' || ANIMATIONS[p]?.loop) animator.play('hold_up', 3600); }
    else if (animator.playing === 'hold_up') animator.stop();
  },
  stay: (on) => { if (on) { liveWasFocused = motion.focus; motion.stay(); } else if (!liveWasFocused) motion.free(); },
  hiRes: (on) => bridge.live?.state?.({ open: livePick.open, hires: on }),
  onOpen: () => { closeCommand(); setInteractive(true); bridge.live?.state?.({ open: true, hires: false }); },
  onClose: () => { if (!panelsOpen()) setInteractive(false); bridge.live?.state?.({ open: false }); },
  onState: (st) => { liveStateNow = st; pushPhoneState(); },
});
let liveWasFocused = false;
let phoneCamAt = 0; // when the last live frame came from the phone
bridge.live?.onFrame?.((bytes) => { phoneCamAt = Date.now(); livePick.feed(bytes); });
/** «اختار طالب بالكاميرا المباشرة»: the phone if its camera (or mic) is on, else the PC's camera. */
async function startLive(source) {
  const src = source || (Date.now() - phoneCamAt < 5000 || phoneLive() || phoneState.connected ? 'phone' : 'webcam');
  const already = livePick.open && livePick.source === src;
  await livePick.start(src);
  if (!already) showBubble(src === 'phone' ? (Date.now() - phoneCamAt < 5000 ? 'هذا الصف مباشر 📺 قول «اختار طالب»' : 'افتح «📹 بث مباشر» في جوالك ووجّهه على الصف 📱') : 'هذا الصف مباشر 📺 قول «اختار طالب»', 'happy');
}
/** A photo from the computer's own camera (for the pick when there is no phone photo). */
async function webcamPhoto() {
  let stream = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } });
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.srcObject = stream;
    await v.play();
    await new Promise((r) => setTimeout(r, 900)); // let the camera settle its light
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    return c.toDataURL('image/jpeg', 0.9);
  } catch { return null; } finally { stream?.getTracks().forEach((t) => t.stop()); }
}
async function pickWithCamera(src) {
  if (src?.blob) return cameraPick.pick(src);
  const shot = await webcamPhoto();
  if (shot) return cameraPick.pick({ image: shot });
  showBubble('ما فيه كاميرا في الجهاز. صوّر الصف من الجوال بزر 🎯 في صفحة المايك.', 'sorry', true);
  return null;
}

// «علّم خلفون صوتك»: recordings for Khalfoun's own ear (stay on this computer).
const earTrainer = new EarTrainerPanel({
  record: (o) => recorder.record((level) => els.micLevel.style.setProperty('--level', String(1 + level * 0.6)), { ...o, trim: !o.silenceMs && o.silenceMs !== null }),
  stop: () => recorder.stop(),
  save: (kind, wav) => (bridge.ear ? bridge.ear.save(kind, wav) : Promise.resolve({ ok: false })),
  stats: () => (bridge.ear ? bridge.ear.stats() : Promise.resolve({})),
  voices: () => (bridge.ear ? bridge.ear.voices() : Promise.resolve({ ok: false })),
  onOpen: () => { wake.stop?.(); setInteractive(true); },
  onClose: () => updateWake(),
  note: (t) => bridge.note?.(t),
});
function openEarTrainer() {
  closeSettings();
  closeCommand();
  hideGuide();
  voiceOut.stop();
  earTrainer.show();
}

function openVoiceTest() {
  closeSettings();
  closeCommand();
  hideGuide();
  cameraPanel.close();
  voiceOut.stop();
  if (!voiceAvailable) { handle(brain.event('stt_unavailable')); return; }
  voiceTest.show();
}

/** «الدليل»: every command, grouped; a click puts it in the command box to try or edit. */
function openGuide() {
  const box = $('guide-list');
  if (!box.childElementCount) {
    for (const group of GUIDE) {
      const sec = document.createElement('section');
      sec.className = 'guide-group';
      const h = document.createElement('h3');
      h.textContent = `${group.icon} ${group.title}`;
      sec.append(h);
      const ul = document.createElement('ul');
      for (const [cmd, what] of group.items) {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'guide-cmd';
        b.textContent = `«${cmd}»`;
        b.addEventListener('click', () => { hideGuide(); openCommand(); els.input.value = cmd; els.input.focus(); });
        const sm = document.createElement('small');
        sm.textContent = what;
        li.append(b, sm);
        ul.append(li);
      }
      sec.append(ul);
      box.append(sec);
    }
  }
  closeSettings();
  cameraPanel.close();
  voiceTest.close();
  $('guide').hidden = false;
  setInteractive(true);
  stepAsideFrom($('guide'));
}
function hideGuide() { $('guide').hidden = true; }

/** A small «سمعتك: ...» note under Khalfoun, so the person sees what was heard. */
function showHeard(text, secs) {
  const chip = $('heard');
  chip.textContent = `سمعتك: «${text}»${secs ? ` · ${toArabicDigits(secs.toFixed(1))} ث` : ''}`;
  chip.hidden = false;
  clearTimeout(showHeard.timer);
  showHeard.timer = setTimeout(() => { chip.hidden = true; }, 4500);
}

// ------------------------------------------------- living Khalfoun: desktop

const desktop = new DesktopWatcher();
let lastNoticed = null;
let lastClassAt = -Infinity; // when a voice session was last on
let lastVoiceAt = -Infinity; // when a voice was last heard in the room

/** He talks by himself only at a quiet desk: never in a lesson (a session, the 45 minutes after it, the timetable), a contest, serious mode, over a card or a voice, or stopped by the red key. */
const mayChat = () => !haltedUi && !inSession() && Date.now() - lastClassAt > 45 * 60000 && Date.now() - lastVoiceAt > 60000 && !seriousNow() && !periodNow()
  && !panelsOpen() && !recorder.active && !voiceOut.speaking && !gate.busy && !mind?.busy && !(mind && Date.now() - (mind.lastAct || 0) < 60000)
  && ![liveExplain, stepsDeck, docView, graphPanel, solidView, planeView, bookPlane, bodyMath, questionBoard].some((c) => c?.open || c?.active);
/** A remark of his own is shown, never said aloud. */
const onlyShown = (reply) => (reply ? { ...reply, quiet: true } : reply);

/** New and closed windows become remarks (with cool-downs, never while busy). */
function noticeWindows(list) {
  const events = desktop.update(list, Date.now());
  for (const ev of events) {
    if (game || !mayChat()) continue;
    if (ev.type === 'opened' && Date.now() - ownOpenAt < 8000) continue;
    lastNoticed = ev;
    handle(onlyShown(brain.event(ev.type === 'opened' ? 'window_opened' : 'window_closed', { kind: ev.kind, title: ev.title })));
  }
}

/** Walks toward a window that just opened, looks at it, and sometimes hops onto it. */
function lookAtWindow(rect) {
  if (!rect || motion.focus) return;
  const cx = rect.x + rect.w / 2;
  motion.goToX(Math.min(Math.max(cx, CHAR_W), window.innerWidth - CHAR_W));
  setTimeout(() => {
    character.lookAt((cx - (motion.x + CHAR_W / 2)) / 350, (rect.y - motion.y) / 300, 2);
    if (Math.random() < 0.4) motion.climbUp();
  }, 1600);
}

// ----------------------------------------------------------- desktop games

let game = null;

/** «طاردني»: he runs after the mouse for 25 seconds; touching the cursor is a catch. */
function startChase() {
  stopGame();
  game = { name: 'chase', score: 0, lastCatch: 0, until: performance.now() + 25000 };
  motion.free();
  game.timer = setInterval(() => {
    if (!game || game.name !== 'chase') return;
    if (performance.now() > game.until) { const score = game.score; stopGame(); handle(brain.event('game_over', { game: 'chase', score })); return; }
    if (lastMouseX !== null && motion.mode !== 'hop' && motion.mode !== 'fall') motion.walkTo(lastMouseX - CHAR_W / 2, true);
  }, 250);
}

/** «غميضة»: he hides faded somewhere on the floor; a click on him finds him. */
function startHide() {
  stopGame();
  const x = Math.random() * Math.max(1, window.innerWidth - CHAR_W);
  game = { name: 'hide', started: performance.now(), hiding: false };
  setTimeout(() => {
    if (!game || game.name !== 'hide') return;
    motion.goToX(x + CHAR_W / 2);
    setTimeout(() => {
      if (!game || game.name !== 'hide') return;
      motion.stay();
      game.hiding = true;
      game.started = performance.now();
      els.stage.classList.add('hiding');
      hideBubble();
      game.timer = setTimeout(() => { stopGame(); handle(brain.event('game_over', { game: 'hide', found: false })); }, 30000);
    }, 2200);
  }, 1500);
}

function stopGame() {
  if (!game) return;
  clearInterval(game.timer);
  clearTimeout(game.timer);
  els.stage.classList.remove('hiding');
  if (game.name === 'hide') motion.free();
  game = null;
}

// Cursor touching him during the chase is a catch; a click while hiding finds him.
els.stage.addEventListener('pointerenter', () => {
  if (game?.name === 'chase' && performance.now() - game.lastCatch > 1200) {
    game.lastCatch = performance.now();
    game.score += 1;
    sounds.effect('giggle');
    animator.play('laugh');
    if (game.score % 2 === 1) handle(brain.event('game_catch'));
  }
});
els.stage.addEventListener('pointerdown', () => {
  if (game?.name === 'hide' && game.hiding) {
    const seconds = (performance.now() - game.started) / 1000;
    stopGame();
    sounds.effect('yay');
    handle(brain.event('game_over', { game: 'hide', found: true, seconds }));
  }
}, true);

// Spinning the mouse round and round near him makes him dizzy.
const spin = { turns: 0, lastAngle: null, since: 0, lastDizzy: 0 };
document.addEventListener('mousemove', (e) => {
  const cx = motion.x + CHAR_W / 2;
  const cy = motion.y + CHAR_H / 2;
  const dx = e.clientX - cx;
  const dy = e.clientY - cy;
  if (Math.hypot(dx, dy) > 260 || game) { spin.turns = 0; spin.lastAngle = null; return; }
  const a = Math.atan2(dy, dx);
  const now = performance.now();
  if (spin.lastAngle !== null) {
    let d = a - spin.lastAngle;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    if (now - spin.since > 2500) { spin.turns = 0; spin.since = now; }
    spin.turns += d / (2 * Math.PI);
    if (Math.abs(spin.turns) >= 3 && now - spin.lastDizzy > 20000) {
      spin.lastDizzy = now;
      spin.turns = 0;
      handle(brain.event('dizzy'));
    }
  } else {
    spin.since = now;
  }
  spin.lastAngle = a;
});

// ------------------------------------------------------------- class timer

let timerEnd = 0;
let timerTick = null;
const fmtClock = (sec) => toArabicDigits(`${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`);

/** A big countdown at the top of the screen; Khalfoun celebrates when it ends. */
function startTimer(seconds) {
  if (!(seconds > 0)) return;
  stopTimer();
  timerEnd = Date.now() + seconds * 1000;
  els.timer.hidden = false;
  const tick = () => {
    const left = Math.max(0, Math.round((timerEnd - Date.now()) / 1000));
    els.timer.textContent = `⏱ ${fmtClock(left)}`;
    els.timer.classList.toggle('ending', left <= 10);
    if (left <= 0) {
      stopTimer();
      sounds.effect('chime');
      setTimeout(() => sounds.effect('chime'), 600);
      motion.come();
      handle(brain.event('timer_done'));
    }
  };
  tick();
  timerTick = setInterval(tick, 250);
}

function stopTimer() {
  clearInterval(timerTick);
  timerTick = null;
  timerEnd = 0;
  els.timer.hidden = true;
  els.timer.classList.remove('ending');
}

const whispered = new Set(); // orders that came as a «همسة»: nothing of them is said aloud
let ownOpenAt = 0; // when Khalfoun himself last opened something (no remark about that window)

/** 5.3: an action on the PC is a job: it waits for the job before it, and a stopped one is not done. */
function runAction(action) {
  // a step of the job being done (Claude's classroom tool) is part of it, not a job behind it
  if (ownJob !== null && gate.live(ownJob)) return doAction(action, ownJob);
  return gate.begin(`action ${action.type}`, (id) => doAction(action, id), { key: hearingKey });
}

async function doAction(action, id) {
  const ep = gate.epoch; // 5.3: «stopped» is the epoch moving on, not the job having ended by itself
  if (/^open_|^search$|^open_download$/.test(action.type)) ownOpenAt = Date.now();
  let result;
  try {
    result = await bridge.runAction(action);
  } catch (err) {
    result = { ok: false, error: String(err?.message || err) };
  }
  // stopped while it ran (it could not be pulled back): what it says now is not said
  if (gate.epoch !== ep) { bridge.note?.(`job ${id}: ${action.type} ended after it was stopped (its reply is dropped)`); return; }
  const reply = brain.actionResult(action.id, result);
  handle(whispered.delete(action.id) ? onlyShown(reply) : reply);
  nextInQueue();
}

function nextInQueue() {
  if (!waitingQueue) return;
  waitingQueue = false;
  setTimeout(gate.guard(() => handle(brain.continueQueue())), 500);
}

/** The cloud brain writes the document; then the brain turns it into an action. */
async function runCompose(req) {
  const slow = setTimeout(() => { if (brain.composing) handle(brain.event('thinking_long')); }, 9000);
  let res;
  try {
    res = typeof bridge.compose === 'function' ? await bridge.compose(req) : { ok: false, error: 'no_cloud' };
  } catch (err) {
    res = { ok: false, error: String(err?.message || err) };
  }
  clearTimeout(slow);
  const next = brain.composed(req, res);
  handle(next);
  if (!next?.action) nextInQueue();
}

// With the Claude mind on, these stay instant and local (no need to think about them).
// the fast local layer (core/fast-layer.js): known commands are done here at once, never sent to Claude
// Not classroom features: Claude does these with its own tools.
const GENERIC_INTENTS = new Set(['open_app', 'open_installed', 'close_app', 'open_url', 'open_folder', 'search', 'key', 'type_text', 'open_download', 'office_write', 'office_format', 'office_draw', 'office_equation', 'office_pdf', 'screen_write', 'screen_draw']);
const GENERIC_ACTIONS = new Set(['open_app', 'open_installed', 'close_app', 'open_url', 'open_folder', 'search', 'press_key', 'type_text', 'open_download', 'office_put', 'office_format', 'office_draw', 'office_equation', 'office_pdf', 'open_web', 'key_combo']);

// What came of the sentence being handled: 'done' until a road says that it does nothing with it ('nothing'), or that Claude has it.
let cameOfIt = 'done';
let withMind = ''; // the sentence without his name that Claude has now ('' when it had his name)
function hear(text, opts = {}) {
  const prev = hearingKey; cameOfIt = 'done';
  try { return hearNow(text, opts); } finally { hearingKey = prev; if (opts.quietIfUnknown && cameOfIt === 'done') keepListening(text); }
}
const mindAnswered = () => { if (withMind || inSession()) keepListening(withMind); };
/**
 * A sentence without his name was for him after all: he goes on listening without it. Talk to the pupils does not
 * keep him awake, else one «يا خلفون» lasts the whole lesson.
 */
function keepListening(said = '') {
  if (toSomeoneElse(said)) return;
  if (inSession()) sessionUntil = Date.now() + SESSION_MS();
  followUntil = Math.max(followUntil, Date.now() + 9000);
}

function hearNow(text, opts = {}) {
  const t = String(text || '').trim();
  if (!t) return;
  if (haltedUi && !opts.typed) { cameOfIt = 'nothing'; return; } // the emergency stop: he hears nothing until it is let go
  if (opts.t0 && !opts.local) firstAudio.heard(opts.t0);
  if (opts.t0) times?.mark('text');
  const cc = colorsCommand(t);
  if (cc !== null) { brain.memory.set({ safeColors: cc }); useSafeColors(cc); if ($('k3-safecolors')) $('k3-safecolors').checked = cc; showBubble(cc ? 'تمام: ألوان تنفع لعمى الألوان، ومع كل لون رقم 👍' : 'رجعت الألوان العادية.', 'calm'); return; }
  const sc = seriousCommand(t);
  if (sc !== null) { seriousManual = sc; showBubble(sc ? 'تمام، جد الحين. بدون مزح 👍' : 'رجعنا عادي 🙂', 'calm'); return; }
  if (statusNow === 'sleeping') setStatus('idle');
  const nt = normalize(t);
  // the yellow countdown: «لا / الغ / وقف / لا تسوي» cancels it
  if (safety.counting && /^(لا|الغ|الغيه|الغي|كنسل|وقف|لا تسوي|لا تسويها|خلها|اتركها|لا لا)( يا خلفون)?$/.test(nt)) { safety.cancel(); return; }
  // 3.20 the suggestion chip / «تقصد هذا ولا هذا؟» answered by voice; «وش هذا» shown on the page when Claude is off
  if (screenUi.hearHook(t, opts)) return;
  if (pilotUi && wantsSpeedTest(t) && !mind?.busy) { measureSpeed(); return; } // 5.18 «اختبر سرعتك»
  // While dictating, his words are the dictation's: typed as they are («خلاص», «امسح آخر جملة» and
  // «الغ الإملاء» are handled there). No other feature or Claude may take a sentence meant for the page
  // («تراجع», a sum, «اشرح…», a sign word…).
  if (brain.dictation && !opts.routineStep && !opts.silent) { localHear(t, opts); return; }
  // 5.3 the turn gate: «وقف / خلاص / بس» stop every job at once; the same words twice are done once
  const g = gate.heard(t, { internal: Boolean(opts.local || opts.dictDone || opts.routineStep || opts.noPress), repeat: Boolean(opts.typed) || Boolean(pilotUi?.again(t)) });
  if (g.act === 'drop') { cameOfIt = 'nothing'; bridge.note?.(`heard «${t}» → dropped (${g.why})`); return; }
  const spoke = voiceOut.speaking;
  if (g.act === 'stop') { pilotUi?.stop(); mind?.hush?.('stop words'); if (statusNow === 'thinking') setStatus('idle'); } // 5.5: nothing he was about to say comes after «خلاص»
  if (g.act === 'stop' && !g.cancelled.length && !routineRunning && hushCard()) { bridge.note?.(`heard «${t}» → the explanation waits`); return; }
  if (g.act === 'stop' && (g.cancelled.length || routineRunning)) {
    bridge.note?.(`heard «${t}» → stop (jobs ${g.cancelled.join(', ')})`);
    character.setEmotion({ emotion: 'calm', intensity: 1 });
    if (!hushCard(true)) showBubble(['وقفت 👍', timerOnStop(false)].filter(Boolean).join(' '), 'calm');
    return;
  }
  // only the timer is running: «وقف» is for it
  if (g.act === 'stop' && timerEnd && !spoke && !panelsOpen() && !liveExplain.open && /^(?:يا خلفون |خلفون )?(?:وقف|وقفه|وقفها|الغي|الغ|كنسل|استوب|وقف كل شي)(?: يا خلفون| خلفون)?$/.test(nt)) { showBubble(timerOnStop(true), 'calm'); return; }
  hearingKey = g.key;
  // «نعم / لا» to a question of his own just asked («أفتحه لك؟») is its answer, with Claude on too
  if (!mind?.question && brain.asking() && /^(?:yes|no)$/.test(recognize(t)?.intent || '')) { localHear(t, opts); return; }
  // the dialect dictionary: «لما أقول الشنطة أقصد الملف»
  const dc = dictionaryCommand(t);
  // «لما أقول بداية الحصة: افتح العرض وبعدين …» is taught, not done now; «انس كلمة صباحو» is about the word itself
  if (!dc && /^(?:teach|forget_phrase)$/.test(recognize(t)?.intent || '')) { if (!teachRoutine(recognize(t))) localHear(t, opts); return; }
  if (dc) { brain.memory.set({ dictionary: { ...(brain.memory.data.dictionary || {}), [dc.from]: dc.to } }); showBubble(`تمام، «${dc.from}» يعني «${dc.to}» 👍`, 'happy'); return; }
  const dict = brain.memory.data.dictionary;
  if (dict && Object.keys(dict).length && !opts.dictDone) {
    const fixed = applyDictionary(t, dict);
    if (fixed !== t) { bridge.note?.(`dictionary: «${t}» → «${fixed}»`); hear(fixed, { ...opts, dictDone: true }); return; }
  }
  // 5.13: «عطهم دقيقتين», «قسمهم ثنائيات», «اختر واحد»: the class order he already does at once, in looser words (his own dictionary comes first)
  const loose = !opts.dictDone && !mind?.question && (!opts.session || opts.typed || /خلفون|خلفان/.test(nt)) ? classSaid(t) : null;
  if (loose) { bridge.note?.(`heard «${t}» → «${loose}»`); hear(loose, { ...opts, dictDone: true }); return; }
  // routines: «سجل روتين ابدأ الحصة» … «خلاص الروتين», then «ابدأ الحصة»
  const rc = routineCommand(t, brain.memory.data.voiceRoutines || {});
  if (rc?.op === 'start') { const shown = t.replace(/^.*?روتين\s+/, '').trim() || rc.name; recording = { name: shown, steps: [], at: Date.now() }; showBubble(`أسجّل روتين «${shown}». قل الخطوات وحدة وحدة (وأنفذها معك)، وقل «خلاص الروتين» لما تخلص.`, 'happy', true); return; }
  if (rc?.op === 'end') {
    if (!recording?.steps.length) { recording = null; showBubble('ما سجلت خطوات.', 'calm'); return; }
    saveRoutine(recording.name, recording.steps);
    showBubble(`حفظت روتين «${recording.name}» (${recording.steps.length.toLocaleString('ar-EG')} خطوات). قل «${recording.name}» وأسويها كلها.`, 'happy', true);
    recording = null; return;
  }
  if (rc?.op === 'delete') {
    const all = { ...(brain.memory.data.voiceRoutines || {}) }; const k = normalize(rc.name);
    if (all[k]) { delete all[k]; brain.memory.set({ voiceRoutines: all }); showBubble(`حذفت روتين «${rc.name}».`, 'calm'); } else showBubble('ما لقيت روتين بهالاسم.', 'calm');
    return;
  }
  if (rc?.op === 'list') { const r = Object.values(brain.memory.data.voiceRoutines || {}); showBubble(r.length ? r.map((x) => `«${x.name}»: ${x.steps.join(' ← ')}`).join('\n') : 'ما فيه روتينات بعد.', 'calm', true); return; }
  if (/^(?:رجع|رجعي|شغل|شغلي) (?:ال)?موثرات$/.test(nt.replace(/(?:^| )(?:يا )?خلفون(?= |$)/g, ' ').trim())) { setFx(true); return; } // the words he tells him to say when they are off
  if (rc?.op === 'run' && !opts.routineStep) { runRoutine(rc.name); return; }
  // said without his name, only an order is a step: not the talk to the pupils, nor «لا مو كذا»
  if (recording && !opts.routineStep && !opts.part && g.act !== 'stop' && !toSomeoneElse(t) && (!opts.session || opts.typed || (orderToHim(t) && isOrderBefore(t)))) { recording.steps.push(t); recording.at = Date.now(); }
  if ((brain.memory.data.aliases || {})[phraseKey(t)]) { localHear(t, opts); return; } // a phrase he taught: his own steps, with Claude on too
  // 5.14: words for his open card stay with it, alone or beside an order («سكر الشرح وافتح الوورد», «سكرها»)
  noteCards();
  if (cardsWere.length && !opts.local && !opts.noPress) {
    if (closesIt(nt) && cardIsIt()) { bridge.note?.(`heard «${t}» → closes his card`); cardsWere.at(-1).close(); return; }
    const parts = cardOrder(t, { playing: liveExplain.open, it: cardIsIt() });
    if (parts) {
      bridge.note?.(`heard «${t}» → card and order: ${parts.map((p) => p.op || `«${p.text}»`).join(', ')}`);
      for (const p of parts) if (p.op) toCard(p.op); else hear(p.text, { ...opts, dictDone: true, part: true });
      return;
    }
  }
  // 5.13 «الطيّار»: an order of two parts or more («افتح المفكرة واكتب مرحبا») is done here, step by step
  if (flyOrder(t, opts, g, true)) return;
  // the lesson's moments (for quiet suggestions)
  if (!opts.routineStep && !opts.noPress) {
    const m = momentFromWords(t) || lessonWatch.command();
    if (m) setTimeout(() => offerSuggestion(m), m === 'lesson_start' ? 20000 : 4000);
    if (!parseRememberCmd(t)) { // («تذكر إن …», «انسَ إن …» are the memory's own orders: kept, or forgotten, there only)
      rememberCommand(t);
      bridge.memory?.said?.(t, periodNow()); // 3.14: his own words go into the lesson's episode
    }
  }
  // his pronunciation, taught by the teacher: «انطق الطابعة كذا: الطّابِعَة» / «كيف تنطق المعادلة؟»
  const pc = pronounceCommand(t);
  if (pc) {
    brain.memory.set({ pronounce: { ...(brain.memory.data.pronounce || {}), [wordKey(pc.word)]: pc.say } });
    bridge.note?.(`pronounce: «${pc.word}» → «${pc.say}»`);
    showBubble(`تمام، من الحين أقول «${pc.word}» كذا: ${pc.say} 👍`, 'happy', true);
    if (voiceOut.enabled) voiceOut.speak(`تمام. ${pc.word}`);
    return;
  }
  const hs = howDoYouSay(t);
  if (hs) {
    showBubble(`أقولها: «${hs}». إذا غلط قول: «انطق ${hs} كذا: …» واكتبها بالتشكيل.`, 'calm', true);
    if (voiceOut.enabled) voiceOut.speak(hs); else showBubble('شغّل صوتي من الإعدادات عشان تسمعني.', 'calm');
    return;
  }
  // «وين وقفنا؟»: answered from his memory of the lessons, at once
  if (asksWhereWeStopped(nt)) {
    const w = withLastAnswer(lessonMem().whereWeStopped(periodNow()), lessonBoard?.results.lastFor(periodNow()));
    showBubble(w || 'هذي أول حصة أتذكرها معك. من اليوم أتذكر وين نوقف 👍', 'calm', true);
    if (w && voiceOut.enabled && !opts.silent) voiceOut.speak(w);
    return;
  }
  // 3.14: «تذكر إن …» / «انسَ إن …» / «وش قلت لك عن العاشر الأسبوع الماضي؟» (core/recall.js)
  if (memoryVoice(t, { memory: bridge.memory, claudeOn: claudeOnly, show: (x, mood) => showBubble(x, mood, true), speak: (x) => { if (voiceOut.enabled && !opts.silent) voiceOut.speak(x); } })) return;
  // the library by voice: «حط إشارة ممتاز»، «هدوء»، «انتبهوا»، «خلص الوقت»، «عد للثلاثه»، «طبله»، «سو حركة الصقر»
  {
    const sg = /^(?:يا خلفون )?(?:حط|اعرض|طلع|سو|ابي) (?:لي )?(?:اشاره|ختم|علامه|لوحه) (.{2,30})$/.exec(nt);
    const quick = { 'هدوء': 'quiet', 'هدوء لو سمحتوا': 'quiet', 'انتبهوا': 'attention', 'انتبهوا معي': 'attention', 'خلص الوقت': 'time_up', 'انتهى الوقت': 'time_up', 'استراحه': 'break_time', 'طبله': 'drumroll', 'والفائز هو': 'drumroll', 'ارفعوا ايديكم': 'hands_up', 'عمل جماعي': 'group_work', 'ركزوا هنا': 'eyes' }[nt];
    const name = sg ? (signFromWords(sg[1]) || (SIGNS[sg[1]] ? sg[1] : null)) : quick;
    if (name) { signs.show(name); const mv = { quiet: 'silence', attention: 'attention', time_up: 'alarm', drumroll: 'drumroll', hands_up: 'point_up', eyes: 'teacher_point' }[name]; if (mv) animator.play(mv); return; }
    if (/^(?:يا خلفون )?(?:عد|عدها) (?:للثلاثه|لثلاثه|ثلاثه اثنين واحد|٣ ٢ ١)$/.test(nt)) { signs.show('countdown'); return; }
    // «وقت تفكير»، «وقت تفكير دقيقه»، «وقت تفكير ٣٠ ثانيه»: a visible thinking time (ticks only at the end)
    const tt = /^(?:يا خلفون )?(?:عطهم |اعطهم |خل )?وقت (?:تفكير|للتفكير)(?: (دقيقه|نص دقيقه|دقيقتين|([\d٠-٩]+) ثانيه))?$/.exec(nt);
    if (tt) { const sec = tt[1] === 'دقيقه' ? 60 : tt[1] === 'نص دقيقه' ? 30 : tt[1] === 'دقيقتين' ? 120 : tt[2] ? Number(String(tt[2]).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))) : 30; signs.show('think_time', { seconds: sec }); animator.play('think'); return; }
    if (/^(?:يا خلفون )?(?:اقلام فوق|الاقلام فوق|نزلوا الاقلام)$/.test(nt)) { signs.show('pens_down'); return; }
    if (/^(?:يا خلفون )?(?:ناقش زميلك|ناقشوا زملاءكم|ناقشوا مع زميلكم)$/.test(nt)) { signs.show('discuss'); return; }
    const mv = /^(?:يا خلفون )?(?:سو|سوي|اعمل|ورني) (?:لي )?حركه (.{2,30})$/.exec(nt);
    if (mv) { const n = moveFromWords(mv[1]); if (n) { animator.play(n); return; } }
  }
  // 3.16 live explanations: «اشرح حل ٢س + ٣ = ١١ بالميزان»، «اشرح الكسور بالخبز»; while one plays: «كمل / رجع / عيد / أسرع / أبطأ / وقف»
  // 3.23 «عرض خلفون»: the show; «سكر العرض» / «وقف العرض» stops it
  if (showcase.running && /^(?:يا خلفون )?(?:سكر|اقفل|وقف|خلاص|بس|طفي|كفايه) (?:ال)?عرض$/.test(nt)) { bridge.note?.(`heard «${t}» → showcase stop`); showcase.stop(); showBubble('تمام، وقفت العرض 👍', 'calm'); return; }
  if (isShowcaseAsk(nt)) { bridge.note?.(`heard «${t}» → showcase`); showcase.start(); remember('topic', 'عرض خلفون'); return; }
  if (liveExplain.open) { const lc = liveControl(nt); if (lc) { bridge.note?.(`heard «${t}» → live ${lc}`); toCard(lc); return; } }
  // 5.13 his lesson on the card: «ما فهموا»، «بقصة»، «فهموا»، «مثال ثاني»، «الدرس التالي»
  if (!mind?.question && bookTalk.control(t)) return;
  // 3.30 «فهرس المنهج»: «اشرح درس ٥-٢ ثاني عشر أساسي»، «وش في الوحدة الخامسة للصف الثاني عشر»
  // The index knows grades 11 and 12: without a grade (said, or this hour's in his timetable) the number may be
  // his own book's lesson, so Claude takes it (he reads his books); «ذاكر درس ٢-١» is always the study's.
  const ca = parseStudyCommand(t) ? null : parseCurriculumAsk(t);
  if (ca && !ca.grade) ca.grade = bookTalk.grade();
  const inBook = ca?.grade ? bookTalk.address(ca, t) : false; // 5.13 grades 9 and 10: the lesson itself, by its own strategy
  if (inBook === true) return;
  if (ca && !ca.grade && !mind?.on) { showBubble('أي صف تقصد؟ قولها مع رقم الدرس، مثل «اشرح الدرس ٥-٢ للصف الثاني عشر».', 'thinking', true); return; }
  if (ca?.grade && !inBook) {
    const found = curriculumLookup(ca);
    bridge.note?.(`heard «${t}» → curriculum ${ca.grade || '?'}/${ca.track || '?'} unit ${ca.unit}${ca.lesson ? ` lesson ${ca.lesson}` : ''}: ${found.unit ? found.unit.id : `${found.candidates.length} matches`}`);
    if (found.candidates.length > 1) { showBubble(`عندي أكثر من وحدة ${found.candidates[0].unit}: ${found.candidates.map((c) => addressOf(c)).join('، أو ')}. أي صف تقصد؟`, 'thinking', true); return; }
    if (found.unit) {
      const u = found.unit;
      remember('topic', addressOf(u, found.lesson));
      const topic = u.topics.map((id) => LESSON_TEMPLATES.find((x) => x.id === id)).find((x) => x && !UNCERTAIN_TOPICS[x.id]);
      if (topic) { const r = mathsLessons.command({ op: 'open', text: topic.name, grade: topic.grade }); if (r?.ok) { showBubble(`${addressOf(u, found.lesson)} 📘`, 'happy'); return; } }
      if (u.scenes.length) { showBubble(`${addressOf(u, found.lesson)} 📘`, 'happy'); startTemplate(u.scenes[0], t); return; }
      // nothing ready to show: Claude explains it (it reads the same index with its curriculum tool)
      if (!mind?.on) { showBubble(`${addressOf(u, found.lesson)}. ما عندي شرح جاهز لها، ولما يكون مخ Claude شغّال يشرحها لك.`, 'calm', true); return; }
    } else if (!mind?.on) { showBubble('هالوحدة مو في فهرسي لين الحين. قولي اسم الدرس وأدوره لك.', 'sorry', true); return; }
  }
  // 3.30 «مراجعة أول الحصة»: three questions on what this class got wrong before
  if (!gameShow.open && parseWarmupAsk(t)) {
    const cls = classKey(periodNow());
    const qs = pickWarmup(brain.memory.data.warmup || {}, cls, Date.now());
    bridge.note?.(`heard «${t}» → warm-up ${qs.length} for «${cls || 'عام'}»`);
    if (!qs.length) { showBubble('ما عندي أسئلة غلطوا فيها من قبل لهالصف. بعد أول مسابقة أحفظ الأسئلة الصعبة ونراجعها الحصة الجاية 👍', 'calm', true); return; }
    brain.memory.set({ warmup: markShown(brain.memory.data.warmup || {}, cls, qs, Date.now()) });
    gameShow.show({ title: 'مراجعة أول الحصة 🔁', questions: qs, teams: 0, seconds: 30 });
    return;
  }
  // 5.6 «وريني حركات خلفون» plays his eight moves; «سكر الحركات» closes them (no mind needed)
  const bm = parseMovesRequest(t);
  if (bm) {
    bridge.note?.(`heard «${t}» → body-math ${bm.op}`);
    if (!livingBody(bm)) bodyMath.command(bm);
    if (bm.op === 'gallery') showBubble('هذي حركاتي وأنا أشتغل بيدي 💪', 'happy');
    return;
  }
  // 5.13 a lesson of the two books by its name («اشرح قانون الجيب»); his own question goes to Claude with the idea of its lesson (below)
  const unnamed = Boolean(opts.session && !opts.typed && !/خلفون|خلفان/.test(nt)); // in class, and not surely to him
  const byHand = parseLiveRequest(t);
  if (!mind?.question && bookTalk.name(t, { sure: unnamed, scene: byHand?.kind })) return;
  // A question to work out is Claude's (or the maths engine's, below): what follows would type «اكتب ٧٥٫٢ بالصيغة العلمية» into his
  // document, take «… بسرعة ٥٠ كم في الساعة، كم ساعة تاخذ؟» for the clock, and draw the whole cone when a piece of it was cut away
  const mc = !opts.noMath ? mathCommand(t) : null;
  const byEngine = Boolean(mc && bridge.math && !(mc.bare && opts.session && !opts.typed)); // (an equation alone, in class without his name: his talk to the pupils)
  if (!mind?.question && !byHand && !byEngine && bookTalk.asks(t, { sure: unnamed })) {
    if (!opts.local && mind?.on) { askMind(t, { ...opts, maths: true }, g); return; }
    if (!opts.quietIfUnknown && !opts.silent && Date.now() - Math.max(mind?.limitSaidAt || 0, mind?.slowSaidAt || 0) >= 6000) bookTalk.offer(t); // (his Claude is off or away: no guess in its place)
    return;
  }
  // 3.18 the lesson library: «وريني دروس الصف السابع»، «اشرح درس نظرية فيثاغورس»، «درس عشوائي في الكسور»، «الدرس التالي»
  const lq = parseLessonRequest(t, { lessonOpen: liveExplain.open && Boolean(liveExplain.scene?.lessonId) });
  // a topic the library does not have goes on to the brain (it may be the teacher's own lesson)
  if (lq && (lq.op === 'open' || lq.op === 'random') && lq.text && !mathsLessons.has(lq.text, lq.grade)) bridge.note?.(`heard «${t}» → lessons: no topic «${lq.text}», passed on`);
  else if (lq) {
    bridge.note?.(`heard «${t}» → lessons ${lq.op}${lq.text ? ` «${lq.text}»` : ''}${lq.grade ? ` grade ${lq.grade}` : ''}`);
    const r = mathsLessons.command(lq);
    if (!r?.ok) showBubble(r?.error || 'ما لقيت درس بهالاسم. قول «افتح مكتبة الدروس» وتدوّر فيها.', 'sorry', true);
    else if (lq.op === 'browse') { showBubble(`هذي دروس ${lq.grade ? `الصف ${['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر'][lq.grade]}` : 'الرياضيات'} 📚 اختار درس.`, 'happy'); animator.play('present'); }
    else remember('topic', `درس: ${r.title || ''}`);
    return;
  }
  const lr = byHand;
  // 5.13: an equation he cannot solve by hand here (no graphics chip, «بدون حركات», no single answer) goes on to the steps as before
  if (lr && (lr.kind !== 'equation' || liveExplain.solves(lr.equation))) { startLiveExplain(lr, t); return; }
  // 3.17 the explanation stage: built-in lessons («اشرح دورة الماء»، «أعرب ذهب الطالب إلى المدرسة»); any other lesson goes to Claude's stage
  const sr = parseStageRequest(t);
  if (sr?.lesson) { startStage(sr.lesson, t); return; }
  if (sr?.template || sr?.gallery) { startTemplate(sr.template || null, t); return; }
  if (sr?.irab && !mind?.on) { bridge.note?.(`heard «${t}» → irab (needs Claude)`); showBubble('هذي الجملة أعربها لك على المسرح لما يكون مخ Claude شغّال 🌳 وبدونه أعرف: «أعرب ذهب الطالب إلى المدرسة» و«أعرب كتب الطالب الدرس».', 'calm', true); return; }
  // the live camera pick: «اختار طالب بالكاميرا المباشرة» / «بث مباشر» — and while it is on: «اختار طالب» / «غيره» / «سكر البث»
  if (/^(يا خلفون )?((اختار|اختر) (طالب|واحد) (بالكاميرا المباشره|بالبث|بالبث المباشر|من البث|بالكاميرا مباشر)|(افتح |شغل )?(البث المباشر|الكاميرا المباشره|بث مباشر|كاميرا مباشره))$/.test(nt)) { startLive(); return; }
  if (livePick.open) {
    if (/^(يا خلفون )?((اختار|اختر|اختارلي|اختار لنا) (طالب|واحد|طالبه)( عشوائي)?|عشوائي|غيره|غيرها|واحد ثاني|اختار غيره)$/.test(nt)) { livePick.pick(); return; }
    if (/^(رجع|ارجع للصف|الصف كله|ابعد|بعد الكاميرا)$/.test(nt)) { livePick.zoomOut(); return; }
    if (/^(سكر|اقفل|وقف) (البث|الكاميرا|الشاشه)$/.test(nt)) { livePick.close(); return; }
  }
  // 3D solids, at once without Claude: «ارسم مكعب طوله ٤»، and while one shows «افرد المجسم» / «احسب الحجم» / «دوره»
  const sol = parseSolid(t, { open: solidView.open, spinning: solidView.spinning });
  if (sol) {
    bridge.note?.(`heard «${t}» → solid ${sol.op}${sol.solid ? ` ${sol.solid}` : ''}`);
    if (sol.op === 'show') {
      const { op, missing, ...spec } = sol; void op;
      // a length named without its number: no made-up numbers on the board, the card shows the shape only
      if (missing) { spec.measures = false; delete spec.formula; }
      solidView.show(spec);
      animator.play('present');
      const name = SOLID_NAMES[spec.solid];
      showBubble(missing ? `هذا ${name}. ما سمعت كل الأطوال، كم ${missing}؟` : spec.formula ? `هذا ${name}، والحل تحته خطوة خطوة 👇` : `هذا ${name} 👀 تقدر تدوّره بالماوس، أو قول «افرد المجسم».`, 'happy', true);
    } else if (sol.op === 'unfold') { solidView.unfold(true); showBubble('شوفوا كيف ينفرد وجه وجه 📐', 'happy', true); }
    else if (sol.op === 'fold') { solidView.unfold(false); showBubble('رجّعته مثل ما كان.', 'calm', true); }
    else if (sol.op === 'spin') { solidView.spin(true); showBubble('يدور 🔄', 'happy', true); }
    else if (sol.op === 'stop') { solidView.spin(false); showBubble('وقّفته.', 'calm', true); }
    else if (sol.op === 'formula') {
      const f = solidView.showFormula(sol.formula);
      const unit = solidView.spec?.unit ? ` ${solidView.spec.unit}${sol.formula === 'area' ? '²' : '³'}` : '';
      if (f) showBubble(`${sol.formula === 'area' ? 'المساحة الكلية' : 'الحجم'} ${Number.isInteger(f.value) ? '=' : '≈'} ${solidView.num(f.value)}${unit}`, 'happy', true);
    } else if (sol.op === 'close') { solidView.close(); showBubble('سكّرته.', 'calm', true); }
    return;
  }
  // the coordinate plane: «افتح المستوى الاحداثي»، «حدد النقطه ٢ و٣»، «اعكسه حول محور السينات»، «دوره ٩٠ درجه»
  // on the book's plane when that is what is up (Khalfoun drew the question there)
  const pv = bookPlane.open && !planeView.open ? bookPlane : planeView;
  const pl = parsePlane(t, { open: pv.open, mode: pv.spec?.mode });
  if (pl) {
    bridge.note?.(`heard «${t}» → plane ${pl.op}${pl.T ? ` ${pl.T.kind}` : ''}`);
    const ensure = (mode = '2d') => { if (pv === bookPlane && mode !== '3d') return; if (!planeView.open || (mode === '3d') !== (planeView.spec?.mode === '3d')) planeView.show({ mode }); };
    const dg = mathDigits();
    if (pl.op === 'open') { planeView.show({ mode: pl.mode }); animator.play('present'); showBubble(pl.mode === '3d' ? 'هذي المحاور الثلاثة: س وص وع 🧭 دوّرها بالماوس.' : 'هذا المستوى الإحداثي 📈 قول «حدد النقطه ٢ و٣».', 'happy', true); }
    else if (pl.op === 'points') { ensure(pl.mode); const r = (pl.mode === '3d' ? planeView : pv).addPoints(pl.points); showBubble(r.points.map((p) => `${p.label} ${Number.isFinite(p.z) ? `(${[p.x, p.y, p.z].map((v) => planeNum(v, dg)).join('، ')})` : planeCoord(p, dg)}`).join('  '), 'happy', true); }
    else if (pl.op === 'shape') { ensure('2d'); const r = pv.addShape(pl.kind, pl.points); showBubble(`رسمت الشكل: ${r.shape.map((p) => `${p.name}${planeCoord(p, dg)}`).join(' ')}`, 'happy', true); }
    else if (pl.op === 'function') { const r = pv.addFunction(pl.expr); showBubble(r.ok ? `ص = ${pl.expr} ✏️` : 'ما فهمت الدالة.', r.ok ? 'happy' : 'calm', true); }
    else if (pl.op === 'transform') { const r = pv.transform(pl.T); animator.play('teacher_point'); showBubble(`${r.name} 👀`, 'happy', true); }
    else if (pl.op === 'undo') { showBubble(pv.undoTransform() ? 'رجّعته مثل ما كان ↶' : 'ما فيه تحويل أرجّعه.', 'calm', true); }
    else if (pl.op === 'clear') { pv.clearItems(); showBubble('مسحت المستوى.', 'calm', true); }
    else if (pl.op === 'close') { pv.close(); showBubble('سكّرته.', 'calm', true); }
    return;
  }
  // the lesson board: «قسم الشاشه نصين»، «حرك الخطوات يمين»، «كبر الجواب»، «وضع التحريك»، «استخدم جواب سؤال ١»
  const bw = parseBoard(nt);
  // (with a quiz open, «اظهر الجواب» / «خبي الجواب» are the quiz's)
  if (bw && !(quizBoard.open && (bw.op === 'show' || bw.op === 'hide')) && lessonBoard?.voice(bw)) { bridge.note?.(`heard «${t}» → board ${bw.op}${bw.target ? ` ${bw.target}` : ''}`); return; }
  // the question board: «شل السؤال» / «اكتبه نظيف» / «سكر السبورة»
  if (/^(يا خلفون )?(شل|خذ|حط|طلع|انقل|كبر) (هذا |لي )?(ال)?سوال( (على|الى|في|لل)? ?(السبوره|سبوره|الصفحه|صفحه بيضا|صفحه بيضاء|البيضا))?$|^سبوره (ال)?سوال$|^(افتح )?سبوره الاسيله$/.test(nt)) { pickQuestion(); return; }
  if (questionBoard.open && /^(اكتبه|اكتبها|اكتب السوال) (نظيف|واضح|بخط واضح)$/.test(nt)) { if (questionBoard.image) questionBoard.d.retype(questionBoard.image); return; }
  if (questionBoard.open && /^(سكر|اقفل|شيل|خلاص) (ال)?سبوره$/.test(nt)) { questionBoard.close(); return; }
  // a quiz on the screen: «كمل / ارجع / الجواب»
  // 3.28 the game show: «ابدأ مسابقة فرق»، «الفريق الثاني ب»، «ب ١٢»، «اقفل الأجوبة»، «الترتيب»
  const qc = parseQuizCommand(t, { open: gameShow.open });
  if (qc) {
    if (qc.op === 'start') { startGame(qc, t); return; }
    bridge.note?.(`heard «${t}» → game show ${qc.op}`);
    if (qc.op === 'answer') { const r = gameShow.answer(qc.team, qc.choice); if (!r.ok && r.why === 'already') showBubble('هالفريق جاوب خلاص 🙂', 'calm'); else if (!r.ok && r.why === 'closed') showBubble('الأجوبة مقفلة الحين.', 'calm'); return; }
    if (qc.op === 'count') { if (!gameShow.count(qc.choice, qc.n)) showBubble('العد للأجوبة يكون وهي مفتوحة.', 'calm'); return; }
    if (qc.op === 'lock') { gameShow.lock(); return; }
    if (qc.op === 'board') { gameShow.board(); return; }
    if (qc.op === 'next') { gameShow.next(); return; }
    if (qc.op === 'stop') { gameShow.close(); return; }
  }
  if (gameShow.open && /^(الجواب|اظهر الجواب|وش الجواب|شو الجواب|ايش الجواب)( يا خلفون)?$/.test(nt)) { gameShow.reveal(); return; }
  if (gameShow.open && /^(ابدا|ابدأ|يلا|كمل|التالي)( يا خلفون)?$/.test(nt)) { gameShow.next(); return; }
  if (quizBoard.open) {
    if (/^(الجواب|اظهر الجواب|وش الجواب|شو الجواب|ايش الجواب)( يا خلفون)?$/.test(nt)) { quizBoard.reveal(); return; }
    const qw = stepWord(nt);
    if (qw) { if (qw === 'next') quizBoard.next(); else quizBoard.back(); return; }
  }
  // «ليش هو؟» right after a pick: why that student (the fair pick favours those who took part less)
  if (/^(ليش|ليه|لماذا|ليش اخترت) ?(هو|هي|اخترته|اخترتها|هذا|هذي|اخترتيه)?\??$/.test(nt) && Date.now() - lastPickAt < 3 * 60000) {
    const room = brain.room(); const who = room.picked.at(-1);
    if (who) { showBubble(room.why(who), 'calm', true); return; }
  }
  if (/^(صدر |جهز |سو |طلع )?(تقرير المشاركه|التقرير الاسبوعي|تقرير الاسبوع)( في اكسل)?$/.test(nt)) { exportWeeklyReport(); return; }
  // «حل ٢س + ٣ = ١١» / «حلل س تربيع ناقص تسعة»: SymPy on this PC solves it step by step, no Claude needed
  if (byEngine) { localMath(mc, t, opts); return; }
  // 5.13: a sum in words, a question about maths or «كم مرة طلع السبورة» is no order for the computer («اكتب معادلة مستقيم ميله ٢…» was typed, «كم مرة طلع» scrolled the page)
  const asks = Boolean(mind?.on) && (Boolean(knownSum(t)) || isKnowledgeAsk(t) || Boolean(rightWay(t)?.sure) || /(?:^| )كم مره(?= |$)/.test(nt));
  // 5.13: one step he is sure of («صغر النافذة», «اضغط على إدراج»): here, at once
  if (!asks && flyOrder(t, opts, g, false)) return;
  // «اقرا الشريحه», «ظلل السطر الثاني», «حط سهم على المعادلة»: the screen's own text, here (no Claude);
  // «اشرح الشريحه» goes to Claude when it is on (it reads the slide itself)
  const pres = presentCommand(t);
  if (pres && bridge.screen?.present && !(pres.op === 'explain' && mind?.on)) { localPresent(pres, t); return; }
  // 5.4 «اضغط على زر حفظ» / «افتح الملف الثاني»: found in the window's own buttons and pressed here
  // (no mind); a key («اضغط انتر») or a known command keeps its own way
  const press = !opts.noPress && bridge.hands?.pressNamed ? parsePressCommand(t) : null;
  if (press && !((recognize(t)?.confidence || 0) >= 0.9)) { localPress(press, t, opts); return; }
  // «تراجع»: the last thing Khalfoun did is taken back (else the drawing, else Ctrl+Z as before)
  if (/^(يا خلفون )?(تراجع|تراجع عن اخر شي|رجع اللي سويته|الغ اخر شي|كنسل اخر شي)$/.test(nt)) { smartUndo(Boolean(opts.typed || !opts.session)); return; }
  // «كمل» / «ارجع» while the steps of a solution are showing: at once, no thinking needed.
  const sw = stepsDeck.active ? stepWord(normalize(t)) : null;
  if (sw) { bridge.note?.(`heard «${t}» → step ${sw}`); if (sw === 'next') stepsDeck.next(); else stepsDeck.back(); return; }
  if (mind?.on && !opts.local) {
    const quick = recognize(t); const known = isFast(quick) && !notJustThat(t, quick, opts.session && !opts.typed);
    // «شغل مؤقت ٥ دقايق واختار طالب»: every part known → done here, one after the other
    const plan = !mind.question && !known && !notAnOrderNow(t) ? fastPlan(t, recognize) : null;
    if (plan) {
      bridge.note?.(`heard «${t}» → local plan: ${plan.join(' | ')}`);
      plan.forEach((part, i) => setTimeout(gate.guard(() => { const r = brain.hear(part); handle(r); }), i * 500)); // 5.3: «وقف» drops the parts not done yet
      noteLatency('local', opts);
      return;
    }
    if (known && !mind.question) noteLatency('local', opts);
    if (!known || mind.question) {
      askMind(t, asks ? { ...opts, maths: true } : opts, g); // (asks: a question or a sum, never an order for the computer)
      return;
    }
  }
  localHear(t, opts);
}

/** His sentence goes to Claude (what is known here was done before this). g: the turn it belongs to (gate.read). */
function askMind(t, opts, g) {
  withMind = opts.quietIfUnknown ? t : '';
  if (!withMind) followUntil = Date.now() + 9000; else if (!(mind.question && yesNo(t))) cameOfIt = 'mind'; // (known to be for him when he answers it)
  // 5.13: a question of the grade 9 / 10 books takes the idea of its lesson with it; one that is surely to be worked out is not tried as an order for the computer first
  const book = mind.question ? '' : bookTalk.idea(t);
  // 5.18: an order for the computer in words not known here: the quick plan first, the full mind if it is not that
  if (!opts.maths && !mind.question && !opts.noPress && !opts.routineStep && pilotUi && pilotOn() && pilotUi.quick(t, opts, { key: g.key, supersede: g.kind === 'correction' })) return;
  bridge.note?.(`heard «${t}» → claude`);
  // Claude will click and type on the screen: Khalfoun's window must let the mouse through,
  // and the keyboard goes back to the program the teacher was in (Word, a PDF…).
  if (!els.command.hidden) closeCommand({ forceGiveBack: true });
  if (!ink.pen && !panelsOpen()) setInteractive(false);
  // 3.20 «هذا / هني / السؤال الثاني» resolved on the PC first (or one two-choice question)
  times?.mark('route');
  const askOpts = { via: opts.typed ? 'typed' : 'voice', session: Boolean(opts.session), silent: Boolean(opts.silent), t0: opts.t0, ...(book ? { book } : {}) };
  // 5.3: «نعم / لا» answers the question of the job that asked it (that job waits for it)
  if (mind.question && yesNo(t)) { mind.ask(t, askOpts); return; }
  // one job at a time: a correction (or a new order instead of answering his question) replaces
  // the job being done; anything else waits for it
  const supersede = g.kind === 'correction' || Boolean(mind.question);
  const key = g.key;
  // 5.3: «وقف» said while «هذا» is being looked up stops the command too (gate.guard: the epoch moved on)
  screenUi.withDeixis(t, gate.guard((deixis) => {
    const r = gate.begin(`mind «${t.slice(0, 40)}»`, (id) => mind.ask(t, { ...askOpts, deixis: [opts.hint, deixis].filter(Boolean).join(' ') || null }).then((took) => { if (!took && gate.live(id)) hear(t, { ...opts, local: true, ...(mind.explained ? { quietIfUnknown: true } : {}) }); }), { key, supersede });
    if (r.act !== 'run') bridge.note?.(`heard «${t}» → job ${r.id} ${r.act === 'queue' ? 'waits its turn' : 'replaces the one being done'}`);
  }), { endedAt: opts.t0 });
}

/** «همسة» from the phone: never aloud, and his answer goes back to the phone (the bubble is on the class screen). */
function whisperBack(t, reply) {
  if (reply.action) whispered.add(reply.action.id);
  if (!reply.say || reply.situation === 'not_understood') return onlyShown(reply);
  const say = reply.say;
  toInbox({ kind: 'note', title: `✍️ ${t}`, body: say }).catch(() => null).then((id) => { if (!id) showBubble(say, 'calm'); });
  return { ...reply, say: null, quiet: true };
}

/** The local brain's turn (core/brain.js): his own rules (the Claude mind takes the rest before this). */
function localHear(t, opts = {}) {
  // Claude off or out of reach: «لا تسكر الوورد», «سكره لما أخلص» are not done by the older list either; nor, in class without his
  // name, what is said to the pupils («افتح الكتاب صفحة عشرين», «سكر النافذة البرد دخل»)
  if (/^(?:volume|key|jump|open|open_unknown|open_tool|close|search|type_text|office_format|screenshot)$/.test(recognize(t)?.intent || '') && !brain.dictation && (notAnOrderNow(t) || (opts.session && !opts.typed && (/^(?:افتح|سكر|اقفل) (?:ال)?نافذ/.test(normalize(t)) || (saidToPupils(t) && !/^\S+ (?:ال)?(?:دفتر|سبوره)$/.test(normalize(t))))))) {
    bridge.note?.(`heard «${t}» → not an order for now, nothing done`);
    if (!opts.quietIfUnknown) showBubble('تمام، ما سويت شي 👍 إذا تبيها الحين قولها لي مباشرة.', 'calm');
    return;
  }
  let reply = opts.silent ? brain.order(t) : brain.hear(t);
  // 5.3: said while a job works: his words wait for the job's words (never over them)
  if (gate.busy && reply?.say && !opts.local) reply = politely(reply);
  bridge.note?.(`heard «${t}» → ${reply?.situation || 'nothing'}${reply?.action ? ` (action ${reply.action.type})` : ''}${reply?.awaitingConfirm ? ' (asks to confirm)' : ''}`);
  if (opts.silent && reply) reply = whisperBack(t, reply);
  if (opts.quietIfUnknown && !reply?.action && (reply?.situation === 'not_understood' || !orderToHim(t))) cameOfIt = 'nothing'; else followUntil = Date.now() + 9000;
  if (opts.quietIfUnknown && reply?.situation === 'not_understood') return;
  // Claude could not take it, and it is not one of his own: said as it is (not «ما وصلتني»), unless Claude's own line about it has just come
  if (reply?.situation === 'not_understood' && opts.local && mind?.on) {
    if (Date.now() - Math.max(mind.limitSaidAt || 0, mind.slowSaidAt || 0) < 6000) return;
    reply = { say: 'هذي أحتاج لها Claude، وما يرد علي الحين. جرّبها بعد شوي.', situation: 'mind_away', emotion: { emotion: 'sorry', intensity: 1 }, quiet: Boolean(opts.silent) };
  }
  // 5.13: a question of the grade 9 / 10 books while Claude is away: its ready lesson is offered (no answer by guesswork)
  if (/^(?:not_understood|mind_away)$/.test(reply?.situation || '') && !opts.silent && bookTalk.offer(t)) return;
  handle(reply);
}

// ---------------------------------------------------------------- command box

let commandTimer = null;

function openCommand() {
  els.command.hidden = false;
  setInteractive(true);
  bridge.focus?.(); // the window may have just handed the focus to another program
  layout();
  els.input.focus();
  armCommandTimeout();
}

function closeCommand(opts = {}) {
  const hadFocus = !els.command.hidden && document.activeElement === els.input;
  els.command.hidden = true;
  clearTimeout(commandTimer);
  // While the Claude mind works, it decides where the focus is (it clicks the right window).
  const mindActing = mind && (mind.busy || Date.now() - (mind.lastAct || 0) < 20000);
  if (hadFocus && els.settings.hidden && !opts.keepFocus && (!mindActing || opts.forceGiveBack)) bridge.giveBack?.();
  // Clicks pass through again at once (not only after the next mouse move).
  if (!ink.pen && !panelsOpen()) setInteractive(false);
}

function armCommandTimeout() {
  clearTimeout(commandTimer);
  commandTimer = setTimeout(() => {
    if (document.activeElement !== els.input || !els.input.value) closeCommand();
  }, 20000);
}

els.command.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = els.input.value;
  els.input.value = '';
  if (!text.trim()) bridge.note?.('typed: Enter with nothing in the box');
  hear(text, { typed: true });
  armCommandTimeout();
});

els.input.addEventListener('input', armCommandTimeout);

// ------------------------------------------------------------------- voice

let micOpening = false; // pressed, and the microphone is not open yet: a second press in that moment is the same one
async function listen() {
  if (micOpening) return;
  if (recorder.active) { recorder.stop(); return; }
  cardTalkedOver(); voiceOut.stop(); // he stops talking when you start
  mind?.hush?.('mic button'); // and what Claude still writes of that answer is only shown
  if (!voiceAvailable) {
    handle(brain.event('stt_unavailable'));
    openCommand();
    return;
  }
  if (els.command.hidden) openCommand();
  handle(brain.event('listening'));
  els.mic.classList.add('recording');
  // The phone is the microphone: its next sentence is the command (no second microphone).
  if (phoneLive()) {
    sounds.cue('start');
    phoneCommandUntil = Date.now() + 9000;
    setTimeout(() => { if (phoneCommandUntil && Date.now() >= phoneCommandUntil) { phoneCommandUntil = 0; els.mic.classList.remove('recording'); } }, 9200);
    return;
  }
  const listening = wake.active && !wake.paused;
  if (listening) wake.pause(); // one sentence, one ear: the always-on listener does not take it too
  micOpening = true;
  try {
    const vad = await buttonVad();
    const press = { vad };
    const { wav, spoke } = await recorder.record((level) => els.micLevel.style.setProperty('--level', String(1 + level * 0.6)), {
      vad,
      // the sound that says «talk» comes when the microphone is really open: the first word is not lost
      onReady: () => { sounds.cue('start'); micOpening = false; if (cloudHearsNow()) liveEar.begin(null, { press, at: Date.now() }); },
      onChunk: (f) => { if (liveEar.now?.press === press) liveEar.frame(f); },
    });
    const live = liveEar.now?.press === press ? liveEar.take() : null;
    els.mic.classList.remove('recording');
    sounds.cue('stop');
    if (!spoke) { bridge.note?.(`mic: no speech detected (${wav?.length || 0} bytes recorded)`); handle(brain.event('stt_empty')); return; }
    await useCommandWav(wav, live?.words);
  } catch (err) {
    liveEar.drop();
    els.mic.classList.remove('recording');
    console.warn('microphone error', err);
    bridge.note?.(`mic error: ${err?.name || ''} ${err?.message || err}`);
    handle(brain.event('mic_error'));
  } finally { micOpening = false; if (listening) wake.resume(); cardHeardOut(); }
}

/** 5.16: the voice detector for the button (none yet: the loudness decides, as before). */
async function buttonVad() {
  if (!vadParts) { loadVad(); return null; }
  try { return pressVad(await SileroVad.create(vadParts.ort, vadParts.bytes)); } catch { return null; }
}

const CUT_SHORT = 'النت بطيء وما وصلتني الجملة كاملة. عيدها لو سمحت.';
/**
 * A spoken command (from the button, the remote or the phone) → words → Khalfoun.
 * @param {Uint8Array} wav
 * @param {Promise<object|null>} [words] what was heard while he said it
 */
async function useCommandWav(wav, words = null) {
  showBubble('…', 'focused');
  // The screenshot is taken now, while the words are being recognised (seconds saved).
  if (mind?.on) bridge.mind?.prefetch?.(screenUi.intent.own());
  const t0 = performance.now();
  noteVoice(wav); // whose voice gave this command (3.39), while it is being read
  const live = await words;
  const res = live?.ok && live.text && !live.late ? live : await bridge.transcribe(wav, 'command');
  if (res?.late) { bridge.note?.(`mic: only «${res.text}» came, cut short`); showBubble(CUT_SHORT, 'sorry'); return; }
  if (res?.ok && res.text) showHeard(res.text, (performance.now() - t0) / 1000);
  if (!res?.ok) { handle(brain.event(res?.error === 'stt_unavailable' ? 'stt_unavailable' : /^stt_failed/.test(res?.error || '') ? 'stt_failed' : 'stt_empty')); return; }
  if (!res.text) { bridge.note?.('mic: speech recorded but whisper heard no words'); handle(brain.event('stt_empty')); return; }
  els.input.value = res.text;
  setTimeout(() => { if (els.input.value === res.text) els.input.value = ''; }, 2500);
  hear(res.text);
}

// ---------------------------------------------------------------- the phone as the microphone
let phoneState = { connected: false, streaming: false };
let phoneCommandUntil = 0;
const phoneLive = () => phoneState.streaming && !preferredMicPresent;
let preferredMicPresent = false; // a wireless microphone he chose is plugged in: it comes first
function onPhoneStatus(st) {
  const was = phoneLive();
  phoneState = { connected: Boolean(st.connected), streaming: Boolean(st.streaming) };
  const now = phoneLive();
  if (now !== was) {
    wake.useExternal(now);
    bridge.note?.(now ? 'phone mic: listening through the phone' : 'phone mic: back to the computer microphone');
  }
  els.ear.classList.toggle('phone', now);
  els.ear.hidden = !(wake.active || now);
  renderPhone();
}
function onPhoneAudio(pcm) {
  if (!phoneLive()) return;
  const b = pcm instanceof Uint8Array ? pcm : new Uint8Array(pcm || []);
  const i16 = new Int16Array(b.buffer, b.byteOffset, Math.floor(b.length / 2));
  const f = new Float32Array(i16.length);
  for (let i = 0; i < i16.length; i += 1) f[i] = i16[i] / 32768;
  wake.feed(f);
}
function onPhoneSay(wav) {
  if (deafPanels()) return;
  cardTalkedOver(); voiceOut.stop();
  mind?.hush?.('phone button');
  const b = wav instanceof Uint8Array ? wav : new Uint8Array(wav || []);
  useCommandWav(b).finally(cardHeardOut);
}

els.mic.addEventListener('click', listen);
els.bubble.addEventListener('click', (e) => { if (!e.target.closest('.bubble-choices')) hideBubble(); });
// right-click a word in the bubble: fix how he says it
const pronFix = new PronFix(document.body, {
  mine: () => brain.memory.data.pronounce || {},
  save: (key, say) => {
    const all = { ...(brain.memory.data.pronounce || {}) };
    if (say) all[key] = say; else delete all[key];
    brain.memory.set({ pronounce: all });
    bridge.note?.(`pronounce (bubble): ${key} → ${say ?? '(default)'}`);
  },
  speak: (t) => voiceOut.enabled && voiceOut.speak(t) !== false,
  onOpen: () => setInteractive(true),
  onClose: () => { if (!panelsOpen()) setInteractive(false); clearTimeout(bubbleTimer); bubbleTimer = setTimeout(hideBubble, 4000); },
});
els.bubble.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const w = wordAtPoint(e.clientX, e.clientY);
  if (w) { clearTimeout(bubbleTimer); pronFix.show(w, e.clientX, e.clientY); }
});

/** Buttons under his question (the Claude mind asks before anything risky). */
function showChoices(labels, onPick) {
  const box = $('bubble-choices');
  // 5.8: a question that waits for his answer shows even with the bubble off (the line just asked, then its buttons)
  if (bubbleHidden && lastAsked) showBubble(lastAsked.text, lastAsked.mood, true, 0, true);
  box.replaceChildren(...labels.map((label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', (e) => { e.stopPropagation(); hideChoices(); onPick(label); });
    return b;
  }));
  box.hidden = false;
  els.bubble.hidden = false;
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(hideBubble, 60000);
}

function hideChoices() {
  const box = $('bubble-choices');
  box.hidden = true;
  box.replaceChildren();
}

// ------------------------------------------------------- the Claude mind in settings

const MIND_TEXT = {
  install: 'ينزّل برنامج Claude الرسمي (حوالي ١٧٨ ميجا، مرة وحدة) ويتأكد من بصمته.',
  signin: 'انفتح المتصفح على موقع Claude: سجّل دخول بحسابك (اللي فيه الاشتراك) واضغط «Authorize». خلفون ينتظر.',
};

function renderMind(e) {
  if (e?.brain === 'chatgpt') { renderChatgpt(e); return; }
  if (e?.brain === 'local') { renderLocalMind(e); return; }
  const info = mind?.info || {};
  const st = $('md-state');
  if (!st) return;
  if (!bridge.mind || info.supported === false) {
    $('md-steps').hidden = true;
    $('md-on').disabled = true;
    st.textContent = 'ويندوز فقط';
    return;
  }
  st.textContent = info.loggedIn ? `مربوط${info.plan ? ` · ${info.plan}` : ''}` : info.installed ? 'منزّل، مو مربوط' : 'مو منزّل';
  st.classList.toggle('on', Boolean(info.loggedIn));
  $('md-install').hidden = Boolean(info.installed);
  $('md-signin').hidden = !info.installed || Boolean(info.loggedIn);
  $('md-signout').hidden = !info.loggedIn;
  $('md-on').checked = brain?.memory.data.mind === 'claude';
  $('md-on').disabled = !(info.ready ?? info.loggedIn);
  radio('md-model', info.model || brain?.memory.data.mindModel || 'smart');
  if ($('gm-model') && info.geminiModel) $('gm-model').value = info.geminiModel; // 5.6
  renderBrains();
  renderChatgpt();
  renderLocalMind();
  if (e?.type === 'install') {
    const bar = $('md-progress');
    bar.hidden = false;
    const pct = e.total ? Math.round((e.done / e.total) * 100) : 0;
    bar.firstElementChild.style.width = `${pct}%`;
    $('md-result').textContent = e.phase === 'unpack' ? 'يفك البرنامج…' : `ينزّل… ${toArabicDigits(pct)}٪`;
  }
  if (e?.type === 'login') {
    if (e.step === 'browser') $('md-result').textContent = MIND_TEXT.signin;
    if (e.step === 'code') { $('md-code-row').hidden = false; $('md-code').focus(); }
    if (e.step === 'done') { $('md-code-row').hidden = true; $('md-result').textContent = 'تم الربط! خلفون الحين يفكر بـ Claude.'; }
    if (e.step === 'failed') { $('md-code-row').hidden = true; $('md-result').textContent = 'ما تم الربط. جرب مرة ثانية.'; }
  }
}

// ----- Khalfoun 3 settings: the provider, privacy, the yellow countdown, barge-in, effects, suggestions
function renderK3() {
  const d = brain.memory.data;
  $('k3-provider').value = d.provider === 'apikey' ? 'apikey' : 'subscription';
  $('k3-privacy').checked = d.privacyMask !== false;
  $('k3-photos').checked = !!d.maskPhotos;
  $('k3-yellow').checked = d.yellowCountdown === true;
  $('k3-ask').checked = d.askFirst === true;
  if ($('k3-early')) $('k3-early').checked = d.pilotEarly !== false;
  if ($('k3-eye')) $('k3-eye').checked = d.liveEye !== false;
  if ($('k3-safe')) $('k3-safe').checked = d.safeClass !== false;
  if ($('k3-roomear')) $('k3-roomear').checked = d.roomEar === true;
  if ($('k3-dyscalc')) $('k3-dyscalc').checked = d.dyscalculia === true;
  bridge.voicePrint?.status?.().then((st) => { voicePrintState = st || {}; if ($('k3-voiceowner')) $('k3-voiceowner').checked = st?.ownerOn === true; if ($('k3-voicelock')) $('k3-voicelock').checked = st?.lockOn === true; }).catch(() => {});
  $('k3-barge').checked = d.bargeIn !== false;
  $('k3-fx').checked = d.fxEnabled !== false;
  if ($('k3-safecolors')) $('k3-safecolors').checked = d.safeColors !== false;
  if ($('k3-hidenames')) $('k3-hidenames').checked = d.hideNames === true;
  if ($('k3-avatar')) $('k3-avatar').value = avatarWanted(d);
  $('k3-suggest').checked = d.suggestions !== false;
  $('k3-every').value = String(d.suggestEvery || 10);
  if ($('k3-proactive')) $('k3-proactive').value = ['silent', 'suggest', 'act'].includes(d.proactivity) ? d.proactivity : 'suggest';
  renderMathSettings();
}
async function setK3(patch) {
  const res = await bridge.updateSettings(patch);
  brain.memory.set(res?.settings ? Object.fromEntries(Object.keys(patch).map((k) => [k, res.settings[k]])) : patch);
  if ('provider' in patch) { await mind?.refresh(); renderMind(); }
  pushPhoneState();
}
for (const [id, key] of [['k3-ask', 'askFirst'], ['k3-early', 'pilotEarly'], ['k3-eye', 'liveEye'], ['k3-safe', 'safeClass'], ['k3-privacy', 'privacyMask'], ['k3-photos', 'maskPhotos'], ['k3-yellow', 'yellowCountdown'], ['k3-barge', 'bargeIn'], ['k3-fx', 'fxEnabled'], ['k3-suggest', 'suggestions'], ['k3-dyscalc', 'dyscalculia']]) {
  $(id)?.addEventListener('change', () => setK3({ [key]: $(id).checked }));
}
// 3.38 «أذن الصف»: the small model (about 29 MB) comes down the first time he turns it on
$('k3-roomear')?.addEventListener('change', async () => {
  const el = $('k3-roomear');
  if (!el.checked) { setK3({ roomEar: false }); return; }
  if (!bridge.roomEar) { el.checked = false; return; }
  const st = await bridge.roomEar.status().catch(() => null);
  if (!st?.installed) {
    showBubble(`أنزل أذن الصف (${st?.sizeMB || 29} ميجا) مرة وحدة…`, 'focused');
    const r = await bridge.roomEar.install().catch((e) => ({ ok: false, error: String(e) }));
    if (!r?.ok) { el.checked = false; showBubble('ما قدرت أنزل أذن الصف الحين. جرب بعدين.', 'sorry'); return; }
  }
  setK3({ roomEar: true });
  showBubble('أذن الصف شغالة: أسمع ضحككم وتصفيقكم 👂', 'happy');
});
// 3.39 «بصمة صوتك»: the speaker model (about 30 MB) comes down once; his print is made from his «صوتي» recording
async function setVoicePrint(which, on) {
  const vp = bridge.voicePrint;
  if (!vp) return false;
  const st = await vp.status().catch(() => null);
  if (on && !st?.installed) {
    showBubble(`أنزل نموذج بصمة الصوت (${st?.sizeMB || 30} ميجا) مرة وحدة…`, 'focused');
    const r = await vp.install().catch((e) => ({ ok: false, error: String(e) }));
    if (!r?.ok) { showBubble('ما قدرت أنزل نموذج بصمة الصوت الحين. جرب بعدين.', 'sorry'); return false; }
  }
  if (on && which === 'ownerOn' && !st?.enrolled) {
    const r = await vp.enroll().catch(() => null);
    if (!r?.ok) { showBubble(r?.error === 'no_recording' ? 'أحتاج تسجيل صوتك أول: سجّل في «صوتي» (دقيقة كلام)، وبعدها شغّل هالخيار.' : 'ما قدرت أعرف صوتك من التسجيل. جرب تسجيل أطول في «صوتي».', 'sorry'); return false; }
  }
  voicePrintState = await vp.settings({ ...voicePrintState, [which]: on }).catch(() => voicePrintState) || voicePrintState;
  return voicePrintState[which] === on;
}
for (const [id, key, said] of [['k3-voiceowner', 'ownerOn', 'تمام، الأوامر الحساسة ما تنفذ إلا بصوتك أو من جهازك 🔒'], ['k3-voicelock', 'lockOn', 'تمام، بعد «يا خلفون» أسمع للي ناداني بس 👂']]) {
  $(id)?.addEventListener('change', async () => {
    const el = $(id);
    const ok = await setVoicePrint(key, el.checked);
    if (!ok) { el.checked = voicePrintState[key] === true; return; }
    if (el.checked) showBubble(said, 'happy');
  });
}
// 5.6: the Omani hearing test (3.39) left the settings: a tool for choosing engines, not for the class
// 3.32 hiding the students' names from Claude: off unless he turns it on
$('k3-hidenames')?.addEventListener('change', () => brain.memory.set({ hideNames: $('k3-hidenames').checked }));
// 3.31 colours a colour-blind student can tell apart (on unless he turns it off)
$('k3-safecolors')?.addEventListener('change', () => { const on = $('k3-safecolors').checked; brain.memory.set({ safeColors: on }); useSafeColors(on); });
// 3.20 the proactivity dial: ساكت / يقترح / ينفذ
$('k3-proactive')?.addEventListener('change', () => { setK3({ proactivity: $('k3-proactive').value }); if ($('k3-proactive').value === 'silent') screenUi.chip.close(); });
// ----- his body: 3D (built-in), 3D from the teacher's VRM file, or the classic 2D drawing
$('k3-avatar')?.addEventListener('change', async () => {
  const v = $('k3-avatar').value;
  await setK3({ avatar: v });
  await character.use(v);
  if (v === 'vrm' && !(await bridge.avatar?.load?.())) $('k3-avatar-note').textContent = 'ما في ملف VRM بعد. اختار ملف، والحين يطلع بالشكل الثلاثي العادي.';
  else $('k3-avatar-note').textContent = character.kind === '2d' && v !== '2d' ? 'جهازك ما سمح بالرسم الثلاثي، فرجع للشكل العادي.' : '';
});
$('k3-avatar-pick')?.addEventListener('click', async () => {
  const r = await bridge.avatar?.pick?.();
  if (!r?.ok) { if (r?.error && r.error !== 'canceled') $('k3-avatar-note').textContent = r.error === 'too_big' ? 'الملف كبير وايد (الحد ٨٠ ميجا).' : 'هذا الملف مو VRM.'; return; }
  $('k3-avatar').value = 'vrm';
  await setK3({ avatar: 'vrm' });
  await character.use('vrm');
  $('k3-avatar-note').textContent = character.kind === '3d' ? 'تمام، هذا شكلي الجديد.' : 'ما قدرت أفتح الملف.';
});
// ----- 5.0 «آلاف الحركات»: the motion library (main/motions.js) and a quick try
async function motionsNote(extra = '') {
  const st = await bridge.motions?.status?.().catch(() => null);
  if (!st || !$('k3-motions-note')) return;
  const built = st.builtIn ? `عندي ${arNum(st.builtIn)} حركة شرح جاهزة (كتابة ورسم وإشارة وسحب ومشي). ` : '';
  $('k3-motions-note').textContent = `${extra}${built}${st.count ? `وفي مكتبتك ${arNum(st.count)} حركة مستوردة. ` : ''}قول «خلفون ارسم دائرة» أو «اكتب على السبورة» أو «امشِ يمين».`;
}
function arNum(n) { return String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]); }
// 5.1 the built-in teaching motions: pick a kind, pick one, watch it
let teachList = [];
function fillTeachClips() {
  const cat = teachList.find((c) => c.cat === $('k3-teach-cat')?.value) || teachList[0];
  const sel = $('k3-teach-clip'); if (!sel || !cat) return;
  sel.replaceChildren(...cat.clips.map((c) => Object.assign(document.createElement('option'), { value: c.id, textContent: c.name })));
}
async function fillTeachKinds() {
  teachList = (await bridge.motions?.catalogue?.().catch(() => [])) || [];
  const sel = $('k3-teach-cat'); if (!sel) return;
  sel.replaceChildren(...teachList.map((c) => Object.assign(document.createElement('option'), { value: c.cat, textContent: `${c.name} (${arNum(c.clips.length)})` })));
  fillTeachClips();
}
$('k3-teach-cat')?.addEventListener('change', fillTeachClips);
$('k3-teach-play')?.addEventListener('click', async () => {
  const id = $('k3-teach-clip')?.value;
  const clip = id ? await bridge.motions?.get?.(id) : null;
  if (!clip) { $('k3-motions-note').textContent = 'ما لقيت الحركة.'; return; }
  $('k3-motions-note').textContent = character.playMotion(clip) ? `يسوي: ${clip.name}` : 'الحركات تشتغل على الشكل الثلاثي الأبعاد بس.';
});
$('k3-teach-export')?.addEventListener('click', async () => {
  $('k3-motions-note').textContent = 'اختار المجلد…';
  const r = await bridge.motions?.exportTeach?.();
  $('k3-motions-note').textContent = r?.ok ? `حفظت ${arNum(r.count)} ملف BVH في المجلد. افتحها في بلندر: File ← Import ← Motion Capture (.bvh).` : r?.error === 'canceled' ? '' : 'ما قدرت أحفظ في هذا المجلد.';
});
fillTeachKinds().catch(() => {});
$('k3-motions-import')?.addEventListener('click', async () => {
  $('k3-motions-note').textContent = 'اختار المجلد…';
  const r = await bridge.motions?.importFolder?.();
  if (!r?.ok) { $('k3-motions-note').textContent = r?.error === 'canceled' ? '' : r?.error === 'busy' ? 'الاستيراد شغال، اصبر شوي.' : 'ما قدرت أقرأ المجلد.'; return; }
  await motionsNote(r.found ? `أضفت ${r.added} حركة${r.failed ? ` (و${r.failed} ملف ما زبط)` : ''}. ` : 'ما لقيت ملفات BVH أو VRMA في هذا المجلد. ');
  if (r.added) showBubble('تعلمت حركات جديدة! قول لي «ارقص» أو «اقفز» 🕺');
});
$('k3-motions-clear')?.addEventListener('click', async () => { if (await bridge.motions?.clear?.()) motionsNote(); });
$('k3-motions-play')?.addEventListener('click', async () => {
  const what = String($('k3-motions-try')?.value || '').trim();
  const hit = (await bridge.motions?.search?.(what || 'walk'))?.[0];
  const clip = hit ? await bridge.motions.get(hit.id) : null;
  if (!clip) { $('k3-motions-note').textContent = 'ما لقيت حركة بهذا الاسم.'; return; }
  $('k3-motions-note').textContent = character.playMotion(clip) ? `يسوي: ${hit.about || hit.name}` : 'الحركات تشتغل على الشكل الثلاثي الأبعاد بس.';
});
motionsNote().catch(() => {});
// ----- how maths is written: digits, direction («كتب عُمان» right to left), the minus sign
const MATH_SAMPLES = ['حل: ٢س + ٣ = ١١', 'س = (٥ ± √١٣) / ٢', '(س + ١)/٣ + س^٢ = ٧ − ١/٢س', 'س ≥ −٢٫٥ ، ]−∞ ، ٤]'];
function renderMathSettings() {
  const d = brain.memory.data;
  if ($('mt-digits')) $('mt-digits').value = mathDigits();
  if ($('mt-dir')) $('mt-dir').value = d.mathDir === 'ltr' ? 'ltr' : 'rtl';
  if ($('mt-minus')) $('mt-minus').value = ['left', 'right'].includes(d.minusSide) ? d.minusSide : 'auto';
  const sheet = $('mt-sheet');
  if (!sheet) return;
  sheet.textContent = '';
  for (const line of MATH_SAMPLES) { const p = document.createElement('p'); p.append(mathHTML(line, { digits: mathDigits() })); sheet.append(p); }
}
async function setMathWriting(patch) {
  if ('digits' in patch) await setK3({ digits: patch.digits }); // the digits are shared with Word and Claude
  const rest = Object.fromEntries(Object.entries(patch).filter(([k]) => k !== 'digits'));
  if (Object.keys(rest).length) brain.memory.set(rest);
  applyMathPrefs();
  renderMathSettings();
}
$('mt-digits')?.addEventListener('change', () => setMathWriting({ digits: $('mt-digits').value === 'latin' ? 'latin' : 'arabic' }));
$('mt-dir')?.addEventListener('change', () => setMathWriting({ mathDir: $('mt-dir').value === 'ltr' ? 'ltr' : 'rtl' }));
$('mt-minus')?.addEventListener('change', () => setMathWriting({ minusSide: $('mt-minus').value }));
$('k3-study')?.addEventListener('click', () => { closeSettings(); memoryPanel.show('study'); }); // 5.9
$('k3-memory')?.addEventListener('click', () => { closeSettings(); memoryPanel.show('memory'); });
$('k3-log')?.addEventListener('click', () => { closeSettings(); memoryPanel.show('log'); });
$('phone-unpair')?.addEventListener('click', async () => {
  const r = await bridge.phone?.unpair?.();
  renderPhone(r || undefined);
  showBubble('ألغيت ربط كل الجوالات. صوّر الرمز الجديد من جوالك.', 'calm', true);
});
$('k3-provider')?.addEventListener('change', () => setK3({ provider: $('k3-provider').value }));
$('k3-every')?.addEventListener('change', () => setK3({ suggestEvery: Number($('k3-every').value) || 10 }));

async function setMindSetting(patch) {
  const res = await bridge.updateSettings(patch);
  if (res?.settings) brain.memory.set({ mind: res.settings.mind, mindModel: res.settings.mindModel });
  await mind.refresh();
  renderMind();
}

$('md-install')?.addEventListener('click', async () => {
  $('md-install').disabled = true;
  $('md-result').textContent = MIND_TEXT.install;
  const r = await bridge.mind.install();
  $('md-install').disabled = false;
  $('md-progress').hidden = true;
  $('md-result').textContent = r?.ok ? 'نزل! الحين اضغط «اربط اشتراكي».' : `ما نزل (${r?.error || 'خطأ'}). تأكد من الإنترنت وجرب مرة ثانية.`;
  await mind.refresh();
  renderMind();
});

$('md-signin')?.addEventListener('click', async () => {
  $('md-signin').disabled = true;
  $('md-result').textContent = MIND_TEXT.signin;
  const r = await bridge.mind.signIn();
  $('md-signin').disabled = false;
  await mind.refresh();
  if (r?.ok) await setMindSetting({ mind: 'claude' });
  else renderMind({ type: 'login', step: 'failed' });
  if (r?.ok) { handle({ say: 'هلا! الحين أفكر بمخ Claude. جرّبني: قول لي أي شي.', emotion: { emotion: 'excited', intensity: 3 }, animation: 'celebrate' }); }
});

$('md-code')?.addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter') return;
  const r = await bridge.mind.code($('md-code').value);
  $('md-code').value = '';
  $('md-result').textContent = r?.ok ? 'وصل الرمز، لحظة…' : 'الرمز ما انقبل.';
});

$('md-signout')?.addEventListener('click', async () => {
  await bridge.mind.signOut();
  await setMindSetting({ mind: 'classic' });
  $('md-result').textContent = 'انفصل الاشتراك. خلفون رجع لمخه العادي.';
});

$('md-on')?.addEventListener('change', () => setMindSetting({ mind: $('md-on').checked ? 'claude' : 'classic' }));

// 4.2 ChatGPT on his own ChatGPT plan: download OpenAI's Codex program once, then sign in on ChatGPT's own page
let chatgptInfo = null;
async function renderChatgpt(e) {
  const st = $('cg-state');
  if (!st) return;
  if (!bridge.chatgpt) { $('cg-steps').hidden = true; st.textContent = 'ويندوز فقط'; return; }
  if (!e) chatgptInfo = await bridge.chatgpt.status().catch(() => chatgptInfo);
  const info = chatgptInfo || {};
  if (info.supported === false) { $('cg-steps').hidden = true; st.textContent = 'ويندوز فقط'; return; }
  st.textContent = info.loggedIn ? 'مربوط' : info.installed ? 'منزّل، مو مربوط' : 'مو منزّل';
  st.classList.toggle('on', Boolean(info.loggedIn));
  $('cg-install').hidden = Boolean(info.installed);
  $('cg-signin').hidden = !info.installed || Boolean(info.loggedIn);
  $('cg-signout').hidden = !info.loggedIn;
  radio('cg-speed', brain?.memory.data.chatgptSpeed || info.speed || 'fast');
  if ($('cg-priority')) $('cg-priority').checked = brain?.memory.data.chatgptPriority === true;
  if (e?.type === 'install') {
    const bar = $('cg-progress');
    bar.hidden = false;
    const pct = e.total ? Math.round((e.done / e.total) * 100) : 0;
    bar.firstElementChild.style.width = `${pct}%`;
    $('cg-result').textContent = e.phase === 'unpack' ? 'يفك البرنامج…' : `ينزّل… ${toArabicDigits(pct)}٪`;
  }
  if (e?.type === 'login') {
    if (e.step === 'browser') $('cg-result').textContent = CHATGPT_TEXT.signin;
    if (e.step === 'done') $('cg-result').textContent = 'تم الربط! ChatGPT الحين من عقول خلفون.';
    if (e.step === 'failed') $('cg-result').textContent = 'ما تم الربط. جرب مرة ثانية.';
  }
}
const CHATGPT_TEXT = {
  install: 'ينزّل برنامج Codex الرسمي من OpenAI (حوالي ١٦٦ ميجا، مرة وحدة) ويتأكد من بصمته.',
  signin: 'انفتح المتصفح على صفحة ChatGPT: سجّل دخول بحسابك (اللي فيه الاشتراك) ووافق. خلفون ينتظر.',
};
$('cg-install')?.addEventListener('click', async () => {
  $('cg-install').disabled = true;
  $('cg-result').textContent = CHATGPT_TEXT.install;
  const r = await bridge.chatgpt.install();
  $('cg-install').disabled = false;
  $('cg-progress').hidden = true;
  $('cg-result').textContent = r?.ok ? 'نزل! الحين اضغط «اربط ChatGPT».' : `ما نزل (${r?.error || 'خطأ'}). تأكد من الإنترنت وجرب مرة ثانية.`;
  renderChatgpt();
});
$('cg-signin')?.addEventListener('click', async () => {
  $('cg-signin').disabled = true;
  $('cg-result').textContent = CHATGPT_TEXT.signin;
  const r = await bridge.chatgpt.signIn();
  $('cg-signin').disabled = false;
  await renderChatgpt();
  if (r?.ok) {
    $('cg-result').textContent = 'تم الربط! ChatGPT الحين من عقول خلفون.';
    // nothing else linked yet: ChatGPT is his mind from now on
    if (brain?.memory.data.mind !== 'claude') await setMindSetting({ mind: 'claude' }); else { await mind.refresh(); renderMind(); }
    handle({ say: 'هلا! ربطت ChatGPT. لو تبغاه هو اللي يفكر قول «خلك على شات جي بي تي».', emotion: { emotion: 'excited', intensity: 3 }, animation: 'celebrate' });
  } else $('cg-result').textContent = 'ما تم الربط. جرب مرة ثانية.';
});
$('cg-signout')?.addEventListener('click', async () => {
  await bridge.chatgpt.signOut();
  $('cg-result').textContent = 'انفصل ChatGPT.';
  await mind.refresh();
  renderMind();
});
document.querySelectorAll('input[name="cg-speed"]').forEach((r) => r.addEventListener('change', async () => {
  if (!r.checked) return;
  const res = await bridge.updateSettings({ chatgptSpeed: r.value });
  if (res?.settings) brain.memory.set({ chatgptSpeed: res.settings.chatgptSpeed });
}));
$('cg-priority')?.addEventListener('change', async () => {
  const res = await bridge.updateSettings({ chatgptPriority: $('cg-priority').checked });
  if (res?.settings) brain.memory.set({ chatgptPriority: res.settings.chatgptPriority === true });
});
// 4.3 the mind on this PC: llama.cpp and Gemma 4, downloaded once, works without internet
let localInfo = null;
const LOCAL_STEP = { program: 'البرنامج', model: 'العقل', draft: 'مسرّع العقل' };
async function renderLocalMind(e) {
  const st = $('lm-state');
  if (!st) return;
  if (!bridge.localMind) { $('lm-steps').hidden = true; st.textContent = 'ويندوز فقط'; return; }
  if (!e) localInfo = await bridge.localMind.status().catch(() => localInfo);
  const info = localInfo || {};
  if (info.supported === false) { $('lm-steps').hidden = true; st.textContent = 'ويندوز فقط'; return; }
  st.textContent = info.ready ? (info.running ? 'شغال' : 'منزّل') : info.installing ? 'ينزّل' : 'مو منزّل';
  st.classList.toggle('on', Boolean(info.ready));
  $('lm-install').hidden = Boolean(info.ready);
  $('lm-warm').hidden = !info.ready || Boolean(info.running);
  $('lm-remove').hidden = !info.ready;
  if (e?.type === 'install') {
    const bar = $('lm-progress');
    bar.hidden = e.step === 'done';
    const pct = e.total ? Math.round((e.done / e.total) * 100) : 0;
    bar.firstElementChild.style.width = `${pct}%`;
    if (e.step !== 'done') $('lm-result').textContent = `ينزّل ${LOCAL_STEP[e.step] || ''}… ${toArabicDigits(pct)}٪`;
  }
}
$('lm-install')?.addEventListener('click', async () => {
  $('lm-install').disabled = true;
  $('lm-result').textContent = 'ينزّل البرنامج والعقل من صفحاتهم الرسمية ويتأكد من بصمتهم. تقدر تكمل شغلك، ولو انقطع يكمل من مكانه.';
  const r = await bridge.localMind.install();
  $('lm-install').disabled = false;
  $('lm-progress').hidden = true;
  $('lm-result').textContent = r?.ok ? 'نزل! خلفون الحين يقدر يفكر بدون نت.' : `ما نزل (${r?.error || 'خطأ'}). تأكد من الإنترنت والمساحة وجرب مرة ثانية.`;
  if (r?.ok && brain?.memory.data.mind !== 'claude') await setMindSetting({ mind: 'claude' });
  await mind.refresh();
  renderMind();
});
$('lm-warm')?.addEventListener('click', async () => {
  $('lm-warm').disabled = true;
  $('lm-result').textContent = 'يحمّل العقل في الذاكرة… (أول مرة ممكن تاخذ دقيقة)';
  const r = await bridge.localMind.warm();
  $('lm-warm').disabled = false;
  $('lm-result').textContent = r?.ok ? 'جاهز.' : 'ما اشتغل. جرب مرة ثانية أو احذفه ونزله من جديد.';
  renderLocalMind();
});
$('lm-remove')?.addEventListener('click', async () => {
  await bridge.localMind.remove();
  $('lm-result').textContent = 'انحذف العقل اللي على الجهاز.';
  await mind.refresh();
  renderMind();
});
// 4.1 «العقول»: which mind answers first, and how each one is doing
const BRAIN_WHY = { limit: 'خلص رصيده للحين', plan: 'الاشتراك ما يفتحه', auth: 'مو مربوط', offline: 'ما فيه نت', no_program: 'مو منزّل', busy: 'مشغول', no_answer: 'ما رد', not_ready: 'مو جاهز', failed_start: 'ما اشتغل' };
async function renderBrains() {
  const box = $('md-brains');
  if (!box || !bridge.mind?.brains) return;
  const list = await bridge.mind.brains().catch(() => []);
  const pinned = list.find((b) => b.pinned)?.id || 'auto';
  radio('md-brain', pinned);
  box.textContent = list.length ? list.map((b) => `${b.name}: ${b.cooling ? BRAIN_WHY[b.why] || 'متوقف شوي' : b.ms != null ? `شغال (${toArabicDigits((b.ms / 1000).toFixed(1))} ث)` : 'جاهز'}${b.last ? ' ← يفكر فيه الحين' : ''}`).join(' · ') : '';
}
document.querySelectorAll('input[name="md-brain"]').forEach((r) => r.addEventListener('change', async () => {
  if (!r.checked || !bridge.mind?.pinBrain) return;
  await bridge.mind.pinBrain(r.value === 'auto' ? null : r.value);
  renderBrains();
}));
document.querySelectorAll('input[name="md-model"]').forEach((r) => r.addEventListener('change', () => {
  if (!r.checked) return;
  bridge.mind?.model(r.value);
  setMindSetting({ mindModel: r.value });
}));

// ------------------------------------------------------- «يا خلفون» wake word

let wakeBusy = false;
// 3.26 «حي»: while the teacher talks to him in a session, he listens with his body: eyes on her,
// a lean as she starts, a nod in her short pauses (core/listen-backchannel.js). Nothing is said.
const backchannel = createBackchannel();
let listeningNow = false;
function listenerBody(prob) {
  const on = inSession() && !voiceOut.speaking && !haltedUi;
  if (on !== listeningNow) { listeningNow = on; character.setListening(on); if (!on) backchannel.reset(); }
  if (!on) return;
  const cue = backchannel.frame(prob, performance.now() / 1000);
  if (cue === 'nod') character.gesture('nod');
  else if (cue === 'lean') character.gesture('listen');
}
function applyMotionLevel(level) {
  const l = ['light', 'normal', 'lively'].includes(level) ? level : 'normal';
  character.setMotionLevel(l);
  backchannel.setLevel(l);
}
// Hearing while he talks: the words show live and are ready when he stops (5.16: live-ear.js, main/ears).
let hearInfo = { on: true, now: '', free: false, list: [] };
const liveEar = new LiveEar({ stt: bridge.stt || { streamStart: async () => ({ ok: false }), streamPush() {}, streamEnd: async () => null, streamCancel() {} } });
const wakeOptions = (earHeard) => ({ students: brain?.memory?.data?.classroom?.students || [], earHeard: Boolean(earHeard), isOrder: isOrderBefore, toOthers: toSomeoneElse });
/**
 * His own words (the online voice) that a sentence may hold since a moment. None when the sentence began after his last
 * word was over: «أكمل؟» … «كمل» is the teacher's answer, not an echo.
 */
const hisWords = (since, began) => (began > voiceOut.farEndedAt() ? '' : voiceOut.farWords(since));
/** The words so far: shown, and (5.13) an opening he is sure of starts while he goes on talking. */
function onLiveWords(text) {
  const st = liveEar.now;
  if (!st) return;
  if (st.press) { showHeard(text); st.press.vad?.extend(turnHoldMs(text)); return; } // the button: a hanging end waits longer
  // 5.17: his online voice reaches the microphone and his live ear writes it too: only what is not his own words counts
  const echo = hisWords(st.at - 1000, st.at - 100);
  if (echo) { text = withoutOwnWords(text, echo); if (!text) return; }
  if (st.overHim) { // over his own voice only «خلاص / اسكت / بس» counts when it is the teacher's voice; «يا خلفون» and a plain «خلاص» however soft (his words are known)
    const sure = voiceOut.farBusy ? quietsHim(text, echo) : '';
    const stop = () => { if (st.stopped || liveEar.now !== st) return; st.stopped = true; turn?.bargeIn(`stop words «${text}» (live)`); stopJobs('stop words'); overAt = 0; hushCard(true); };
    clearTimeout(st.soon);
    if (sure === 'name') { st.overHim = false; turn?.bargeIn(`his name «${text}» (live)`, { keep: true }); } // the order after it goes on as usual
    else if (!st.stopped && isStopWords(text) && turn?.takeStopCheck()) { stop(); return; }
    else if (sure === 'stop') { if (/^وقف$/.test(normalize(text))) st.soon = setTimeout(stop, 500); else stop(); return; } // («وقف المؤقت» may still be coming)
    else return;
  }
  // (the two dots: in words still coming, the last word is not «the end» yet: «الطلاب يحبون خلفون…» is about him, not to him)
  const called = inSession() || st.named;
  const hit = findWakeWord(called ? text : `${text} . .`, wakeOptions(st.named));
  // Outside a session only what is said to him counts: five words and no «خلفون», and no more of the sentence goes out
  if (!hit.found && !inSession() && !brain.dictation && Date.now() >= followUntil) {
    if (text.trim().split(/\s+/).length > 5) liveEar.quiet();
    return;
  }
  if (hit.found && !st.called) { st.called = true; if (!inSession()) nameHeard(); }
  const said = hit.found ? hit.rest.replace(/[\s.]+$/u, '') : text;
  if (!said) return;
  showHeard(said); turn?.partial(said);
  if (!brain.dictation && !echo) pilotUi?.words(said, hit.found); // (with his own voice in it nothing begins before the whole sentence is known)
}
/** He shows at once that he heard his name, before the sentence is over. */
function nameHeard() {
  els.ear.classList.add('heard'); setTimeout(() => els.ear.classList.remove('heard'), 900);
  if (!voiceOut.speaking) setStatus('listening');
  bridge.eye?.soon?.(Boolean(mind?.on));
}
const wake = new WakeListener({
  onSentence: (wav, ms, head, info) => {
    if (info?.neural) bridge.note?.(`vad: sentence ${ms} ms (voice ${info.voicedMs} ms), ended ${info.silenceMs} ms after silence${info.cut ? ' (cut at the limit)' : ''}`);
    onWakeSentence(wav, head, ms, info);
  },
  onFrame: (prob, level, floor) => { turn?.onFrame(prob, level, floor); listenerBody(prob); },
  onSpeechStart: (pre) => {
    turn?.speechStarted(); lastVoiceAt = Date.now();
    // 5.15 «عين حية»: in a session the window is read and the picture taken while he talks, not after.
    // Outside it he talks to his class: nothing until his own ear hears «يا خلفون» (onEarAudio)
    if (inSession() && !haltedUi && !voiceOut.speaking) bridge.eye?.soon?.(Boolean(mind?.on));
    if (!wakeBusy && !turn?.held) pilotUi?.letGo(); // (a sentence still being read, or waiting for its rest, keeps what it started)
    if (recorder.active) return; // the button's own sentence
    if (haltedUi || deafPanels() || brain.memory.data.streamStt === false || !cloudHearsNow()) { liveEar.drop(); return; }
    // Outside a session: with his own trained ear the sound stays here until it hears «يا خلفون» (5.13);
    // without it a free ear listens to the opening for his name (5.16). Azure's few hours are not spent on that.
    const open = inSession() || brain.dictation || Date.now() < followUntil;
    const ownEar = ear?.mode === 'on';
    if ((!open && !ownEar && !hearInfo.free) || (voiceOut.speaking && !hearInfo.free)) { liveEar.drop(); return; }
    liveEar.begin(pre, { at: Date.now(), wait: !open && ownEar && !voiceOut.speaking, overHim: voiceOut.speaking, toHim: open });
  },
  onSpeechFrame: (f) => { if (!recorder.active) liveEar.frame(f); },
  onSpeechNothing: () => { if (!recorder.active) { liveEar.drop(); cardHeardOut(); } },
  onAudio: (samples) => onEarAudio(samples),
  onError: (err) => {
    // The microphone can be busy for a moment (a call, another app): try again instead of
    // switching listening off for good. After a few failures in a row, tell him once.
    console.warn('wake listener stopped', err);
    bridge.note?.(`wake listener stopped: ${err?.message || err}`);
    wakeFailures += 1;
    if (wakeFailures === 3) { handle(brain.event('mic_error')); setTimeout(() => showBubble(`${fallbackHint()}.`, 'sorry', true), 4000); }
    setTimeout(() => updateWake(), Math.min(60000, 5000 * wakeFailures));
  },
});
// Khalfoun 3.15: barge-in and the smart pause (renderer/turn-ui.js, core/turn-taking.js)
const outBuf = new Float32Array(512);
turn = new TurnTaking({
  wake, voiceOut,
  // 5.5: a held half-command waits once more: the chip shows he is still listening
  onWaiting: (t) => showHeard(`${t}… كمل`),
  note: (t) => bridge.note?.(t),
  enabled: () => brain?.memory?.data?.bargeIn !== false,
  // his voice's loudness as it leaves the speakers (the cloud voice's analyser); the Windows voice
  // cannot be measured (null): then his echo is learned from the microphone alone
  outputLevel: () => {
    const an = voiceOut.reply?.mode === 'cloud' ? voiceOut.analyser : null;
    if (!an?.getFloatTimeDomainData) return null;
    an.getFloatTimeDomainData(outBuf);
    let sum = 0; for (const v of outBuf) sum += v * v;
    return Math.sqrt(sum / outBuf.length);
  },
  onBarge: (why) => {
    mind?.hush?.(`barge-in: ${why}`); // 5.5: the rest of his words is not said over the teacher
    cardTalkedOver(true); // nor the next step of the explanation
    character.setTalk?.(0);
    setStatus('listening');
    try { animator.play('present'); } catch { /* no move */ } // «تفضل»: go ahead, I'm listening
    followUntil = Math.max(followUntil, Date.now() + 8000); // what he says next needs no name
  },
});
let vadTried = false;
let vadParts = null; // the voice model, for the button's own detector
async function loadVad() {
  if (vadTried || new URLSearchParams(location.search).get('vad') === 'energy') return;
  vadTried = true;
  try {
    const [ort, res] = await Promise.all([loadOrt(), fetch(new URL(SILERO_URL, import.meta.url))]);
    if (!res.ok) throw new Error(`model ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (await turn.loadVad({ ort, bytes })) vadParts = { ort, bytes };
  } catch (err) { bridge.note?.(`vad failed to load: ${String(err?.message || err).slice(0, 200)} (the loudness detector stays)`); }
}
let wakeFailures = 0;
let wakeCloudFails = 0;
let fallbackToldAt = 0;
/** The other way to make him listen: the remote's button if one was learned, else the shortcut. */
const fallbackHint = () => (remoteKey ? 'اضغط زر الريموت وأنا أسمعك' : 'اضغط زر المايك أو Ctrl+Shift+Space وأنا أسمعك');

// ---------------------------------------------------------------- Khalfoun's own ear
// A small model trained on the teacher's voice, listening on this computer for «يا خلفون».
// 'shadow': it only writes what it thinks beside the cloud's answer (to check it before
// trusting it); 'on': only sentences it heard his name in are checked in the cloud.
let ear = null;
let earError = null;
const cloudHearsNow = () => Boolean(hearInfo.on && hearInfo.now && hearInfo.now !== 'whisper');
// The ONNX runtime (WebAssembly, one thread), shared by his ear and the faces finder.
let ortP = null;
function loadOrt() {
  ortP ??= import('../../node_modules/onnxruntime-web/dist/ort.wasm.min.mjs').then((ort) => {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = new URL('../../node_modules/onnxruntime-web/dist/', import.meta.url).href;
    return ort;
  });
  return ortP;
}
async function loadEar() {
  const m = await bridge.ear?.models?.().catch(() => null);
  if (!m?.cls) return;
  try {
    const ort = await loadOrt();
    const stream = await EarStream.create(ort, m);
    ear = { stream, trigger: new EarTrigger(m.config), mode: m.config.mode, hitAt: 0, steps: 0, ms: 0, version: m.config.version };
    bridge.note?.(`ear ready: ${ear.mode}, threshold ${m.config.threshold}, ${m.config.version || 'no version'}`);
  } catch (err) {
    ear = null;
    earError = String(err?.message || err).slice(0, 300);
    bridge.note?.(`ear failed to load: ${earError}`);
  }
}
function onEarAudio(samples) {
  roomLoop.push(samples);
  if (!ear || inSession() || brain.dictation) return;
  const t0 = performance.now();
  ear.stream.push(samples).then((score) => {
    if (!ear || score === null) return;
    ear.ms += performance.now() - t0;
    ear.steps += 1;
    if (ear.trigger.feed(score)) {
      if (/خلف[وا]ن/.test(normalize(voiceOut.farWords(Date.now() - 3000)))) { bridge.note?.('ear: his name, but he said it himself'); return; } // 5.17
      ear.hitAt = Date.now();
      bridge.note?.(`ear: heard his name (${score.toFixed(2)})`);
      if (ear.mode === 'on') {
        if (liveEar.now?.waits && cloudHearsNow()) { liveEar.now.named = true; liveEar.open(); bridge.eye?.soon?.(Boolean(mind?.on)); } // 5.13: his words come live from here
        els.ear.classList.add('heard'); setTimeout(() => els.ear.classList.remove('heard'), 900);
        // he shows he heard at once (well under the 300 ms target): the frame (80 ms) plus the model's time
        if (!voiceOut.speaking) setStatus('listening');
        noteMetric('wake', 80 + (performance.now() - t0));
        // the teacher calling him while he talks: he stops to listen (barge-in)
        if (voiceOut.speaking && brain.memory.data.bargeIn !== false) turn.bargeIn('his name heard while talking');
      }
    }
    if (ear.steps % 3750 === 0) bridge.note?.(`ear: ${(ear.ms / ear.steps).toFixed(1)} ms per batch over ${ear.steps} batches`); // every ~5 min
  }).catch(() => {});
}

/** Starts or stops always-on listening to match the setting. */
function updateWake() {
  // While dictating, listen all the time (no «يا خلفون» needed) if voice is installed.
  const want = Boolean((brain?.memory.data.alwaysListen || brain?.dictation) && voiceAvailable);
  if (want) loadVad();
  if (want && !wake.active) wake.start().then(() => { els.ear.hidden = !wake.active; if (wake.active) wakeFailures = 0; });
  if (!want && wake.active) wake.stop();
  els.ear.hidden = !want;
}

/** «خلاص», «شكراً»...: the end of a voice session. */
const SESSION_END = new Set(['خلاص', 'خلاص يا خلفون', 'خلاص خلفون', 'شكرا', 'شكرا خلفون', 'شكرا يا خلفون', 'مشكور', 'تسلم', 'تسلم يا خلفون', 'مع السلامه', 'بس', 'بس خلاص', 'وقف السماع', 'لا تسمع', 'كفايه', 'خلصت', 'خلاص خلصت', 'خلاص شكرا', 'باي'].map(normalize));
// After «يا خلفون», commands need no name and no button until «خلاص» or this long without one.
const SESSION_MS = () => Math.max(1, Math.min(30, Number(brain?.memory.data.sessionMinutes) || 5)) * 60000;
const inSession = () => Date.now() < sessionUntil;

function startSession() {
  if (brain?.memory.data.voiceSession === false) return;
  const was = inSession();
  sessionUntil = Date.now() + SESSION_MS();
  els.stage.classList.add('session');
  els.ear.classList.add('session');
  showSessionChip();
  if (!was) bridge.note?.('voice session started');
}

function endSession(why) {
  if (!sessionUntil) return;
  sessionUntil = 0; lastClassAt = Date.now();
  const kept = closeRecording();
  if (why === 'words') followUntil = 0; // «خلاص» means done: no follow-up listening either
  els.stage.classList.remove('session');
  els.ear.classList.remove('session');
  $('session-chip').hidden = true;
  bridge.note?.(`voice session ended (${why})`);
  if (why === 'timeout') { const r = brain.event('session_timeout'); if (r?.say) showBubble([r.say, kept].filter(Boolean).join(' '), 'calm'); } // (shown only: the teacher may be explaining)
  else if (why === 'words') { const r = brain.event('session_end'); const w = [timerOnStop(false), kept].filter(Boolean).join(' '); handle(r && w ? { ...r, say: `${r.say} ${w}` } : r); }
}

function showSessionChip() {
  const chip = $('session-chip');
  chip.textContent = 'أسمعك بدون زر… قول أوامرك، و«خلاص» لما تخلص';
  chip.hidden = false;
}

setInterval(() => { if (!sessionUntil || inSession()) return; if (brain?.dictation) sessionUntil = Date.now() + 60000; else endSession('timeout'); }, 1000); // (he is writing: the dictation has its own end)

// Sentences heard while the previous one is still being read wait their turn, in the order he said them.
const wakeQueue = [];
const WAKE_QUEUE = 6;
async function onWakeSentence(wav, head = wav, ms = 0, info = {}) {
  // his words are asked for now, whatever is still being read (5.16: each sentence has its own)
  const live = recorder.active ? null : liveEar.take();
  // He pressed the mic button or the remote while the phone is the microphone: this is it.
  if (phoneCommandUntil && Date.now() < phoneCommandUntil) {
    phoneCommandUntil = 0;
    els.mic.classList.remove('recording');
    sounds.cue('stop');
    useCommandWav(wav, live?.words).finally(cardHeardOut);
    return;
  }
  screenUi.intent.teacherSpoke(); // 3.20: no suggestion right after the teacher spoke (to anyone)
  if (recorder.active || deafPanels() || haltedUi) return;
  // the teacher explaining to the class (not to Khalfoun): after a long stretch, a quiet idea
  if (!inSession() && !voiceOut.speaking) { const lt = lessonWatch.talk(ms || 0); if (lt) offerSuggestion(lt); }
  // Did the ear hear his name during this sentence (or just before it)?
  // 3.31: the clock starts when he stopped talking, not when the silence after it was long enough
  const cutAt = Date.now();
  const meta = { earHit: Boolean(ear && ear.hitAt && ear.hitAt >= cutAt - (ms || 3000) - 1500), t0: speechEndedAt(cutAt, info), cut: Boolean(info?.cut), voicedMs: info?.voicedMs || 0, live, known: voiceOut.farBusy, echo: hisWords(cutAt - (ms || 3000) - 1000, cutAt - (ms || 3000) + 320) };
  times = new SentenceTimes(meta.t0);
  times.mark('cut', cutAt);
  if (live?.st.stopped) return; // «خلاص» over his voice: already done
  if (voiceOut.speaking) {
    // His own voice coming back through the speakers is not a command — but the teacher
    // interrupting him is: his name heard by the ear, or any sentence from the phone's microphone
    // (close to the teacher's mouth, far from the speakers) stops him at once to listen.
    // (through the phone, his own voice from the speakers could reach it too: there the sentence
    // must hold his name — «يا خلفون» — before he stops)
    if (brain.memory.data.bargeIn === false) return;
    if (meta.earHit) turn.bargeIn('his name while talking (ear)');
    else if (phoneLive()) meta.bargeCheck = true;
    else if (turn.takeStopCheck()) meta.stopCheck = 'any'; // a short word over him: «خلاص»? «اسكت»?
    else if (live && voiceOut.farBusy) meta.stopCheck = 'sure'; // too soft: only the words that are surely for him
    else return;
  }
  meta.barged = turn.recentlyBarged();
  if (wakeBusy) {
    // (words that came live wait at no cost; a sentence to be read afterwards only when it is surely for him)
    if (wakeQueue.length < WAKE_QUEUE && (live?.st.live || live?.st.opening || inSession() || brain.dictation || meta.earHit)) wakeQueue.push([wav, head, meta]);
    else bridge.note?.(`hearing: a sentence was not taken (${wakeQueue.length} waiting)`);
    return;
  }
  wakeBusy = true;
  try {
    await readWakeSentence(wav, head, meta);
    while (wakeQueue.length) await readWakeSentence(...wakeQueue.shift());
  } finally {
    wakeBusy = false;
    cardHeardOut();
  }
}

const calledByName = (text) => /(?:^| )(?:يا[ خح]|يخلف)/.test(normalize(text));
async function readWakeSentence(wav, head = wav, meta = {}) {
  let live = meta.live ? await meta.live.words : null; // {ok, text}: heard while he said it
  // 5.17: his online voice is not in the echo canceller: his own words are taken off what was heard, whoever heard it
  const others = (t) => {
    const text = meta.echo ? withoutOwnWords(t, meta.echo) : String(t || '');
    if (meta.echo && text !== String(t || '').trim()) bridge.note?.(`hearing: his own words taken off, ${text ? `left «${text}»` : 'nothing left'}`);
    return text;
  };
  if (meta.stopCheck) {
    // Khalfoun 3.15: a short word while he talks: only «خلاص / اسكت / بس…» stops him
    const res = live?.ok ? live : meta.stopCheck === 'sure' ? null : await bridge.transcribe(head, 'command');
    const left = res?.ok ? others(res.text) : '';
    const sure = meta.known ? quietsHim(left, meta.echo) : '';
    if (sure !== 'name') {
      if (sure || (meta.stopCheck === 'any' && isStopWords(left))) { turn.bargeIn(`stop words «${res.text}»`); stopJobs('stop words'); hushCard(true); } // 5.3: the work too
      return;
    }
    turn.bargeIn(`his name «${left}»`, { keep: true }); meta.barged = true; // «يا خلفون …» over him: he is quiet, and does what came with it
  }
  if (live?.ok && missedOverHim({ barged: meta.barged, left: others(live.text), voicedMs: meta.voicedMs })) {
    bridge.note?.(`hearing: he spoke over him and only «${live.text}» came: read once more`);
    live = null; head = wav;
  }
  if (brain.dictation) {
    // Dictation: every sentence counts, read with the accurate model.
    let got = live?.ok && !live.late ? live : await bridge.transcribe(wav, 'command'); if (!got?.ok && live?.ok) got = live; const res = got?.ok ? { ...got, text: others(got.text) } : got;
    if (res?.ok && res.text) {
      const hit = findWakeWord(res.text);
      const said = turn.merge(hit.found ? hit.rest : res.text);
      // «… ثلاثة زائد» / «رقم ٩٩…»: the rest is coming, it is joined to this
      if (said && !turn.hold(said, (t) => hear(t), { dictation: true })) hear(said);
    }
    return;
  }
  // In a session every sentence is read as a command (accurate), not just checked for his name.
  const session = inSession();
  // 3.39: in a session every sentence may be a command, so its voice is checked while it is read
  const voiceCheck = session ? noteVoice(wav) : null;
  // A sentence starts the screenshot now, while it is being turned into words (seconds saved).
  if (session && mind?.on) bridge.mind?.prefetch?.(screenUi.intent.own());
  // Khalfoun's own ear decides first whether his name was in it: when it is trusted ('on'), a
  // sentence it did not hear his name in is not sent anywhere (no cost, no limit).
  let peak = null;
  if (ear && !session) {
    peak = ear.trigger.takePeak();
    if (ear.mode === 'on' && !meta.earHit && Date.now() >= followUntil) return;
    if (ear.mode === 'on' && meta.earHit && !cloudHearsNow()) {
      // No cloud to read it: the ear alone opens the session, the next sentence is the command.
      bridge.note?.(`ear: opened the session (peak ${peak.toFixed(2)})`);
      if (meta.t0) noteMetric('wake', Date.now() - meta.t0);
      handle(brain.event('session_start'));
      startSession();
      return;
    }
  }
  // Outside a session only the first seconds are checked for «يا خلفون» (a fraction of the cost).
  // A sentence heard while he said it: its words are here already.
  let res = null;
  if (live?.ok) {
    // (outside a session, when his own ear heard his name and the words do not show it, the sentence is read the careful way)
    if (session || !meta.earHit || findWakeWord(live.text, { earHeard: true }).found) { res = live; if (!session) head = wav; }
  } else if (meta.live?.st.dropped && !session && !meta.earHit) return; // it was not for him, and no more of it went out
  res ||= await bridge.transcribe(session ? wav : head, session ? 'command' : 'wake');
  if (res?.ok && meta.t0) noteMetric(session ? 'stt' : 'wake', Date.now() - meta.t0);
  // The call is the first way; when hearing keeps failing (no internet, the service slow), he
  // is reminded of the fallback: the remote's button (or the keyboard shortcut), once an hour.
  if (!res?.ok) {
    if (res?.error !== 'busy') wakeCloudFails += 1; // (busy: another sentence was being read)
    if (wakeCloudFails >= 3 && Date.now() - fallbackToldAt > 3600000) {
      fallbackToldAt = Date.now();
      showBubble(`ما أقدر أسمع ندائي زين الحين (يمكن الإنترنت). ${fallbackHint()}.`, 'sorry', true);
    }
  } else wakeCloudFails = 0;
  if (ear && !session) bridge.note?.(`ear check: peak ${peak === null ? '-' : peak.toFixed(2)} ${meta.earHit ? 'HIT' : 'no'} → «${res?.text || ''}» ${findWakeWord(res?.text || '').found ? 'NAME' : 'other'}`);
  if (ear?.mode === 'on' && meta.earHit && !session && res?.ok && !res.text) {
    // The cloud gave nothing back (its daily time is up): the ear heard him, so trust it.
    handle(brain.event('session_start'));
    startSession();
    return;
  }
  if (!res?.ok || !res.text) return;
  if (meta.echo) { // 5.17: his online voice is not in the echo canceller: his own words are taken off what was heard
    const text = others(res.text);
    if (!text) return;
    res = { ...res, text };
  }
  // (a student called «خلفان» wakes him only if his own ear heard his name too)
  const wakeOpts = wakeOptions(meta.earHit);
  let hit = findWakeWord(res.text, wakeOpts);
  if (meta.bargeCheck) {
    if (!hit.found) return; // his own voice, or the class: he carries on
    turn.bargeIn('his name while talking (phone)');
  }
  if (!session && hit.found && head !== wav) {
    // His name was there and he kept talking: read the whole sentence properly.
    if (mind?.on) bridge.mind?.prefetch?.(screenUi.intent.own());
    const full = await bridge.transcribe(wav, 'command');
    if (full?.ok && others(full.text)) { res = { ...full, text: others(full.text) }; const again = findWakeWord(full.text, wakeOpts); hit = again.found ? again : { found: true, rest: res.text }; }
  }
  // A slow line cut the words short: the whole sound is read once more before anything is done with them. A stop never waits.
  if (res.late && (session || hit.found || Date.now() < followUntil) && commandKind(hit.found ? hit.rest : res.text) !== 'stop') {
    const again = await bridge.transcribe(wav, 'command');
    const text = again?.ok && !again.late ? others(again.text) : '';
    bridge.note?.(`hearing: «${res.text}» came cut short, read again: ${text ? `«${text}»` : 'cut again'}`);
    if (text) { res = { ...again, text }; const whole = findWakeWord(text, wakeOpts); hit = whole.found || !hit.found ? whole : { found: true, rest: text }; }
    else if (!hit.found || hit.rest) { if (hit.found) showBubble(CUT_SHORT, 'sorry'); return; } // (his name alone is still a call)
  }
  if (session) {
    // 3.39 «قفل على صوت المنادي»: his name again locks to this voice; another voice is not a command
    const v = await voiceCheck;
    if (hit.found) bridge.voicePrint?.wake?.();
    else if (v?.caller === false) { bridge.note?.(`voice lock: another voice (${v.callerScore?.toFixed?.(2)}), not taken as a command`); return; }
    const said = turn.merge((hit.found ? hit.rest : res.text).trim());
    if (!said) { startSession(); return; }
    showHeard(said);
    // «خلاص / اسكت» right after interrupting him: stop talking (he did), not the end of the session
    if (meta.barged && isStopWords(said)) { bridge.note?.(`barge-in: «${said}» → quiet`); stopJobs('stop words'); hushCard(true); return; }
    // 5.3: «خلاص / بس / وقف» while he is still working stop the work (the session stays open);
    // only when he has nothing going do they end the session
    if ((gate.busy || mind?.busy) && commandKind(said) === 'stop') { hear(said, { session: true }); return; }
    if (SESSION_END.has(normalize(said))) {
      if (isStopWords(said)) stopJobs('stop words'); // (a routine between two steps)
      if (/^(?:خلاص|بس|كفايه|خلصت)/.test(normalize(said)) && hushCard()) return; // first what he is explaining; a second «خلاص» ends the session
      endSession('words'); return;
    }
    if (hit.found) sessionUntil = Date.now() + SESSION_MS(); // (without his name: only when something comes of it, keepListening)
    // He may be talking to the class, not to Khalfoun: Claude is told so, and stays quiet then.
    // Called by name he always answers («يا خلفون …»; the bare name may be only about him).
    const opts = { quietIfUnknown: !(hit.found && calledByName(res.text)), session: !hit.found, t0: meta.t0 };
    // «افتح الوورد و…», «اكتب»: the rest is probably coming — held a moment and joined to it
    if (!turn.hold(said, (t) => hear(t, opts), { cut: meta.cut, once: / بس$/.test(normalize(said)) && isOrderBefore(said.replace(/\s+\S+$/u, '')) })) hear(said, opts);
    return;
  }
  // outside a session: «خلاص / اسكت / بس» after interrupting him only means «be quiet»
  if (meta.barged && isStopWords(hit.found ? hit.rest || res.text : res.text)) { bridge.note?.(`barge-in: «${res.text}» → quiet`); stopJobs('stop words'); hushCard(true); return; }
  if (!hit.found) {
    // A follow-up right after he answered needs no name; Claude (or the rules) decide
    // whether it was meant for him, and he stays quiet if not.
    if (Date.now() < followUntil) { noteVoice(wav); hear(res.text, { quietIfUnknown: true, session: true }); }
    return;
  }
  els.ear.classList.add('heard');
  setTimeout(() => els.ear.classList.remove('heard'), 900);
  noteVoice(wav).then((v) => { if (v?.ok) bridge.voicePrint?.wake?.(); }); // 3.39: lock to the voice that called
  const wasAsleep = brain.emotions.asleep;
  if (hit.rest && !['call', 'empty'].includes(recognize(hit.rest).intent)) {
    // «يا خلفون افتح الحاسبة» in one breath: do it, and keep listening for the next one.
    if (!SESSION_END.has(normalize(hit.rest))) startSession(); // («شكرا يا خلفون» does not begin one)
    showHeard(hit.rest);
    hear(hit.rest, { quietIfUnknown: !calledByName(res.text) }); // (his name without «يا»: maybe only about him)
    return;
  }
  if (brain.memory.data.voiceSession !== false) {
    // «يا خلفون» alone opens the session: no button, no repeating his name.
    handle(brain.event('session_start'));
    startSession();
    return;
  }
  handle(brain.event('wake_call'));
  if (wasAsleep) await new Promise((r) => setTimeout(r, 900));
  wake.pause();
  try { await listen(); } finally { wake.resume(); }
}

// ---------------------------------------------------------- open windows

let lastWindows = [];
const climbAllowed = () => brain?.memory.data.walkOnWindows !== false;

function applyWindows() {
  motion.setPlatforms(climbAllowed() ? visiblePlatforms(lastWindows, workArea(), { width: CHAR_W, height: CHAR_H }) : []);
}

/** Turns walking on windows on or off to match the setting. */
function updateWindowWatch() {
  const on = climbAllowed();
  motion.climb = on;
  if (bridge.watchWindows) bridge.watchWindows(on);
  if (preview) preview.setEnabled(on);
  applyWindows();
}

let preview = null;

// ---------------------------------------------------------- pointer & mouse

let interactive = false;
function setInteractive(on) {
  if (on === interactive) return;
  interactive = on;
  bridge.setInteractive(on);
}

const panelsOpen = () => !els.onboarding.hidden || !els.settings.hidden || !$('guide').hidden || cameraPanel.open || voiceTest.open || earTrainer.open || cameraPick.open || quizBoard.open || gameShow.open || memoryPanel.open || safety.counting || questionBoard.picking || livePick.open || pronFix.open || Boolean(lessonBoard?.moving);

// He hears nothing while the teacher is in his own windows (the settings, a voice test, his training). A board for the
// class is not one of them (a contest, the quiz, the live camera, the yellow countdown): there he is run by voice.
const deafPanels = () => !els.onboarding.hidden || !els.settings.hidden || !$('guide').hidden || cameraPanel.open || voiceTest.open || earTrainer.open || memoryPanel.open || pronFix.open;

let lastMouseX = null;
document.addEventListener('mousemove', (e) => {
  lastMouseX = e.clientX;
  ink.setPointer(e.clientX, e.clientY);
  const over = e.target instanceof Element && e.target.closest('.stage, .bubble, .command, .panel, .fx-ui');
  setInteractive(Boolean(over) || ink.pen || panelsOpen() || !els.command.hidden && document.activeElement === els.input);
  if (motion.mode !== 'drag') {
    const hx = motion.x + CHAR_W / 2;
    const hy = motion.y + CHAR_H * 0.33;
    character.lookAt((e.clientX - hx) / 350 * motion.facing, (e.clientY - hy) / 300, 1.5);
  }
});

let press = null;
let clicks = [];
let clickTimer = null;

els.stage.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  els.stage.setPointerCapture(e.pointerId);
  press = { x: e.clientX, y: e.clientY, offX: e.clientX - motion.x, offY: e.clientY - motion.y, dragging: false };
});

els.stage.addEventListener('pointermove', (e) => {
  if (!press) return;
  if (!press.dragging && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) {
    press.dragging = true;
    motion.startDrag();
    els.stage.classList.add('dragging');
    handle(brain.event('drag'));
  }
  if (press.dragging) motion.dragTo(e.clientX - press.offX, e.clientY - press.offY);
});

function endPress() {
  if (!press) return;
  const wasDrag = press.dragging;
  press = null;
  els.stage.classList.remove('dragging');
  if (wasDrag) { motion.endDrag(); return; }
  const now = performance.now();
  clicks = clicks.filter((t) => now - t < 700);
  clicks.push(now);
  clearTimeout(clickTimer);
  if (clicks.length >= 3) { clicks = []; handle(brain.event('tickle')); return; }
  clickTimer = setTimeout(() => {
    const n = clicks.length;
    clicks = [];
    if (n === 2) openCommand();
    else if (brain.emotions.asleep) handle(brain.event('wake_call'));
    else handle(brain.event('poke'));
  }, 300);
}

els.stage.addEventListener('pointerup', endPress);
els.stage.addEventListener('pointercancel', endPress);

document.addEventListener('keydown', (e) => {
  // 3.28: while the game show is up, its keys (team number then a/b/c/d, Enter, Space) are the game's
  if (gameShow.open && !e.ctrlKey && !e.altKey && !e.metaKey && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement) && gameShow.key(e.key)) { e.preventDefault(); return; }
  if (e.key === 'Escape') {
    if (ink.pen) handle(brain.order('وقف القلم'));
    else if (cameraPanel.open) cameraPanel.close();
    else if (voiceTest.open) voiceTest.close();
    else if (earTrainer.open) earTrainer.close();
    else if (cameraPick.open) cameraPick.close();
    else if (safety.counting) safety.cancel();
    else if (livePick.open) livePick.close();
    else if (questionBoard.picking) questionBoard.cancelPick();
    else if (questionBoard.open) questionBoard.close();
    else if (quizBoard.open) quizBoard.close();
    else if (gameShow.open) gameShow.close();
    else if (memoryPanel.open) memoryPanel.close();
    else if (!$('guide').hidden) hideGuide();
    else if (!els.settings.hidden) closeSettings();
    else closeCommand();
  }
});
$('gd-close').addEventListener('click', hideGuide);

// -------------------------------------------------------------- onboarding

function startOnboarding() {
  els.onboarding.hidden = false;
  setInteractive(true);
  motion.paused = true;
  const box = els.onboarding.getBoundingClientRect();
  motion.x = Math.max(0, box.left - CHAR_W - 12);
  motion.targetX = motion.x;
  animator.play('knock', 600);
  handle(brain.reply('onboard_knock'));
  $('ob-name').focus();
}

$('ob-go').addEventListener('click', async () => {
  const name = $('ob-name').value;
  const level = Number(document.querySelector('input[name="ob-level"]:checked')?.value || 1);
  const humor = Number(document.querySelector('input[name="ob-humor"]:checked')?.value ?? 1);
  const kidsMode = $('ob-kids').checked;
  const res = await bridge.updateSettings({ onboarded: true, level, kidsMode });
  if (!res?.ok) return;
  els.onboarding.hidden = true;
  animator.stop();
  motion.paused = false;
  handle(brain.completeOnboarding({ name, level: res.settings.level, kidsMode: res.settings.kidsMode, humor }));
  // A first tip, only if the person has not started talking to him yet.
  const before = brain.memory.data.interactions;
  setTimeout(() => {
    if (brain.memory.data.interactions === before && performance.now() > bubbleUntil) handle(brain.reply('help'));
  }, 6000);
});

// ---------------------------------------------------------------- settings

function radio(name, value) {
  const el = document.querySelector(`input[name="${name}"][value="${value}"]`);
  if (el) el.checked = true;
}

/** Uses the cloud voice when the person set up Azure (falls back to Windows' voice). */
function applyCloud() {
  voiceOut.remote = cloudInfo.azure && cloudInfo.use?.voice !== false && typeof bridge.speak === 'function' ? (line, turn, o) => bridge.speak(line, turn, o) : null;
  // main decides the voice service (Azure, Gemini, ElevenLabs or none) and how much one request carries
  bridge.voiceInfo?.().then((v) => {
    if (!v) return;
    voiceOut.farFirst = v.far !== false; // 5.17
    voiceOut.remote = ((v.sound ?? v.provider !== 'windows') || v.mine) && typeof bridge.speak === 'function' ? (line, turn, o) => bridge.speak(line, turn, o) : null;
    voiceOut.maxChunk = v.max || 1500;
    voiceOut.firstMax = v.first || 0; // 5.7: a short first piece on a slow local voice
  }).catch(() => {});
  if (cloudHearsNow()) voiceAvailable = true;
}

/** 5.16: which ear he hears with now, in his words. */
const EAR_NAMES = { chrome: 'أذن كروم: مجانية، بدون مفتاح، وتفهم العُماني', gemini: 'أذن Gemini: بمفتاحك المجاني', azure: 'أذن Azure: بمفتاحك', whisper: 'الأذن اللي على الجهاز (أبطأ وأضعف)' };
function onHearing(info) {
  const { type, ...h } = info;
  const was = hearInfo.now;
  hearInfo = h;
  if (h.now && h.now !== was) bridge.note?.(`hearing with: ${h.now}`);
  applyCloud();
  updateWake();
  renderHearing();
}
function renderHearing() {
  const el = $('hear-now');
  if (!el) return;
  const noChrome = !hearInfo.list?.some((e) => e.name === 'chrome' && (e.usable || e.ready));
  el.textContent = `يسمعك الحين بـ${EAR_NAMES[hearInfo.now] || '… ما فيه أذن جاهزة'}.${noChrome ? ' ثبّت متصفح Google Chrome فيسمعك أحسن ومجاناً.' : ''}`;
}

function renderCloud() {
  const s = cloudInfo;
  renderHearing();
  $('cl-claude-state').textContent = s.claude ? 'مضبوط ✓' : 'ما فيه مفتاح';
  $('cl-gemini-state').textContent = s.gemini ? 'مضبوط ✓' : 'ما فيه مفتاح';
  $('cl-gemini').value = '';
  $('cl-azure-state').textContent = s.azure ? `مضبوط ✓ (${s.azureRegion})` : 'ما فيه مفتاح';
  $('cl-region').value = s.azureRegion || '';
  if ($('cl-eleven-state')) { $('cl-eleven-state').textContent = s.eleven ? 'مضبوط ✓' : 'ما فيه مفتاح'; $('cl-eleven').value = ''; $('cl-eleven-voice').value = ''; }
  for (const id of ['groq', 'deepseek', 'kimi']) if ($(`cl-${id}-state`)) { $(`cl-${id}-state`).textContent = s[id] ? 'مضبوط ✓' : 'ما فيه مفتاح'; $(`cl-${id}`).value = ''; } // 4.4
  $('cl-use-hear').checked = s.use?.hear !== false;
  $('cl-use-voice').checked = s.use?.voice !== false;
  if ($('cl-use-brain')) $('cl-use-brain').checked = s.use?.brain !== false; // 5.6 Gemini as a mind
  $('cl-claude').value = '';
  $('cl-azure').value = '';
}

const CLOUD_ERRORS = {
  bad_claude_key: 'مفتاح Claude شكله غلط. لازم يبدأ بـ sk-ant-', bad_gemini_key: 'مفتاح Gemini شكله غلط. لازم يبدأ بـ AQ. أو AIza', bad_azure_key: 'مفتاح Azure شكله غلط (حروف وأرقام بس).', bad_audar_key: 'مفتاح Audar شكله غلط. لازم يبدأ بـ ak_',
  bad_region: 'اسم المنطقة غلط. مثال: uaenorth', bad_eleven_key: 'مفتاح ElevenLabs شكله غلط.', bad_eleven_voice: 'رقم صوت ElevenLabs غلط (حروف وأرقام بس).', bad_groq_key: 'مفتاح Groq شكله غلط. لازم يبدأ بـ gsk_', bad_deepseek_key: 'مفتاح DeepSeek شكله غلط. لازم يبدأ بـ sk-', bad_kimi_key: 'مفتاح Kimi شكله غلط. لازم يبدأ بـ sk-', encryption_unavailable: 'ويندوز ما سمح بتشفير المفاتيح على هالجهاز.',
};

async function saveCloud(patch) {
  if (!bridge.cloud) return;
  const r = await bridge.cloud.set(patch);
  if (r?.status) cloudInfo = r.status;
  applyCloud();
  renderCloud();
  $('cl-result').textContent = r?.ok ? 'انحفظ.' : (CLOUD_ERRORS[r?.error] || `ما انحفظ: ${r?.error}`);
  // (listening for «يا خلفون» is never switched on by itself: he is asked, offerListening)
  // 5.6: a Gemini key is a mind too: the smart mind switches on by itself (he can switch it off)
  if (r?.ok && patch?.geminiKey && cloudInfo?.gemini && brain?.memory.data.mind !== 'claude') await setMindSetting({ mind: 'claude' }).catch(() => {});
  else if (r?.ok) { await mind?.refresh?.().catch(() => {}); renderMind(); }
  return r?.ok;
}

/**
 * «يا خلفون» without a button is off until he says yes. Once an ear that needs nothing from him is there he is asked,
 * one time, at a quiet moment, and told what leaves the room. Without any ear he is told once what is missing.
 */
let noEarSince = 0;
function offerListening() {
  const d = brain.memory.data;
  noEarSince = !hearInfo.now && hearInfo.list?.length ? noEarSince || Date.now() : 0;
  const calm = d.onboarded && !panelsOpen() && !recorder.active && !haltedUi && !inSession() && !voiceOut.speaking && !gate.busy && !mind?.busy && !mind?.question
    && !brain.dictation && !game && !stepsDeck.active && !liveExplain.open && $('bubble-choices').hidden && performance.now() > bubbleUntil;
  if (!calm) return;
  if (noEarSince && Date.now() - noEarSince > 60000 && !d.noEarTold) {
    brain.memory.set({ noEarTold: true });
    showBubble('ما عندي أذن أسمعك فيها الحين. أحتاج إنترنت ومتصفح Google Chrome على الجهاز (مجاني، من google.com/chrome).', 'calm', true);
    return;
  }
  if (d.alwaysListen || d.listenAutoDone || !cloudHearsNow()) return;
  brain.memory.set({ listenAutoDone: true }); // asked, whatever he answers
  showBubble(`تبغاني أسمعك لما تنادي «يا خلفون» بدون زر؟ عشان أعرف إنك تناديني، أول كلمات كل جملة قريبة من المايك تروح لخدمة ${hearInfo.now === 'azure' ? 'Microsoft' : 'Google'}.`, 'thinking', true);
  showChoices(['نعم', 'لا'], (label) => {
    if (label !== 'نعم') { showBubble('تمام. إذا بغيته بعدين: الإعدادات، «استمع لندائي».', 'calm'); return; }
    brain.updateSettings({ alwaysListen: true });
    updateWake();
    $('st-listen').checked = true;
    showBubble('تمام، نادني «يا خلفون» وقول أمرك. تقدر تطفيه من الإعدادات.', 'happy');
  });
}

function openSettings(focus = null) {
  const d = brain.memory.data;
  renderCloud();
  renderMind();
  mind?.refresh().then(() => renderMind());
  $('st-name').value = d.name || '';
  radio('st-level', d.level || 1);
  radio('st-humor', d.humor);
  radio('st-motion', d.motion || 'normal');
  radio('st-title', d.teacherTitle ?? '');
  radio('st-class', d.classGender || 'mixed');
  radio('st-stage', d.stage || '');
  $('st-kids').checked = !!d.kidsMode;
  $('st-listen').checked = !!d.alwaysListen;
  $('st-session').checked = d.voiceSession !== false;
  $('st-windows').checked = d.walkOnWindows !== false;
  $('st-sounds').checked = d.sounds !== false;
  $('st-speak').checked = !!d.speak;
  renderBubbleSwitch();
  renderVoiceChoice();
  $('st-listen').disabled = !voiceAvailable;
  renderRemote();
  refreshMics();
  renderPhone();
  renderK3();
  refreshSetup().then(() => { if (focus === 'setup') $('su-title').scrollIntoView({ block: 'start', behavior: 'smooth' }); });
  renderLog();
  renderAliases();
  renderClassTools();
  closeCommand();
  hideGuide();
  els.settings.hidden = false;
  setInteractive(true);
  stepAsideFrom(els.settings);
}

/** Phrases the person taught («لما أقول ... يعني ...»), each with a ✕ to forget it. */
function renderAliases() {
  const list = $('st-aliases');
  list.textContent = '';
  const items = brain.taughtPhrases();
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'للحين ما علمتني شي. قول مثلاً: لما أقول صباحو يعني افتح المتصفح.';
    list.appendChild(li);
    return;
  }
  for (const { key, command } of items) {
    const li = document.createElement('li');
    const text = document.createElement('span');
    const k = document.createElement('b');
    k.textContent = `«${key}»`;
    text.append(k, ` ← ${command}`);
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'x';
    x.setAttribute('aria-label', `انسَ ${key}`);
    x.textContent = '✕';
    x.addEventListener('click', () => { brain.forgetPhrase(key); renderAliases(); });
    li.append(text, x);
    list.appendChild(li);
  }
}

/** The «آخر ما سويته» list in the settings panel. */
function renderLog() {
  const d = brain.memory.data;
  const log = $('st-log');
  log.textContent = '';
  const fmt = new Intl.DateTimeFormat('ar-OM', { hour: 'numeric', minute: '2-digit' });
  const entries = d.log.slice(-8).reverse();
  if (!entries.length) {
    const li = document.createElement('li');
    li.textContent = 'ما سويت شي للحين.';
    log.appendChild(li);
  }
  for (const entry of entries) {
    const li = document.createElement('li');
    li.textContent = `${fmt.format(new Date(entry.at))} — ${entry.summary || entry.action}${entry.ok ? '' : ' (ما زبطت)'}`;
    if (!entry.ok) li.className = 'bad';
    log.appendChild(li);
  }
}

/** Walks out from under a panel so he stays visible beside it. */
function stepAsideFrom(panel) {
  const r = panel.getBoundingClientRect();
  if (motion.x + CHAR_W < r.left || motion.x > r.right) return;
  const leftSpot = r.left - CHAR_W - 12;
  const rightSpot = r.right + 12;
  if (leftSpot >= 0) motion.walkTo(leftSpot, true);
  else if (rightSpot + CHAR_W <= window.innerWidth) motion.walkTo(rightSpot, true);
}

function closeSettings() { els.settings.hidden = true; }

// ------------------------------------------------- one-click setup (settings)

let setupStatus = null;
const fmtMB = (mb) => (mb >= 1000 ? `${toArabicDigits((mb / 1000).toFixed(1))} جيجا` : `${toArabicDigits(Math.max(1, Math.round(mb)))} ميجا`);

function fillSelect(sel, options, keep) {
  const prev = keep ? sel.value : null;
  sel.textContent = '';
  for (const [value, label] of options) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    sel.appendChild(opt);
  }
  if (prev && options.some(([v]) => v === prev)) sel.value = prev;
}

/** Fills the two setup cards from the main process's view of what is installed. */
async function refreshSetup() {
  if (!bridge.setup) { $('su-voice').closest('.setup').hidden = true; return; }
  try { setupStatus = await bridge.setup.status(); } catch { setupStatus = null; }
  if (!setupStatus) return;
  const busy = setupStatus.busy;
  const v = setupStatus.voice;
  const vState = $('su-voice-state');
  vState.textContent = v.available ? 'جاهز' : 'غير مركّب';
  vState.classList.toggle('ok', !!v.available);
  fillSelect($('su-voice-pack'), Object.entries(v.packs).map(([id, p]) => [id, `${p.label}${id === 'balanced' ? ' (ينصح به)' : ''}${p.mb ? ` · ${fmtMB(p.mb)}` : ' · موجود'}`]), true);
  if (!$('su-voice-pack').dataset.touched) $('su-voice-pack').value = 'balanced';
  $('su-voice-text').textContent = !v.supported
    ? 'التجهيز التلقائي للاستماع متوفر على ويندوز. على هذا الجهاز ركّب whisper.cpp يدوياً (انظر README).'
    : v.available
      ? 'اضغط الميكروفون أو Ctrl+Shift+Space وتكلم. تقدر تنزّل حجم أدق من هنا متى ما بغيت.'
      : 'ينزّل برنامج الاستماع ونموذجه مرة وحدة، وبعدها يشتغل دون إنترنت. «متوازن» يناسب أغلب الأجهزة، و«دقيق» أفهم للهجة لكنه أبطأ.';
  $('su-voice-go').textContent = v.available ? 'نزّل هذا الحجم' : 'جهّز الاستماع';
  $('su-voice-controls').hidden = !v.supported;
  for (const id of ['su-voice-go', 'su-voice-pack']) $(id).disabled = Boolean(busy);
}

function showSetupProgress(p) {
  const box = $('su-progress');
  box.hidden = false;
  const pct = p.total ? Math.min(100, Math.round((p.done / p.total) * 100)) : 0;
  $('su-bar').style.width = `${pct}%`;
  const what = 'الاستماع';
  $('su-progress-text').textContent = p.step === 'done'
    ? `خلص تنزيل ${what}، جاري التركيب...`
    : p.total
      ? `ينزّل ${what}: ${toArabicDigits(pct)}٪ (${fmtMB(p.done / 1e6)} من ${fmtMB(p.total / 1e6)})`
      : `ينزّل ${what}...`;
}

async function runSetup(kind, choice) {
  handle(brain.event('setup_start', { kind }));
  for (const id of ['su-voice-go', 'su-voice-pack']) $(id).disabled = true;
  showSetupProgress({ kind, step: 'start', done: 0, total: 0 });
  let res;
  try {
    res = await bridge.setup.voice(choice);
  } catch (err) {
    res = { ok: false, text: String(err?.message || err) };
  }
  $('su-progress').hidden = true;
  if (res?.ok) {
    sounds.effect('yay');
    handle(brain.event('setup_done', { kind, model: res.model }));
    brain.memory.log({ action: `setup_${kind}`, ok: true, summary: 'تجهيز الاستماع' });
  } else {
    handle(brain.event('setup_failed', { kind, reason: res?.text }));
    brain.memory.log({ action: `setup_${kind}`, ok: false, error: res?.error || null, summary: 'تجهيز الاستماع' });
  }
  renderLog();
  refreshSetup();
}

$('su-voice-pack').addEventListener('change', () => { $('su-voice-pack').dataset.touched = '1'; });
$('su-voice-go').addEventListener('click', () => runSetup('voice', $('su-voice-pack').value));
$('su-cancel').addEventListener('click', () => bridge.setup.cancel());

$('st-close').addEventListener('click', closeSettings);
$('st-name').addEventListener('change', () => brain.updateSettings({ name: $('st-name').value }));
// 3.24 how Khalfoun addresses the teacher and the class, and the stage (part of his persona; kept in main)
for (const [group, key] of [['st-title', 'teacherTitle'], ['st-class', 'classGender'], ['st-stage', 'stage']]) {
  for (const el of document.querySelectorAll(`input[name="${group}"]`)) {
    el.addEventListener('change', async () => {
      const res = await bridge.updateSettings({ [key]: el.value });
      if (res?.ok) handle(brain.updateSettings({ [key]: res.settings[key] }));
    });
  }
}
for (const el of document.querySelectorAll('input[name="st-humor"]')) {
  el.addEventListener('change', () => brain.updateSettings({ humor: Number(el.value) }));
}
for (const el of document.querySelectorAll('input[name="st-motion"]')) {
  el.addEventListener('change', () => { brain.updateSettings({ motion: el.value }); applyMotionLevel(el.value); });
}
for (const el of document.querySelectorAll('input[name="st-level"]')) {
  el.addEventListener('change', async () => {
    const res = await bridge.updateSettings({ level: Number(el.value) });
    if (res?.ok) handle(brain.updateSettings({ level: res.settings.level }));
    radio('st-level', brain.memory.data.level);
  });
}
$('st-kids').addEventListener('change', async () => {
  const want = $('st-kids').checked;
  const res = await bridge.updateSettings({ kidsMode: want });
  if (res?.ok) brain.updateSettings({ kidsMode: res.settings.kidsMode });
  $('st-kids').checked = !!brain.memory.data.kidsMode;
});
$('st-sounds').addEventListener('change', () => {
  brain.memory.set({ sounds: $('st-sounds').checked });
  sounds.setEnabled($('st-sounds').checked);
  if ($('st-sounds').checked) sounds.effect('ding');
});
$('cl-save').addEventListener('click', async () => {
  const patch = {};
  if ($('cl-claude').value.trim()) patch.claudeKey = $('cl-claude').value.trim();
  if ($('cl-gemini').value.trim()) patch.geminiKey = $('cl-gemini').value.trim();
  if ($('cl-azure').value.trim()) patch.azureKey = $('cl-azure').value.trim();
  if ($('cl-region').value.trim() !== (cloudInfo.azureRegion || '')) patch.azureRegion = $('cl-region').value.trim();
  if ($('cl-eleven')?.value.trim()) patch.elevenKey = $('cl-eleven').value.trim();
  if ($('cl-eleven-voice')?.value.trim()) patch.elevenVoice = $('cl-eleven-voice').value.trim();
  for (const id of ['groq', 'deepseek', 'kimi']) if ($(`cl-${id}`)?.value.trim()) patch[`${id}Key`] = $(`cl-${id}`).value.trim(); // 4.4
  if (!Object.keys(patch).length) { $('cl-result').textContent = 'ما فيه شي جديد.'; return; }
  if (await saveCloud(patch)) $('cl-test').click();
});
$('cl-test').addEventListener('click', async () => {
  if (!bridge.cloud) return;
  $('cl-result').textContent = 'أجرب المفاتيح...';
  const r = await bridge.cloud.test();
  const say = (x, name) => (!x ? '' : x.ok ? `${name}: يشتغل ✓${x.ms ? ` (${(x.ms / 1000).toFixed(1)} ث)` : ''}` : `${name}: ${{ bad_key: 'المفتاح غلط', no_credit: 'ما فيه رصيد', offline: 'ما فيه نت', timeout: 'تأخر', quota: 'خلص الحد المجاني لليوم', key_type: 'جوجل رفضت نوع المفتاح (مشكلة من جوجل)', api_disabled: 'خدمة Gemini مب مفعّلة في المشروع', region_blocked: 'جوجل ما تسمح بالخدمة من منطقتك' }[x.error] || x.error}`);
  $('cl-result').textContent = [say(r?.claude, 'Claude'), say(r?.gemini, 'Gemini'), say(r?.azure, 'Azure'), say(r?.groq, 'Groq'), say(r?.deepseek, 'DeepSeek'), say(r?.kimi, 'Kimi')].filter(Boolean).join(' · ') || 'حط مفتاح أول.';
});
$('cl-forget').addEventListener('click', async () => { await saveCloud({ claudeKey: '', geminiKey: '', azureKey: '', azureRegion: '', elevenKey: '', elevenVoice: '', groqKey: '', deepseekKey: '', kimiKey: '', hfToken: '', audarKey: '' }); renderAudarCloud(); });
// 4.8 «جيب المفتاح»: one button beside each key opens its page; Khalfoun catches the key when he copies it
const KEY_BOXES = { groq: 'cl-groq', gemini: 'cl-gemini', azure: 'cl-azure', eleven: 'cl-eleven', deepseek: 'cl-deepseek', kimi: 'cl-kimi', claude: 'cl-claude' };
for (const [id, box] of Object.entries(KEY_BOXES)) {
  const label = $(box)?.closest('label');
  if (!label || !bridge.cloud?.catchKey) continue;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ghost key-get'; b.dataset.key = id;
  b.textContent = `🔑 جيب مفتاح ${KEY_PAGES[id].name}${KEY_PAGES[id].free ? ' (مجاني)' : ''}`;
  b.addEventListener('click', async () => {
    const r = await bridge.cloud.catchKey(id);
    $('cl-result').textContent = r?.ok ? catchHint(id) : 'ما قدرت أفتح الصفحة.';
    if (r?.ok) showBubble(`فتحت لك صفحة ${KEY_PAGES[id].name}. انسخ المفتاح وأنا ألقطه 👌`, 'calm');
  });
  label.after(b);
}
const KEY_ERRORS = { bad_key: 'المفتاح ما اشتغل', no_credit: 'ما فيه رصيد', offline: 'ما فيه نت', timeout: 'تأخر', quota: 'خلص الحد المجاني لليوم' };
function keyCaught(ev) {
  const name = KEY_PAGES[ev.id]?.name || ev.id;
  if (ev.id === 'audar' && !ev.ok) { $('ac-status').textContent = ev.timeout ? 'ما وصلني مفتاح Audar. اضغط الزر مرة ثانية لما تكون جاهز.' : `لقطت المفتاح بس ما انحفظ: ${CLOUD_ERRORS[ev.error] || ev.error}`; return; } // 5.17
  if (ev.timeout) { $('cl-result').textContent = `ما وصلني مفتاح ${name}. اضغط الزر مرة ثانية لما تكون جاهز.`; return; }
  if (!ev.ok) { $('cl-result').textContent = `لقطت مفتاح ${name} بس ما انحفظ: ${CLOUD_ERRORS[ev.error] || ev.error}`; return; }
  if (ev.status) cloudInfo = ev.status;
  applyCloud(); renderCloud();
  if (ev.id === 'audar') { $('ac-steps').hidden = true; renderVoiceService(); } // 5.17: a third choice in «صوته»; his voice does not change by itself
  // 5.8: a Gemini key caught from the clipboard is a mind too (as when it is typed in): the smart mind switches on
  if (ev.id === 'gemini' && cloudInfo?.gemini && brain?.memory.data.mind !== 'claude') setMindSetting({ mind: 'claude' }).catch(() => {});
  const t = ev.test;
  const tail = !t ? '' : t.ok ? ' وجربته: يشتغل ✓' : ` بس ${KEY_ERRORS[t.error] || t.error}${ev.id === 'azure' ? ' (لو اخترت منطقة غير uaenorth اكتبها في «منطقة Azure»)' : ''}`;
  $('cl-result').textContent = `لقطت مفتاح ${name} (${ev.masked}) وحفظته مشفّر${tail}.`;
  showBubble(t?.ok === false ? `لقطت مفتاح ${name}، بس فيه مشكلة. شوف الإعدادات.` : `تمام! مفتاح ${name} صار عندي 🔑`, t?.ok === false ? 'calm' : 'happy');
}
for (const [id, key] of [['cl-use-hear', 'hear'], ['cl-use-voice', 'voice'], ['cl-use-brain', 'brain']]) {
  $(id)?.addEventListener('change', () => saveCloud({ use: { [key]: $(id).checked } }));
}
// 5.6: which Gemini model thinks for Khalfoun
$('gm-model')?.addEventListener('change', () => setMindSetting({ keyModels: { gemini: $('gm-model').value } }));

// ---------------------------------------------------------------- what Khalfoun has learned about him
const LEARNED_KIND = { word: 'كلمة', like: 'يحب', fix: 'تصحيح', fact: 'معلومة' };
async function renderLearned() {
  const list = $('learned-list');
  const r = await bridge.mind?.learned?.().catch(() => null);
  if (!r) { list.replaceChildren(); return; }
  const item = (label, text, id) => {
    const li = document.createElement('li');
    const tag = document.createElement('b'); tag.textContent = label;
    const span = document.createElement('span'); span.textContent = text;
    const del = document.createElement('button'); del.type = 'button'; del.className = 'icon-btn'; del.textContent = '✕'; del.setAttribute('aria-label', 'احذف');
    del.addEventListener('click', async () => { await bridge.mind.forget(id); renderLearned(); });
    li.append(tag, span, del);
    return li;
  };
  const rows = [
    ...r.habits.map((h) => item('أمر', `«${h.phrase}» (${h.count} مرات)`, h.id)),
    ...r.notes.map((n) => item(LEARNED_KIND[n.kind] || 'معلومة', n.text, n.id)),
  ];
  if (!rows.length) { const li = document.createElement('li'); li.className = 'fine'; li.textContent = 'لسا ما تعلم شي. استخدمه وهو يتعلمك.'; rows.push(li); }
  list.replaceChildren(...rows);
}
$('learned-box').addEventListener('toggle', () => { if ($('learned-box').open) renderLearned(); });

// ---------------------------------------------------------------- choosing his voice
// 5.17: عبدالله online (Edge), his voice of before without the internet, and Audar's cloud once his key is there
// (core/settings-trim.js); main keeps the rest as quiet fallbacks
let voiceSettings = {};
const VOICE_TRY = 'هلا والله يا شباب! اليوم عندنا مسألة حلوة. خمسة زائد سبعة، كم يطلع؟ لا تستعجلوا، فكروا شوي.';
function renderVoiceChoice() {
  $('voice-rate').value = String(brain.memory.data.voiceRate ?? -5);
  $('pron-row').hidden = !brain.memory.data.speak;
  renderVoiceService();
}
function renderVoiceService() {
  const p = settingsVoice(voiceSettings.voiceProvider);
  const audar = $('voice-provider').querySelector('option[value="audar"]');
  audar.hidden = audar.disabled = !cloudInfo?.audar && p !== 'audar';
  $('voice-provider').value = p;
  $('voice-note').textContent = p === 'offline' ? ''
    : !brain.memory.data.speak ? 'علّم على «خلفون يتكلم بصوت» فوق عشان تسمعه.'
    : cloudInfo?.use?.voice === false ? 'أصوات السحابة مقفلة تحت في «السحابة»، فيتكلم بصوته اللي بدون نت.'
      : p === 'edge' && !voiceOut.farReady ? 'عبدالله يحتاج إنترنت ومتصفح Edge اللي يجي مع ويندوز. لين يجهز، يتكلم بصوته اللي بدون نت.'
        : p === 'edge' ? 'كلامه يروح لمايكروسوفت تنطقه (ومعه اسم الطالب لو قاله). لو انقطع النت، يكمل بصوته اللي بدون نت.' : 'كلامه يروح لشركة Audar تنطقه (ومعه اسم الطالب لو قاله).';
  renderOffline();
  renderAudarCloud();
}
async function saveVoiceSettings(patch) {
  const r = await bridge.updateSettings?.(patch).catch(() => null);
  voiceSettings = { ...voiceSettings, ...(r?.settings || patch) };
  voiceOut.stop();
  applyCloud();
  renderVoiceService();
}
$('voice-provider')?.addEventListener('change', async () => { await saveVoiceSettings({ voiceProvider: $('voice-provider').value }); tryVoice(); });
let offlineTimer = null;
function playWav(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
  const a = new Audio(url);
  a.onended = () => URL.revokeObjectURL(url);
  a.play().catch(() => URL.revokeObjectURL(url));
}
/** «جرّب»: a class sentence in the voice he chose. */
async function tryVoice() {
  voiceOut.stop();
  const p = settingsVoice(voiceSettings.voiceProvider);
  if (p === 'edge') {
    if (!voiceOut.farReady) renderVoiceService(); // the note under it says what is missing
    else if (!voiceOut.enabled || !voiceOut.speak(VOICE_TRY)) voiceOut.far.speak(VOICE_TRY, {});
    return;
  }
  const status = p === 'audar' ? $('ac-status') : $('offline-status');
  if (p === 'audar') status.textContent = 'لحظة…';
  const r = await (p === 'audar' ? bridge.audarCloud?.preview($('ac-voice').value) : bridge.localVoice?.preview($('offline-voice').value))?.catch(() => null);
  if (r?.ok && r.audio) playWav(r.audio);
  if (p === 'audar') await renderAudarCloud();
  if (!r?.ok) status.textContent = p === 'audar' ? AUDAR_CLOUD_ERRORS[r?.error] || 'ما قدرت أجيب الصوت الحين.' : 'هالصوت ما نزل بعد على جهازك.';
}
$('voice-try')?.addEventListener('click', tryVoice);
// 3.25 «صوت خلفون»: the offline voice (main/voice/local-voice.js)
async function renderOffline() {
  const lv = bridge.localVoice;
  if (!lv || !$('offline-row')) return;
  const st = await lv.status().catch(() => null);
  if (!st) return;
  const bar = $('offline-progress');
  $('offline-install').hidden = st.installed || st.installing;
  $('offline-voice-wrap').hidden = !st.installed || settingsVoice(voiceSettings.voiceProvider) !== 'offline';
  bar.hidden = !st.installing;
  bar.value = st.progress || 0;
  $('offline-voice').value = st.voice || 'boy';
  $('offline-status').textContent = st.installed ? ''
    : st.installing ? `ينزل… ${Math.round((st.progress || 0) * 100)}٪`
      : `حوالي ${st.sizeMB} ميجا، مرة وحدة.${st.error ? ' ما كمل التنزيل آخر مرة، جرّب مرة ثانية.' : ''}`;
  clearTimeout(offlineTimer);
  if (st.installing) offlineTimer = setTimeout(renderOffline, 1000);
}
$('offline-install')?.addEventListener('click', async () => { await bridge.localVoice?.install().catch(() => null); renderOffline(); });
$('offline-voice')?.addEventListener('change', async () => { await saveVoiceSettings({ offlineVoice: $('offline-voice').value }); tryVoice(); });
bridge.localVoice?.onReady?.(() => { applyCloud(); renderOffline(); });
// Audar's cloud (core/audar-cloud.js): his key, a voice, what is left of the free credit
async function renderAudarCloud() {
  const ac = bridge.audarCloud;
  if (!ac || !$('ac-status')) return;
  const st = await ac.status().catch(() => null);
  if (!st) return;
  const sel = $('ac-voice');
  if (!sel.options.length) sel.replaceChildren(...st.voices.map((v) => new Option(v.label, v.id)));
  sel.value = st.voice;
  const p = settingsVoice(voiceSettings.voiceProvider);
  $('ac-voice-wrap').hidden = !st.key || p !== 'audar';
  $('ac-key').textContent = st.key ? '🔑 غيّر مفتاح Audar' : '🔑 جيب مفتاح Audar (مجاني)';
  $('ac-status').textContent = !st.key ? 'صوت أونلاين من شركة Audar، برصيد مجاني مرة وحدة. حط مفتاحك فيطلع لك خيار في «صوته».'
    : st.error ? AUDAR_CLOUD_ERRORS[st.error] || `ما قدرت أوصل لـ Audar الحين (${st.error}).`
      : `المفتاح شغّال ✓ ${st.credit}${p === 'audar' ? '' : ' اختره من «صوته» فوق.'}`;
}
$('ac-key')?.addEventListener('click', async () => {
  const r = await bridge.cloud?.catchKey('audar').catch(() => null);
  $('ac-steps').replaceChildren(...AUDAR_CLOUD_STEPS.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  $('ac-steps').hidden = !r?.ok;
  if (!r?.ok) $('ac-status').textContent = 'ما قدرت أفتح الصفحة.';
});
$('ac-voice')?.addEventListener('change', async () => { await saveVoiceSettings({ audarCloudVoice: $('ac-voice').value }); tryVoice(); });
$('voice-rate')?.addEventListener('change', async () => {
  const v = Number($('voice-rate').value);
  await bridge.updateSettings?.({ voiceRate: v });
  brain.memory.set({ voiceRate: v });
  voiceOut.speak('هلا! هذي سرعتي الجديدة.');
});
$('pron-say')?.addEventListener('click', () => {
  const t = $('pron-text').value.trim();
  if (!t) return;
  if (!voiceOut.speak(t)) showBubble('شغّل صوتي أول.', 'calm');
});

$('st-speak').addEventListener('change', () => {
  handle(brain.hear($('st-speak').checked ? 'تكلم' : 'لا تتكلم'));
  $('st-speak').checked = !!brain.memory.data.speak;
  renderVoiceService(); // 5.17: the note under his voice
});
// 5.8 the speech bubble: the settings box and the button beside the microphone
$('st-bubble')?.addEventListener('change', () => setBubbleHidden(!$('st-bubble').checked, { via: 'settings' }));
$('bubble-toggle')?.addEventListener('click', () => { toggleBubble('button'); els.input.focus(); armCommandTimeout(); });
$('st-windows').addEventListener('change', () => {
  brain.memory.set({ walkOnWindows: $('st-windows').checked });
  updateWindowWatch();
});
// ---------------------------------------------------------------- the presenter remote
let remoteKey = null;
let remoteLearning = null; // { stop() } while he presses the remote
function renderRemote(note) {
  const label = remoteKey ? remoteKeyLabel(remoteKey) : null;
  $('rm-state').textContent = remoteKey ? 'جاهز' : 'ما فيه';
  $('rm-forget').hidden = !remoteKey;
  $('rm-learn').textContent = remoteLearning ? '⏳ اضغط زر الريموت الحين…' : remoteKey ? '🎛️ غيّر زر الريموت' : '🎛️ علّم خلفون زر الريموت';
  if (note !== undefined) $('rm-result').textContent = note;
  else if (!remoteLearning) $('rm-result').textContent = label ? `الزر: ${label}. اضغطه في أي وقت وخلفون يسمعك.` : '';
}
const remoteKeyLabel = (accel) => accel.replace(/Ctrl/g, 'Ctrl').replace('PageDown', 'الصفحة التالية').replace('PageUp', 'الصفحة السابقة').replace('MediaPlayPause', 'زر التشغيل');
function learnRemote() {
  if (remoteLearning) { remoteLearning.stop('ألغيت.'); return; }
  bridge.remote?.pause(true);
  const onKey = async (e) => {
    e.preventDefault(); e.stopPropagation();
    const k = remoteKeyFrom(e);
    if (!k.ok) { if (k.why !== 'modifier') renderRemote(REMOTE_REFUSAL[k.why]); return; }
    window.removeEventListener('keydown', onKey, true);
    const r = await bridge.remote?.set(k.accel);
    if (r?.ok) {
      remoteKey = k.accel;
      done(`تمام! الزر «${k.label}» صار زر خلفون: اضغطه وخلفون يسمعك.${k.warn ? ` ملاحظة: ${k.warn}` : ''}`);
    } else done(r?.error === 'taken' ? 'هذا الزر ماخذه برنامج ثاني في جهازك. جرّب زر ثاني.' : 'ما قدرت آخذ هذا الزر. جرّب زر ثاني.');
  };
  const timer = setTimeout(() => done('ما وصلني شي من الريموت. تأكد إنه شغال وموصول، وجرّب مرة ثانية.'), 20000);
  function done(note) {
    clearTimeout(timer);
    window.removeEventListener('keydown', onKey, true);
    remoteLearning = null;
    bridge.remote?.pause(false);
    renderRemote(note);
  }
  remoteLearning = { stop: done };
  window.addEventListener('keydown', onKey, true);
  window.focus();
  renderRemote('اضغط الحين في الريموت الزر اللي تبغاه لخلفون (مثل زر بدء العرض). عندك ٢٠ ثانية.');
}
$('rm-learn').addEventListener('click', learnRemote);
$('ear-open').addEventListener('click', () => openEarTrainer());
$('rm-forget').addEventListener('click', async () => {
  const r = await bridge.remote?.set(null);
  if (r?.ok) { remoteKey = null; renderRemote('نسيت الزر.'); }
});

// ---------------------------------------------------------------- choosing the microphone
async function refreshMics() {
  const sel = $('mic-choice');
  let mics = [];
  try { mics = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications'); } catch { /* no devices */ }
  const want = brain.memory.data.micId || '';
  sel.replaceChildren(new Option('مايك الجهاز (الافتراضي)', ''), ...mics.map((d, i) => new Option(d.label || `مايك ${i + 1}`, d.deviceId)));
  sel.value = mics.some((d) => d.deviceId === want) ? want : '';
  preferredMicPresent = Boolean(want && mics.some((d) => d.deviceId === want));
  setMicChoice(preferredMicPresent ? want : '');
  if (preferredMicPresent && phoneState.streaming) onPhoneStatus(phoneState); // the wireless mic comes first
}
$('mic-choice').addEventListener('change', async () => {
  brain.updateSettings({ micId: $('mic-choice').value });
  await refreshMics();
  // listen again through the chosen microphone
  if (wake.active) { wake.stop(); updateWake(); }
  onPhoneStatus(phoneState);
});
navigator.mediaDevices?.addEventListener?.('devicechange', () => { refreshMics().then(() => { if (wake.active) { wake.stop(); updateWake(); } onPhoneStatus(phoneState); }); });

// ---------------------------------------------------------------- the phone page (QR code)
async function renderPhone(info) {
  if (info === undefined && !els.settings.hidden) info = await bridge.phone?.info?.().catch(() => null);
  if (info === undefined) return;
  const on = Boolean(info?.ok);
  $('phone-on').hidden = on;
  $('phone-off').hidden = !on;
  $('phone-unpair').hidden = !on;
  $('phone-box').hidden = !on;
  if (!on) return;
  if (info.qr) $('phone-qr').src = info.qr;
  $('phone-url').textContent = (info.urls || [info.url]).join('  ·  ');
  $('phone-state').textContent = phoneLive() ? '✓ التلفون هو المايك الحين' : phoneState.connected ? '✓ التلفون متصل (فعّل «استماع دائم» في التلفون، أو اضغط الزر فيه وتكلم)' : preferredMicPresent && phoneState.streaming ? 'المايك اللاسلكي هو الأول، والتلفون احتياط' : 'امسح الرمز بالتلفون…';
}
$('phone-on').addEventListener('click', async () => {
  $('phone-on').disabled = true;
  const r = await bridge.phone?.start?.().catch(() => null);
  $('phone-on').disabled = false;
  if (!r?.ok) { $('phone-state').textContent = r?.error === 'no_network' ? 'الجهاز مو متصل بشبكة. وصّله بنقطة اتصال التلفون وجرب.' : 'ما قدرت أشغّل مايك التلفون.'; $('phone-box').hidden = false; return; }
  await renderPhone(r);
  $('phone-box').scrollIntoView({ block: 'center', behavior: 'smooth' });
});
$('phone-off').addEventListener('click', async () => {
  await bridge.phone?.stop?.();
  onPhoneStatus({ connected: false, streaming: false });
  renderPhone({ ok: false });
});

$('st-listen').addEventListener('change', () => {
  brain.updateSettings({ alwaysListen: $('st-listen').checked });
  updateWake();
});
$('st-session').addEventListener('change', () => {
  brain.memory.set({ voiceSession: $('st-session').checked });
  if (!$('st-session').checked) endSession('off');
});
$('st-forget').addEventListener('click', async () => {
  // eslint-disable-next-line no-alert
  if (window.confirm('أنسى كل اللي تعلمته عنك؟ (الطلاب والجدول والدرجات والدفتر والكتب والروتينات والكلمات اللي علمتني إياها والإعدادات تبقى)')) {
    brain.memory.forget();
    lessons = null; // the cached lessons must not be written back
    closeSettings();
    // memory.json without it is saved first, then main forgets the rest: its notes, the long memory, the log, the older copies
    const ok = await bridge.saveMemory(brain.memory.data).then(() => bridge.mind?.forgetAll?.()).catch(() => false);
    showBubble(ok === false ? 'ما قدرت أمسح كل شي. سكّر خلفون وافتحه وجرّب مرة ثانية.' : 'نسيت كل اللي تعلمته عنك 👍 الطلاب والجدول والدرجات والدفتر والإعدادات باقية.', ok === false ? 'sorry' : 'calm', true);
  }
});
$('st-quit').addEventListener('click', () => bridge.quit());
$('ct-voicetest').addEventListener('click', () => openVoiceTest());
$('ct-guide').addEventListener('click', () => openGuide());
$('ct-reading').addEventListener('click', () => { closeSettings(); handle(brain.order('افتح اختبار القراءة')); });
$('ct-stars-reset').addEventListener('click', () => {
  // eslint-disable-next-line no-alert
  if (window.confirm('أصفّر نجوم الصف؟')) { brain.memory.set({ classStars: 0 }); renderClassTools(); }
});

function renderClassTools() {
  const stars = Number(brain.memory.data.classStars) || 0;
  $('ct-stars').textContent = toArabicDigits(stars);
  const next = STAR_STEPS.find((m) => m.at > stars);
  $('ct-next').textContent = next ? `(باقي ${toArabicDigits(next.at - stars)} على ${next.label})` : '(كل الجوايز مفتوحة)';
}

// ------------------------------------------------------------------ layout

function layout() {
  const x = motion.x;
  const y = motion.y;
  els.stage.style.transform = classMode
    ? `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${CLASS_SCALE})`
    : `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  const headY = classMode ? y - CHAR_H * (CLASS_SCALE - 1) : y;
  const heard = $('heard');
  if (!heard.hidden) {
    const w = heard.offsetWidth;
    heard.style.transform = `translate(${Math.min(Math.max(4, x + CHAR_W / 2 - w / 2), window.innerWidth - w - 4).toFixed(1)}px, ${Math.min(window.innerHeight - 30, y + CHAR_H + 2).toFixed(1)}px)`;
  }
  const cx = x + CHAR_W / 2;
  if (!els.ear.hidden) els.ear.style.transform = `translate(${(x + 6).toFixed(1)}px, ${(y + 100).toFixed(1)}px)`;
  if (!els.dictation.hidden) {
    const w = els.dictation.offsetWidth;
    els.dictation.style.transform = `translate(${Math.min(Math.max(4, x + CHAR_W / 2 - w / 2), window.innerWidth - w - 4).toFixed(1)}px, ${(y + CHAR_H - 28).toFixed(1)}px)`;
  }
  let top = headY + 4;
  if (!els.command.hidden) {
    const w = els.command.offsetWidth;
    const left = Math.min(Math.max(8, cx - w / 2), window.innerWidth - w - 8);
    top = Math.max(8, headY - els.command.offsetHeight + 6);
    els.command.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
  }
  if (!els.bubble.hidden) {
    const w = els.bubble.offsetWidth;
    const h = els.bubble.offsetHeight;
    // Keep clear of an open panel: the bubble stays on Khalfoun's side of it.
    const panel = !els.onboarding.hidden ? els.onboarding : !els.settings.hidden ? els.settings : !$('guide').hidden ? $('guide') : null;
    let maxRight = window.innerWidth - 8;
    if (panel) {
      const r = panel.getBoundingClientRect();
      if (cx < r.left) maxRight = Math.min(maxRight, r.left - 8);
    }
    const left = Math.min(Math.max(8, cx - w / 2), maxRight - w);
    const btop = Math.max(8, top - h - 14);
    els.bubble.style.transform = `translate(${left.toFixed(1)}px, ${btop.toFixed(1)}px)`;
    els.bubble.style.setProperty('--tail', `${Math.min(Math.max(22, cx - left), w - 22).toFixed(1)}px`);
  }
}

// -------------------------------------------------------------------- loop

let last = performance.now();
let nextFidget = 25;
let lastX = motion.x;

function frame(now) {
  const talking = performance.now() < bubbleUntil;
  // rests between drawings when nothing moves (frame-rate.js): kinder to a laptop's graphics all day
  const inside = document.body.classList.contains('living-card'); // 5.13: he is in the card, this body is hidden
  const gap = frameInterval({ inside, asleep: Boolean(brain?.emotions.asleep), mode: motion.mode, playing: Boolean(animator.playing), talking, busy: interactive || Boolean(effects.running) || recorder.active || !els.command.hidden, light: brain?.memory.data.motion === 'light' });
  if (gap && now - last < gap) { requestAnimationFrame(frame); return; }
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  motion.paused = talking || !els.command.hidden || panelsOpen() || recorder.active;

  const asleep = brain?.emotions.asleep;
  if (asleep && (motion.mode === 'idle' || motion.mode === 'focus')) motion.sleep();
  if (!asleep && motion.mode === 'sleep') motion.wake();

  for (const ev of motion.update(dt)) {
    if (!brain) continue;
    if (ev.type === 'hop') sounds.effect('boing');
    if (ev.type === 'landed' && ev.impact > 500) sounds.effect('thud');
    if (ev.type === 'slip') handle(brain.event('slip'));
    else if (ev.type === 'landed' && ev.impact > 500) handle(brain.event('dropped'));
    else if (ev.type === 'landed' && ev.onWindow && Math.random() < 0.35) handle(brain.event('hop_window'));
  }

  // occasional fidgets when nothing else is happening
  nextFidget -= dt;
  if (nextFidget <= 0) {
    const humor = brain?.memory.data.humor ?? 1;
    const fidgetK = { light: 2.2, normal: 1, lively: 0.7 }[brain?.memory.data.motion] || 1; // 3.26 «الحركة»
    nextFidget = ((humor === 2 ? 14 : humor === 1 ? 24 : 45) + Math.random() * 20) * fidgetK;
    if (brain && !asleep && !motion.focus && motion.mode === 'idle' && !talking && !animator.playing && !panelsOpen()) {
      animator.play(IDLE_ANIMS[Math.floor(Math.random() * IDLE_ANIMS.length)]);
    }
  }

  character.setVelocity(dt > 0 ? (motion.x - lastX) / dt : 0);
  lastX = motion.x;
  animator.setBase(motion.baseAnimation);
  if (motion.mode === 'walk' || motion.mode === 'run') character.setFacing(motion.facing);
  const freeBody = !animator.playing && motion.mode === 'idle';
  const pose = talkGestures.apply(animator.update(dt), dt, character.talkLevel, { free: freeBody, feeling: character.emotion?.emotion });
  if (!inside) character.render(dt, pose, { free: freeBody });
  layout();
  frameCount += 1;
  requestAnimationFrame(frame);
}

let frameCount = 0;
setInterval(() => { framesThisSecond = frameCount; frameCount = 0; }, 1000);

window.addEventListener('resize', () => { motion.setArea(workArea()); applyWindows(); });

// ------------------------------------------------------------------- start

async function start() {
  const loaded = await bridge.loadState();
  voiceAvailable = !!loaded?.voice?.available;
  cloudInfo = loaded?.cloud || cloudInfo;
  if (loaded?.hear) hearInfo = loaded.hear;
  applyCloud();
  renderCloud();
  remoteKey = loaded?.settings?.remoteKey || null;
  voiceSettings = { voiceProvider: loaded?.settings?.voiceProvider, geminiVoice: loaded?.settings?.geminiVoice, voiceStyle: loaded?.settings?.voiceStyle, voiceMood: loaded?.settings?.voiceMood };
  const memoryData = { ...(loaded?.memory || {}), ...(loaded?.settings || {}) };
  let saveTimer = null;
  brain = new Brain({
    memoryData,
    onMemoryChange: (data) => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => bridge.saveMemory(data), 700);
    },
  });

  // 5.13: the orders he taught on his other PC, through his OneDrive (each step is checked again before it is done)
  bridge.learn?.orders?.().then((theirs) => {
    const own = brain.memory.data.orders || []; const have = new Set(own.map((o) => o.key));
    const more = (Array.isArray(theirs) ? theirs : []).filter((o) => typeof o?.key === 'string' && Array.isArray(o.parts) && Array.isArray(o.steps) && !have.has(o.key));
    if (more.length) brain.memory.set({ orders: [...more, ...own].slice(-200) });
  }).catch(() => {});
  voiceOut.setEnabled(!!brain.memory.data.speak);
  setBubbleHidden(brain.memory.data.bubbleOff === true, { persist: false, via: 'start' }); // 5.8: kept across restarts
  character.use(avatarWanted(brain.memory.data));
  applyMotionLevel(brain.memory.data.motion);
  useSafeColors(brain.memory.data.safeColors !== false);
  applyMathPrefs();
  lessonBoard?.loadMemory();
  mind = new MindClient({
    bridge, brain, ink, character, animator, sounds, voiceOut, showBubble, handsSteps: (p) => safety.steps(p), screenFx, effects, pickWithCamera, stepsDeck, docView, graphPanel, setStatus: (st) => setStatus(st), metric: (k, ms) => noteMetric(k, ms), toInbox: (it) => toInbox(it), exportWeeklyReport: () => exportWeeklyReport(), quizResults: () => gameShow.open ? gameShow.partial?.() || lastQuizResults : lastQuizResults, questionBoard, signs, playMove: (n) => animator.play(n), board: lessonBoard, solidView, planeView, bookPlane, liveExplain, bodyMath, livingBody, onScreen: (p) => screenUi.command(p), screenClear: () => screenUi.clear(), heard: (t) => { if (t.trim()) mindAnswered(); screenUi.heard?.(t); }, body: bodyLanguage, lessons: mathsLessons,
    recorderActive: () => recorder.active,
    localHear: (cmd, o = {}) => {
      // Claude's «classroom» tool is for the games and class tools only: opening a program or a
      // file, typing or searching are Claude's own tools (seen: «افتح الـ PDF مع الصف العاشر»
      // went to «open an installed program» and Claude said it was done).
      if (o.onlyClassroom) {
        const intent = recognize(cmd)?.intent;
        if (GENERIC_INTENTS.has(intent)) return { situation: 'not_classroom' };
      }
      const r = brain.hear(cmd);
      if (o.onlyClassroom && r?.action && GENERIC_ACTIONS.has(r.action.type)) return { situation: 'not_classroom' };
      if (r && r.situation !== 'not_understood') {
        const prevJob = ownJob;
        ownJob = gate.active?.id ?? null;
        try { handle(r); } finally { ownJob = prevJob; }
      }
      return r;
    },
    note: (t) => bridge.note?.(t),
    colorHex: (c) => hexOf(c),
    showChoices, hideChoices,
    onSetup: (e) => renderMind(e),
    periodNow,
    serious: seriousNow,
    onJoke: () => roomLoop.policy.joke(Date.now()),
    // 3.38 وقت الانتظار: after his question to the class, a thinking look while they think
    onClassQuestion: (q) => {
      const ms = waitTimeMs(q, { grade: Number(String(periodNow()).match(/\d+/)?.[0]) || 0 });
      const show = () => { if (voiceOut.speaking) { setTimeout(show, 250); return; } character.setEmotion({ emotion: 'focused', intensity: 1 }); animator.play('think'); setTimeout(() => { if (animator.playing === 'think') animator.stop(); if (!voiceOut.speaking) character.setEmotion({ emotion: 'calm', intensity: 1 }); }, ms); };
      setTimeout(show, 300);
      bridge.note?.(`wait time ${ms} ms`);
    },
    humorCap: () => roomHumorCap,
    lessonText: () => [lessonMem().forClaude(periodNow()), lessonBoard?.results.forClaude()].filter(Boolean).join(' | '),
    onTool: (name, input) => {
      mind.lastAct = Date.now(); ownOpenAt = Date.now(); mindAnswered();
      // what Claude did in the lesson is remembered too
      if (name === 'math' && input?.expr) remember('topic', `${{ solve: 'حل', factor: 'تحليل', simplify: 'تبسيط', inequality: 'متباينة', system: 'نظام', derivative: 'اشتقاق', integral: 'تكامل', check: 'تحقق', evaluate: 'حساب' }[input.task] || 'حل'} ${input.expr}`);
      else if (name === 'graph' && input?.functions?.length) remember('topic', `رسم ${input.functions.map((f) => f.expr).join(' و ')}`);
      else if (name === 'steps' && input?.title) remember('topic', input.title);
      else if (name === 'geometry') remember('topic', `هندسة: ${{ triangle: 'مثلث', circle: 'دائرة', rectangle: 'مستطيل' }[input?.shape] || 'شكل'}`);
      else if (name === 'quiz_make' && input?.title) remember('topic', `مسابقة: ${input.title}`);
      else if (name === 'lesson_prep' && input?.title) remember('topic', `تحضير: ${input.title}`);
      if (['click', 'drag', 'scroll', 'move_mouse'].includes(name) && !ink.pen) setInteractive(false);
    },
  });
  setTimeout(() => bookTalk.warm(), 12000); // 5.13: the words of the 115 lessons, long before his first question
  screenUi.start(); // 3.20: the screen state, «هذا» and the proactive gate
  if (bridge.mind) mind.refresh().then(() => renderMind());
  // he chose Claude and it is not ready (the login could not be checked at the start, it was fixed elsewhere): looked at again in a while
  if (bridge.mind) setInterval(() => { if (mind.info.on && !mind.on) mind.refresh(); }, 5 * 60000);
  bridge.onEvent((ev) => {
    switch (ev?.type) {
      case 'notice': if (ev.text) showBubble(String(ev.text).slice(0, 400), 'calm', true, 0, ev.force === true); break;
      // 5.9: the lesson he studied is ready (said politely: never over a reply or the teacher)
      case 'study': if (ev.text) { const t = String(ev.text).slice(0, 300); showBubble(t, 'calm', true); voiceOut.speak(t, { priority: 'polite' }); } break;
      case 'save-now': clearTimeout(saveTimer); bridge.saveMemory(brain.memory.data); break; // he is being closed
      case 'reminder': sounds.effect('chime'); handle(politely(brain.event('reminder_fire', { note: ev.note }))); motion.come(); break;
      case 'open-command': openCommand(); break;
      case 'ptt': listen(); break;
      case 'open-settings': openSettings(); break;
      case 'come': handle(brain.order('تعال')); break;
      case 'mind': mind?.onEvent(ev.data); break;
      case 'mind_ui': mind?.onUi(ev.data); break;
      case 'windows': lastWindows = Array.isArray(ev.list) ? ev.list : []; applyWindows(); noticeWindows(lastWindows); break;
      case 'download': if (!panelsOpen()) handle(politely(brain.event('download_new', { name: ev.name, kind: ev.kind }))); break;
      case 'resume':
        handle(brain.event('resume')); motion.come();
        // after sleep the microphone stream is often dead: listening starts again fresh
        if (wake.active) { wake.stop(); updateWake(); }
        break;
      case 'tool-closed': handle(brain.event('tool_closed', { tool: ev.tool })); break;
      case 'tool-busy': handle(brain.event('tool_busy', { tool: ev.tool, mode: ev.mode })); break;
      case 'tool-done': handle(brain.event('tool_done', { tool: ev.tool, mode: ev.mode, ok: !!ev.ok })); break;
      case 'tool-event': handle(brain.event('tool_event', { tool: ev.tool, what: ev.what, count: ev.count })); break;
      case 'setup-progress': showSetupProgress(ev); break;
      case 'voice-ready':
        voiceAvailable = !!ev.available || cloudHearsNow(); // (the pack for the PC's own hearing failed: Chrome still hears)
        $('st-listen').disabled = !voiceAvailable;
        updateWake();
        break;
      case 'ear-progress': earTrainer.progress(ev); break;
      case 'phone-status': onPhoneStatus(ev); break;
      case 'phone-audio': onPhoneAudio(ev.pcm); break;
      case 'phone-say': onPhoneSay(ev.wav); break;
      case 'phone-cmd': onPhoneCommand(ev.name); break;
      case 'phone-whisper': hear(String(ev.text || ''), { typed: true, silent: true }); break;
      case 'phone-photo': onPhonePhoto(ev.purpose, ev.photo); break;
      case 'steps-key': if (ev.dir === 'back') stepsDeck.back(); else stepsDeck.next(); break;
      case 'board-move': lessonBoard?.setMoving(!lessonBoard.moving); break;
      case 'soft-confirm': safety.soft(ev); break;
      case 'inbox-act': onInboxAct(ev); break;
      case 'phone-moved': showBubble('الجوال اتصل من شبكة جديدة 📱 لو مب جوالك: فك الربط من الإعدادات.', 'happy'); break;
      case 'phone-intruder': showBubble('جهاز ثاني حاول يتصل بخلفون من رمز الجوال، وما خليته 🛡️ (لو هو جوالك الجديد: فك الربط من الإعدادات وامسح الرمز من جديد)', 'happy'); break;
      case 'live': if (ev.kind === 'start') startLive('phone'); else if (livePick.source === 'phone') livePick.close(); break;
      case 'stt-partial': if (ev.text) onLiveWords(String(ev.text)); break;
      case 'hear': onHearing(ev); break; // 5.16: which ear he hears with now
      case 'hands-at': safety.clearOf(ev.x, ev.y); break;
      case 'plan-step': ownOpenAt = Date.now(); quickDoor.step(ev); break;
      case 'mind-acts': mindActs?.(ev.ms); break;
      // 4.7: the teacher took the mouse while Khalfoun was using it: he stops and says so
      case 'cloud-key': keyCaught(ev); break; // 4.8
      case 'edge-voice': voiceOut.far?.event(ev.e); break; // 5.17
      case 'motions-progress': if ($('k3-motions-note')) $('k3-motions-note').textContent = `أحوّل الحركات لجسمي… ${ev.done} من ${ev.total}`; break; // 5.0
      // 5.12 «يتأكد بعينه»: he did it, looked, and did not see it happen: he says so plainly
      case 'verify-miss':
        if (ev.why === 'not_typed') showBubble('كتبت، بس ما شفت الكلام ظهر في الصفحة 👀 تأكد إن المؤشر في المكان الصح، وقول لي أعيدها.', 'sorry');
        else if (ev.why === 'not_opened') showBubble(`للحين ما شفت ${ev.name ? `«${String(ev.name).slice(0, 40)}»` : 'البرنامج'} انفتح 👀 بعض البرامج تتأخر، فانتظر شوي قبل لا تقول «افتح» مرة ثانية.`, 'sorry');
        break;
      case 'hands-stop':
        // 5.13: Esc twice while the mind works (the pilot's own steps see it by themselves)
        if (ev.why === 'esc' && mind?.busy) { if (gate.busy) gate.cancel('esc'); else mind.stopNow?.(); showBubble('وقفت 👍', 'calm'); }
        if (ev.why === 'teacher_mouse') { safety.steps(null); showBubble('حسيت إنك مسكت الماوس، فوقفت ✋ قول لي لو تبيني أكمل.', 'calm'); }
        break;
      case 'emergency': setHalted(Boolean(ev.on)); break;
      case 'wake-limit':
        showBubble(`خلص وقت سماع «يا خلفون» لليوم. ${fallbackHint()}، وبكرة يرجع السماع.`, 'sorry', true);
        break;
      default: break;
    }
  });

  setInterval(() => {
    if (!mind?.busy && !gate.busy) handle(politely(brain.duties())); // the class that is near, a dictation left on: in a session too
    if (mayChat()) handle(onlyShown(brain.chatter()));
  }, 4000);
  // Habits the person agreed to («كل يوم افتح لي...»), checked now and every ten minutes.
  const runRoutines = () => { if (brain.memory.data.onboarded) for (const action of brain.dueRoutines()) runAction(action); };
  setTimeout(runRoutines, 8000);
  setInterval(runRoutines, 10 * 60 * 1000);
  setInterval(offerListening, 5000);
  // Dress for today's occasion, and check again every hour.
  let dressedFor;
  const dressForToday = () => {
    const occ = brain.currentOccasion();
    const id = occ?.id ?? null;
    if (id === dressedFor) return; // keep an outfit the person picked until the occasion changes
    dressedFor = id;
    character.setCostume(occ?.costume ?? null);
  };
  dressForToday();
  setInterval(dressForToday, 60 * 60 * 1000);
  requestAnimationFrame(frame);

  if (isPreview) {
    const { createPreviewDesktop } = await import('./preview-desktop.js');
    preview = createPreviewDesktop(document.body, (list) => { lastWindows = list; applyWindows(); noticeWindows(list); });
  }
  sounds.setEnabled(brain.memory.data.sounds !== false);
  updateWake();
  loadEar(); // Khalfoun's own ear, if one has been trained for this teacher
  refreshMics(); // a wireless microphone he chose comes first
  updateWindowWatch();
  if (!brain.memory.data.onboarded) startOnboarding();
  else handle(brain.start());
  // Khalfoun 3: the status dot on him, and the lesson brought back after a crash or a restart
  if (els.stage && !els.stage.querySelector('.status-dot')) { const dot = document.createElement('i'); dot.className = 'status-dot'; dot.dataset.s = 'idle'; els.stage.append(dot); }
  restoreLesson().catch(() => {});
  // like a person who remembers: «هلا! آخر مرة وقفنا عند…» (a quiet bubble, once at start)
  setTimeout(() => {
    try {
      const lm = lessonMem(); lm.tick();
      const last = lm.last();
      if (last && brain.memory.data.onboarded !== false && new Date(last.start).toDateString() !== new Date().toDateString()) {
        const name = brain.memory.data.name ? ` ${brain.memory.data.name}` : '';
        showBubble(`هلا${name}! ${lm.whereWeStopped(periodNow())} تبي نكمل من هناك؟`, 'happy', true);
      }
    } catch { /* never in the way */ }
  }, 7000);

  // Hooks for automated UI tests and debugging.
  window.__khalfoun = { brain, motion, animator, character, hear, handle, openCommand, bridge, showBubble, sounds, wake, updateWake, updateWindowWatch, effects, ink, startSession, endSession, onWakeSentence, get inSession() { return inSession(); }, wheel, raceBoard, noise, cameraPanel, gameShow, get lastQuizResults() { return lastQuizResults; }, voiceTest, get classMode() { return classMode; }, get preview() { return preview; }, get lastReply() { return lastReply; }, recentSituations, get game() { return game; }, noticeWindows, desktop, voiceOut, get mind() { return mind; }, renderMind, screenFx, cameraPick, pickWithCamera, stepsDeck, docView, graphPanel, showBubble, voiceOut, onPhoneCommand, onPhonePhoto, get phoneMuted() { return phoneMuted; }, get bubbleHidden() { return bubbleHidden; }, showChoices, get ear() { return ear; }, get earError() { return earError; }, onPhoneStatus, onPhoneAudio, onPhoneSay, get phoneLive() { return phoneLive(); }, loadEar, onEarAudio, earTrainer, endFollow: () => { followUntil = 0; }, safety, questionBoard, pickQuestion, signs, moveFromWords, effects, livePick, startLive, pronFix, setHalted, get haltedUi() { return haltedUi; }, turn, loadVad, setFx, smartUndo, lessonSnapshot, restoreLesson, setStatus, board: lessonBoard, solidView, planeView, bookPlane, liveExplain, bodyMath, screenUi, lessons: mathsLessons, bodyLanguage, get statusNow() { return statusNow; } };
  document.documentElement.dataset.ready = '1';
}

start().catch((err) => {
  console.error('Khalfoun failed to start', err);
  document.documentElement.dataset.ready = 'error';
});
