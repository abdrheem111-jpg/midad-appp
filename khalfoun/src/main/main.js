// Khalfoun desktop app (Electron main process).
// A transparent, always-on-top, click-through window covers the work area;
// only Khalfoun and his panels catch the mouse. The page is served from a
// private app:// protocol, sandboxed, and can reach the system only through
// the small API in preload.cjs. Every action is validated and permission-checked
// again here.

import { watchPage } from './page-trouble.js';
import { createUpdater, readyText } from './updater.js';
import {
  app, BrowserWindow, ipcMain, protocol, screen, shell, clipboard, desktopCapturer, Tray, Menu,
  nativeImage, globalShortcut, dialog, Notification, session, net, powerMonitor, safeStorage,
} from 'electron';
import { readFile, readdir, mkdtemp, writeFile, mkdir, stat, rm, rename } from 'node:fs/promises';
import { watch as watchFolder, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, extname, normalize, relative, sep, basename } from 'node:path';
import { tmpdir, cpus, hostname, setPriority, constants as osConstants } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { JsonStore } from './storage.js';
import { createPlatform } from './actions/platform.js';
import { createExecutor } from './actions/index.js';
import { createVerifier } from './actions/verify.js';
import { HandsGuard } from '../core/hands-guard.js';
import { findWhisper, transcribe, wavSeconds } from './stt.js';
import { findServer, createWhisperServer } from './whisper-server.js';
import { TASK_MODES, notebookTask, cleanTaskReply } from '../core/notebook-tasks.js';
import { transcribeAzure, sampleAzure, verifyAzure, ClaudeAgent, GeminiAgent } from './cloud.js';
import { CloudSecrets, DEFAULT_CLOUD } from './secrets.js';
import { WindowWatcher } from './windows-watcher.js';
import { ReminderScheduler } from './reminders.js';
import { writeIntoLatestPdf } from './actions/pdf.js';
import { LEVEL_INFO } from '../core/permissions.js';
import { DiagLog } from './diag.js';
import { ocrImage } from './ocr.js';
import { findOnScreen } from '../core/screen-find.js';
import { createClaudeMind } from './brain/index.js';
import { createChatGptBrain } from './brain/chatgpt-brain.js';
import { createLocalBrain } from './brain/local-brain.js';
import { createKeyBrain, KEY_MINDS, checkKey } from './brain/key-brains.js';
import { createGeminiBrain, GEMINI } from './brain/gemini-brain.js';
import { LatencyMeter } from '../core/latency.js';
import { createMathEngine } from './math/engine.js';
import { createStreamSession } from './stream-stt.js';
import WebSocket, { WebSocketServer } from 'ws';
import { createEars } from './ears/index.js'; // 5.16: the free ears, best first
import { createChromeEar } from './ears/chrome-ear.js';
import { createGeminiEar } from './ears/gemini-ear.js';
import { EAR_WORDS } from '../core/ear-words.js';
import { encodeWav } from '../renderer/wav.js';
import { weeklyReport } from '../core/report.js';
import { Inbox } from '../core/inbox.js';
import { buildXlsx } from './office/xlsx.js';
import { buildDocx } from './office/docx.js';
import { describeAction } from '../core/permissions.js';
import { migrateFromV2, sharedDirs, v2Dir } from './migrate.js';
import { claudeExePath } from './brain/claude-setup.js';
import { otherWindows, parseWindows } from './brain/tools.js';
import { sensitiveRects } from '../core/privacy.js';
import { FG_SCRIPT } from './foreground-script.js';
import { REMOTE_ACCEL } from '../core/remote-keys.js';
import { EAR_KINDS, EAR_VOICES, earTtsPlan, earModeFor } from '../core/ear-plan.js';
import { createPhoneMic } from './phone-mic.js';
import { VOICE_IDS } from '../core/speech-text.js';
import { createVoiceRouter, PROVIDERS as VOICE_PROVIDERS, GEMINI_VOICE_IDS } from './voice/providers.js';
import { VOICE_MOODS } from '../core/prosody.js';
import { KEY_PAGES, CATCH_MS, CATCH_EVERY_MS, catchKey, maskKey } from '../core/key-links.js';
import { CLIP_ELEVEN_VOICE } from '../core/voice-preset.js';
import { createMotionLibrary } from './motions.js';
import { VoiceCache, COMMON_PHRASES } from './voice/cache.js';
import { openPhraseMemory } from './voice/phrase-memory.js';
import { createMyVoice, placeWorker } from './voice/my-voice.js';
import { createVoicePrint } from './voice/voice-print-model.js';
import { createEarBench } from './voice/ear-bench-run.js';
import { createRoomEar } from './voice/room-ear-model.js';
import { createLocalVoice, LOCAL_VOICE_IDS } from './voice/local-voice.js';
import { createAudarVoice } from './voice/audar-voice.js';
import { audarBalance } from './voice/audar-cloud.js';
import { createEdgeVoice } from './voice/edge-voice.js';
import { edgeRate } from '../core/edge-voices.js';
import { AUDAR_CLOUD_VOICE_IDS, AUDAR_CLOUD_VOICES, audarCloudVoice, creditLine } from '../core/audar-cloud.js';
import { SETTINGS_VOICE_PROVIDERS, trimSettings } from '../core/settings-trim.js';
import { HF_PAGES, catchHfToken } from '../core/audar-voice.js';
import { bmpFromBgra } from './brain/bmp.js';
import { buildCorpus } from '../core/voice-corpus.js';
import { prepareForTTS } from '../core/voice-text.js';
// The voice he chose first, then the others as fallbacks (a region may not offer one).
import { request as httpsRequest } from 'node:https';
import selfsigned from 'selfsigned';
import QRCode from 'qrcode';
import { Notebook } from '../core/notebook.js';
import { OfficeHost } from './office/office-host.js';
import { createOfficeActions } from './office/index.js';
import { createHider, CAPTURE_HIDE_MODES } from './capture-hide.js';
import { cleanPresent, spokenText, frontLines } from '../core/present.js';
import { composePrompt, extractJson, cleanPlan, KINDS } from '../core/office-plan.js';
const KIND_SET = new Set(Object.keys(KINDS));
import { PARTIAL_DOWNLOAD, downloadKind } from '../core/desktop.js';
import {
  setupVoice, setupErrorText, packSizeMB, VOICE_PACKS, WHISPER_PROGRAM, WHISPER_MODELS,
} from './setup.js';
import { EMBED_MODEL, setupEmbedModel, embedModelReady } from './setup.js';
import { openMemoryDb } from './memory-db.js';
import { registerMemoryIpc } from './memory-ipc.js';
import { createBookStore } from './books/book-store.js';
import { createVoicePress } from './ui-voice.js';
import { createPilot, parseFront } from './actions/pilot.js';
import { createLiveEye } from './live-eye.js';
import { registerPilotIpc } from './pilot-ipc.js';
import { registerBooksIpc } from './books/books-ipc.js';
import { Embedder } from './embedder.js';
import { mindContext } from '../core/mind-context.js';
import { summaryPrompt } from '../core/lesson-summary.js';
import { DAY_NAMES, classTime } from '../core/schedule.js';
import { createStudy } from './study/study.js';
import { createHash } from 'node:crypto';
import { normalize as plainArabic } from '../core/arabic.js';
import { createLearner } from './learn/learner.js'; // 5.13 «يتعلم من استعمالك»
import { createCloudCopy, oneDriveFolder } from './learn/cloud-copy.js';
import { LESSON_ANSWERS } from '../core/lesson-answers.js';
import { parseStudyCommand } from '../core/study-pack.js';
import { voiceChunks } from '../core/voice-text.js';
import { teacherMath } from '../core/teacher-math.js';
import { speechHygiene } from '../core/style-guard.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ORIGIN = 'app://khalfoun';
// (checks on a machine with no graphics chip, in a test folder only: his living body may be drawn by the processor)
const START_URL = `${ORIGIN}/src/renderer/index.html${process.env.KHALFOUN_USER_DATA && process.env.KHALFOUN_SOFTGL === '1' ? '?softlive=1' : ''}`;
const SMOKE = process.env.KHALFOUN_SMOKE === '1';
// The maths whiteboard «مِداد» ships next to Khalfoun: the repository root when run from
// the code, resources/midad in the installed app (see "extraResources" in package.json).
const MIDAD_ROOT = app.isPackaged ? join(process.resourcesPath, 'midad') : join(ROOT, '..');
const MIDAD_ALLOWED = ['index.html', 'manifest.webmanifest', `js${sep}`, `css${sep}`, `assets${sep}`];
const MIME = {
  '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
  '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm',
};
// The ear's WebAssembly runtime: exactly these three files of onnxruntime-web, nothing else of node_modules.
const ORT_FILES = new Set(['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'].map((f) => join('node_modules', 'onnxruntime-web', 'dist', f)));
const DEFAULT_SETTINGS = { onboarded: false, level: 0, kidsMode: false };
// Khalfoun 3.1: the teacher asked for commands to be done at once (full level, no confirmations)
const DIRECT_VERSION = 1;

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// Khalfoun lives in a transparent, click-through window that Windows can wrongly
// treat as hidden or covered; Chromium would then pause his drawing and slow his
// timers (empty speech bubbles, frozen moves). Keep him always running.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,IntensiveWakeUpThrottling');

// Khalfoun 3 has its own folder (%APPDATA%\Khalfoun3) so Khalfoun 2 stays installed and untouched.
app.setName('Khalfoun3');
app.setAppUserModelId?.('om.khalfoun.desktop3'); // the installer's appId: without it Windows may not show his notifications
if (process.env.KHALFOUN_USER_DATA) app.setPath('userData', process.env.KHALFOUN_USER_DATA);
// First run: copy the teacher's data from Khalfoun 2 (before Chromium reads "Local State").
// a VRM is a binary glTF: the file starts with «glTF», version 2
const AVATAR_MAX_BYTES = 80 * 1024 * 1024;
const isGlb = (b) => b?.length > 20 && b[0] === 0x67 && b[1] === 0x6c && b[2] === 0x54 && b[3] === 0x46 && b[4] === 2;
const migration = process.env.KHALFOUN_USER_DATA && !process.env.KHALFOUN_MIGRATE_TEST ? { done: false, reason: 'test_folder' } : (() => { try { return migrateFromV2(app.getPath('userData')); } catch (err) { return { done: false, reason: String(err?.message || err) }; } })();

let win = null;
let tray = null;
let updates = null; // 3.21: self-updating from the project's releases (installed copies only)
let settingsStore = null; // for the tray's switch of the update check
let settings = { ...DEFAULT_SETTINGS };
let voice = null; // the speaking-voice router (main/voice/providers.js)
let voicePrint = null; // 3.39 «بصمة صوتك» (main/voice/voice-print-model.js)
let myVoice = null; // «صوتي»: his own voice made on this PC (main/voice/my-voice.js)
let edgeFollows = () => {}; // 5.17: opens or closes the online voice after a change in settings
let edgeVoice = null; // 5.17: the online voice in the Edge on this PC (main/voice/edge-voice.js)
let audarVoice = null; // 5.2 trial: the Audar Gulf voice made on this PC (main/voice/audar-voice.js)
let whisper = { available: false, bin: null, model: null, wakeModel: null };
// 3.32: whisper-server keeps the speech model in memory (whisper-cli stays the fallback)
let whisperServer = null;
// 5.16: the accurate model needs a strong computer (44 s a sentence on 4 processors, measured), so it is
// timed once on a second of quiet; until it proves quick, and if it does not, the small one hears.
const STRONG_OK_MS = 6000;
let strongEar = 'unknown'; // unknown | quick | slow
const hasStrong = () => Boolean(whisper.wakeModel && whisper.wakeModel !== whisper.model && /large|medium/.test(basename(whisper.model || '')));
async function startWhisperServer() {
  try { whisperServer?.stop(); } catch { /* gone */ }
  whisperServer = null;
  if (!whisper.available || process.env.KHALFOUN_NO_WHISPER_SERVER || (hasStrong() && strongEar === 'slow')) return;
  const program = await findServer(whisper.bin);
  if (!program) return;
  const threads = Math.min(8, Math.max(2, cpus().length - 1));
  whisperServer = createWhisperServer({ program, model: whisper.model, threads, log: (...a) => diag.write(...a) });
  const mine = whisperServer;
  mine.start().then(async (up) => {
    if (!up || !hasStrong() || strongEar !== 'unknown') return;
    const t0 = Date.now();
    const quiet = Float32Array.from({ length: 16000 }, () => (Math.random() - 0.5) * 0.002);
    try { await mine.transcribe(encodeWav(quiet, 16000), { timeoutMs: 90000 }); } catch { /* stopped, or far too slow */ }
    if (whisperServer !== mine) return; // a free ear came back meanwhile: asked again next time
    strongEar = Date.now() - t0 <= STRONG_OK_MS ? 'quick' : 'slow';
    diag.write(`the accurate ear on this computer: ${strongEar} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    if (strongEar === 'slow') restWhisper();
  }).catch(() => {});
}
/** A free ear hears him: the heavy model leaves the memory (it starts again when no ear answers). */
function restWhisper() { try { whisperServer?.stop(); } catch { /* gone */ } whisperServer = null; }
let watcher = null;
let downloadsDirForSmoke = '';
let officeHost = null; // the PowerShell that writes and draws inside Office (Windows)
let pilot = null;
let watchEsc = null; let escTimer = null; let escTurns = 0; // 5.13: Esc twice, while the mind works // 5.13: does the steps of a spoken order
const handsGuard = new HandsGuard(); // 4.7: the teacher's own mouse wins over Khalfoun's hands
let liveEye = null; // 5.15 «عين حية»: the window's buttons, read before the order (main/live-eye.js)
let handsHost = null; // the PowerShell that moves the mouse and presses keys for the Claude mind
let keysHost = null; // 5.10 «يد ثابتة»: the PowerShell that stays open for the quick key presses
let lastWins = null; // 5.12: the windows the window watcher saw last (for «يتأكد بعينه»)
let memoryDb = null; // 3.14: the long memory (main/memory-db.js), null if it could not open
let voicePress = null; // 5.4 «اضغط على زر حفظ» (main/ui-voice.js)
let study = null; // 5.9 «خلفون يذاكر الدرس قبل الحصة» (main/study/study.js)
let studyCache = null; // the voice cache, for the studied lessons' audio (set where the cache is made)
let voiceBusyAt = 0; // 5.9: when he last talked or Khalfoon last spoke (a lesson's voice is made only in the quiet)
let bookStore = null; // 5.4 «يعرف الكتاب»: the teacher's books (main/books/book-store.js)
let memEmbedder = null; // 5.4: the meaning model, shared by the memory and the books
let localMind = null; // 5.4: the open model on this PC (brain/local-brain.js), which writes the lesson cards
let motionLib = null; // 5.0 the motion library (main/motions.js)
let mind = null; // the Claude mind (the teacher's own Claude subscription) // the smoke test's own Downloads/Documents folder
let voiceDirs = [];
let diag = { write() {} }; // DiagLog once the profile folder is known

const send = (type, data = {}) => {
  if (win && !win.isDestroyed()) win.webContents.send('khalfoun:event', { type, ...data });
};

/** Only our own page may call the IPC API. */
const fromApp = (event) => {
  const url = event.senderFrame?.url || '';
  return url.startsWith(`${ORIGIN}/`) && win && event.sender === win.webContents;
};

function serveAppProtocol() {
  protocol.handle('app', async (request) => {
    const url = new URL(request.url);
    if (url.host !== 'khalfoun') return new Response('not found', { status: 404 });
    const path = decodeURIComponent(url.pathname);
    let file;
    if (path.startsWith('/midad/')) {
      // The whiteboard: only its own page, scripts, styles and assets.
      file = normalize(join(MIDAD_ROOT, path.slice('/midad/'.length)));
      const rel = relative(MIDAD_ROOT, file);
      if (rel.startsWith('..') || !MIDAD_ALLOWED.some((a) => rel === a || rel.startsWith(a))) return new Response('forbidden', { status: 403 });
    } else {
      file = normalize(join(ROOT, path));
      const rel = relative(ROOT, file);
      const allowed = rel.startsWith(`src${sep}renderer${sep}`) || rel.startsWith(`src${sep}core${sep}`) || rel.startsWith(`src${sep}notebook${sep}`) || rel.startsWith(`src${sep}reading${sep}`) || rel.startsWith(`assets${sep}`) || ORT_FILES.has(rel);
      if (!allowed || rel.startsWith('..')) return new Response('forbidden', { status: 403 });
    }
    try {
      const body = await readFile(file);
      return new Response(body, { headers: { 'content-type': MIME[extname(file)] || 'application/octet-stream' } });
    } catch {
      return new Response('not found', { status: 404 });
    }
  });
}

function fitToWorkArea() {
  if (!win || win.isDestroyed()) return;
  const { workArea } = screen.getPrimaryDisplay();
  win.setBounds(workArea);
}

// ------------------------------------------------------------------ his tools
// The whiteboard (مِداد) and the AI notebook open as normal windows of Khalfoun's own app.
const TOOL_PAGES = {
  board: { url: `${ORIGIN}/midad/index.html`, title: 'سبورة خلفون — مِداد', width: 1280, height: 820 },
  notebook: { url: `${ORIGIN}/src/notebook/index.html`, title: 'دفتر خلفون', width: 1180, height: 780, preload: 'notebook-preload.cjs' },
  reading: { url: `${ORIGIN}/src/reading/index.html`, title: 'اختبار القراءة — خلفون', width: 1100, height: 760, preload: 'reading-preload.cjs' },
};
const toolWindows = {};

let secrets = { status: () => ({}), data: { use: {} }, azure: null, allowWake: () => false };
let agent = null;
let saveUsageTimer = null;
// Hearing (5.16): Chrome's free ear, then Gemini's with his key, then Azure's with his key; whisper on the
// computer only when none of them answers (main/ears/index.js).
let ears = null;
const cloudHears = () => Boolean(ears?.any);
let geminiEars = null; // the slower way of asking Gemini, kept for the hearing test and the reading check
/** A sentence costs his Azure hours only when Azure hears. */
const azureCounts = () => ears?.name === 'azure';
/** What the page may know about hearing: which ear, and whether his name can be listened for freely. */
const hearInfo = () => ({ on: secrets.data.use?.hear !== false, now: ears?.name || (whisper.available ? 'whisper' : ''), free: Boolean(ears?.free), list: ears?.list() || [] });
let streamSdk = null;
/** Every quarter of a minute: an ear that rested opens again before he talks, and the page knows who hears. */
let hearTold = '';
function keepHearing() {
  if (!ears) return;
  ears.warm();
  const h = hearInfo(); const k = `${h.on} ${h.now} ${h.free}`;
  if (k !== hearTold) { hearTold = k; diag.write('hearing with', h.now || 'nothing', h.list.map((e) => `${e.name}:${e.ready ? 'ready' : e.usable ? 'can' : e.problem || 'no'}`).join(' ')); send('hear', h); }
  if (!cloudHears() && whisper.available && !whisperServer && !SMOKE) startWhisperServer().catch(() => {});
}
function makeEars() {
  const log = (...a) => diag.write(...a);
  const told = () => { setImmediate(keepHearing); if (cloudHears()) restWhisper(); };
  const chrome = process.env.KHALFOUN_NO_CHROME_EAR || (SMOKE && !process.env.KHALFOUN_CHROME_EAR) ? null : createChromeEar({ dir: join(app.getPath('userData'), 'chrome-ear'), Server: WebSocketServer, log, onChange: told });
  const gemini = createGeminiEar({
    WebSocket, log, words: () => EAR_WORDS,
    // Google's free key is not for pupils: not in the kids' mode
    key: () => (settings.kidsMode ? '' : secrets.geminiKey),
  });
  const azure = {
    usable: () => Boolean(secrets.azure),
    session: (s) => (streamSdk && secrets.azure ? createStreamSession({ ...secrets.azure, sdk: streamSdk, log, ...s }) : null),
    batch: (wav, { wake }) => (secrets.azure ? transcribeAzure(secrets.azure, wav, { timeoutMs: wake ? 6000 : 8000 }) : Promise.resolve({ ok: false, error: 'no_key' })),
  };
  return createEars({ chrome, gemini, azure, on: () => secrets.data.use?.hear !== false && net.isOnline(), log });
}
// Khalfoun has one mind only: Claude (subscription or API key, provider.js). The old second minds
// (Ollama on this PC, Gemini answering with the person's key) were removed in 4.1; Gemini stays for
// the voice only (hearing and speaking). The local layer that answers known commands instantly is
// ordinary code, not a mind.
const NO_KEY = { ok: false, error: 'not_configured' };
/**
 * The person's own Claude API key, used to write documents and read a camera photo when the
 * Claude mind is off. The Gemini key is only checked here (it is for the voice).
 */
function getAgent() {
  if (agent) return agent;
  const fetchFn = (url, init) => net.fetch(url, init);
  const claude = secrets.data.claude ? new ClaudeAgent({ key: secrets.claudeKey, fetchFn }) : null;
  const gemini = secrets.data.gemini ? new GeminiAgent({ key: secrets.geminiKey, fetchFn }) : null;
  agent = {
    write: async (p) => (claude ? claude.write(p) : NO_KEY),
    vision: async (image, opts) => (claude ? claude.vision(image, opts) : NO_KEY),
    async verifyAll() {
      const out = {};
      if (claude) out.claude = await claude.verify();
      if (gemini) out.gemini = await gemini.verify();
      return out;
    },
  };
  return agent;
}

function openTool(tool) {
  const page = TOOL_PAGES[tool];
  if (!page) return { ok: false, error: 'bad_tool' };
  const existing = toolWindows[tool];
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.show();
    existing.focus();
    return { ok: true, data: { already: true } };
  }
  const { workArea } = screen.getPrimaryDisplay();
  const w = new BrowserWindow({
    width: Math.min(page.width, workArea.width - 40),
    height: Math.min(page.height, workArea.height - 40),
    title: page.title,
    icon: join(ROOT, 'assets', 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    backgroundColor: '#fffdf7',
    webPreferences: {
      preload: page.preload ? join(ROOT, 'src', 'main', page.preload) : undefined,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });
  w.setMenuBarVisibility(false);
  w.webContents.setWindowOpenHandler(({ url }) => {
    // Links inside the tools open in the person's browser, never inside the app.
    if (/^https:\/\//.test(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`${ORIGIN}/`)) e.preventDefault(); });
  w.once('ready-to-show', () => { w.show(); w.focus(); });
  w.on('closed', () => {
    if (toolWindows[tool] === w) delete toolWindows[tool];
    send('tool-closed', { tool });
    diag.write('tool closed', tool);
  });
  toolWindows[tool] = w;
  w.loadURL(page.url).catch((err) => diag.write('tool load failed', tool, String(err?.message || err)));
  diag.write('tool opened', tool);
  return { ok: true };
}

function closeTool(tool) {
  const w = toolWindows[tool];
  if (!w || w.isDestroyed()) return { ok: false, error: 'not_running' };
  w.close();
  return { ok: true };
}

/** Only the notebook window may use the notebook's IPC. */
const fromNotebook = (event) => {
  const w = toolWindows.notebook;
  return Boolean(w && !w.isDestroyed() && event.sender === w.webContents && (event.senderFrame?.url || '').startsWith(`${ORIGIN}/src/notebook/`));
};

/** Only the reading window may use the reading IPC. */
const fromReading = (event) => {
  const w = toolWindows.reading;
  return Boolean(w && !w.isDestroyed() && event.sender === w.webContents && (event.senderFrame?.url || '').startsWith(`${ORIGIN}/src/reading/`));
};

/** Puts a note into the notebook file (used by the camera solve) and refreshes an open notebook. */
async function addNotebookNote(store, title, body) {
  const nb = new Notebook(await store.read());
  const note = nb.add({ title, body });
  await store.write(nb.data);
  const w = toolWindows.notebook;
  if (w && !w.isDestroyed()) w.webContents.send('nb:refresh', { id: note.id });
  return note;
}

function createWindow() {
  const { workArea } = screen.getPrimaryDisplay();
  win = new BrowserWindow({
    ...workArea,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    title: 'خلفون',
    webPreferences: {
      preload: join(ROOT, 'src', 'main', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false,
      devTools: !app.isPackaged,
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  // A watchdog: if another program pushed Khalfoun behind it (a PDF in full screen, a window
  // brought forward), he comes back on top within a second and a half. Cheap: no focus taken.
  setInterval(() => { if (win && !win.isDestroyed() && win.isVisible() && !win.isFocused()) keepOnTop(); }, 1500);
  win.on('always-on-top-changed', (_e, on) => { if (!on) setTimeout(keepOnTop, 50); });
  if (process.platform === 'darwin') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  win.setIgnoreMouseEvents(true, { forward: true });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`${ORIGIN}/`)) e.preventDefault(); });
  win.once('ready-to-show', () => win.showInactive());
  win.on('closed', () => { win = null; });
  win.webContents.on('console-message', (...args) => {
    const e = args[0];
    const level = typeof e === 'object' && e !== null && 'level' in e ? e.level : args[1];
    const message = typeof e === 'object' && e !== null && 'message' in e ? e.message : args[2];
    if (level === 'error' || level === 'warning' || level === 2 || level === 3) diag.page(`page ${level === 'error' || level === 3 ? 'error' : 'warning'}:`, String(message));
  });
  // A crashed page comes back by itself (the lesson's state is reloaded from lesson-state.json).
  // a crashed or frozen page gives the mouse back at once, then comes back (main/page-trouble.js)
  const trouble = watchPage({ win, log: (...a) => diag.write(...a), smoke: SMOKE, notify: (t) => { try { tray?.displayBalloon?.({ title: 'خلفون', content: t }); } catch { /* no tray */ } } });
  win.webContents.on('render-process-gone', (_e, details) => trouble.crashed(details));
  win.webContents.on('unresponsive', () => trouble.unresponsive());
  win.webContents.on('responsive', () => trouble.responsive());
  // the graphics process restarting can drop the window's mouse state: the desktop gets the mouse back
  app.on('child-process-gone', (_e, det) => { if (det?.type === 'GPU') { diag.write('graphics process gone:', det.reason); if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(true, { forward: true }); } });
  win.webContents.on('did-fail-load', (_e, code, desc, url) => diag.write('page failed to load:', code, desc, url));
  win.webContents.on('preload-error', (_e, path, err) => diag.write('preload error:', path, String(err)));
  win.loadURL(START_URL);
}

function trayIcon() {
  const img = nativeImage.createFromPath(join(ROOT, 'assets', 'icon.png'));
  return img.isEmpty() ? img : img.resize({ width: 20, height: 20 });
}

/**
 * 3.21: only an installed copy on Windows updates itself (not «npm start», not the self-test).
 * New versions come from the project's GitHub releases (package.json build.publish).
 */
async function startUpdates(stores) {
  settingsStore = stores.settings;
  if (!app.isPackaged || SMOKE || process.platform !== 'win32' || process.env.KHALFOUN_NO_UPDATE === '1') return;
  try {
    const mod = await import('electron-updater');
    const autoUpdater = mod.autoUpdater || mod.default?.autoUpdater;
    updates = createUpdater({
      updater: autoUpdater,
      log: (...a) => diag.write(...a),
      enabled: () => settings.autoUpdate !== false,
      onReady: (version) => { refreshTray(); send('notice', { text: readyText(version) }); },
    });
    updates.start();
  } catch (err) {
    updates = null;
    diag.write('updates unavailable:', String(err?.message || err).slice(0, 200));
  }
}

/**
 * SHELL-12: whoever calls him (the desktop icon, the tray, the keys) finds him: his window made again when it
 * was closed, his page loaded again when he was resting from repeated crashes. True: he is there and listens now.
 */
function bringBack() {
  if (!win || win.isDestroyed()) { diag.write('his window was closed: opened again'); createWindow(); return false; }
  const resting = Boolean(win.webContents.isCrashed?.());
  if (resting) win.webContents.reload();
  win.showInactive();
  return !resting;
}

function buildTray() {
  tray = new Tray(trayIcon());
  tray.setToolTip('خلفون');
  const showAnd = (type) => () => { if (bringBack()) send(type); };
  const canAutoStart = process.platform === 'win32' || process.platform === 'darwin';
  tray.on('click', showAnd('come'));
  refreshTray = () => tray.setContextMenu(Menu.buildFromTemplate(trayItems(showAnd, canAutoStart)));
  refreshTray();
}

/** Built again when an update is ready, so «ثبّت التحديث الحين» shows only then. */
let refreshTray = () => {};
function trayItems(showAnd, canAutoStart) {
  return [
    { label: 'خلفون', enabled: false },
    { type: 'separator' },
    { label: 'اكتب أمراً  (Ctrl+Shift+K)', click: () => { if (bringBack()) { focusOverlay(); send('open-command'); } } },
    { label: 'تحدث  (Ctrl+Shift+Space)', click: showAnd('ptt') },
    { label: 'تعال يا خلفون', click: showAnd('come') },
    { label: 'الإعدادات', click: () => { if (bringBack()) { focusOverlay(); send('open-settings'); } } },
    { type: 'separator' },
    { label: 'سجل خلفون (لو في مشكلة)', click: () => { shell.openPath(diag.file || '').catch(() => {}); } },
    { label: 'إخفاء / إظهار', click: () => { if (win?.isVisible()) win.hide(); else bringBack(); } },
    ...(canAutoStart ? [{ label: 'تشغيل مع بدء الجهاز', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }) }] : []),
    ...(updates ? [{ label: 'يشيك لو فيه نسخة جديدة', type: 'checkbox', checked: settings.autoUpdate !== false, click: (item) => { settings = { ...settings, autoUpdate: item.checked }; settingsStore?.write(settings).catch(() => {}); } }] : []),
    ...(updates?.ready ? [{ label: 'ثبّت التحديث الحين', click: () => updates.installNow() }] : []),
    { label: 'خروج', click: () => app.quit() },
  ];
}

function registerShortcuts() {
  const ok1 = globalShortcut.register('CommandOrControl+Shift+Space', () => { if (bringBack()) send('ptt'); });
  const ok2 = globalShortcut.register('CommandOrControl+Shift+K', () => { if (bringBack()) { focusOverlay(); send('open-command'); } });
  // the emergency stop: listening and control off at once; the same keys let go of it
  const ok3 = globalShortcut.register('Control+Alt+End', () => setHalted(!halted, 'keys'));
  // the lesson board's move mode: the overlay takes the keyboard (arrows, +/−, Esc) while it is on
  // (not Ctrl+Shift+M: that is mute in Teams, and Word and Chrome use it too)
  const ok4 = globalShortcut.register('CommandOrControl+Alt+Shift+M', () => { if (win) { focusOverlay(); send('board-move'); } });
  if (!ok1 || !ok2 || !ok3) console.warn('Some keyboard shortcuts are taken by another program.');
  diag.write('shortcuts', { 'Ctrl+Shift+Space': ok1, 'Ctrl+Shift+K': ok2, 'Ctrl+Alt+End (emergency)': ok3, 'Ctrl+Alt+Shift+M (board move)': ok4 });
  if (settings.remoteKey) diag.write('remote button', settings.remoteKey, registerRemote(settings.remoteKey) ? 'ready' : 'taken by another program');
}

// The teacher's presenter remote: one learned button makes Khalfoun listen, from anywhere.
let liveHiRes = false; // the live camera screen is zoomed on a student: ask the phone for sharper frames
let phoneMic = null;
let phoneUiState = {};
let meter = new LatencyMeter();
const inbox = new Inbox();
const actionLog = [];
// SymPy on this PC (a worker thread), started in the background a few seconds after launch
const mathEngine = createMathEngine({ log: (...a) => diag?.write(...a) });
let metricsDirty = false;
// ----- Khalfoun 3: the emergency stop and the yellow countdown
let halted = false;
function setHalted(on, source) {
  halted = !!on;
  if (halted) mind?.stop?.();
  liveEye?.apply().catch(() => {}); // 5.15: stopped, he does not look either
  diag.write('emergency stop', halted ? 'ON' : 'off', `(${source})`);
  phoneUiState = { ...phoneUiState, halted };
  send('emergency', { on: halted, source });
}
const softWaits = new Map();
let softSeq = 0;
function softConfirm(action) {
  if (!win || win.isDestroyed() || SMOKE) return Promise.resolve(true);
  softSeq += 1;
  const id = `s${softSeq}`;
  send('soft-confirm', { id, text: describeAction(action), seconds: 3 });
  return new Promise((resolve) => {
    const t = setTimeout(() => { softWaits.delete(id); resolve(true); }, 3600);
    softWaits.set(id, (ok) => { clearTimeout(t); softWaits.delete(id); diag.write('yellow', action.type, ok ? 'went ahead' : 'cancelled by the teacher'); resolve(ok); });
  });
}
/** 5.18: a press shows nothing and waits for nothing («ما تسوي مؤشر»); only the steps box leaves its place. */
function handsAt(p) {
  if (!win || win.isDestroyed() || SMOKE) return;
  const sf = screen.getPrimaryDisplay().scaleFactor || 1;
  send('hands-at', { x: Math.round(p.x / sf), y: Math.round(p.y / sf) });
}
let remoteAccel = null;
let remoteLast = 0;
function registerRemote(accel) {
  if (remoteAccel) { try { globalShortcut.unregister(remoteAccel); } catch { /* already gone */ } remoteAccel = null; }
  if (!accel || !REMOTE_ACCEL.test(accel)) return false;
  let ok = false;
  try {
    ok = globalShortcut.register(accel, () => {
      // A remote can repeat a held key: one press is one listen.
      if (Date.now() - remoteLast < 700 || !win) return;
      remoteLast = Date.now();
      diag.write('remote button pressed');
      win.showInactive();
      send('ptt');
    });
  } catch { ok = false; }
  if (ok) remoteAccel = accel;
  return ok;
}

/**
 * Tells the page when a new file lands in Downloads (once it has finished
 * downloading and its size stops changing), so Khalfoun can offer to open it.
 */
function watchDownloads(dir) {
  const seen = new Map();
  try {
    watchFolder(dir, { persistent: false }, (type, name) => {
      if (!name || PARTIAL_DOWNLOAD.test(name) || seen.has(name)) return;
      seen.set(name, Date.now());
      setTimeout(async () => {
        try {
          const a = await stat(join(dir, name));
          await new Promise((r) => setTimeout(r, 1500));
          const b = await stat(join(dir, name));
          if (!b.isFile() || a.size !== b.size || b.size === 0) { seen.delete(name); return; }
          if (Date.now() - b.birthtimeMs > 5 * 60000 && Date.now() - b.mtimeMs > 5 * 60000) return; // an old file, just renamed
          diag.write('download arrived', name);
          send('download', { name, kind: downloadKind(name) });
        } catch { seen.delete(name); }
      }, 800);
      if (seen.size > 200) seen.clear();
    }).on('error', (err) => diag.write('downloads are not watched any more:', String(err?.message || err)));
  } catch (err) {
    diag.write('cannot watch downloads:', String(err?.message || err));
  }
}

let reminderScheduler = null;

/** The page keeps a change for a moment before it saves: asked for now, waited for a moment. */
let pageSaved = null;
function lastPageSave() {
  if (!win || win.isDestroyed()) return Promise.resolve();
  return new Promise((r) => { pageSaved = r; setTimeout(r, 700); send('save-now'); });
}

// SHELL-8: a reminder that is due before his page can speak (the laptop was off at its time) waits for the page
let pageUp = false;
const waitingReminders = [];
function pageIsUp() {
  if (pageUp) return;
  pageUp = true;
  waitingReminders.splice(0).forEach((r, i) => setTimeout(() => tellReminder(r), i * 8000));
}
function tellReminder(r) {
  if (win) win.showInactive();
  const at = new Date(r.at);
  const late = Date.now() - r.at > 2 * 60000;
  const day = at.toDateString() === new Date().toDateString() ? '' : `يوم ${DAY_NAMES[at.getDay()]} `;
  send('reminder', { note: late ? `${r.note || ''} (كان ${day}الساعة ${classTime({ hour: at.getHours(), minute: at.getMinutes() })})`.trim() : r.note });
}

/** His file could not be written (a full disk): he is told, once a day (SHELL-10). */
let notSavedDay = '';
function notSaved() {
  if (notSavedDay === new Date().toDateString()) return;
  notSavedDay = new Date().toDateString();
  send('notice', { text: 'ما قدرت أحفظ على القرص 💾 يمكن ما فيه مساحة. فضّي شوي منه، وإلا اللي سويناه اليوم يضيع لما أتسكر.' });
}

/** Once after the update that moved his voice online: who speaks now, and how to go back. */
async function tellVoiceNews(stores) {
  const m = await stores.memory.read();
  if (!settings.voiceNews || !m?.speak || !win) return; // (he does not talk: said on the day he does)
  settings = { ...settings, voiceNews: false };
  await stores.settings.write(settings).catch(() => {});
  if (settings.voiceProvider === 'edge') send('notice', { force: true, text: 'تغيّر صوتي 🔊 لما يكون فيه نت أتكلم بصوت عبدالله، وكلامي (ومعه اسم الطالب لو قلته) يروح لمايكروسوفت تنطقه. تبغى صوتي اللي قبل، بدون نت؟ من الإعدادات ← «صوته».' });
}

function showReminder(r) {
  if (pageUp) tellReminder(r); else waitingReminders.push(r);
  if (Notification.isSupported()) {
    new Notification({ title: 'خلفون', body: r.note ? `تذكير: ${r.note}` : 'جا وقت التذكير!', silent: false }).show();
  }
}

function scheduleReminder(minutes, note, repeat = false) {
  reminderScheduler.add({ minutes, note, repeat });
}

async function captureScreen() {
  const display = screen.getPrimaryDisplay();
  const size = { width: Math.round(display.size.width * display.scaleFactor), height: Math.round(display.size.height * display.scaleFactor) };
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
  const source = sources.find((s) => s.display_id === String(display.id)) || sources[0];
  if (!source) throw new Error('no_screen');
  return source.thumbnail.toPNG();
}

let pdfFontCss = '';

/** Renders overlay HTML to a one-page transparent PDF with Chromium (correct Arabic shaping). */
async function renderOverlayPdf(html, size) {
  const view = new BrowserWindow({ show: false, width: 800, height: 1000, webPreferences: { offscreen: true, javascript: false, sandbox: true } });
  try {
    await view.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    await view.webContents.executeJavaScript('document.fonts ? document.fonts.ready.then(() => true) : true', true).catch(() => true);
    return await view.webContents.printToPDF({
      pageSize: { width: size.width / 72, height: size.height / 72 },
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      printBackground: false,
      preferCSSPageSize: true,
    });
  } finally {
    view.destroy();
  }
}

let docFontCss = '';

/** Prints a whole document page (HTML) to an A4 PDF file. */
async function printPlanPdf(html, file) {
  const view = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { offscreen: true, javascript: false, sandbox: true } });
  try {
    await view.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const pdf = await view.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true });
    await writeFile(file, pdf);
  } finally {
    view.destroy();
  }
}

async function writePdf(text, position, dirs, page = 1) {
  const res = await writeIntoLatestPdf({ dirs, text, position, page, render: renderOverlayPdf, fontCss: pdfFontCss });
  if (res.ok && !SMOKE) shell.openPath(res.data.file);
  return res;
}

/** Hands keyboard focus back to the program the person was using before pasting. */
let focusTimer = null;
let returnPid = null; // the program that was in front when Khalfoun took the focus (Windows)
let returnHwnd = null; // its exact window (one program can have several, like Notepad)
// 5.12 «يتأكد بعينه»: a read of the person's page that is still running. Taking the focus while
// UI Automation is inside that program (Windows 11 Notepad) can leave the keys in the program, so
// the command box waits for the read to end first (it takes well under a second).
let pageRead = null;
let mindSince = 0; // 5.18: when the full mind was last asked, until it does something
let leftAt = 0; // when the focus was last given away on purpose
let boxAt = 0; // 5.13: when Khalfoun last took the focus (the pilot brings nothing over a box opened since)
let takingFocus = 0; // the command box is taking the focus now: no page read starts meanwhile

/**
 * Before typing or pressing keys: hands the focus back to the person's program.
 * Returns that program's process id when Khalfoun had the focus, so the action
 * can bring exactly that program forward (blur alone does not always do it).
 */
/**
 * Khalfoun stays above every window. On Windows, changing whether the window can take the
 * focus (and other programs coming forward) can drop it behind them: put it back on top,
 * without taking the focus.
 */
function keepOnTop() {
  if (!win || win.isDestroyed()) return;
  win.setAlwaysOnTop(true, 'screen-saver');
  win.moveTop();
}

function releaseFocus() {
  leftAt = Date.now();
  if (!win || !win.isFocused()) return null;
  win.setFocusable(false);
  win.blur();
  keepOnTop();
  clearTimeout(focusTimer);
  focusTimer = setTimeout(focusableAgain, 1500);
  return returnPid;
}

/**
 * 5.13: on Windows, Electron gives the focus to the next window behind (the taskbar) each time
 * setFocusable is called, whoever had it. A second and a half after an order, that took the focus
 * out of the program he had just opened, and the words after it were lost. So it goes straight back.
 */
async function focusableAgain() {
  if (!win || win.isDestroyed()) return;
  const was = win.isFocused() ? null : await foregroundInfo().catch(() => null);
  if (!win || win.isDestroyed() || takingFocus || win.isFocusable()) return;
  win.setFocusable(true);
  keepOnTop();
  if (!was?.hwnd) return;
  // (Windows changes it in its own time: for a moment it may still name his window, or none at all, and the taskbar has it after)
  for (let i = 0; i < 4; i += 1) {
    if (i) await new Promise((r) => { setTimeout(r, 60); });
    const fg = await foregroundInfo().catch(() => null);
    if (!win || win.isDestroyed() || takingFocus || win.isFocused()) return;
    if (fg?.hwnd === was.hwnd) continue;
    if (i && fg && !(fg.process === 'explorer' && !fg.title)) return; // (he went to another program himself)
    await foregroundInfo(`acth ${was.hwnd}`).catch(() => null);
  }
}

/**
 * The command box closed: the focus goes back to exactly the program the person was in.
 * (blur alone lets Windows pick the next window, often a folder left open behind.)
 */
async function giveFocusBack() {
  leftAt = Date.now();
  // 5.13: straight to his window. (blur and setFocusable go through the taskbar first: see focusableAgain.)
  if (process.platform === 'win32' && returnHwnd && win && !win.isDestroyed() && win.isFocused()) {
    const to = await foregroundInfo(`acth ${returnHwnd}`).catch(() => null);
    if (to?.hwnd === returnHwnd) { diag.write('focus given back to', to.process, `«${String(to.title || '').slice(0, 50)}»`); keepOnTop(); return to; }
  }
  const pid = releaseFocus();
  if (!pid || process.platform !== 'win32') return null;
  // The exact window first (Notepad keeps several windows in one program), else the program.
  let fg = returnHwnd ? await foregroundInfo(`acth ${returnHwnd}`).catch(() => null) : null;
  if (!fg || fg.pid !== pid) fg = await foregroundInfo(`act ${pid}`).catch(() => null);
  diag.write('focus given back to', fg?.process || '?', `«${String(fg?.title || '').slice(0, 50)}»`, fg?.hwnd === returnHwnd ? '(same window)' : '');
  keepOnTop();
  return fg;
}

/**
 * The program in front right now (Windows): {pid, process, title}, or null.
 * A small PowerShell helper stays running so the answer comes back in milliseconds.
 */
let fgHelper = null;

function foregroundInfo(request = 'fg') {
  if (process.platform !== 'win32') return Promise.resolve(null);
  if (!fgHelper) {
    const encoded = Buffer.from(FG_SCRIPT, 'utf16le').toString('base64');
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    child.stdin.on('error', () => {}); // (it ended while something was being written: the exit handler answers)
    child.stdout.setEncoding('utf8');
    fgHelper = { child, waiting: [], buf: '' };
    child.stdout.on('data', (d) => {
      if (fgHelper?.child !== child) return; // its last words after it ended
      fgHelper.buf += d;
      let nl;
      while ((nl = fgHelper.buf.indexOf('\n')) >= 0) {
        const [pidText, proc = '', hwndText = '', ...title] = fgHelper.buf.slice(0, nl).replace(/\r$/, '').split('\t');
        fgHelper.buf = fgHelper.buf.slice(nl + 1);
        const pid = Number(pidText);
        const next = fgHelper.waiting.shift();
        if (next) next(Number.isInteger(pid) && pid > 0 ? { pid, process: proc, hwnd: /^\d+$/.test(hwndText) ? hwndText : null, title: title.join(' ').trim() } : null);
      }
    });
    const reset = () => { if (fgHelper?.child !== child) return; for (const w of fgHelper.waiting) w(null); fgHelper = null; };
    child.on('exit', reset);
    child.on('error', reset);
  }
  const helper = fgHelper;
  return new Promise((resolve) => {
    const timer = setTimeout(() => { const k = helper.waiting.indexOf(done); if (k >= 0) helper.waiting[k] = () => {}; resolve(null); }, 2500); // (its place stays: the late answer is not the next one's)
    function done(info) { clearTimeout(timer); resolve(info); }
    helper.waiting.push(done);
    try { helper.child.stdin.write(`${/^acth? \d+$/.test(request) ? request : 'fg'}\n`); } catch { done(null); }
  });
}
const foregroundPid = async () => (await foregroundInfo())?.pid ?? null;

/** The person's program (not Khalfoun): the one in front, or the one he took the focus from. */
async function activeWindow() {
  if (process.platform !== 'win32') return { ok: false, error: 'unsupported' };
  const own = new Set([process.pid, ...app.getAppMetrics().map((m) => m.pid)]);
  const info = await foregroundInfo();
  if (info && !own.has(info.pid)) return { ok: true, data: { process: info.process, title: info.title } };
  // (behind: Khalfoun himself is in front; the screen watch then reads no window's text through UIA)
  if (lastOther) return { ok: true, data: { ...lastOther, behind: true } };
  return { ok: false, error: 'unknown_window' };
}
let lastOther = null;

/** The window in front of the teacher (under Khalfoun), in the primary display's DIPs, or null. */
async function frontWindowRect() {
  if (process.platform !== 'win32') return null;
  const r = await handsHost.call('win_list', {}, 4000).catch(() => null);
  if (!r?.ok) return null;
  // (front-to-back order; Khalfoun is left out by parseWindows, «electron» is him run from the code;
  // the desktop itself, «Program Manager», is not a window to read)
  const w = parseWindows(r.data).find((x) => x.state !== 'min' && !/^(electron|ShellExperienceHost|SearchHost|StartMenuExperienceHost|TextInputHost)$/i.test(x.program) && x.title !== 'Program Manager');
  const m = /^(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(String(w?.rect || ''));
  if (!m) return null;
  const d = screen.screenToDipRect(null, { x: +m[1], y: +m[2], width: +m[3], height: +m[4] });
  const b = screen.getPrimaryDisplay().bounds;
  // (Windows counts an invisible resize border of about 7 pixels around a window: not part of it)
  const k = 8;
  return { x: d.x - b.x + k, y: d.y - b.y + k, w: d.width - 2 * k, h: d.height - 2 * k };
}

// Khalfoun is kept out of every picture of the screen in one way (settings.captureHide, default 'opacity').
const hideWhile = createHider({ win: () => win, mode: () => settings?.captureHide, log: (...a) => diag.write(...a) });

/** Reads the screen (without Khalfoun on it) with Windows' own OCR. */
async function readScreen() {
  if (process.platform !== 'win32') return { ok: false, error: 'unsupported' };
  const dir = await mkdtemp(join(tmpdir(), 'khalfoun-ocr-'));
  const file = join(dir, 'screen.png');
  await hideWhile(async () => { await writeFile(file, await captureScreen()); });
  try {
    return await ocrImage(file);
  } finally {
    rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * «حط دايرة على كلمة الماء»: reads the whole screen at full resolution with word positions
 * and returns where the words are, in the overlay window's own coordinates.
 */
async function findOnScreenWords(text) {
  if (process.platform !== 'win32') return { ok: false, error: 'unsupported' };
  const dir = await mkdtemp(join(tmpdir(), 'khalfoun-find-'));
  const file = join(dir, 'screen.png');
  const display = screen.getPrimaryDisplay();
  await hideWhile(async () => { await writeFile(file, await captureScreen()); });
  try {
    const res = await ocrImage(file, { words: true });
    if (!res.ok) return res;
    const scale = display.scaleFactor || 1;
    const wa = display.workArea; const bd = display.bounds;
    const boxes = findOnScreen(res.data.words || [], text, { scale })
      .map((b) => ({ ...b, x: b.x - (wa.x - bd.x), y: b.y - (wa.y - bd.y) }));
    diag.write('find on screen', `«${String(text).slice(0, 40)}» →`, `${boxes.length} found among ${(res.data.words || []).length} words (${res.data.language || '?'})`);
    return { ok: true, data: { boxes, language: res.data.language } };
  } finally {
    rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * 5.13: the hands take 4 to 9 s to start the first time (Windows compiles them) and 0.5 to 0.7 s after that, and
 * their first reading of a window 0.9 s more (measured on CI, 22 Dec). So they stay open through the school
 * day, and are started, with that first reading done, as soon as he begins to speak or opens the box.
 * Resolves when they answer; the first reading goes on behind it (its result is thrown away).
 */
let handsFailed = 0; let handsWarm = null; let handsUp = null;
function handsReady() { handsUp ??= startHands().finally(() => { handsUp = null; }); return handsUp; }
async function startHands() {
  if (process.platform !== 'win32' || SMOKE || !handsHost || Date.now() - handsFailed < 60000) return;
  if (!handsHost.ready) {
    const t0 = Date.now();
    const r = await handsHost.call('front', {}, 14000).catch(() => null); // (under the host's own limit: a slow start is not killed)
    if (!r?.ok) handsFailed = Date.now();
    diag.write('hands:', r?.ok ? `started in ${Date.now() - t0} ms` : `did not start (${r?.error || '?'})`);
  }
  if (!handsHost.ready || handsWarm === handsHost.child) return;
  handsWarm = handsHost.child;
  handsHost.call('ui_list', { quick: true, budget: 300 }, 6000).catch(() => {});
  liveEye?.apply().catch(() => {}); // 5.15
}

/** Brings Khalfoun's window forward for typing, even right after he gave the focus away. */
async function focusOverlay() {
  if (!win || win.isDestroyed()) return;
  // the shortcut and the page both ask, a few milliseconds apart: once is enough
  if (takingFocus) return;
  takingFocus = Date.now();
  handsReady().catch(() => {}); liveEye?.soon().catch(() => {});
  try { await takeFocus(); } finally { takingFocus = 0; }
}

async function takeFocus() {
  if (pageRead) {
    await Promise.race([pageRead, new Promise((r) => { setTimeout(r, 1500); })]);
    if (!win || win.isDestroyed()) return;
  }
  // 5.18: words on their way into his program must not land in the command box he just asked for
  let waited = Boolean(pilot?.writing);
  if (waited) { await Promise.race([pilot.writing, new Promise((r) => { setTimeout(r, 2500); })]); if (!win || win.isDestroyed()) return; }
  clearTimeout(focusTimer);
  if (!win.isFocused()) {
    // Remember who had the focus, so typing later goes back to that program.
    const asked = Date.now();
    const info = await foregroundInfo();
    if (Date.now() - asked > 250) waited = true; // (its helper was still starting: the first box of the day)
    const pid = info?.pid ?? null;
    const own = new Set([process.pid, ...app.getAppMetrics().map((m) => m.pid)]);
    if (pid && !own.has(pid)) { returnPid = pid; returnHwnd = info.hwnd || null; lastOther = { process: info.process, title: info.title }; }
    diag.write('focus taken from program', pid ?? 'unknown', info?.process || '');
    boxAt = Date.now();
  }
  if (!win.isFocusable()) win.setFocusable(true); // (see focusableAgain)
  win.show();
  win.focus();
  // Windows gives the front only right after the shortcut's own press; after a wait it refuses, and what he
  // types would go on into his program: the box is brought there (nothing is sent when it already is)
  if (waited) { await bringBox(); if (!win || win.isDestroyed()) return; }
  keepOnTop();
  keepBox(Date.now()).catch(() => {});
}

/** Khalfoun's own window to the front, also when Windows no longer gives it for the asking. */
async function bringBox() {
  const h = win.getNativeWindowHandle(); const hwnd = String(h.length >= 8 ? h.readBigUInt64LE(0) : h.readUInt32LE(0));
  const fg = await foregroundInfo(`acth ${hwnd}`).catch(() => null); // (the hands themselves may still be starting)
  if (fg?.hwnd !== hwnd) await handsHost?.call('win_do', { hwnd, op: 'focus' }, 1500).catch(() => null);
  if (win && !win.isDestroyed()) win.focus();
}

/** The program of the order before can come up over the box in the very moment it opens: the box he asked for comes back. */
async function keepBox(t0) {
  if (process.platform !== 'win32') return;
  for (const ms of [120, 250]) {
    await new Promise((r) => { setTimeout(r, ms); });
    if (pilot?.writing) await pilot.writing;
    if (!win || win.isDestroyed() || leftAt >= t0 || takingFocus) return;
    if (!win.isFocused()) { diag.write('the box went behind another window: brought back'); await bringBox(); }
  }
}

/** 3.24: the settings that are part of the persona (a change starts a fresh Claude session). */
function personaChanged(a, b) {
  return ['teacherTitle', 'classGender', 'stage', 'kidsMode', 'digits'].some((k) => (a?.[k] ?? '') !== (b?.[k] ?? ''));
}

function sanitizeSettingsPatch(patch) {
  const out = {};
  if (!patch || typeof patch !== 'object') return out;
  if ('level' in patch) out.level = Math.min(3, Math.max(1, Math.round(Number(patch.level)) || 1));
  if ('kidsMode' in patch) out.kidsMode = !!patch.kidsMode;
  if (patch.onboarded === true) out.onboarded = true;
  if ('roomEar' in patch) out.roomEar = patch.roomEar === true;
  if ('mind' in patch) out.mind = patch.mind === 'claude' ? 'claude' : 'classic';
  if ('mindModel' in patch && ['fast', 'smart', 'best', 'auto'].includes(patch.mindModel)) out.mindModel = patch.mindModel;
  if ('chatgptSpeed' in patch && ['fast', 'smart', 'best'].includes(patch.chatgptSpeed)) out.chatgptSpeed = patch.chatgptSpeed; // 4.2
  if (patch.keyModels && typeof patch.keyModels === 'object') { // 4.4 the model for each key mind
    out.keyModels = { ...(settings?.keyModels || {}) }; // 5.6: one mind's choice keeps the others'
    for (const [id, m] of Object.entries(KEY_MINDS)) if (m.models.some((x) => x.id === patch.keyModels[id])) out.keyModels[id] = patch.keyModels[id];
    if (GEMINI.models.some((x) => x.id === patch.keyModels.gemini)) out.keyModels.gemini = patch.keyModels.gemini; // 5.6
  }
  if ('chatgptPriority' in patch) out.chatgptPriority = patch.chatgptPriority === true; // 4.2 ChatGPT's own «Fast» tier (uses more of his plan)
  if ('digits' in patch && ['arabic', 'latin'].includes(patch.digits)) out.digits = patch.digits;
  if ('voiceName' in patch && VOICE_IDS.includes(patch.voiceName)) out.voiceName = patch.voiceName;
  // 5.17: the settings offer عبدالله online, his own voice of before and (with his key) Audar; the router keeps the rest as fallbacks
  if ('voiceProvider' in patch && SETTINGS_VOICE_PROVIDERS.includes(patch.voiceProvider) && VOICE_PROVIDERS.includes(patch.voiceProvider)) out.voiceProvider = patch.voiceProvider;
  if ('myVoice' in patch) out.myVoice = patch.myVoice === true;
  if ('myVoiceAuto' in patch) out.myVoiceAuto = patch.myVoiceAuto !== false;
  if ('geminiVoice' in patch && GEMINI_VOICE_IDS.includes(patch.geminiVoice)) out.geminiVoice = patch.geminiVoice;
  if ('offlineVoice' in patch && LOCAL_VOICE_IDS.includes(patch.offlineVoice)) out.offlineVoice = patch.offlineVoice;
  if ('audarCloudVoice' in patch && AUDAR_CLOUD_VOICE_IDS.includes(patch.audarCloudVoice)) out.audarCloudVoice = patch.audarCloudVoice; // 5.17
  if ('offlineVoiceAuto' in patch && typeof patch.offlineVoiceAuto === 'boolean') out.offlineVoiceAuto = patch.offlineVoiceAuto;
  if ('voiceMood' in patch && VOICE_MOODS.includes(patch.voiceMood)) out.voiceMood = patch.voiceMood; // 3.19
  if ('voiceStyle' in patch) out.voiceStyle = String(patch.voiceStyle || '').replace(/[\u0000-\u001f<>{}]/g, ' ').trim().slice(0, 300);
  if ('provider' in patch) out.provider = patch.provider === 'apikey' ? 'apikey' : 'subscription';
  if ('captureHide' in patch && CAPTURE_HIDE_MODES.includes(patch.captureHide)) out.captureHide = patch.captureHide;
  if ('avatar' in patch && ['3d', 'vrm', '2d'].includes(patch.avatar)) out.avatar = patch.avatar;
  if ('proactivity' in patch && ['silent', 'suggest', 'act'].includes(patch.proactivity)) out.proactivity = patch.proactivity;
  for (const k of ['privacyMask', 'maskPhotos', 'fxEnabled', 'suggestions', 'bargeIn', 'yellowCountdown', 'streamStt', 'pilotEarly', 'liveEye', 'askFirst', 'safeClass']) if (k in patch) out[k] = !!patch[k];
  if ('dyscalculia' in patch) out.dyscalculia = patch.dyscalculia === true; // 3.40 accessibility
  if ('voiceRate' in patch) out.voiceRate = Math.max(-25, Math.min(15, Math.round(Number(patch.voiceRate)) || 0));
  // 3.24 «روح عُمانية»: how Khalfoun addresses the teacher and the class (never guessed from names)
  if ('teacherTitle' in patch && ['أستاذ', 'أستاذة', ''].includes(patch.teacherTitle)) out.teacherTitle = patch.teacherTitle;
  if ('classGender' in patch && ['mixed', 'boys', 'girls'].includes(patch.classGender)) out.classGender = patch.classGender;
  if ('stage' in patch && ['c1', 'c2', 'post', ''].includes(patch.stage)) out.stage = patch.stage;
  if ('suggestEvery' in patch) out.suggestEvery = Math.min(60, Math.max(5, Math.round(Number(patch.suggestEvery)) || 10));
  return out; // remoteKey is set through remote:set (checked and registered there)
}

async function confirmRaise(message, detail) {
  if (SMOKE) return process.env.KHALFOUN_SMOKE_ALLOW_RAISE === '1';
  const { response } = await dialog.showMessageBox(win, {
    type: 'question', buttons: ['نعم، أسمح', 'لا'], defaultId: 1, cancelId: 1, title: 'خلفون', message, detail,
  });
  return response === 0;
}

function setupIpc(stores, executor) {
  ipcMain.handle('state:load', async (event) => {
    if (!fromApp(event)) return null;
    setTimeout(pageIsUp, 10000); // after his greeting and «آخر مرة وقفنا عند…»
    if (settings.voiceNews) setTimeout(() => tellVoiceNews(stores).catch(() => {}), 20000);
    const memory = await stores.memory.read();
    return {
      memory: Object.keys(memory).length ? memory : null, settings,
      voice: { available: whisper.available || cloudHears(), cloud: cloudHears() }, hear: hearInfo(),
      cloud: secrets.status(), platform: process.platform,
    };
  });

  // ----- the cloud: Azure and Gemini for hearing and voice, a Claude key (only the person's own keys)
  ipcMain.handle('cloud:status', (event) => (fromApp(event) ? secrets.status() : null));
  ipcMain.handle('cloud:set', async (event, patch) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    let err;
    try { err = await secrets.update(patch); } catch (e) { err = String(e?.message || e); }
    agent = null; // rebuilt with the new key on next use
    geminiEars = null;
    for (const id of Object.keys(KEY_MINDS)) if (patch && patch[`${id}Key`] !== undefined) mind?.brains?.clear(id); // 4.4 a new key: try it at once
    if (patch && patch.geminiKey !== undefined) mind?.brains?.clear('gemini'); // 5.6 the Gemini mind too
    if (patch && patch.audarKey !== undefined) useAudarKey();
    diag.write('cloud settings', { ...secrets.status(), error: err || undefined });
    send('hear', hearInfo());
    edgeFollows(); // 5.17: the cloud switch, or his Audar key
    if (!err) setTimeout(() => voice?.prerender(COMMON_PHRASES.map((t) => prepareForTTS(t))).catch(() => {}), 3000).unref?.();
    return err ? { ok: false, error: err, status: secrets.status() } : { ok: true, status: secrets.status() };
  });
  // 5.17: his Audar key and what is left of its free credit (asked at most every five minutes)
  let audarCredit = null; // {at, r}
  async function audarCheck() {
    if (audarCredit && Date.now() - audarCredit.at < 5 * 60 * 1000) return audarCredit.r;
    const r = await audarBalance(secrets.audarKey, { fetchFn: (u, i) => net.fetch(u, i) });
    audarCredit = { at: Date.now(), r };
    return r;
  }
  ipcMain.handle('audarcloud:status', async (event) => {
    if (!fromApp(event)) return null;
    const key = Boolean(secrets.audarKey);
    const r = key ? await audarCheck() : null;
    return { key, voice: audarCloudVoice(settings.audarCloudVoice), voices: AUDAR_CLOUD_VOICES, ok: r?.ok === true, error: r?.ok === false ? r.error : '', credit: creditLine(r?.balance, voice.audarModel()) };
  });
  ipcMain.handle('audarcloud:preview', async (event, id) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    if (!secrets.audarKey) return { ok: false, error: 'not_configured' };
    return voice.speak(prepareForTTS(AUDAR_SAMPLE), { provider: 'audarcloud', voice: audarCloudVoice(id) });
  });
  async function cloudTest() {
    const out = {};
    if (secrets.data.claude || secrets.data.gemini) Object.assign(out, await getAgent().verifyAll());
    if (secrets.azure) out.azure = await verifyAzure(secrets.azure);
    if (secrets.audarKey) { audarCredit = null; out.audar = await audarCheck(); } // 5.17
    for (const id of Object.keys(KEY_MINDS)) if (secrets.mindKey(id)) out[id] = await checkKey(id, secrets.mindKey(id), { fetchFn: (u, i) => net.fetch(u, i) }); // 4.4
    diag.write('cloud test', out);
    return out;
  }
  ipcMain.handle('cloud:test', async (event) => (fromApp(event) ? cloudTest() : null));
  /** 5.17: a new Audar key: «Audar» becomes a choice in the settings (his voice does not change by itself). */
  function useAudarKey() { audarCredit = null; voice?.wake(); }
  // 4.8 «جيب المفتاح»: open the service's own key page, then catch the key from the clipboard when he copies it
  let keyCatch = null;
  const stopCatch = () => { if (keyCatch) { clearInterval(keyCatch.timer); keyCatch = null; } };
  ipcMain.handle('cloud:catch-key', async (event, id) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const page = KEY_PAGES[String(id || '')];
    if (!page) return { ok: false, error: 'unknown' };
    stopCatch();
    const before = clipboard.readText();
    const until = Date.now() + CATCH_MS;
    keyCatch = { id, timer: setInterval(async () => {
      if (!keyCatch) return;
      if (Date.now() > until) { stopCatch(); send('cloud-key', { id, timeout: true }); return; }
      const got = catchKey(clipboard.readText(), { expect: id, before });
      if (!got) return;
      stopCatch();
      const patch = { [got.field]: got.key };
      if (id === 'eleven' && !secrets.eleven?.voice) patch.elevenVoice = CLIP_ELEVEN_VOICE; // a voice to start with: the Gulf one
      if (id === 'azure' && !secrets.data.azureRegion) patch.azureRegion = 'uaenorth'; // the region the steps tell him to pick
      let err;
      try { err = await secrets.update(patch); } catch (e) { err = String(e?.message || e); }
      agent = null; geminiEars = null;
      if (KEY_MINDS[id] || id === 'gemini') mind?.brains?.clear(id);
      diag.write('key caught', id, err || 'saved');
      if (id === 'audar' && !err) await useAudarKey(); // 5.17
      if (err) { send('cloud-key', { id, ok: false, error: err }); return; }
      const test = await cloudTest().catch(() => ({}));
      send('cloud-key', { id, ok: true, masked: maskKey(got.key), test: test[id === 'eleven' ? 'eleven' : id] || null, status: secrets.status() });
    }, CATCH_EVERY_MS) };
    keyCatch.timer.unref?.();
    shell.openExternal(page.url).catch(() => {});
    diag.write('key page', id);
    return { ok: true };
  });
  ipcMain.handle('cloud:catch-stop', (event) => { if (fromApp(event)) stopCatch(); return true; });
  // Writing a document, deck, table or diagram with the person's Claude key (the Claude mind writes with its own tools).
  ipcMain.handle('office:compose', async (event, payload) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    if (settings.mind === 'claude') return { ok: false, error: 'claude_only' }; // Claude writes through its own tools
    const p = payload && typeof payload === 'object' ? payload : {};
    const kind = KIND_SET.has(p.kind) ? p.kind : 'text';
    const req = { kind, topic: String(p.topic || '').slice(0, 300), count: Number(p.count) || null, raw: String(p.raw || '').slice(0, 400) };
    const prompt = composePrompt(req);
    const digitsLine = p.digits === 'latin' ? 'اكتب الأرقام بالأرقام 0123456789.' : 'اكتب كل الأرقام بالأرقام العربية المشرقية: ٠١٢٣٤٥٦٧٨٩.';
    const kidsLine = settings.kidsMode ? '\nالقارئ طفل: كلمات بسيطة جداً وجمل قصيرة.' : '';
    const system = `${prompt.system}\n${digitsLine}${kidsLine}`;
    const t0 = Date.now();
    if (!secrets.brain) return { ok: false, error: 'no_cloud' };
    const res = await getAgent().write({ system, user: prompt.user, timeoutMs: 40000 });
    if (!res.ok) { diag.write('compose', kind, 'failed:', res.error); return { ok: false, error: res.error }; }
    const plan = cleanPlan(kind, extractJson(res.text));
    diag.write('compose', kind, `«${req.topic.slice(0, 40)}» →`, plan ? `ok (${res.service || 'claude'}, ${((Date.now() - t0) / 1000).toFixed(1)} s)` : 'unusable answer');
    return plan ? { ok: true, plan } : { ok: false, error: 'unusable' };
  });
  // ----- his speaking voice (main/voice/providers.js): the service and voice the teacher chose
  const voiceCache = new VoiceCache(join(app.getPath('userData'), 'voice-cache'));
  studyCache = voiceCache;
  // «صوتي»: the engine lives in %LOCALAPPDATA% (a few GB, not roamed), his recording and library in the app data
  const myVoiceEngine = join(process.env.LOCALAPPDATA || app.getPath('appData'), 'Khalfoun3', 'voice-clone');
  myVoice = createMyVoice({
    dataDir: join(app.getPath('userData'), 'my-voice'), engineDir: myVoiceEngine,
    workerScript: () => placeWorker(join(ROOT, 'src', 'main', 'voice', 'my_voice_worker.py'), myVoiceEngine),
    spawnFn: spawn, log: (...a) => diag.write(...a),
    setPriority: (pid) => setPriority(pid, osConstants.priority.PRIORITY_BELOW_NORMAL),
    // in the background only when it disturbs nothing: on, on power, the PC idle for two minutes
    allowed: () => {
      if (SMOKE || process.platform !== 'win32') return { run: false, why: 'off' };
      if (settings.myVoice !== true) return { run: false, why: 'off' };
      if (settings.myVoiceAuto === false) return { run: false, why: 'manual' };
      if (powerMonitor.isOnBatteryPower?.()) return { run: false, why: 'battery' };
      if (powerMonitor.getSystemIdleTime() < 120) return { run: false, why: 'busy' };
      return { run: true };
    },
  });
  // 3.25 «صوت خلفون»: his own natural voice made on this PC (sherpa-onnx + Supertonic), no internet
  // and no key once the model is downloaded (once, ~130 MB, checksum-pinned, into %LOCALAPPDATA%)
  const localVoice = createLocalVoice({
    dir: join(process.env.LOCALAPPDATA || app.getPath('appData'), 'Khalfoun3', 'voices'),
    fetchFn: (url, init) => net.fetch(url, init), log: (...a) => diag.write(...a),
  });
  localVoice.check().catch(() => {});
  // 5.2 «صوت Audar الخليجي»: a Gulf voice made on this PC, copying his offline voice
  const audarEngine = join(process.env.LOCALAPPDATA || app.getPath('appData'), 'Khalfoun3', 'audar-voice');
  const voiceSample = async (file) => new Uint8Array(await readFile(join(ROOT, 'assets', 'voice', file))); // 5.17: the voices that come with him
  audarVoice = createAudarVoice({
    engineDir: audarEngine, dataDir: join(app.getPath('userData'), 'audar-voice'),
    workerScript: () => placeWorker(join(ROOT, 'src', 'main', 'voice', 'audar_worker.py'), audarEngine, 'khalfoun_audar_voice.py'),
    spawnFn: spawn, log: (...a) => diag.write(...a),
    makeRef: async (v, text) => {
      if (!localVoice.ready) return null;
      const r = await localVoice.speak(prepareForTTS(text), { voice: v, rate: 0, timeoutMs: 60000 });
      return r.ok ? r.audio : null;
    },
  });
  // 5.7 «ذاكرة الكلام»: the sentences he says often, made ahead in the voice in use (core/phrase-memory.js)
  const phrases = openPhraseMemory(join(app.getPath('userData'), 'voice-phrases.json'), { log: (...a) => diag.write(...a) });
  // 5.17 «صوت أونلاين»: عبدالله through the Edge that comes with Windows, no key. Opened with Khalfoun, so his first sentence does not wait for it
  edgeVoice = createEdgeVoice({
    dir: join(app.getPath('userData'), 'edge-voice'), log: (...a) => diag.write(...a), voice: () => voice?.voiceFor('edge'),
    onEvent: (e) => { send('edge-voice', { e }); if (e.t === 'error' && !['empty', 'not_ready'].includes(e.why)) voiceFellBack('edge', edgeVoice.online ? e.why : 'offline'); },
  });
  ipcMain.handle('edge-voice:say', (event, id, text) => {
    if (!fromApp(event) || !Number.isSafeInteger(id)) return false;
    lastSpokeAt = Date.now(); voiceBusyAt = lastSpokeAt;
    return edgeVoice.say(id, String(text || ''), { voice: voice.voiceFor('edge'), rate: edgeRate(settings.voiceRate) });
  });
  ipcMain.handle('edge-voice:ready', (event) => fromApp(event) && edgeVoice.ready);
  ipcMain.handle('edge-voice:hush', (event) => { if (fromApp(event)) edgeVoice.hush(); });
  app.on('before-quit', () => { edgeVoice?.stop(); localVoice.close(); audarVoice?.stop(); ears?.stop(); whisperServer?.stop(); phrases.save().catch(() => {}); });
  voice = createVoiceRouter({
    secrets, settings: () => settings, fetchFn: (url, init) => net.fetch(url, init), cache: voiceCache, mine: myVoice, local: localVoice, audar: audarVoice, edge: edgeVoice, phrases, sample: voiceSample,
    log: (...a) => diag.write(...a),
    saveVoice: (provider, name) => {
      if (provider !== 'azure' || !VOICE_IDS.includes(name)) return;
      settings = { ...settings, voiceName: name };
      stores.settings.write(settings).catch(() => {});
      diag.write('voice: kept the voice that works here', name);
    },
  });
  ipcMain.handle('voice:speak', async (event, text, turn, opts) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const p = voice.provider();
    if (p === 'windows' && !voice.mineOn()) return { ok: false, error: 'not_configured' };
    if (p === 'edge' && opts?.far === true) return { ok: false, error: 'use_far', far: true }; // 5.17: the online voice says it, no sound is needed
    const feeling = /^[a-z]{2,16}$/.test(String(opts?.feeling || '')) ? opts.feeling : ''; // 3.19: his emotion colours the voice
    lastSpokeAt = Date.now(); voiceBusyAt = lastSpokeAt;
    const r = await voice.speakTurn(String(text || '').slice(0, 6000), Number.isSafeInteger(turn) ? turn : undefined, { feeling });
    if (r?.fellBack) voiceFellBack(r.fellBack, r.why);
    return r;
  });
  // 5.7: when his chosen voice cannot speak (no internet, the month's free characters used up, Audar
  // still loading), his usual offline voice carries on and the teacher is told once, in a line
  let lastSpokeAt = 0;
  const fellBackTold = new Map();
  function voiceFellBack(from, why) {
    if (why === 'warming' || why === 'slow' || why === 'busy') return; // Audar loading or a slow sentence: normal, no note
    if (Date.now() - (fellBackTold.get(from) || 0) < 15 * 60 * 1000) return;
    fellBackTold.set(from, Date.now());
    const name = { edge: 'صوت عبدالله الأونلاين', azure: 'صوت Azure', gemini: 'صوت Gemini', elevenlabs: 'صوت ElevenLabs', audar: 'صوت Audar', audarcloud: 'صوت Audar' }[from] || 'الصوت اللي اخترته';
    const reason = why === 'quota' || why === 'no_credit' ? 'خلص رصيده' : why === 'offline' || why === 'timeout' ? 'ما فيه إنترنت' : why === 'bad_key' ? 'المفتاح ما اشتغل' : 'ما رد';
    diag.write('voice: fell back to the offline voice', from, why || '');
    // 5.17: Audar's free credit is given once: said plainly, with who speaks from now on
    if (from === 'audarcloud') { send('notice', { text: `${name} ${reason}، فبكمل بصوت ${voice.provider() === 'edge' ? 'عبدالله' : 'خلفون العادي'}${why === 'no_credit' ? '. تقدر تغيّر الصوت من الإعدادات.' : ' شوي وبعدين أرجع له.'}` }); return; }
    send('notice', { text: `${name} ${reason}، فبكمل بصوتي العادي شوي وبعدين أرجع له.` });
  }
  /** 5.17: Edge is open only while its voice may be needed: he talks, and it is chosen or stands by for Audar's cloud. */
  let talks = false;
  edgeFollows = (speaks = talks) => {
    talks = speaks;
    const p = settings.voiceProvider;
    const on = !SMOKE && talks && secrets.data?.use?.voice !== false && (p === 'edge' || (p === 'audar' && Boolean(secrets.audarKey)));
    if (on) edgeVoice.start().catch(() => {}); else edgeVoice.sleep();
  };
  setTimeout(async () => { const m = await stores.memory.read().catch(() => null); edgeFollows(Boolean(m?.speak)); }, 1500).unref?.();
  // 5.7 «ذاكرة الكلام»: every few minutes, when nothing is being said, the sentences he says often are
  // made ahead in the voice in use (a few at a time), so next time they play at once
  setInterval(() => {
    if (SMOKE || Date.now() - lastSpokeAt < 90 * 1000) return;
    voice.learnAhead({ limit: voice.provider() === 'audar' ? 3 : 6, busy: () => Date.now() - lastSpokeAt < 5000 })
      .then((r) => { if (r.made) diag.write('voice: frequent sentences made ahead', `+${r.made}, ready ${r.ready}/${r.wanted}`); })
      .catch(() => {});
  }, 3 * 60 * 1000).unref?.();
  // ----- «صوتي» in settings
  const myVoiceFound = join(app.getPath('downloads'), 'Khalfoun-voice', 'my-voice.wav'); // the first test recording
  let myVoiceInstall = null; // {step, error} while the engine is being installed
  /** What Khalfoun says without anything filled in at the moment: his library in his voice. */
  async function myVoiceLibrary() {
    let mem = {};
    try { mem = await stores.memory.read(); } catch { mem = {}; }
    // his replies with his name and the students' names, the classroom sentences, praise for each
    // student and the numbers: each already in the form the page sends (core/voice-corpus.js)
    return [...COMMON_PHRASES.map((l) => prepareForTTS(l)), ...buildCorpus({ name: String(mem.name || '').trim(), students: mem.classroom?.students || [] })].filter(Boolean);
  }
  const myVoiceStatus = () => ({ ...myVoice.status(), on: settings.myVoice === true, auto: settings.myVoiceAuto !== false, found: existsSync(myVoiceFound), install: myVoiceInstall });
  // His 3D body from the teacher's own VRM file (VRoid Studio / Blender). The file is copied into
  // his folder once; the page only ever gets its bytes, never a path.
  const avatarFile = join(app.getPath('userData'), 'avatar', 'khalfoun.vrm');
  ipcMain.handle('avatar:pick', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const pick = await dialog.showOpenDialog(win, { title: 'اختار شخصية خلفون (VRM)', properties: ['openFile'], filters: [{ name: 'VRM', extensions: ['vrm'] }] });
    if (pick.canceled || !pick.filePaths?.[0]) return { ok: false, error: 'canceled' };
    try {
      const st = await stat(pick.filePaths[0]);
      if (st.size > AVATAR_MAX_BYTES) return { ok: false, error: 'too_big' };
      const bytes = await readFile(pick.filePaths[0]);
      if (!isGlb(bytes)) return { ok: false, error: 'not_vrm' };
      await mkdir(join(app.getPath('userData'), 'avatar'), { recursive: true });
      await writeFile(avatarFile, bytes);
      diag.write(`avatar: VRM chosen (${Math.round(st.size / 1024)} KB)`);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  });
  ipcMain.handle('avatar:load', async (event) => {
    if (!fromApp(event) || !existsSync(avatarFile)) return null;
    try { const bytes = await readFile(avatarFile); return isGlb(bytes) ? new Uint8Array(bytes) : null; } catch { return null; }
  });
  // 5.0 «آلاف الحركات»: motion files the teacher imports once (BVH, VRMA), kept on his PC as clips
  ipcMain.handle('motions:status', async (event) => (fromApp(event) ? { count: await motionLib.count(), busy: motionLib.busy, builtIn: motionLib.builtIn || 0 } : null));
  ipcMain.handle('motions:import', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const pick = await dialog.showOpenDialog(win, { title: 'اختار مجلد الحركات (BVH أو VRMA)', properties: ['openDirectory'] });
    if (pick.canceled || !pick.filePaths?.[0]) return { ok: false, error: 'canceled' };
    return motionLib.importFolder(pick.filePaths[0], { progress: (done, total) => send('motions-progress', { done, total }) });
  });
  ipcMain.handle('motions:search', async (event, text, cat) => (fromApp(event) ? motionLib.search(String(text || '').slice(0, 80), 8, { cat: typeof cat === 'string' ? cat.slice(0, 20) : null }) : []));
  // 5.1 the built-in teaching motions: the list for the settings, and a copy as BVH files for Blender
  ipcMain.handle('motions:catalogue', (event) => (fromApp(event) ? motionLib.catalogue() : []));
  ipcMain.handle('motions:exportTeach', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const pick = await dialog.showOpenDialog(win, { title: 'اختار مجلد تحط فيه حركات الشرح (BVH لبلندر)', properties: ['openDirectory', 'createDirectory'] });
    if (pick.canceled || !pick.filePaths?.[0]) return { ok: false, error: 'canceled' };
    try { return { ok: true, ...(await motionLib.exportTeach(pick.filePaths[0])) }; } catch (e) { console.warn('motions export failed:', e?.message); return { ok: false, error: 'write' }; }
  });
  ipcMain.handle('motions:get', async (event, id) => (fromApp(event) ? motionLib.get(id) : null));
  ipcMain.handle('motions:clear', async (event) => (fromApp(event) ? motionLib.clear() : false));
  ipcMain.handle('myvoice:status', (event) => (fromApp(event) ? myVoiceStatus() : null));
  ipcMain.handle('myvoice:import', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const r = await myVoice.importReference(myVoiceFound);
    return { ...r, status: myVoiceStatus() };
  });
  ipcMain.handle('myvoice:record', async (event, wav) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    if (!(wav instanceof Uint8Array) || wav.length > 8 * 1024 * 1024) return { ok: false, error: 'bad' };
    const r = await myVoice.setReference(wav);
    return { ...r, status: myVoiceStatus() };
  });
  ipcMain.handle('myvoice:reference', async (event) => (fromApp(event) ? myVoice.reference() : null));
  ipcMain.handle('myvoice:build', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const added = await myVoice.want((await myVoiceLibrary()).join('\n'), 1);
    await myVoice.buildNow();
    diag.write('my voice: build now', `+${added}`);
    return { ok: true, added, status: myVoiceStatus() };
  });
  ipcMain.handle('myvoice:install', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    if (process.platform !== 'win32') return { ok: false, error: 'unsupported' };
    if (myVoiceInstall && !myVoiceInstall.done) return { ok: true, status: myVoiceStatus() };
    myVoiceInstall = { step: 'start', done: false };
    const script = await placeWorker(join(ROOT, 'src', 'main', 'voice', 'my-voice-setup.ps1'), myVoiceEngine, 'khalfoun_my_voice_setup.ps1');
    const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-Base', myVoiceEngine], { windowsHide: true });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (t) => {
      for (const line of String(t).split(/\r?\n/)) {
        const m = /^(STEP|FAIL|DONE)\s*(\w*)/.exec(line.trim());
        if (!m) continue;
        if (m[1] === 'STEP') myVoiceInstall.step = m[2];
        if (m[1] === 'FAIL') myVoiceInstall = { ...myVoiceInstall, error: m[2], done: true };
        if (m[1] === 'DONE') myVoiceInstall = { step: 'done', done: true };
        diag.write('my voice install:', line.trim());
      }
    });
    child.on('exit', (code) => { if (!myVoiceInstall.done) myVoiceInstall = { ...myVoiceInstall, done: true, error: code ? `exit ${code}` : '' }; });
    return { ok: true, status: myVoiceStatus() };
  });
  setInterval(() => { myVoice.tick().catch(() => {}); }, 30000).unref?.();
  setTimeout(async () => { if (settings.myVoice === true && !SMOKE) await myVoice.want((await myVoiceLibrary()).join('\n'), 1).catch(() => {}); }, 60000).unref?.();
  ipcMain.handle('voice:info', (event) => (fromApp(event) ? voice.info() : null));
  // ----- 3.25: the offline voice in settings (download, progress, a sample)
  const AUDAR_SAMPLE = 'هلا والله يا شباب! اليوم عندنا مسألة حلوة. خمسة زائد سبعة، كم يطلع؟ لا تستعجلوا، فكروا شوي.'; // 5.17
  const OFFLINE_SAMPLE = 'هلا يا شباب! أنا خلفون، وهذا صوتي الجديد. ثلاثة زائد أربعة يساوي سبعة، صح؟';
  ipcMain.handle('localvoice:status', (event) => (fromApp(event) ? { ...localVoice.status(), voice: voice.voiceFor('offline'), copies: voice.voiceFor('audar'), auto: settings.offlineVoiceAuto !== false } : null));
  ipcMain.handle('localvoice:install', (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    localVoice.install().then((r) => { if (r.ok) win?.webContents.send('localvoice:ready'); }).catch(() => {});
    return { ok: true, status: localVoice.status() };
  });
  ipcMain.handle('localvoice:preview', async (event, id) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const v = LOCAL_VOICE_IDS.includes(id) ? id : voice.voiceFor('offline');
    return localVoice.speak(prepareForTTS(OFFLINE_SAMPLE), { voice: v, rate: settings.voiceRate ?? -5, timeoutMs: 60000 });
  });
  // ----- 5.2: the Audar trial voice in settings (free Hugging Face token, install, a sample)
  let audarInstall = null; // {step, error, done} while it is being installed
  let hfCatch = null;
  const audarStatus = () => ({
    ...audarVoice.status(), voice: voice.voiceFor('audar'), hf: Boolean(secrets.data.hfToken), localReady: Boolean(localVoice.ready),
    unsupported: process.platform !== 'win32', installing: Boolean(audarInstall && !audarInstall.done), step: audarInstall?.step || '',
    ...(audarInstall?.done && audarInstall.error ? { error: audarInstall.error } : {}),
  });
  ipcMain.handle('audar:status', (event) => (fromApp(event) ? audarStatus() : null));
  ipcMain.handle('audar:catch-token', (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    if (hfCatch) clearInterval(hfCatch);
    const before = clipboard.readText();
    const until = Date.now() + CATCH_MS;
    hfCatch = setInterval(async () => {
      if (Date.now() > until) { clearInterval(hfCatch); hfCatch = null; send('audar-token', { timeout: true }); return; }
      const token = catchHfToken(clipboard.readText(), before);
      if (!token) return;
      clearInterval(hfCatch); hfCatch = null;
      let err;
      try { err = await secrets.update({ hfToken: token }); } catch (e) { err = String(e?.message || e); }
      diag.write('hugging face token caught', err || 'saved');
      send('audar-token', err ? { ok: false, error: err } : { ok: true, masked: maskKey(token), status: audarStatus() });
    }, CATCH_EVERY_MS);
    hfCatch.unref?.();
    shell.openExternal(HF_PAGES.terms).catch(() => {});
    setTimeout(() => shell.openExternal(HF_PAGES.token).catch(() => {}), 1500).unref?.();
    return { ok: true };
  });
  ipcMain.handle('audar:catch-stop', (event) => { if (fromApp(event) && hfCatch) { clearInterval(hfCatch); hfCatch = null; } return true; });
  ipcMain.handle('audar:forget-token', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    await secrets.update({ hfToken: '' });
    return { ok: true, status: audarStatus() };
  });
  ipcMain.handle('audar:install', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    if (process.platform !== 'win32') return { ok: false, error: 'unsupported' };
    const token = secrets.hfToken;
    if (!token) return { ok: false, error: 'no_token' };
    if (audarInstall && !audarInstall.done) return { ok: true, status: audarStatus() };
    audarInstall = { step: 'start', done: false };
    const script = await placeWorker(join(ROOT, 'src', 'main', 'voice', 'audar-setup.ps1'), audarEngine, 'khalfoun_audar_setup.ps1');
    // the token goes in the environment of this one download, never on a command line or in a file
    const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-Base', audarEngine], { windowsHide: true, env: { ...process.env, HF_TOKEN: token } });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (t) => {
      for (const line of String(t).split(/\r?\n/)) {
        const m = /^(STEP|FAIL|DONE)\s*(\w*)/.exec(line.trim());
        if (!m) continue;
        if (m[1] === 'STEP') audarInstall.step = m[2];
        if (m[1] === 'FAIL') audarInstall = { ...audarInstall, error: m[2], done: true };
        if (m[1] === 'DONE') { audarInstall = { step: 'done', done: true }; send('audar-ready'); }
        diag.write('audar install:', line.trim());
      }
    });
    child.on('exit', (code) => { if (!audarInstall.done) audarInstall = { ...audarInstall, done: true, error: code ? `exit ${code}` : '' }; });
    return { ok: true, status: audarStatus() };
  });
  ipcMain.handle('audar:preview', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    if (!localVoice.ready) return { ok: false, error: 'no_local_voice' };
    await audarVoice.warm();
    for (let i = 0; i < 120 && audarVoice.status().warming; i += 1) await new Promise((r) => setTimeout(r, 1000)); // the first load takes a while
    const r = await audarVoice.speak(prepareForTTS(OFFLINE_SAMPLE), { voice: voice.voiceFor('audar'), timeoutMs: 120000 });
    return r.ok ? { ok: true, audio: r.audio, audio_s: r.audio_s, took_s: r.took_s, status: audarStatus() } : { ok: false, error: r.error, status: audarStatus() };
  });
  setInterval(() => audarVoice.tick(), 60000).unref?.();
  // chosen as his voice: the engine starts a little after Khalfoun opens, so the first lesson is ready
  setTimeout(() => { if (!SMOKE && voice.provider() === 'audar') audarVoice.warm().catch(() => {}); }, 20000).unref?.();
  // his voice on this PC comes on the first day, without a button:
  // downloaded quietly once (off in settings for a slow or metered connection)
  setTimeout(async () => {
    if (SMOKE || settings.offlineVoiceAuto === false) return; // (5.17: with an Azure key too: this voice stands in when the internet goes)
    if (await localVoice.check()) return;
    diag.write('local voice: downloading the natural voice');
    const r = await localVoice.install();
    if (r.ok) win?.webContents.send('localvoice:ready');
  }, 45000).unref?.();
  // «جرّب الصوت» in settings: a sample line in the Azure voice he is looking at.
  const SAMPLE = 'هلا والله يا أستاذ! أنا خلفون، وهذا صوتي. ثلاثة زائد أربعة يساوي سبعة.';
  ipcMain.handle('voice:preview', async (event, name) => {
    if (!fromApp(event) || !VOICE_IDS.includes(name)) return { ok: false, error: 'forbidden' };
    if (!secrets.azure) return { ok: false, error: 'not_configured' };
    return voice.speak(prepareForTTS(SAMPLE), { provider: 'azure', voice: name });
  });
  // «اختبار الأصوات»: the same Omani maths sentence in every voice he has a key for, shuffled.
  const AB_SENTENCE = 'هلا يا شباب! اليوم بنحل المعادلة: س² + ٣ = ١٢. أول شي ننقل الثلاثة للطرف الثاني، فيصير س² = ٩. يعني س يساوي ثلاثة أو سالب ثلاثة. أحسنتم!';
  ipcMain.handle('voice:compare', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const list = await voice.compare(prepareForTTS(AB_SENTENCE));
    diag.write('voice test:', list.map((c) => `${c.label}=${c.provider}/${c.voice}${c.ok ? '' : ` (${c.error})`}`).join(' '));
    return { ok: list.some((c) => c.ok), list };
  });
  const prerender = () => {
    if (SMOKE || voice.provider() === 'windows') return;
    voice.prerender(COMMON_PHRASES.map((t) => prepareForTTS(t))).then((n) => { if (n) diag.write('voice: made common phrases ahead', n); }).catch(() => {});
  };
  setTimeout(prerender, 20000).unref?.();

  ipcMain.handle('memory:save', async (event, data) => {
    if (!fromApp(event) || !data || typeof data !== 'object') return false;
    const json = JSON.stringify(data);
    if (json.length > 2 * 1024 * 1024) { diag.write(`memory: not saved, too big (${json.length} bytes)`); return false; }
    const clean = JSON.parse(json);
    // Permission settings live in the main process only.
    delete clean.level; delete clean.kidsMode; delete clean.onboarded;
    const kept = await stores.memory.write(clean);
    pageSaved?.();
    mind?.setNames?.(clean.classroom?.students, clean.hideNames === true);
    if (typeof clean.speak === 'boolean') edgeFollows(clean.speak); // 5.17
    return kept;
  });

  // ----- 3.14: the long memory (panel, recall, the teacher's sentences, the meaning model)
  const memModelDir = join(app.getPath('userData'), 'memory-model');
  let memModelJob = null;
  // ----- 5.4: the teacher's books (main/books/)
  registerBooksIpc({ ipcMain, fromApp, store: () => bookStore,
    pickPdf: async () => {
      if (SMOKE || !win) return null;
      const pick = await dialog.showOpenDialog(win, { title: 'اختار كتاب أو ملف PDF', properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] });
      return pick.canceled ? null : pick.filePaths[0] || null;
    },
    onProgress: (p) => send('books-progress', p) });
  registerMemoryIpc({ ipcMain, fromApp, db: () => memoryDb, notes: async (text) => (mind?.forgetWords ? mind.forgetWords(text) : 0), model: {
    status: async () => ({ ready: await embedModelReady(memModelDir), loaded: Boolean(memoryDb?.list().status.model), busy: Boolean(memModelJob), mb: EMBED_MODEL.approxMB, license: EMBED_MODEL.license }),
    download: async () => {
      if (memModelJob || setupJob) return { ok: false, error: 'busy' };
      memModelJob = true;
      try {
        await setupEmbedModel({ dir: memModelDir, fetchFn: (url, init) => net.fetch(url, init), headFn: (url, init) => fetch(url, init), onProgress: (p) => send('setup-progress', { kind: 'memory', ...p }) });
        const ok = await loadMemoryModel(memModelDir);
        diag.write('memory model download →', ok ? 'ready' : 'downloaded but could not load');
        return { ok };
      } catch (err) {
        diag.write('memory model download failed:', String(err?.message || err));
        return { ok: false, error: String(err?.message || err), text: setupErrorText(err) };
      } finally { memModelJob = null; }
    },
  } });

  // ----- Khalfoun 3: the lesson's state survives a crash, and every answer's time is measured
  const lessonFile = join(app.getPath('userData'), 'lesson-state.json');
  let lessonTimer = null; let lessonPending = null;
  ipcMain.on('lesson:save', (event, st) => {
    if (!fromApp(event) || !st || typeof st !== 'object') return;
    const json = JSON.stringify({ at: Date.now(), state: st });
    if (json.length > 2e6) return;
    lessonPending = json;
    // atomic (temp file, then rename): a crash mid-write never leaves half a lesson behind
    if (!lessonTimer) lessonTimer = setTimeout(() => { lessonTimer = null; const tmp = `${lessonFile}.tmp`; writeFile(tmp, lessonPending).then(() => rename(tmp, lessonFile)).catch(() => {}); }, 1500);
  });
  ipcMain.handle('lesson:load', async (event) => {
    if (!fromApp(event)) return null;
    try {
      const j = JSON.parse(await readFile(lessonFile, 'utf8'));
      return j && Date.now() - j.at < 45 * 60 * 1000 ? j : null; // a lesson from long ago is not brought back
    } catch { return null; }
  });
  ipcMain.on('metrics:note', (event, m) => {
    if (!fromApp(event) || !m) return;
    if (meter.note(m.kind, m.ms)) { diag.write('latency', m.kind, `${Math.round(m.ms)} ms`); metricsDirty = true; }
  });
  ipcMain.handle('metrics:report', (event) => (fromApp(event) ? { report: meter.report(), lines: meter.lines() } : null));
  // ----- hearing while he talks: the words are ready when he stops (5.16: the best free ear that works now)
  let stream = null; let streamSamples = 0; let streamToHim = false;
  ipcMain.handle('stt:stream-start', async (event, toHim) => {
    if (!fromApp(event)) return { ok: false };
    handsReady();
    if (!cloudHears() || settings.streamStt === false) return { ok: false, error: 'off' };
    try {
      if (secrets.azure) streamSdk ??= (await import('microsoft-cognitiveservices-speech-sdk')).default;
      stream?.cancel();
      streamSamples = 0; streamToHim = toHim === true;
      stream = ears.stream({ onPartial: (text) => send('stt-partial', { text }), wav: (samples) => encodeWav(samples, 16000) });
      return stream ? { ok: true, service: stream.service } : { ok: false, error: 'not_ready' };
    } catch (err) { diag.write('stream stt could not start', String(err?.message || err)); stream = null; return { ok: false, error: 'failed' }; }
  });
  ipcMain.on('stt:stream-push', (event, samples) => {
    if (!fromApp(event) || !stream || !(samples instanceof Float32Array) || samples.length > 48000) return;
    streamSamples += samples.length;
    stream.push(samples);
  });
  const countStream = () => {
    const seconds = streamSamples / 16000; streamSamples = 0;
    if (seconds > 0 && azureCounts()) { secrets.count(seconds, false); clearTimeout(saveUsageTimer); saveUsageTimer = setTimeout(() => secrets.save().catch(() => {}), 5000); }
    return seconds;
  };
  ipcMain.handle('stt:stream-end', async (event) => {
    if (!fromApp(event) || !stream) return { ok: false, error: 'none' };
    const s = stream; stream = null;
    const seconds = countStream(); const t0 = Date.now(); const toHim = streamToHim;
    const r = await s.end();
    // what the class said is not written down: only that something was heard
    if (r.ok && !toHim && !/خل.?ف|خالف|حلفو/.test(r.text)) { wakeHeard.checks += 1; return r; }
    diag.write(`voice (live, ${r.service || s.service}, ${seconds.toFixed(1)} s) →`, r.ok ? `«${r.text}» ${Date.now() - t0} ms after he stopped` : `failed: ${r.error}`);
    return r;
  });
  ipcMain.on('stt:stream-cancel', (event) => { if (fromApp(event)) { stream?.cancel(); if (stream) countStream(); stream = null; } });
  // the live camera screen: closed on the PC → the phone is told to stop; zoomed in → sharper frames
  ipcMain.on('live:state', (event, st) => {
    if (!fromApp(event) || !st || typeof st !== 'object') return;
    liveHiRes = st.hires === true;
    if (st.open === false) phoneMic?.endLive?.();
  });
  // ----- the weekly participation report (Excel, in Documents\خلفون)
  // the question board: the rectangle the teacher drew, taken sharp from the screen (Khalfoun hidden, cameras covered)
  ipcMain.handle('screen:region', async (event, r) => {
    if (!fromApp(event) || !r || ![r.x, r.y, r.w, r.h].every(Number.isFinite) || r.w < 8 || r.h < 8) return { ok: false, error: 'bad' };
    if (!mind) return { ok: false, error: 'no_eyes' };
    const res = await mind.snap({ x: r.x, y: r.y, w: r.w, h: r.h }, { overlay: true, max: 2600 });
    diag.write('question board: took', `${Math.round(r.w)}×${Math.round(r.h)}`, res.ok ? 'ok' : res.error);
    return res;
  });
  // «اقرا الشريحه», «ظلل السطر الثاني», «حط سهم على المعادلة»: the screen's own text (PowerPoint
  // itself, else OCR of the masked screen) → what to say, or where to mark (overlay pixels)
  // 3.20 the screen state (cheapest first, main/screen-watch.js): the page's «هذا» and its proactive gate.
  // own = the page's own things (Khalfoun, his bubble, his drawings), left out of «what changed».
  ipcMain.handle('screen:state', async (event, o) => {
    if (!fromApp(event) || !mind?.screenState) return { ok: false, error: 'forbidden' };
    // 5.3: no list sent is «not told» (the last places are kept), an empty list clears them
    const own = Array.isArray(o?.own) ? o.own.slice(0, 12).map((r) => ({ x: Number(r?.x) || 0, y: Number(r?.y) || 0, w: Math.max(0, Number(r?.w) || 0), h: Math.max(0, Number(r?.h) || 0) })) : undefined;
    return mind.screenState({ maxAge: Math.max(0, Math.min(10000, Number(o?.maxAge) || 2000)), own });
  });
  ipcMain.handle('screen:present', async (event, p) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const c = cleanPresent(p);
    if (!c) return { ok: false, error: 'bad' };
    if (!settings.level || settings.level < 2) return { ok: false, error: 'level_too_low' };
    if (!mind) return { ok: false, error: 'no_eyes' };
    if (c.op === 'read') {
      const t = await mind.read().catch(() => null);
      if (!t?.ok) { diag.write('present: read', `failed: ${t?.error}`); return { ok: false, error: t?.error || 'no_screen' }; }
      // a whole-screen reading: only what is in the window in front (the slide is already its own window)
      const text = spokenText(t.source === 'ocr' ? { ...t, lines: frontLines(t.lines, await frontWindowRect().catch(() => null)) } : t);
      // (this PC's own log: the start of what he read, like «شو مكتوب»)
      diag.write('present: read', `${t.source} ${t.lines.length} lines «${text.replace(/\s+/g, ' ').slice(0, 120)}»`);
      return { ok: true, source: t.source, text };
    }
    const hit = await mind.resolve(c.target).catch(() => null);
    diag.write('present:', c.style, `«${c.target}»`, '→', hit?.ok ? `${hit.source} ${hit.ids.join('-')}` : `failed: ${hit?.error}`);
    if (!hit?.ok) return { ok: false, error: hit?.error || 'not_found' };
    return { ok: true, rect: mind.toOverlayRect(hit.rect), text: String(hit.text || '').slice(0, 200), style: c.style };
  });
  ipcMain.handle('actions:recent', (event) => (fromApp(event) ? actionLog.slice(-100).reverse() : []));
  ipcMain.handle('inbox:add', (event, it) => {
    if (!fromApp(event)) return null;
    const item = inbox.add(it);
    if (item) diag.write('phone inbox: added', item.kind, `«${item.title}»`);
    return item ? { id: item.id } : null;
  });
  ipcMain.handle('phone:unpair', async (event) => {
    if (!fromApp(event)) return { ok: false };
    phoneMic?.stop();
    const r = await phoneMic?.start();
    diag.write('phone: unpaired, new pairing key');
    return r || { ok: false };
  });
  ipcMain.handle('report:weekly', async (event, data) => {
    if (!fromApp(event) || !data || typeof data !== 'object') return { ok: false, error: 'forbidden' };
    if (JSON.stringify(data).length > 3e6) return { ok: false, error: 'too_big' };
    const rep = weeklyReport(data.room || {}, data.attendance || {}, { now: Date.now() });
    if (!rep.rows.length) return { ok: false, error: 'no_students' };
    const dir = join(SMOKE ? app.getPath('temp') : app.getPath('documents'), 'خلفون');
    await mkdir(dir, { recursive: true });
    const d = new Date();
    const file = join(dir, `تقرير-المشاركة-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.xlsx`);
    await writeFile(file, await buildXlsx({ title: rep.title, columns: rep.columns, rows: rep.rows }));
    if (!SMOKE) shell.openPath(file).catch(() => {});
    diag.write('weekly report', file, rep.summary);
    return { ok: true, file, summary: rep.summary };
  });
  ipcMain.handle('math:solve', async (event, q) => {
    if (!fromApp(event) || !q || typeof q !== 'object') return { ok: false, error: 'forbidden' };
    return mathEngine.solve(String(q.task || ''), String(q.expr || '').slice(0, 300));
  });
  ipcMain.on('soft-confirm:answer', (event, a) => { if (fromApp(event) && a && typeof a.id === 'string') softWaits.get(a.id)?.(a.ok !== false); });
  ipcMain.handle('emergency:set', (event, on) => { if (!fromApp(event)) return { ok: false }; setHalted(!!on, 'page'); return { ok: true, on: halted }; });
  ipcMain.handle('actions:undo', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const r = await executor.undo();
    diag.write('undo (last action) →', r.ok ? `ok (${r.data?.from})` : r.error);
    return r;
  });
  ipcMain.handle('settings:update', async (event, patch) => {
    if (!fromApp(event)) return { ok: false, settings };
    const next = { ...settings, ...sanitizeSettingsPatch(patch) };
    if (settings.onboarded) {
      // Giving Khalfoun more power after setup always needs a real dialog from the system, not the page.
      if (next.level > settings.level) {
        const info = LEVEL_INFO[next.level];
        if (!(await confirmRaise(`تسمح لخلفون بمستوى «${info.name}»؟`, info.can))) return { ok: false, settings };
      }
      if (settings.kidsMode && !next.kidsMode) {
        if (!(await confirmRaise('إيقاف وضع الأطفال؟', 'خلفون بيقدر يعدّل الملفات ويفتح أي موقع حسب مستوى الإذن.'))) return { ok: false, settings };
      }
    } else if (next.onboarded && !next.level) {
      next.level = 1;
    }
    const providerChanged = (next.provider || 'subscription') !== (settings.provider || 'subscription');
    if (next.offlineVoice !== settings.offlineVoice) audarVoice?.forgetReferences().catch(() => {}); // 5.2 Audar copies the new voice
    if (next.voiceProvider === 'audar' && settings.voiceProvider !== 'audar' && !secrets.audarKey) audarVoice?.warm().catch(() => {});
    const prev = settings;
    settings = next;
    if (next.voiceProvider !== prev.voiceProvider) edgeFollows(); // 5.17
    await stores.settings.write(settings);
    liveEye?.apply().catch(() => {}); // 5.15
    if (providerChanged) { mind?.close(); diag.write('provider →', settings.provider); }
    // 3.24 who Khalfoun is talking to is in his standing instructions: start a fresh session with them
    else if (personaChanged(prev, settings)) mind?.reset();
    diag.write('settings', { level: settings.level, kidsMode: settings.kidsMode, onboarded: settings.onboarded });
    return { ok: true, settings };
  });

  // ----- Khalfoun's own ear: the teacher's recordings (and Azure voices) to train it on his name.
  // Kept on his computer in userData/wake-data; nothing is sent anywhere from here.
  const earDir = join(app.getPath('userData'), 'wake-data');
  ipcMain.handle('ear:save', async (event, kind, bytes) => {
    if (!fromApp(event) || !['call', 'other', 'room'].includes(kind)) return { ok: false, error: 'forbidden' };
    const b = bytes instanceof Uint8Array ? bytes : null;
    if (!b || b.length < 44 || b.length > 12e6 || String.fromCharCode(...b.subarray(0, 4)) !== 'RIFF') return { ok: false, error: 'bad_audio' };
    await mkdir(join(earDir, kind), { recursive: true });
    const name = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}.wav`;
    await writeFile(join(earDir, kind, name), b);
    return { ok: true, name };
  });
  ipcMain.handle('ear:stats', async (event) => {
    if (!fromApp(event)) return null;
    const out = {};
    for (const k of EAR_KINDS) { try { out[k] = (await readdir(join(earDir, k))).filter((n) => n.endsWith('.wav')).length; } catch { out[k] = 0; } }
    out.azure = Boolean(secrets.azure);
    return out;
  });
  // 3.38 «أذن الصف»: the sounds of the room (laughing, clapping, chatter) named on this PC, off unless he turns it on
  const roomEar = createRoomEar({ dir: join(app.getPath('userData'), 'ear-room'), log: (...a) => diag.write(...a) });
  ipcMain.handle('roomEar:status', async (event) => { if (!fromApp(event)) return null; await roomEar.check(); return roomEar.status(); });
  ipcMain.handle('roomEar:install', async (event) => { if (!fromApp(event)) return { ok: false, error: 'forbidden' }; return roomEar.install(); });
  ipcMain.handle('roomEar:tag', async (event, samples) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    if (!(samples instanceof Float32Array) || samples.length > 32000) return { ok: false, error: 'bad_audio' };
    return roomEar.tag(samples);
  });
  app.on('will-quit', () => roomEar.close());
  // 3.39 «بصمة صوتك» and «قفل على صوت المنادي»: whose voice a sentence is, on this PC, off unless he turns it on
  voicePrint = createVoicePrint({ dir: join(app.getPath('userData'), 'voice-print'), store: new JsonStore(app.getPath('userData'), 'voice-print.json', {}), log: (...a) => diag.write(...a), fetchFn: (url, init) => net.fetch(url, init) });
  ipcMain.handle('voicePrint:status', async (event) => (fromApp(event) ? voicePrint.status() : null));
  ipcMain.handle('voicePrint:install', async (event) => (fromApp(event) ? voicePrint.install() : { ok: false, error: 'forbidden' }));
  ipcMain.handle('voicePrint:enroll', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const ref = await myVoice?.reference?.().catch(() => null);
    if (!ref) return { ok: false, error: 'no_recording' };
    const inst = await voicePrint.install();
    if (!inst.ok) return inst;
    return voicePrint.enroll(Buffer.isBuffer(ref) ? ref : Buffer.from(ref));
  });
  ipcMain.handle('voicePrint:settings', async (event, patch) => (fromApp(event) && patch && typeof patch === 'object' ? voicePrint.settings({ ownerOn: patch.ownerOn === true, lockOn: patch.lockOn === true, forget: patch.forget === true }) : null));
  ipcMain.handle('voicePrint:note', async (event, wav) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    if (!(wav instanceof Uint8Array) || wav.length > 4e6) return { ok: false, error: 'bad_audio' };
    return voicePrint.note(Buffer.from(wav.buffer, wav.byteOffset, wav.byteLength));
  });
  ipcMain.handle('voicePrint:wake', async (event) => (fromApp(event) ? voicePrint.wake() : false));
  app.on('will-quit', () => voicePrint.close());
  // 3.39 «اختبار السمع العُماني»: his 60 sentences heard by every engine he has now (whisper on the PC, Azure, Gemini)
  const earBench = createEarBench({
    dir: join(app.getPath('userData'), 'ear-bench'),
    log: (...a) => diag.write(...a),
    engines: () => {
      const out = {};
      if (whisper.available) out['Whisper على الجهاز'] = (b) => transcribe(whisper, b, { purpose: 'command', threads: Math.min(8, Math.max(2, cpus().length - 1)), words: [], fast: false, server: whisperServer });
      if (ears?.list().some((e) => e.name === 'chrome' && e.usable)) out['أذن كروم'] = (b) => ears.by('chrome', b); // 5.16
      if (ears?.list().some((e) => e.name === 'gemini' && e.usable)) out['أذن Gemini الحية'] = (b) => ears.by('gemini', b);
      if (secrets.azure) out.Azure = (b) => transcribeAzure(secrets.azure, b, { timeoutMs: 10000 });
      if (secrets.geminiKey) out.Gemini = (b) => { geminiEars ||= new GeminiAgent({ key: secrets.geminiKey, fetchFn: (url, init) => net.fetch(url, init) }); return geminiEars.transcribe(b, { timeoutMs: 12000 }); };
      return out;
    },
  });
  ipcMain.handle('bench:sentences', async (event) => (fromApp(event) ? { sentences: earBench.sentences, recorded: await earBench.recorded() } : null));
  ipcMain.handle('bench:save', async (event, n, wav) => (fromApp(event) ? earBench.save(n, wav instanceof Uint8Array ? wav : null) : { ok: false, error: 'forbidden' }));
  ipcMain.handle('bench:run', async (event) => (fromApp(event) ? earBench.run() : { ok: false, error: 'forbidden' }));
  ipcMain.handle('bench:forget', async (event) => (fromApp(event) ? earBench.forget() : { ok: false, error: 'forbidden' }));
  // The trained ear (khalfoun-ear.onnx + ear.json in userData/ear), with the two shared models.
  ipcMain.handle('ear:models', async (event) => {
    if (!fromApp(event)) return null;
    const dir = join(app.getPath('userData'), 'ear');
    let cls; let config = {};
    try { cls = await readFile(join(dir, 'khalfoun-ear.onnx')); } catch { return null; }
    try { config = JSON.parse(await readFile(join(dir, 'ear.json'), 'utf8')); } catch { /* defaults */ }
    const num = (v, d, lo, hi) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
    const [mel, emb] = await Promise.all([readFile(join(ROOT, 'assets', 'ear', 'melspectrogram.onnx')), readFile(join(ROOT, 'assets', 'ear', 'embedding_model.onnx'))]);
    const out = {
      mel: new Uint8Array(mel), emb: new Uint8Array(emb), cls: new Uint8Array(cls),
      config: { mode: earModeFor(config), threshold: num(config.threshold, 0.5, 0.05, 0.99), high: num(config.high, 0.85, 0.1, 1), version: String(config.version || '').slice(0, 40) },
    };
    diag.write('ear model', out.config);
    return out;
  });
  let earTtsRunning = false;
  ipcMain.handle('ear:tts', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    if (!secrets.azure) return { ok: false, error: 'not_configured' };
    if (earTtsRunning) return { ok: false, error: 'busy' };
    earTtsRunning = true;
    const plan = earTtsPlan();
    const skipVoices = new Set(); // not offered in this Azure region
    let done = 0; let failed = 0; let made = 0;
    try {
      for (const k of ['tts-call', 'tts-other']) await mkdir(join(earDir, k), { recursive: true });
      const queue = [...plan];
      const worker = async () => {
        while (queue.length) {
          const c = queue.shift();
          const file = join(earDir, c.kind, `${c.name}.wav`);
          if (skipVoices.has(c.voice) || (await stat(file).then(() => true, () => false))) { done += 1; continue; }
          const r = await sampleAzure(secrets.azure, c);
          if (r.ok) { await writeFile(file, r.wav); made += 1; } else {
            failed += 1;
            if (r.error === 'http_400' || r.error === 'http_404') skipVoices.add(c.voice);
            if (r.error === 'bad_key') { queue.length = 0; }
          }
          done += 1;
          if (done % 5 === 0 || !queue.length) send('ear-progress', { done, total: plan.length });
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      diag.write('ear voices', { made, failed, skipped: [...skipVoices] });
      return { ok: true, made, failed, voices: EAR_VOICES.length - skipVoices.size };
    } finally { earTtsRunning = false; }
  });

  // ----- the teacher's phone as a wireless microphone (only while he turns it on)
  phoneMic = createPhoneMic({
    dir: app.getPath('userData'),
    pagePath: join(ROOT, 'src', 'phone', 'index.html'),
    makeCert: (attrs, opts) => selfsigned.generate(attrs, opts),
    toQr: (url) => QRCode.toDataURL(url, { margin: 1, width: 280, errorCorrectionLevel: 'M' }),
    onAudio: (pcm) => send('phone-audio', { pcm }),
    onSay: (wav) => { if (win) win.showInactive(); send('phone-say', { wav }); },
    onStatus: (st) => { diag.write('phone mic', st); send('phone-status', st); },
    onCommand: (name) => {
      if (name === 'emergency') { setHalted(!halted, 'phone'); return; }
      if (win) win.showInactive(); send('phone-cmd', { name });
    },
    onWhisper: (text) => send('phone-whisper', { text }),
    onPhoto: (purpose, photo) => { if (win) win.showInactive(); send('phone-photo', { purpose, photo }); },
    getState: () => phoneUiState,
    getInbox: () => inbox.list(),
    getDid: () => (mind?.did ? mind.did(15) : []),
    // the live camera pick: the phone's frames go straight to the page (never saved)
    onLive: (kind) => { if (win) win.showInactive(); send('live', { kind }); },
    onFrame: (jpg) => { if (win && !win.isDestroyed()) win.webContents.send('khalfoun:live-frame', jpg); },
    liveHiRes: () => liveHiRes,
    // someone else's device used the QR code: tell the teacher (only his own phone is let in)
    onIntruder: () => send('phone-intruder', {}),
    onNewPhone: () => send('phone-moved', {}),
    onInbox: (id, action) => {
      const it = inbox.act(id, action);
      if (!it) return false;
      diag.write('phone inbox:', it.kind, '→', action);
      send('inbox-act', { id, action, kind: it.kind, data: it.data });
      return true;
    },
    log: (...a) => diag.write(...a),
  });
  // What the phone's buttons show (voice muted, bubble hidden, which step): told by the page.
  ipcMain.on('phone:state', (event, st) => {
    if (!fromApp(event) || !st || typeof st !== 'object') return;
    phoneUiState = { muted: st.muted === true, bubbleHidden: st.bubbleHidden === true, step: Number.isFinite(st.step) ? st.step : 0, steps: Number.isFinite(st.steps) ? st.steps : 0, halted, fxOff: st.fxOff === true, live: ['live', 'picking', 'chosen'].includes(st.live) ? st.live : 'off' };
  });
  const phoneAnswer = async () => {
    const info = await phoneMic.info();
    return info.ok ? info : { ok: false, error: info.error };
  };
  ipcMain.handle('phone:start', async (event) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const r = await phoneMic.start().catch((err) => ({ ok: false, error: String(err?.message || err) }));
    if (r.ok) { settings = { ...settings, phoneMic: true }; await stores.settings.write(settings); }
    return r.ok ? phoneAnswer() : r;
  });
  ipcMain.handle('phone:stop', async (event) => {
    if (!fromApp(event)) return { ok: false };
    phoneMic.stop();
    settings = { ...settings, phoneMic: false }; await stores.settings.write(settings);
    return { ok: true };
  });
  ipcMain.handle('phone:info', async (event) => (fromApp(event) ? phoneAnswer() : null));
  if (settings.phoneMic && !SMOKE) phoneMic.start().catch((err) => diag.write('phone mic failed to start', String(err?.message || err)));

  // ----- the presenter remote: learn one button (the page sends the key it saw), or forget it
  ipcMain.handle('remote:set', async (event, accel) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    if (accel === null) {
      registerRemote(null);
      settings = { ...settings }; delete settings.remoteKey;
      await stores.settings.write(settings);
      diag.write('remote button', 'forgotten');
      return { ok: true };
    }
    if (typeof accel !== 'string' || !REMOTE_ACCEL.test(accel)) return { ok: false, error: 'bad_key' };
    if (!registerRemote(accel)) {
      if (settings.remoteKey) registerRemote(settings.remoteKey); // keep the old one working
      return { ok: false, error: 'taken' };
    }
    settings = { ...settings, remoteKey: accel };
    await stores.settings.write(settings);
    diag.write('remote button', accel, 'learned');
    return { ok: true, accel };
  });
  // While the steps of a solution show, the remote's page buttons move the steps (and are given
  // back to the PDF as soon as the steps end). The learned «listen» button is left alone.
  let stepKeys = false;
  ipcMain.on('steps:keys', (event, on) => {
    if (!fromApp(event) || Boolean(on) === stepKeys) return;
    stepKeys = Boolean(on);
    for (const [key, dir] of [['PageDown', 'next'], ['PageUp', 'back']]) {
      if (key === settings.remoteKey) continue;
      if (stepKeys) { try { globalShortcut.register(key, () => send('steps-key', { dir })); } catch { /* taken */ } }
      else { try { globalShortcut.unregister(key); } catch { /* not ours */ } }
    }
    diag.write('steps keys', stepKeys ? 'on (Page Down / Page Up move the steps)' : 'off');
  });
  // While he presses the remote in settings, the learned button must not fire: paused, then back.
  ipcMain.handle('remote:pause', async (event, on) => {
    if (!fromApp(event)) return false;
    if (on) registerRemote(null); else if (settings.remoteKey) registerRemote(settings.remoteKey);
    return true;
  });

  // ----- the Claude mind (the teacher's own Claude subscription, signed in with Claude's own program)
  ipcMain.handle('mind:status', async (event) => (fromApp(event) && mind ? mind.status() : null));
  ipcMain.handle('mind:install', async (event) => {
    if (!fromApp(event) || !mind) return { ok: false, error: 'forbidden' };
    diag.write('claude install', 'start');
    const r = await mind.install((done, total, phase) => send('mind', { data: { type: 'install', done, total, phase } }));
    diag.write('claude install', r.ok ? 'ok' : `failed: ${r.error}`);
    return r;
  });
  ipcMain.handle('mind:signin', async (event) => (fromApp(event) && mind ? mind.signIn() : { ok: false }));
  ipcMain.handle('mind:code', async (event, code) => (fromApp(event) && mind ? mind.signInCode(code) : { ok: false }));
  ipcMain.handle('mind:signout', async (event) => (fromApp(event) && mind ? mind.signOut() : { ok: false }));
  ipcMain.handle('mind:ask', async (event, payload) => {
    if (!fromApp(event) || !mind) return { ok: false, error: 'forbidden' };
    if (settings.mind !== 'claude') return { ok: false, error: 'off' };
    const text = String(payload?.text || '').slice(0, 3000);
    if (!text.trim()) return { ok: false, error: 'empty' };
    const c = payload?.context && typeof payload.context === 'object' ? payload.context : {};
    const fg = await activeWindow().catch(() => null);
    const im = payload?.image;
    const image = im && typeof im.data === 'string' && im.data.length < 12e6 && ['image/jpeg', 'image/png'].includes(im.mime) ? { data: im.data, mime: im.mime } : null;
    if (c.via === 'typed') voicePrint?.typed(); else voicePrint?.spoken();
    handsGuard.reset(); // a new request: his hands are free again
    watchEsc?.(true);
    mindSince = Number(c.t0) > Date.now() - 60000 ? Number(c.t0) : Date.now(); // 5.18: until its first action
    return mind.ask(text, mindContext(c, fg), image).finally(() => watchEsc?.(false));
  });
  ipcMain.on('mind:stop', (event) => { if (fromApp(event)) mind?.stop(); });
  // 4.1 «العقول»: which minds are linked, which answers first, and the teacher's choice
  ipcMain.handle('mind:brains', async (event) => (fromApp(event) && mind?.brains ? mind.brains.status() : []));
  ipcMain.handle('mind:brain-pin', async (event, id) => {
    if (!fromApp(event) || !mind?.brains) return null;
    return mind.brains.pin(['claude', 'chatgpt', 'gemini', 'groq', 'local', 'deepseek', 'kimi'].includes(id) ? id : null);
  });
  // 4.2 ChatGPT (his own ChatGPT plan through OpenAI's Codex program): set up like Claude
  const chatgpt = () => mind?.brains?.get('chatgpt') || null;
  ipcMain.handle('chatgpt:status', async (event) => (fromApp(event) && chatgpt() ? chatgpt().status() : null));
  ipcMain.handle('chatgpt:install', async (event) => {
    if (!fromApp(event) || !chatgpt()) return { ok: false, error: 'forbidden' };
    diag.write('chatgpt install', 'start');
    const r = await chatgpt().install((done, total, phase) => send('mind', { data: { type: 'install', brain: 'chatgpt', done, total, phase } }));
    diag.write('chatgpt install', r.ok ? 'ok' : `failed: ${r.error}`);
    return r;
  });
  ipcMain.handle('chatgpt:signin', async (event) => {
    if (!fromApp(event) || !chatgpt()) return { ok: false };
    const r = await chatgpt().signIn();
    if (r.ok) mind.brains.clear('chatgpt');
    return r;
  });
  ipcMain.handle('chatgpt:signout', async (event) => (fromApp(event) && chatgpt() ? chatgpt().signOut() : { ok: false }));
  // 4.3 the mind on this PC (llama.cpp + Gemma 4, no internet needed once downloaded)
  const localMind = () => mind?.brains?.get('local') || null;
  ipcMain.handle('local:status', async (event) => (fromApp(event) && localMind() ? localMind().status() : null));
  ipcMain.handle('local:install', async (event) => {
    if (!fromApp(event) || !localMind()) return { ok: false, error: 'forbidden' };
    diag.write('local mind install', 'start');
    const r = await localMind().install((p) => send('mind', { data: { type: 'install', brain: 'local', ...p } }));
    diag.write('local mind install', r.ok ? 'ok' : `failed: ${r.error}`);
    if (r.ok) mind.brains.clear('local');
    return r;
  });
  ipcMain.handle('local:warm', async (event) => (fromApp(event) && localMind() ? localMind().warm() : { ok: false }));
  ipcMain.handle('local:remove', async (event) => (fromApp(event) && localMind() ? localMind().remove() : { ok: false }));
  // «شو تعلّم خلفون عني»: the notes and habits, and forgetting one of them.
  ipcMain.handle('mind:learned', async (event) => (fromApp(event) && mind ? mind.learned() : null));
  // «انسَ كل شي» (the page has saved memory.json without what he learned): the notes, the long memory, the
  // sentences kept for the voice, the open talk, the log, and the older copies of all of them
  ipcMain.handle('mind:forget-all', async (event) => {
    if (!fromApp(event)) return false;
    await mind?.forgetAll?.();
    await memoryDb?.clear();
    phrases.forget(); await phrases.save();
    mind?.reset?.();
    await stores.memory.dropBackups();
    await diag.clear();
    diag.write('«forget everything»: done');
    return true;
  });
  ipcMain.handle('mind:forget', async (event, id) => (fromApp(event) && mind && (typeof id === 'string' || typeof id === 'number') ? mind.forget(String(id).slice(0, 200)) : false));
  // A voice sentence just ended: take the screenshot while its words are recognised.
  const ownPlaces = (list) => (Array.isArray(list) ? list.slice(0, 12).map((r) => ({ x: Number(r?.x), y: Number(r?.y), w: Number(r?.w), h: Number(r?.h) })).filter((r) => Object.values(r).every(Number.isFinite)) : []);
  ipcMain.on('mind:prefetch', (event, own) => {
    if (!fromApp(event)) return;
    // 5.6: the voice service's line is opened while his words are recognised (the answer's first sentence goes faster)
    // (5.7: and Audar's engine starts loading if it was closed; the frequent sentences wait while he talks)
    lastSpokeAt = Date.now(); voiceBusyAt = lastSpokeAt;
    voice?.warm?.();
    if (settings.mind === 'claude') mind?.prefetch('end', { own: ownPlaces(own) });
  });
  // 5.15 «عين حية»: he began to speak (look: his words are for Khalfoun, so the picture is taken now, not after them)
  ipcMain.on('eye:soon', (event, o) => {
    if (!fromApp(event) || halted) return;
    liveEye?.soon().catch(() => {});
    if (o?.look === true && settings.liveEye !== false && settings.mind === 'claude') mind?.prefetch('start');
  });
  ipcMain.on('mind:reset', (event) => { if (fromApp(event)) mind?.reset(); });
  ipcMain.on('mind:model', (event, m) => { if (fromApp(event) && ['fast', 'smart', 'best', 'auto'].includes(m)) mind?.setModel(m === 'auto' ? 'smart' : m); });
  ipcMain.on('mind:ui-reply', (event, msg) => { if (fromApp(event) && msg && Number.isInteger(msg.id)) mind?.uiReply(msg.id, msg.result ?? null); });

  ipcMain.handle('action:run', async (event, action) => {
    if (!fromApp(event)) { diag.write('action refused: not from the app page'); return { ok: false, error: 'forbidden' }; }
    const result = await executor.run(action);
    const seen = typeof result?.data?.text === 'string' ? ` text(${result.data.language || ''}): «${result.data.text.replace(/\s+/g, ' ').slice(0, action?.type === 'read_screen' ? 900 : 160)}»` : '';
    const did = action?.params || {}; // (what he dictates into his files is his: only its length is written down)
    diag.write('action', action?.type, typeof did.text === 'string' && ['type_text', 'ui_do'].includes(action.type) ? { ...did, text: `(${did.text.length} letters)` } : did, '→', result?.ok ? `ok${seen}` : `failed: ${result?.error}`);
    return result;
  });
  // 5.4 «اضغط على زر حفظ»: the spoken button found and pressed here, through the executor (no mind)
  ipcMain.handle('hands:press-named', async (event, sentence) => {
    if (!fromApp(event) || typeof sentence !== 'string' || sentence.length > 200) return { ok: false, why: 'forbidden' };
    if (process.platform !== 'win32') return { ok: false, handOff: true, why: 'unsupported' };
    voicePress ||= createVoicePress({ run: (a) => executor.run(a), log: (...a) => diag.write(...a) });
    const r = await voicePress.press(sentence).catch((e) => ({ ok: false, handOff: true, why: String(e?.message || e).slice(0, 60) }));
    diag.write('voice press', `«${sentence.slice(0, 60)}»`, '→', r.ok ? `ok «${r.name}»` : `${r.why}${r.handOff ? ' (to the mind)' : ''}`);
    return r;
  });

  registerPilotIpc({ ipcMain, fromApp, pilot: () => pilot, plan: (o, onStep) => (mind?.plan ? mind.plan(o, onStep) : { ok: false, end: 'off', steps: 0 }), stopPlan: () => mind?.stopPlan?.(), send, begin: () => handsGuard.reset(), done: (lines) => mind?.noteDone?.(lines) });

  let sttBusy = false;
  let sttQueue = Promise.resolve();
  // Learned on this computer: when the accurate model is too slow, commands use the quick one.
  let sttFast = false;
  // What always-on listening did, written to the log every 50 checks (and every name heard).
  const wakeHeard = { checks: 0, names: 0, failed: 0, limitTold: false };
  const noteWake = (t) => {
    wakeHeard.checks += 1;
    if (t && /خل.?ف|خالف/.test(t)) { wakeHeard.names += 1; diag.write(`voice (wake) «${String(t).slice(0, 60)}»`); }
    if (wakeHeard.checks % 50 === 0) diag.write('voice (wake) stats', { ...wakeHeard, usedToday: Math.round(secrets.data.usage?.wakeSeconds || 0) });
  };
  ipcMain.handle('voice:transcribe', async (event, wav, purpose) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const bytes = wav instanceof Uint8Array ? wav : new Uint8Array(wav || []);
    const isWake = purpose === 'wake';
    // Wake-word checks are skipped while another recognition runs, so they never pile up.
    if (isWake && sttBusy) return { ok: false, error: 'busy' };
    // One whisper at a time: several at once (seen when the mic was pressed again and again)
    // made each of them so slow that all were stopped.
    const turn = sttQueue;
    let release;
    sttQueue = new Promise((r) => { release = r; });
    await turn;
    sttBusy = true;
    try {
      // The cloud first when the person set it up: about a second instead of many on a slow PC.
      // Gemini's free tier counts requests per day, so always-on listening gets a smaller share there.
      const limited = isWake && !ears?.free; // Azure alone: his free hours are few
      if (limited && cloudHears() && !secrets.allowWake()) {
        // Today's listening time for «يا خلفون» is used up. The PC's own recogniser takes 25-45 s
        // a sentence on the teacher's laptop (seen in his log) and made everything crawl, so the
        // name is not checked locally: he is told once, and the button still works.
        if (!wakeHeard.limitTold) { wakeHeard.limitTold = true; diag.write('voice (wake) daily cloud time used up: name checks paused until tomorrow'); send('wake-limit', {}); }
        return { ok: true, text: '' };
      }
      if (cloudHears()) {
        const t0 = Date.now();
        const cloud = await ears.batch(bytes, { wake: isWake });
        if (cloud.ok) {
          if (cloud.service === 'azure') {
            secrets.count(wavSeconds(bytes), isWake);
            clearTimeout(saveUsageTimer);
            saveUsageTimer = setTimeout(() => secrets.save().catch(() => {}), 5000);
          }
          if (!isWake) diag.write(`voice (command, ${bytes.length} bytes) → «${cloud.text}» (${((Date.now() - t0) / 1000).toFixed(1)} s, ${cloud.service})`);
          else noteWake(cloud.text);
          return { ...cloud, model: cloud.service };
        }
        diag.write(`voice (${isWake ? 'wake' : 'command'}) ${cloud.service || 'the ears'} failed: ${cloud.error}${cloud.detail ? ` (${cloud.detail})` : ''}${whisper.available && !isWake ? ' → whisper' : ''}`);
        if (isWake) wakeHeard.failed += 1;
        // Always-on listening skips the sentence instead of making the PC crawl with whisper.
        if (isWake) return { ok: false, error: cloud.error || 'failed' }; // (the page tells him after a few)
        if (!whisper.available) return { ok: false, error: `stt_failed: ${cloud.error}` };
      }
      if (!whisperServer) startWhisperServer().catch(() => {}); // no free ear answers: the model stays in the memory from now
      // Use most cores for a command (faster answer), fewer for wake-word checks running in the background.
      const cores = Math.max(1, cpus().length);
      const threads = isWake ? Math.min(4, Math.max(2, cores - 2)) : Math.min(8, Math.max(2, cores - 1));
      let words = [];
      if (!isWake) {
        try { words = Object.keys((await stores.memory.read()).aliases || {}); } catch { words = []; }
      }
      const res = await transcribe(whisper, bytes, { purpose: isWake ? 'wake' : 'command', threads, words, fast: sttFast || (hasStrong() && strongEar !== 'quick'), server: whisperServer });
      if (!isWake && res.ok) {
        if (res.model !== whisper.model || res.ms > 9000) sttFast = Boolean(whisper.wakeModel && whisper.wakeModel !== whisper.model);
        else if (res.ms < 5000) sttFast = false;
      }
      if (!isWake || !res.ok) {
        const how = res.ok ? ` (${(res.ms / 1000).toFixed(1)} s, ${basename(res.model || '')}${sttFast ? ', quick mode' : ''})` : '';
        diag.write(`voice (${isWake ? 'wake' : 'command'}, ${bytes.length} bytes) →`, res.ok ? `«${res.text}»${how}` : `failed: ${res.error}`);
      }
      return res;
    } finally {
      sttBusy = false;
      release();
    }
  });

  ipcMain.on('ui:focus', (event) => { if (fromApp(event)) focusOverlay(); });
  ipcMain.on('ui:give-back', (event) => { if (fromApp(event)) giveFocusBack(); });

  ipcMain.on('ui:interactive', (event, on) => {
    if (!fromApp(event) || !win) return;
    win.setIgnoreMouseEvents(!on, { forward: true });
  });

  // ----- the AI notebook window
  const notebookStore = stores.notebook;
  ipcMain.handle('nb:load', async (event) => {
    if (!fromNotebook(event)) return null;
    // 4.1: the smart tools run on the Claude mind (the local model is gone); offline summary otherwise
    return { data: await notebookStore.read(), ai: settings.mind === 'claude' && Boolean(mind?.oneShot), kidsMode: !!settings.kidsMode };
  });
  ipcMain.handle('nb:save', async (event, data) => {
    if (!fromNotebook(event)) return { ok: false, error: 'forbidden' };
    if (!data || typeof data !== 'object' || JSON.stringify(data).length > 8 * 1024 * 1024) return { ok: false, error: 'too_big' };
    await notebookStore.write(data);
    return { ok: true };
  });
  // The notebook's AI tools needed the local model (removed in 4.1): it never offers them now.
  ipcMain.handle('nb:task', async (event, payload) => {
    if (!fromNotebook(event)) return { ok: false, error: 'forbidden' };
    if (settings.mind !== 'claude' || !mind?.oneShot) return { ok: false, error: 'chat_unavailable' };
    const p = payload && typeof payload === 'object' ? payload : {};
    if (!TASK_MODES.includes(p.mode)) return { ok: false, error: 'bad_mode' };
    send('tool-busy', { tool: 'notebook', mode: p.mode });
    const t0 = Date.now();
    const { system, user } = notebookTask({ mode: p.mode, text: String(p.text || '').slice(0, 4000), kidsMode: !!settings.kidsMode });
    const out = await mind.oneShot(system, user, { label: 'notebook' });
    const res = out ? { ok: true, text: cleanTaskReply(out, p.mode), ms: Date.now() - t0 } : { ok: false, error: 'chat_unavailable' };
    diag.write('notebook task (claude)', p.mode, '→', res.ok ? `${res.text.length} chars` : 'failed');
    send('tool-done', { tool: 'notebook', mode: p.mode, ok: res.ok });
    return res;
  });
  // The notebook tells Khalfoun what happened so he can react (a card answered, a note saved...).
  ipcMain.on('nb:tell', (event, what, data) => {
    if (!fromNotebook(event)) return;
    const allowed = ['card_right', 'card_wrong', 'review_done', 'note_saved', 'note_new', 'note_deleted'];
    if (!allowed.includes(what)) return;
    const d = data && typeof data === 'object' ? data : {};
    send('tool-event', { tool: 'notebook', what, count: Math.max(0, Math.min(999, Number(d.count) || 0)) });
  });
  ipcMain.on('nb:board', (event) => { if (fromNotebook(event)) openTool('board'); });

  // «حل من الكاميرا»: a photo from the webcam, read by the Claude mind (or the person's Claude key).
  ipcMain.handle('vision:camera', async (event, payload) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    const p = payload && typeof payload === 'object' ? payload : {};
    const image = typeof p.image === 'string' ? p.image : '';
    const mode = p.mode === 'look' ? 'look' : 'solve';
    if (!/^[A-Za-z0-9+/=]{100,8000000}$/.test(image)) return { ok: false, error: 'bad_image' };
    if (settings.mind === 'claude' && mind) {
      // The Claude mind looks at the photo itself (the teacher's subscription; no other cloud).
      const task = mode === 'look'
        ? 'هذي صورة من كاميرا الصف. قل لي باختصار شو فيها، بدون ما تسوي أي شي على الشاشة.'
        : 'هذي صورة من كاميرا الصف فيها مسألة أو سؤال. حلّه خطوة خطوة باختصار وبوضوح للطلاب، والجواب النهائي في الآخر. لا تسوي أي شي على الشاشة.';
      const r = await mind.ask(task, { via: 'typed' }, { data: image, mime: 'image/jpeg' });
      diag.write('vision (claude mind)', mode, '→', r.ok ? `${String(r.say).length} chars` : `failed: ${r.error}`);
      return r.ok ? { ok: true, text: r.say } : { ok: false, error: r.error };
    }
    if (!secrets.brain) return { ok: false, error: 'no_cloud' };
    const res = await getAgent().vision(image, { mime: 'image/jpeg', mode });
    diag.write('camera', mode, '→', res.ok ? `${res.text.length} chars (${res.service || ''}, ${((res.ms || 0) / 1000).toFixed(1)} s)` : `failed: ${res.error}`);
    if (!res.ok) return res;
    let saved = false;
    if (mode === 'solve') {
      try {
        const d = new Date();
        const q = (/السؤال:\s*(.+)/.exec(res.text)?.[1] || '').slice(0, 60);
        await addNotebookNote(stores.notebook, `حل من الكاميرا ${q ? `— ${q}` : ''} (${d.getDate()}/${d.getMonth() + 1})`.trim(), res.text);
        openTool('notebook');
        saved = true;
      } catch (err) { diag.write('camera note failed', String(err?.message || err)); }
    }
    return { ok: true, text: res.text, saved };
  });

  // The reading-aloud check: the student's recording becomes text, compared on the page. It is always a pupil's
  // voice: in children's mode, or with «يسمعني بالإنترنت» off, it never leaves this PC.
  const readingOnline = () => {
    if (secrets.data.use?.hear === false || settings.kidsMode) return [];
    return [...(secrets.azure ? ['azure'] : []), ...(secrets.geminiKey ? ['gemini'] : [])];
  };
  ipcMain.handle('rd:transcribe', async (event, wav) => {
    if (!fromReading(event)) return { ok: false, error: 'forbidden' };
    const bytes = wav instanceof Uint8Array ? wav : new Uint8Array(wav || []);
    if (bytes.length < 1000 || bytes.length > 4 * 1024 * 1024) return { ok: false, error: 'bad_audio' };
    const t0 = Date.now();
    let res;
    const online = readingOnline();
    if (online.includes('azure')) {
      res = await transcribeAzure(secrets.azure, bytes, { timeoutMs: 30000 });
      if (res.ok) res.service = 'azure';
    }
    if ((!res || !res.ok) && online.includes('gemini')) {
      if (!geminiEars) geminiEars = new GeminiAgent({ key: secrets.geminiKey, fetchFn: (url, init) => net.fetch(url, init) });
      res = await geminiEars.transcribe(bytes, { timeoutMs: 45000, reading: true });
      if (res.ok) res.service = 'gemini';
    }
    if ((!res || !res.ok) && whisper.available) {
      res = await transcribe(whisper, bytes, { purpose: 'reading', threads: Math.min(8, Math.max(2, cpus().length - 1)) });
      if (res.ok) res.service = 'whisper';
    }
    if (!res) return { ok: false, error: 'no_hearing' };
    diag.write('reading', `${wavSeconds(bytes).toFixed(0)} s →`, res.ok ? `${res.text.split(/\s+/).length} words (${res.service}, ${((Date.now() - t0) / 1000).toFixed(1)} s)` : `failed: ${res.error}`);
    return res.ok ? { ok: true, text: res.text, service: res.service } : { ok: false, error: res.error };
  });
  ipcMain.handle('rd:info', (event) => {
    if (!fromReading(event)) return null;
    const online = readingOnline();
    return { cloud: online.length > 0, azure: online.includes('azure'), whisper: whisper.available, kidsMode: !!settings.kidsMode, held: !online.length && Boolean(secrets.azure || secrets.geminiKey) };
  });
  ipcMain.on('rd:tell', (event, what, data) => {
    if (!fromReading(event)) return;
    if (!['reading_done', 'reading_started'].includes(what)) return;
    const d = data && typeof data === 'object' ? data : {};
    send('tool-event', { tool: 'reading', what, count: Math.max(0, Math.min(100, Math.round(Number(d.count) || 0))) });
  });

  // ----- one-click setup (the listening program), started from the settings panel
  let setupJob = null; // { kind, controller }
  const progress = (kind) => (p) => send('setup-progress', { kind, ...p });

  ipcMain.handle('setup:status', async (event) => {
    if (!fromApp(event)) return null;
    const dir = voiceDirs[0];
    const has = async (f) => { try { return (await stat(join(dir, f))).size > 0; } catch { return false; } };
    const haveProgram = Boolean(whisper.bin) || (await has(WHISPER_PROGRAM.files[0]));
    const haveModels = [];
    for (const m of Object.keys(WHISPER_MODELS)) if (await has(m)) haveModels.push(m);
    const packs = Object.fromEntries(Object.entries(VOICE_PACKS).map(([id, p]) => [id, { label: p.label, mb: packSizeMB(id, { haveProgram, haveModels }) }]));
    return {
      busy: setupJob?.kind || null,
      voice: { available: whisper.available, supported: process.platform === 'win32' || haveProgram, packs },
    };
  });

  ipcMain.handle('setup:voice', async (event, packId) => {
    if (!fromApp(event)) return { ok: false, error: 'forbidden' };
    if (setupJob) return { ok: false, error: 'busy', text: 'فيه تنزيل شغّال الحين.' };
    if (!Object.hasOwn(VOICE_PACKS, packId)) return { ok: false, error: 'unknown_pack' };
    const controller = new AbortController();
    setupJob = { kind: 'voice', controller };
    try {
      await setupVoice({ dir: voiceDirs[0], pack: packId, fetchFn: (url, init) => net.fetch(url, init), signal: controller.signal, onProgress: progress('voice') });
      whisper = await findWhisper({ dirs: voiceDirs });
      if (!cloudHears()) startWhisperServer();
      send('voice-ready', { available: whisper.available });
      diag.write('voice setup', packId, '→', whisper.available ? 'ready' : 'files missing after download');
      return { ok: whisper.available, error: whisper.available ? undefined : 'not_found', text: whisper.available ? undefined : setupErrorText('') };
    } catch (err) {
      console.warn('voice setup failed:', err);
      diag.write('voice setup', packId, 'failed:', String(err?.message || err));
      return { ok: false, error: String(err?.message || err), text: setupErrorText(err) };
    } finally {
      setupJob = null;
    }
  });

  ipcMain.handle('setup:cancel', (event) => {
    if (!fromApp(event) || !setupJob) return false;
    setupJob.controller.abort();
    return true;
  });

  ipcMain.on('diag:note', (event, text) => {
    if (fromApp(event)) diag.write('page:', String(text || '').slice(0, 600));
  });

  ipcMain.on('ui:watch-windows', (event, on) => {
    if (!fromApp(event) || !watcher) return;
    if (on) watcher.start().catch((err) => console.warn('window watcher failed:', err));
    else { watcher.stop(); lastWins = null; } // 5.12: a list that is no longer kept up to date is not used
  });

  ipcMain.on('app:quit', (event) => { if (fromApp(event)) app.quit(); });
}

function setupPermissions() {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    const own = (details.requestingUrl || '').startsWith(`${ORIGIN}/`);
    // The microphone, and the camera for «حل من الكاميرا»; only for our own pages.
    const media = permission === 'media' && (details.mediaTypes || []).every((t) => t === 'audio' || t === 'video');
    callback(own && media);
  });
  ses.setPermissionCheckHandler((wc, permission, origin) => permission === 'media' && origin === ORIGIN);
}

async function runSmokeTest(stores) {
  // Automated check used in CI/dev: drives the real app and exits with a report.
  const report = { errors: [], steps: [] };
  win.webContents.on('console-message', (...args) => {
    const e = args[0];
    const level = typeof e === 'object' && e !== null && 'level' in e ? e.level : args[1];
    const message = typeof e === 'object' && e !== null && 'message' in e ? e.message : args[2];
    if (level === 'error' || level === 3) report.errors.push(String(message));
  });
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const waitFor = async (code, ms = 15000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await js(code)) return true;
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  };
  const step = (name, ok, extra) => report.steps.push({ name, ok: !!ok, ...(extra ? { extra } : {}) });
  try {
    step('page ready', await waitFor("document.documentElement.dataset.ready === '1'"));
    step('onboarding visible', await js("!document.getElementById('onboarding').hidden"));
    // the fast OCR picture: a cropped screenshot (rows may keep the parent's length) becomes a straight BMP
    try {
      const W = 64; const H = 40; const px = Buffer.alloc(W * H * 4);
      for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = (y * W + x) * 4; px[i] = x; px[i + 1] = y; px[i + 2] = 200; px[i + 3] = 255; }
      const part = nativeImage.createFromBitmap(px, { width: W, height: H }).crop({ x: 10, y: 5, width: 20, height: 12 });
      const b = bmpFromBgra(part.toBitmap(), 20, 12);
      const at = (x, y) => [b[54 + (y * 20 + x) * 4], b[54 + (y * 20 + x) * 4 + 1]];
      step('OCR picture (BMP) from a cropped screenshot is straight', JSON.stringify(at(0, 0)) === '[10,5]' && JSON.stringify(at(19, 11)) === '[29,16]', `${JSON.stringify(at(0, 0))} ${JSON.stringify(at(19, 11))}`);
    } catch (err) { step('OCR picture (BMP) from a cropped screenshot is straight', false, String(err?.message || err)); }
    await js(`document.getElementById('ob-name').value = 'تجربة';
      document.querySelector('input[name="ob-level"][value="3"]').checked = true;
      document.getElementById('ob-go').click(); true`);
    step('onboarding saved in main', await waitFor("document.getElementById('onboarding').hidden") && settings.onboarded && settings.level === 3);
    const hear = (t) => js(`window.__khalfoun.hear(${JSON.stringify(t)}); document.getElementById('bubble-text').textContent`);
    await hear('كم الساعة');
    await new Promise((r) => setTimeout(r, 1500));
    step('time reply', /[٠-٩]/.test(await js("document.getElementById('bubble-text').textContent")));
    // Organize a temporary downloads folder through the real IPC path, then undo.
    await hear('رتب التنزيلات');
    const organized = await waitFor("(window.__khalfoun.brain.memory.data.log.at(-1) || {}).summary === 'ترتيب التنزيلات'");
    const logA = await js('window.__khalfoun.brain.memory.data.log.at(-1)');
    step('organize downloads via IPC', organized && logA.ok, logA);
    await hear('تراجع عن الترتيب');
    await waitFor("(window.__khalfoun.brain.memory.data.log.at(-1) || {}).summary === 'تراجع عن الترتيب'");
    step('undo organize via IPC', (await js('window.__khalfoun.brain.memory.data.log.at(-1)')).ok);
    // Write Arabic text into the newest PDF (before organizing moves it), through the real renderer.
    await hear('اكتب السلام عليكم ورحمة الله في ملف البي دي اف');
    const pdfDone = await waitFor("(window.__khalfoun.brain.memory.data.log.at(-1) || {}).summary?.startsWith('كتابة في PDF')", 20000);
    const pdfLog = await js('window.__khalfoun.brain.memory.data.log.at(-1)');
    step('write Arabic text into a PDF copy', pdfDone && pdfLog.ok, pdfLog);
    // Dictation into the PDF, page 2, bottom: lines collected, written at «خلاص».
    for (const line of ['املي عليك في البي دي اف الصفحة الثانية تحت', 'الاسم أحمد', 'الدرجة ١٨ من ٢٠ نقطة', 'خلاص']) {
      await hear(line);
      await new Promise((r) => setTimeout(r, 300));
    }
    const dictDone = await waitFor("(window.__khalfoun.brain.memory.data.log.at(-1) || {}).summary?.startsWith('إملاء في PDF')", 20000);
    const dictLog = await js('window.__khalfoun.brain.memory.data.log.at(-1)');
    step('dictate lines into page 2 of a PDF', dictDone && dictLog.ok, dictLog);
    // Main refuses an action the page should never send.
    const bad = await js("window.khalfoun.runAction({ id: 99, type: 'open_url', params: { url: 'https://evil.example' } })");
    step('main rejects unknown url', bad && bad.ok === false && bad.error === 'bad_url', bad);
    const raise = await js('window.khalfoun.updateSettings({ kidsMode: true }).then(() => window.khalfoun.updateSettings({ kidsMode: false }))');
    step('turning off kids mode needs system confirmation', raise && raise.ok === false, raise);
    await hear('اسمي سعيد');
    // (saved 0.7 s after the last change of his memory: waited for, a busy machine once took longer than the 1.2 s this step gave it)
    let saved = {};
    for (let i = 0; i < 30 && saved.name !== 'سعيد'; i += 1) { await new Promise((r) => setTimeout(r, 200)); saved = await stores.memory.read(); }
    step('memory saved to disk without permission fields', saved.name === 'سعيد' && !('level' in saved));
    // 3.14: the long memory: «تذكر إن …» by voice reaches main, is found again, and is on disk
    await hear('تذكر ان عدد طلاب عاشر ٢: ٢٥');
    await hear('تذكر ان عدد طلاب عاشر ٢: ٢٧');
    await new Promise((r) => setTimeout(r, 600));
    const ml = await js('window.khalfoun.memory.list()');
    const found = await js("window.khalfoun.memory.search({ query: 'طلاب العاشر', history: true })");
    await memoryDb?.flush();
    const onDisk = await readFile(join(app.getPath('userData'), 'khalfoun-memory.json'), 'utf8').catch(() => '');
    step('the long memory keeps a changed fact as history, finds it, and saves it', ml?.status?.migrated && ml.facts.length === 2 && ml.facts.filter((f) => f.to === null).length === 1 && found?.length >= 1 && onDisk.includes('٢٧'), { facts: ml?.facts?.length, found: found?.length });
    // One-click setup: the page can see what is installed and what each pack costs.
    const st = await js('window.khalfoun.setup.status()');
    step('setup status over IPC', st && st.voice?.packs?.balanced?.mb > 400 && !('brain' in st), st);
    if (process.platform !== 'win32') {
      const r = await js("window.khalfoun.setup.voice('light')");
      step('voice setup explains it is Windows-only here', r && r.ok === false && r.error === 'unsupported_platform' && /ويندوز/.test(r.text), r);
    } else if (process.env.KHALFOUN_SMOKE_SETUP === '1') {
      // Real download from the official pages, checksum, unzip, then one real transcription.
      const r = await js("window.khalfoun.setup.voice('light')");
      step('voice setup downloads, verifies and installs whisper', r && r.ok === true && whisper.available, { r, whisper });
      const t = await js(`(() => {
        const n = 16000, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
        const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
        w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
        v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true);
        v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
        for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i / 8) * 3000 * Math.sin(i / 1600)), true);
        return window.khalfoun.transcribe(new Uint8Array(b), 'command');
      })()`);
      step('installed whisper transcribes a recording', t && t.ok === true, t);
    }
    // Cloud keys through the real IPC: checked, encrypted on disk, never returned to the page.
    const badKey = await js("window.khalfoun.cloud.set({ claudeKey: 'hello' })");
    step('a wrong Claude key is refused', badKey && badKey.ok === false && badKey.error === 'bad_claude_key', badKey);
    if (safeStorage.isEncryptionAvailable()) {
      const fake = `sk-ant-api03-${'q'.repeat(40)}`;
      const set = await js(`window.khalfoun.cloud.set({ claudeKey: '${fake}', azureKey: '${'z'.repeat(32)}', azureRegion: 'uaenorth' })`);
      const onDisk = JSON.stringify(await stores.cloud.read());
      step('cloud keys are stored encrypted and not handed back', set?.ok && set.status.claude && set.status.azure && !onDisk.includes(fake) && !JSON.stringify(set).includes(fake), set);
      await js("window.khalfoun.cloud.set({ claudeKey: '', azureKey: '', azureRegion: '' })");
    }
    // His own tools: the whiteboard (مِداد) and the AI notebook open as real windows.
    const toolJs = (tool, code) => toolWindows[tool].webContents.executeJavaScript(code, true);
    const waitTool = async (tool, code, ms = 20000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        try { if (toolWindows[tool] && !toolWindows[tool].webContents.isLoading() && await toolJs(tool, code)) return true; } catch { /* still loading */ }
        await new Promise((r) => setTimeout(r, 200));
      }
      return false;
    };
    const boardSaid = await hear('افتح السبورة');
    step('«افتح السبورة» opens the whiteboard window', await waitTool('board', "document.querySelectorAll('canvas').length > 0"), { said: boardSaid });
    const nbSaid = await hear('افتح الدفتر');
    const nbReady = await waitTool('notebook', 'window.__notebookReady === true');
    step('«افتح الدفتر» opens the notebook window', nbReady, { said: nbSaid });
    if (nbReady) {
      await toolJs('notebook', `document.getElementById('new-note').click();
        const b = document.getElementById('body'); b.value = 'الكسور العشرية تكتب بعد الفاصلة. الجزء من عشرة يسمى عشراً. الجزء من مئة يسمى جزءاً من مئة. نقارن الكسور العشرية بمقارنة الأرقام من اليسار.';
        b.dispatchEvent(new Event('input')); document.querySelector('[data-mode="summarize"]').click(); true`);
      await new Promise((r) => setTimeout(r, 1500));
      const saved = await stores.notebook.read();
      step('a note written in the notebook is saved to notebook.json', saved.notes?.length === 1 && /الكسور/.test(saved.notes[0].body), { notes: saved.notes?.length });
      const summary = await toolJs('notebook', "document.getElementById('result-body').textContent");
      step('offline summary works without a model', /الكسور|العشري/.test(summary), { summary: summary.slice(0, 80) });
    }
    // Khalfoun X: the camera solve lands in the notebook, the reading window, and the attendance sheet.
    if (nbReady) {
      await addNotebookNote(stores.notebook, 'حل من الكاميرا (فحص)', 'السؤال: ٢+٣\nالجواب: ٥');
      const merged = await waitTool('notebook', "[...document.querySelectorAll('#notes .note-title')].some((n) => /حل من الكاميرا/.test(n.textContent))", 6000);
      const onDisk = await stores.notebook.read();
      step('a camera answer appears in the open notebook and is kept with the old note', merged && onDisk.notes?.length === 2, { notes: onDisk.notes?.length });
    }
    const badCam = await js("window.khalfoun.camera({ image: 'not an image', mode: 'solve' })");
    step('the camera IPC refuses a bad image', badCam && badCam.ok === false && badCam.error === 'bad_image', badCam);
    const noCloud = await js(`window.khalfoun.camera({ image: '${'A'.repeat(400)}', mode: 'solve' })`);
    step('the camera IPC says when no cloud brain is set', noCloud && noCloud.ok === false && ['no_cloud', 'bad_key', 'offline', 'timeout'].includes(noCloud.error), noCloud);
    const rdSaid = await hear('افتح اختبار القراءة');
    const rdReady = await waitTool('reading', 'window.__readingReady === true');
    step('«افتح اختبار القراءة» opens the reading window', rdReady, { said: rdSaid });
    if (rdReady) {
      const info = await toolJs('reading', 'window.readingHost.info()');
      step('the reading window can ask what hearing is ready', info && typeof info.cloud === 'boolean', info);
      const tooSmall = await toolJs('reading', 'window.readingHost.transcribe(new Uint8Array(10))');
      step('the reading IPC refuses a recording that is too short', tooSmall && tooSmall.ok === false && tooSmall.error === 'bad_audio', tooSmall);
      const blocked = await js("typeof window.readingHost === 'undefined'");
      step('the overlay page has no reading bridge', blocked);
    }
    // his 3D body draws in the real window (or he falls back to the 2D drawing without errors)
    let avatar = null;
    for (let i = 0; i < 40 && !avatar?.settled; i += 1) {
      avatar = await js("(() => { const st = document.getElementById('stage'); const c = st.querySelector('canvas.khalfoun-3d'); return { settled: Boolean(st.dataset.avatar), kind: st.dataset.avatar || null, canvas: Boolean(c), size: c ? [c.width, c.height] : null }; })()");
      if (!avatar?.settled) await new Promise((r) => setTimeout(r, 250));
    }
    step('his body draws: 3D, or the 2D drawing when this computer has no WebGL', avatar?.kind === '3d' ? avatar.canvas && avatar.size?.[0] > 0 : avatar?.kind === '2d', avatar);
    await hear('أسماء الطلاب: أحمد، مريم، سالم');
    await hear('غايب أحمد ومريم');
    const sheetSaid = await hear('صدر كشف الغياب');
    let sheet = '';
    for (let i = 0; i < 20 && !sheet; i += 1) {
      await new Promise((r) => setTimeout(r, 200));
      const d = new Date();
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      sheet = await readFile(join(downloadsDirForSmoke, 'خلفون', `الغياب ${day}.csv`), 'utf8').catch(() => '');
    }
    step('«صدر كشف الغياب» writes a spreadsheet Excel can read', sheet.startsWith('\uFEFF') && /أحمد,غائب/.test(sheet) && /سالم,حاضر/.test(sheet), { said: sheetSaid, head: sheet.slice(0, 60) });
    // Writing into Office: with no Office here, the words go into a new designed Word file.
    // (Kids mode was switched on by an earlier step and rightly blocks editing; this part is for the teacher.)
    settings = { ...settings, kidsMode: false, level: 3 };
    await js('window.__khalfoun.brain.memory.set({ kidsMode: false, level: 3 })');
    const wroteSaid = await hear('اكتب في الوورد: السلام عليكم يا طلاب الصف 5');
    let docx = null;
    const wroteAt = Date.now();
    // (Office is looked for first; a fresh packaged app on a slow PC can take a while before the Word file)
    for (let i = 0; i < 75 && !docx; i += 1) {
      await new Promise((r) => setTimeout(r, 200));
      docx = await readFile(join(downloadsDirForSmoke, 'خلفون', 'الفقرة.docx')).catch(() => null);
    }
    let docText = '';
    if (docx) { try { const { default: Zip } = await import('jszip'); docText = await (await Zip.loadAsync(docx)).file('word/document.xml').async('string'); } catch { docText = ''; } }
    step('«اكتب في الوورد: ...» makes a right-to-left Word file with the words (Arabic digits)', /السلام عليكم يا طلاب الصف ٥/.test(docText) && /<w:bidi\/>/.test(docText), { said: wroteSaid, bytes: docx?.length || 0, ms: Date.now() - wroteAt });
    const pdfRes = await js(`window.khalfoun.runAction({ id: 9001, type: 'office_put', params: { app: 'pdf', plan: { kind: 'worksheet', title: 'ورقة فحص', blocks: [{ type: 'questions', items: [{ q: 'كم ٢ + ٢؟', choices: ['٣', '٤'], answer: '٤', lines: 0 }] }] } } })`);
    const pdfBytes = pdfRes?.data?.file ? await readFile(pdfRes.data.file).catch(() => null) : null;
    step('a worksheet prints to a PDF file', Boolean(pdfBytes && pdfBytes.slice(0, 5).toString() === '%PDF-' && pdfBytes.length > 3000), { res: pdfRes, bytes: pdfBytes?.length || 0 });
    const badPut = await js(`window.khalfoun.runAction({ id: 9002, type: 'office_put', params: { app: 'notepad', plan: { kind: 'text', blocks: [] } } })`);
    step('a malformed office action is refused in the main process', badPut && badPut.ok === false, badPut);
    const drawSaid = await hear('ارسم دايرة حمرا');
    await new Promise((r) => setTimeout(r, 800));
    const inked = await js('window.__khalfoun.ink.items.length');
    step('«ارسم دايرة حمرا» with no Office draws on the screen', inked >= 1, { said: drawSaid, inked });
    await hear('امسح الشاشة');
    const compose = await js("window.khalfoun.compose({ kind: 'text', topic: 'النخلة', raw: 'اكتب عن النخلة' })");
    step('composing without a cloud key says so (no crash, no hang)', compose && compose.ok === false, compose);
    // voice 3.4: with no keys the voice is Windows', the blind voice test says so, nothing is sent
    const vInfo = await js('window.khalfoun.voiceInfo()');
    const vTest = await js('window.khalfoun.compareVoices()');
    const vSpeak = await js("window.khalfoun.speak('هلا')");
    step('the voice service with no keys: Windows voice, empty voice test, no cloud request', vInfo?.provider === 'windows' && vTest?.ok === false && vTest.list?.length === 0 && vSpeak?.ok === false, { vInfo, vTest, vSpeak });
    // The Claude mind: Claude's real program runs inside the app with Khalfoun's tools; with no
    // sign-in it must say «not signed in» cleanly (CI has no subscription).
    const mindStatus = await js('window.khalfoun.mind.status()');
    step('the Claude mind reports its state', mindStatus && typeof mindStatus.installed === 'boolean' && typeof mindStatus.loggedIn === 'boolean', mindStatus);
    if (process.env.KHALFOUN_CLAUDE_EXE) {
      settings = { ...settings, mind: 'claude' };
      const asked = await js("window.khalfoun.mind.ask('هلا يا خلفون', { name: 'فحص' })");
      step('Claude\'s real program answers inside the app (not signed in on CI: says so, no crash)', asked && (asked.ok === true || ['auth', 'offline', 'limit'].includes(asked.error)), asked);
      settings = { ...settings, mind: 'classic' };
    }
    // Khalfoun's own ear: the WebAssembly runtime and the three models load inside the real app
    // (packaged on CI) and score a known sound exactly as the training code does.
    {
      const earDir = join(app.getPath('userData'), 'ear');
      await mkdir(earDir, { recursive: true });
      await writeFile(join(earDir, 'khalfoun-ear.onnx'), await readFile(join(ROOT, 'assets', 'ear', 'selftest-ear.onnx')));
      await writeFile(join(earDir, 'ear.json'), JSON.stringify({ mode: 'shadow', version: 'selftest' }));
      const expected = JSON.parse(await readFile(join(ROOT, 'assets', 'ear', 'selftest.json'), 'utf8')).max;
      await js('window.__khalfoun.loadEar()');
      const best = await js(`(async () => {
        const e = window.__khalfoun.ear; if (!e) return null;
        e.stream.reset();
        const a = new Float32Array(32000);
        for (let i = 0; i < a.length; i += 1) { const t = i / 16000; a[i] = (3000 * Math.sin(2 * Math.PI * 220 * t) * Math.sin(2 * Math.PI * 1.5 * t) + 400 * Math.sin(2 * Math.PI * 1700 * t)) / 32767; }
        return e.stream.push(a);
      })()`);
      step('Khalfoun\'s own ear loads in the app and scores sound like the training code', typeof best === 'number' && Math.abs(best - expected) < 2e-3, { best, expected, error: await js('window.__khalfoun.earError') });
      await rm(earDir, { recursive: true, force: true });
    }
    // Khalfoun 3.15: the Silero voice detector loads from assets/vad inside the real app (CSP,
    // app:// protocol, WebAssembly) and calls silence silence.
    {
      await js('window.__khalfoun.loadVad()');
      const vad = await js(`(async () => {
        const t = window.__khalfoun.turn; const m = window.__khalfoun.wake.neural?.model;
        if (!t?.ready || !m) return { ready: Boolean(t?.ready) };
        let p = 1; for (let i = 0; i < 6; i += 1) p = await m.prob(new Float32Array(512));
        return { ready: true, p };
      })()`);
      step('the Silero voice detector (3.15) loads in the app and hears silence as silence', vad?.ready && vad.p < 0.2, vad);
    }
    // A playful effect through Claude's own tool: a real picture of a piece of the screen, sent
    // to the page and animated there.
    {
      const tool = mind?.tools?.find((t) => t.name === 'screen_fx');
      const r = tool ? await tool.handler({ effect: 'crumple', x: 100, y: 100, w: 300, h: 120 }).catch((err) => ({ isError: true, content: [{ text: String(err?.message || err) }] })) : null;
      await new Promise((res) => setTimeout(res, 600));
      const busy = await js('window.__khalfoun.screenFx.busy');
      step('a piece of the screen is pictured and animated (screen_fx crumple)', Boolean(r && !r.isError && busy), { said: r?.content?.[0]?.text, busy });
      await js('window.__khalfoun.screenFx.clear()');
    }
    // The phone microphone: Khalfoun's own certificate, the QR code and the page with its key.
    {
      const ph = await js('window.khalfoun.phone.start()');
      let page = null;
      if (ph?.ok) {
        const local = ph.url.replace(/^https:\/\/[^/:]+/, 'https://127.0.0.1');
        page = await new Promise((resolve) => {
          const req = httpsRequest(local, { rejectUnauthorized: false }, (res) => { let t = ''; res.on('data', (c) => { t += c; }); res.on('end', () => resolve({ status: res.statusCode, ok: /مايك خلفون/.test(t) })); });
          req.on('error', (err) => resolve({ error: err.message }));
          req.end();
        });
      }
      step('the phone microphone page is served with its pairing key (or no network on this machine)', (ph?.ok && /^data:image\/png/.test(ph.qr || '') && page?.status === 200 && page.ok) || ph?.error === 'no_network', { url: ph?.url, error: ph?.error, page });
      // Khalfoun 3: SymPy runs inside the (packaged) app and solves step by step
      const solved = await mathEngine.solve('solve', '٢س + ٣ = ١١');
      step('the maths engine (SymPy on this PC) solves «٢س + ٣ = ١١» step by step', solved?.ok && solved.answer === 'x = 4' && solved.steps?.length >= 4, { answer: solved?.answer, error: solved?.error, detail: solved?.detail });
      await js('window.khalfoun.phone.stop()');
    }
    if (process.env.KHALFOUN_SMOKE_TOOLSHOTS) {
      for (const tool of ['board', 'notebook', 'reading']) {
        if (!toolWindows[tool]) continue;
        const img = await toolWindows[tool].webContents.capturePage();
        await writeFile(join(process.env.KHALFOUN_SMOKE_TOOLSHOTS, `${tool}.png`), img.toPNG());
      }
    }
    closeTool('board');
    closeTool('notebook');
    closeTool('reading');
    if (process.env.KHALFOUN_SMOKE_SHOT) {
      await hear('قول نكتة');
      await new Promise((r) => setTimeout(r, 1800));
      const img = await win.webContents.capturePage();
      await writeFile(process.env.KHALFOUN_SMOKE_SHOT, img.toPNG());
    }
  } catch (err) {
    report.errors.push(String(err?.stack || err));
  }
  const ok = report.errors.length === 0 && report.steps.every((s) => s.ok);
  console.log(`KHALFOUN_SMOKE ${JSON.stringify({ ok, ...report })}`);
  app.exit(ok ? 0 : 1);
}

/** The meaning model (optional) into the memory; false when it is not there or will not load. */
async function loadMemoryModel(dir) {
  if (!memoryDb || !(await embedModelReady(dir))) return false;
  const e = await Embedder.fromDir(dir, () => import(pathToFileURL(join(ROOT, 'node_modules', 'onnxruntime-web', 'dist', 'ort.wasm.min.mjs')).href).then((ort) => { ort.env.wasm.numThreads = 1; return ort; }), EMBED_MODEL.name);
  if (e) { memoryDb.setEmbedder(e); memEmbedder = e; }
  return Boolean(e);
}

/** 3.14: the long memory opens (first run: copied from memory.json), and checks the periods every minute. */
async function openLongMemory(userData, stores) {
  try {
    memoryDb = await openMemoryDb({ dir: userData, safeStorage, readLegacy: () => stores.memory.read(), log: (...a) => diag.write(...a),
      summarize: (ep) => (mind?.summarize ? mind.summarize(summaryPrompt(ep)) : null) });
  } catch (err) { memoryDb = null; diag.write('memory: the long memory could not open:', String(err?.message || err)); return; }
  if (!SMOKE) setTimeout(() => loadMemoryModel(join(userData, 'memory-model')).catch(() => {}), 15000).unref?.();
  setInterval(async () => {
    try { const m = await stores.memory.read(); await memoryDb.tick({ schedule: m.schedule || [], lessons: m.lessons || {} }); } catch (err) { diag.write('memory tick failed:', String(err?.message || err)); }
  }, 60000).unref?.();
}

/** 3.40: a file Khalfoun made, in Documents\خلفون (a free name, never over another file), opened for the teacher. */
async function saveKhalfounFile(name, bytes) {
  try {
    const dir = join(SMOKE ? app.getPath('temp') : app.getPath('documents'), 'خلفون');
    await mkdir(dir, { recursive: true });
    const clean = String(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim().slice(0, 90) || 'ملف.docx';
    const dot = clean.lastIndexOf('.');
    const stem = dot > 0 ? clean.slice(0, dot) : clean; const ext = dot > 0 ? clean.slice(dot) : '';
    let file = join(dir, clean);
    for (let i = 2; existsSync(file) && i < 100; i += 1) file = join(dir, `${stem} (${i})${ext}`);
    await writeFile(file, bytes);
    if (!SMOKE) shell.openPath(file).catch(() => {});
    diag.write('file saved', file);
    return { ok: true, file };
  } catch (err) { return { ok: false, error: String(err?.message || err).slice(0, 120) }; }
}

async function start() {
  serveAppProtocol();
  setupPermissions();
  const userData = app.getPath('userData');
  diag = new DiagLog(userData);
  const stores = {
    // (a damaged file is kept aside and the last good daily backup is loaded; written to the log)
    memory: new JsonStore(userData, 'memory.json', {}, { log: (...a) => diag.write(...a), failed: notSaved }),
    settings: new JsonStore(userData, 'settings.json', DEFAULT_SETTINGS, { log: (...a) => diag.write(...a), failed: notSaved }),
    journal: new JsonStore(userData, 'organize-journal.json', { moves: [] }),
    notebook: new JsonStore(userData, 'notebook.json', { version: 1, notes: [], cards: [] }, { log: (...a) => diag.write(...a), failed: notSaved }),
    cloud: new JsonStore(userData, 'cloud.json', DEFAULT_CLOUD),
  };
  secrets = await new CloudSecrets(stores.cloud, safeStorage).load();
  // 5.0 «آلاف الحركات»: motion files the teacher imports once, kept here as clips (main/motions.js)
  motionLib = createMotionLibrary({ dir: join(userData, 'motions'), store: new JsonStore(userData, 'motions.json', { clips: [] }), log: (...a) => diag.write(...a) });
  await openLongMemory(userData, stores);
  // 5.4 «يعرف الكتاب»: the books are read on this PC: pdf.js, Windows' Arabic OCR for scanned pages,
  // the open model (Gemma) for the lesson cards when installed, the meaning model when downloaded
  bookStore = createBookStore({
    dir: userData, log: (...a) => diag.write(...a),
    ocr: process.platform === 'win32' ? async (png) => { const r = await ocrImage(png); return r.ok ? r.data.text : ''; } : undefined,
    localReady: async () => Boolean(localMind && (await localMind.ready())),
    complete: (req) => localMind?.complete?.(req) ?? null,
    embed: (t, k) => (memEmbedder ? memEmbedder.embed(t, k) : null),
    embedName: () => (memEmbedder ? EMBED_MODEL.name : ''),
  });
  settings = { ...DEFAULT_SETTINGS, ...(await stores.settings.read()) };
  // Khalfoun 3.1, once: the teacher asked for his commands to be done directly → full level, no countdown
  if ((settings.direct || 0) < DIRECT_VERSION && !SMOKE) {
    settings = { ...settings, direct: DIRECT_VERSION, yellowCountdown: false, askFirst: false, level: settings.onboarded && !settings.kidsMode ? Math.max(3, Number(settings.level) || 0) : settings.level };
    await stores.settings.write(settings);
  }
  // 5.8 «إعدادات أبسط», once after each change of the voices: he starts on the default one (core/settings-trim.js)
  const trimmed = trimSettings(settings);
  if (trimmed && !SMOKE) {
    diag.write('settings: his voice', settings.voiceProvider || 'auto', '→', trimmed.voiceProvider);
    // SHELL-9: a teacher whose Khalfoon had another voice is told once (voiceNews), when his page is up
    const news = settings.onboarded === true && settings.voiceProvider !== trimmed.voiceProvider;
    settings = { ...settings, ...trimmed, ...(news ? { voiceNews: true } : {}) };
    await stores.settings.write(settings);
  }
  voiceDirs = [...sharedDirs(userData, 'voice'), join(ROOT, 'voice')]; // Khalfoun 2's whisper is used, not copied
  diag.write('khalfoun 3 first-run copy from khalfoun 2:', migration);
  const metricsFile = join(userData, 'metrics.json');
  try { meter = new LatencyMeter(JSON.parse(await readFile(metricsFile, 'utf8'))); } catch { /* first run */ }
  setInterval(() => { if (metricsDirty) { metricsDirty = false; writeFile(metricsFile, JSON.stringify(meter)).catch(() => {}); } }, 60000).unref?.();
  // The app itself comes back after a crash (once every two minutes at most, never in a loop).
  // a promise that failed with nobody listening: written down (so it can be found), never a restart
  process.on('unhandledRejection', (err) => { diag.write('main: unhandled promise failure:', String(err?.stack || err).slice(0, 800)); });
  process.on('uncaughtException', (err) => {
    // a helper or a line that ended while it was being written to, a folder that went: nothing of his is lost, so he stays (SHELL-7)
    if (['EPIPE', 'EOF', 'ECONNRESET', 'ERR_STREAM_DESTROYED', 'ERR_STREAM_WRITE_AFTER_END'].includes(err?.code) || err?.syscall === 'watch') { diag.write('stray stream error:', String(err?.message || err).slice(0, 200)); return; }
    diag.write('main crashed:', String(err?.stack || err).slice(0, 800));
    if (SMOKE) return;
    const mark = join(userData, 'crash-at.json');
    let last = 0;
    try { last = JSON.parse(readFileSync(mark, 'utf8')).at || 0; } catch { /* none */ }
    if (Date.now() - last < 120000) return;
    try { writeFileSync(mark, JSON.stringify({ at: Date.now() })); } catch { /* best effort */ }
    app.relaunch();
    app.exit(1);
  });
  whisper = await findWhisper({ dirs: voiceDirs });
  ears = makeEars();
  await ears.look(); // is Chrome here? (the page asks at once whether he can hear)
  if (!SMOKE && !cloudHears()) startWhisperServer();
  setTimeout(keepHearing, 1500); // his ear is open before his first «يا خلفون»
  setInterval(keepHearing, 15000).unref();
  diag.write('start', { version: app.getVersion(), platform: process.platform, arch: process.arch, packaged: app.isPackaged, level: settings.level, kidsMode: settings.kidsMode, onboarded: settings.onboarded, voice: whisper.available ? { bin: whisper.bin, model: whisper.model } : 'not installed' });

  let downloadsDir = app.getPath('downloads');
  if (SMOKE) {
    downloadsDir = await mkdtemp(join(tmpdir(), 'khalfoun-dl-'));
    downloadsDirForSmoke = downloadsDir;
    await mkdir(downloadsDir, { recursive: true });
    for (const f of ['صورة.jpg', 'اغنية.mp3', 'ملف.unknown']) await writeFile(join(downloadsDir, f), 'x');
    const { default: lib } = await import('pdf-lib');
    const sample = await lib.PDFDocument.create();
    sample.addPage([595, 842]);
    sample.addPage([595, 842]);
    await writeFile(join(downloadsDir, 'نموذج.pdf'), await sample.save());
  }

  // 5.10 «يد ثابتة»: one PowerShell kept open for the quick actions (next slide, copy, paste, volume…),
  // started now so the first press of the lesson is already quick; it closes after 45 quiet minutes
  keysHost = new OfficeHost({ tempDir: join(app.getPath('temp'), 'khalfoun'), scriptPath: join(ROOT, 'src', 'main', 'actions', 'keys-host.ps1'), copyName: 'khalfoun-keys.ps1', sta: true, timeoutMs: 8000, idleMs: 45 * 60000, log: (...a) => diag.write(...a) });
  const platform = createPlatform({
    shell,
    clipboard,
    clipboardLost: () => send('notice', { text: 'كنت ناسخ ملف، واستعملت النسخ واللصق عشان أكتب. انسخه مرة ثانية لو تحتاجه.' }),
    capture: captureScreen,
    beforeType: releaseFocus,
    keysHost,
    ownPids: () => [...(ears?.pids?.() || []), edgeVoice?.pid],
    log: (...a) => diag.write(...a),
    home: app.getPath('home'),
    paths: { downloads: downloadsDir, documents: app.getPath('documents'), pictures: app.getPath('pictures'), desktop: app.getPath('desktop') },
  });
  platform.warmQuick(); // the helper starts now, so the first press of the lesson is already quick
  reminderScheduler = new ReminderScheduler({ store: new JsonStore(userData, 'reminders.json', { items: [] }), onFire: showReminder });
  await reminderScheduler.restore();
  officeHost = new OfficeHost({ tempDir: join(app.getPath('temp'), 'khalfoun'), log: (...a) => diag.write(...a) });
  const office = createOfficeActions({
    host: officeHost,
    documentsDir: SMOKE ? downloadsDir : app.getPath('documents'),
    openPath: (f) => shell.openPath(f),
    personProcess: async () => { const w = await activeWindow(); return w.ok ? w.data.process : null; },
    printPdf: printPlanPdf,
    fontCss: async () => docFontCss,
    pressKey: (k) => platform.pressKey(k),
    typeText: (t) => platform.typeText(t),
    openFiles: !SMOKE,
    log: (...a) => diag.write(...a),
  });
  handsHost = new OfficeHost({ tempDir: join(app.getPath('temp'), 'khalfoun'), scriptPath: join(ROOT, 'src', 'main', 'brain', 'hands.ps1'), copyName: 'khalfoun-hands.ps1', sta: false, timeoutMs: 15000, idleMs: 3 * 3600000, log: (...a) => diag.write(...a) });
  // 5.15 «عين حية»: open while Khalfoun runs, unless the teacher turned it off or stopped him
  if (process.platform === 'win32' && !SMOKE) {
    liveEye = createLiveEye({ host: () => handsHost, wanted: () => settings.liveEye !== false && !halted, ownPids: () => [process.pid, ...app.getAppMetrics().map((m) => m.pid)], start: () => handsReady(), log: (...a) => diag.write(...a) });
  }
  // 5.12 «يتأكد بعينه»: after opening a program or typing, Khalfoun looks that it really happened
  const APP_LABEL = { notepad: 'المفكرة', calculator: 'الحاسبة', paint: 'الرسام', word: 'الوورد', excel: 'الإكسل', powerpoint: 'البوربوينت', explorer: 'الملفات', settings: 'الإعدادات' };
  // The page's text reader is built now, while Khalfoun starts, never in the middle of typing: until
  // it is ready, typed words are not checked (building it runs the compiler, which once spoiled the
  // command typed right after dictation in the installed app).
  let textReady = false;
  if (process.platform === 'win32' && !SMOKE) {
    handsHost.call('text_ready', {}, 60000)
      .then((r) => { textReady = Boolean(r?.ok); diag.write('verify: text reader', r?.ok ? 'ready' : r?.error); })
      .catch((e) => diag.write('verify: text reader', String(e?.message || e)));
  }
  const verifier = createVerifier({
    hands: (op, args) => {
      if (!handsHost || !textReady) return Promise.resolve({ ok: false, error: 'unsupported' });
      if (takingFocus || (win && !win.isDestroyed() && win.isFocused())) return Promise.resolve({ ok: false, error: 'busy' }); // the command box is open
      const p = handsHost.call(op, args, 4000);
      const done = p.then(() => {}, () => {});
      pageRead = done;
      done.then(() => { if (pageRead === done) pageRead = null; });
      return p;
    },
    windowIds: () => (lastWins ? new Set(lastWins.map((w) => String(w.id))) : null), // the window watcher's own list
    front: async () => { const r = await activeWindow().catch(() => null); return r?.ok ? r.data : null; },
    ownPids: () => [process.pid, ...app.getAppMetrics().map((m) => m.pid)],
    log: (...a) => diag.write(...a),
    onMiss: ({ why, action }) => send('verify-miss', { why, name: String(action.params?.name || APP_LABEL[action.params?.app] || '').slice(0, 40) }),
  });
  const executor = createExecutor({
    verifier: SMOKE ? null : verifier,
    isHalted: () => halted, softConfirm, beforeClick: handsAt,
    // 5.4: what a click or a press lands on is read first (password boxes, «موافق» in a «حذف؟» dialog)
    checkTargets: process.platform === 'win32' && !SMOKE,
    handsGuard,
    pointer: () => { const sf = screen.getPrimaryDisplay().scaleFactor || 1; const c = screen.getCursorScreenPoint(); return { x: c.x * sf, y: c.y * sf }; },
    onHandsStop: (why) => { diag.write('hands stopped', why); send('hands-stop', { why }); },
    // every action Khalfoun did, for the teacher to look through (settings → سجل اللي سواه خلفون)
    onDone: (action, res) => {
      if (!/^(?:ui_list|window_list|active_window|find_files|find_on_screen|read_\w+)$/.test(action.type)) mind?.changed?.(); // 5.15
      if (action.type === 'ui_list') return; // 5.11: a reading is not something Khalfoun did (look_screen reads it every time)
      const p = action.params || {};
      const what = p.app || p.url || p.text || p.keys || p.name || p.op || p.query || '';
      actionLog.push({ at: Date.now(), type: action.type, what: String(what).slice(0, 80), ok: Boolean(res?.ok), error: res?.ok ? '' : String(res?.error || '').slice(0, 60) });
      if (actionLog.length > 200) actionLog.splice(0, actionLog.length - 200);
    },
    platform, getSettings: () => settings, downloadsDir, journal: stores.journal, scheduleReminder, office, hands: handsHost,
    cancelReminders: () => reminderScheduler.cancelAll(),
    readScreen,
    findOnScreen: findOnScreenWords,
    activeWindow,
    writePdf: (text, position, page) => writePdf(text, position, [downloadsDir, app.getPath('documents')], page),
    openTool,
    closeTool,
    documentsDir: SMOKE ? downloadsDir : app.getPath('documents'),
    openSaved: !SMOKE,
    // The teacher's own folders, where «افتح البي دي إف حق الصف العاشر» looks.
    fileRoots: SMOKE ? [downloadsDir] : [...new Set([app.getPath('desktop'), app.getPath('documents'), downloadsDir])],
  });
  try {
    const font = await readFile(join(ROOT, 'assets', 'fonts', 'Tajawal-700-arabic.woff2'));
    pdfFontCss = `@font-face { font-family: 'Tajawal'; font-weight: 700; src: url(data:font/woff2;base64,${font.toString('base64')}) format('woff2'); }`;
    const regular = await readFile(join(ROOT, 'assets', 'fonts', 'Tajawal-400-arabic.woff2'));
    docFontCss = `${pdfFontCss}\n@font-face { font-family: 'Tajawal'; font-weight: 400; src: url(data:font/woff2;base64,${regular.toString('base64')}) format('woff2'); }`;
  } catch { /* system fonts still work */ }
  watcher = new WindowWatcher({
    onChange: (list) => { lastWins = list; send('windows', { list }); },
    toDip: (r) => (process.platform === 'win32' ? screen.screenToDipRect(null, r) : r),
    getWorkArea: () => screen.getPrimaryDisplay().workArea,
    selfPid: process.pid,
  });
  // the mind's hands and the pilot's (5.13): the same checks, and the keys always reach his program
  const handsRun = async (action, who = 'action (claude)') => {
    if (mindSince && !/^(?:ui_list|active_window|window_list|find_files|find_on_screen|read_)/.test(action?.type || '')) { const ms = Date.now() - mindSince; mindSince = 0; if (meter?.note('mind_act', ms)) { metricsDirty = true; diag.write('speed: full mind, first action', action.type, `${ms} ms`); send('mind-acts', { ms }); } }
    // Keys and typing must reach the teacher's program, never Khalfoun's own window.
    if (['type_text', 'key_combo', 'slide'].includes(action?.type) && win && !win.isDestroyed() && win.isFocused()) {
      await giveFocusBack();
      await new Promise((r) => setTimeout(r, 150));
    }
    const r = await executor.run(action);
    // Tell Claude which window the typing really went to, so it never claims a wrong result.
    if (action?.type === 'type_text' && process.platform === 'win32') {
      const fg = await foregroundInfo().catch(() => null);
      const own = new Set([process.pid, ...app.getAppMetrics().map((m) => m.pid)]);
      if (r?.ok && fg) r.data = { ...(r.data || {}), window: own.has(fg.pid) ? 'خلفون نفسه (ما وصلت لأي برنامج!)' : `${fg.title || ''} — ${fg.process || ''}` };
    }
    if (action?.type !== 'ui_list' || !r?.ok) diag.write(who, action?.type, JSON.stringify(action?.params || {}).slice(0, 200), '→', r?.ok ? 'ok' : `failed: ${r?.error}`);
    return r;
  };
  // 5.13 «الطيّار»: the steps of a spoken order, done here one after the other (main/actions/pilot.js)
  pilot = createPilot({
    run: (action) => handsRun(action, 'action'),
    hands: (op, args, ms) => handsHost.call(op, args, ms),
    ownPids: () => [process.pid, ...app.getAppMetrics().map((m) => m.pid)],
    bring: async (hwnd) => { const fg = await foregroundInfo(`acth ${hwnd}`).catch(() => null); if (fg?.hwnd !== String(hwnd)) await handsHost.call('win_do', { hwnd: String(hwnd), op: 'focus' }, 3000).catch(() => null); keepOnTop(); },
    ready: handsReady,
    boxAt: () => boxAt,
    copyImage: (file) => { const img = nativeImage.createFromPath(file); if (!img.isEmpty()) clipboard.writeImage(img); },
    log: (...x) => diag.write(...x),
  });
  // Esc twice stops the mind's own work too: looked at only while it works
  const frontNow = async (arm = 0) => {
    const r = await handsHost.call('front', arm ? { arm } : {}, 3000).catch(() => null);
    if (!r?.ok) return null;
    const f = parseFront(r.data);
    return { ...f, win: f.win ? { ...f.win, own: [process.pid, ...app.getAppMetrics().map((m) => m.pid)].includes(f.win.pid) } : null };
  };
  watchEsc = (busy) => { // (a turn that was replaced ends after the new one began: its end does not switch it off)
    escTurns = Math.max(0, escTurns + (busy ? 1 : -1));
    if (!busy && escTurns > 0) return;
    clearInterval(escTimer); escTimer = null;
    if (!busy || process.platform !== 'win32' || SMOKE) return;
    let was = null; let asking = false;
    escTimer = setInterval(async () => {
      if (asking) return;
      asking = true; const f = await frontNow(2500); asking = false;
      if (!f || !escTimer) return;
      if (was !== null && f.stops > was) { diag.write('Esc twice: stopped'); send('hands-stop', { why: 'esc' }); }
      was = f.stops;
    }, 350);
  };
  mind = createClaudeMind({
    // 5.18: what the quick plan sees besides the buttons: the document in front (only its names and lines) and what else is open
    ...(process.platform === 'win32' && !SMOKE ? { officeGlance: () => office.glance(), openWindows: async () => {
      const r = await handsHost.call('win_list', {}, 2000).catch(() => null);
      return r?.ok ? otherWindows(parseWindows(r.data)) : '';
    } } : {}),
    ...(process.platform === 'win32' && !SMOKE ? { pilot: () => pilot, front: () => frontNow(), stamp: async () => (settings.liveEye !== false && handsHost?.ready ? parseFront((await handsHost.call('front', {}, 1500).catch(() => null))?.data).stamp || '' : '') } : {}),
    userData: app.getPath('userData'),
    motions: motionLib,
    electron: { screen, desktopCapturer, nativeImage },
    // students' faces never leave the PC: camera and video-call windows are covered first
    sensitiveRects: async () => {
      if (process.platform !== 'win32' || settings.privacyMask === false) return [];
      const r = await handsHost.call('win_list', {}, 4000).catch(() => null);
      if (!r?.ok) throw new Error('win_list failed'); // not «nothing to cover»: the eyes refuse instead
      return sensitiveRects(parseWindows(r.data), { photos: !!settings.maskPhotos });
    },
    run: handsRun,
    ocrImage,
    hands: handsHost,
    activeWindow,
    // 5.3: Khalfoun's own processes, so the hands never read his window as the teacher's page
    ownPids: () => [process.pid, ...app.getAppMetrics().map((m) => m.pid)],
    hideWhile,
    slideRead: () => office.slideRead(),
    // Arabic OCR missing from Windows: said once (with how to add it), then never again
    onOcrInfo: async (info) => {
      if (!Array.isArray(info?.langs) || info.langs.some((l) => /^ar/i.test(String(l))) || settings.arOcrWarned) return;
      settings = { ...settings, arOcrWarned: true };
      await stores.settings.write(settings).catch(() => {});
      diag.write('ocr: Arabic OCR is not installed in Windows', info.langs.join(','));
      send('notice', { text: 'ملاحظة: قارئ الشاشة العربي مو مثبت في ويندوز، فما أقرأ الكلام العربي اللي على الشاشة زين. للتثبيت: الإعدادات ← الوقت واللغة ← اللغة والمنطقة ← أضف لغة ← العربية (مع «التعرف البصري على الحروف»)، وبعدها أعد تشغيل خلفون.' });
    },
    send: (channel, data) => send(channel === 'mind:event' ? 'mind' : 'mind_ui', { data }),
    log: (...a) => diag.write(...a),
    getSettings: () => settings,
    // 4.1: «خلك على ChatGPT» is kept for the next start
    onBrainPin: (p) => { settings = { ...settings, brainPin: p || null }; stores.settings.write(settings).catch(() => {}); },
    // 4.2: ChatGPT on the teacher's own ChatGPT plan (OpenAI's Codex program, set up from the settings)
    brains: [(a) => createChatGptBrain({ ...a, log: (...x) => diag.write(...x) }), (a) => (localMind = createLocalBrain({ ...a, log: (...x) => diag.write(...x) })),
      // 5.6 Gemini with his free key (the voice's key): every hand, after Claude and ChatGPT
      // Chromium's own network (net.fetch) keeps the line to Google open between sentences
      (a) => createGeminiBrain({ ...a, getKey: () => (secrets.data.use?.brain === false ? '' : secrets.geminiKey), fetchFn: (u, i) => net.fetch(u, i), log: (...x) => diag.write(...x) }),
      // 4.4 minds with his own key: Groq's free plan (a backup), DeepSeek and Kimi (picked by name only)
      ...Object.keys(KEY_MINDS).map((id) => (a) => createKeyBrain(id, { ...a, getKey: (k) => secrets.mindKey(k), log: (...x) => diag.write(...x) }))],
    voiceOk: () => voicePrint?.allowSensitive() || { ok: true },
    getApiKey: () => secrets.claudeKey || null,
    memory: () => memoryDb,
    books: bookStore ? { lookup: (q, o) => bookStore.lookup(q, o), list: () => bookStore.list(), lessons: (id) => bookStore.lessons(id) } : undefined,
    math: mathEngine,
    // 3.40 «زميل المعلم»: a Word document or a file in Documents\خلفون (opened for him), and his school form picked by him
    saveDoc: async (title, plan) => {
      try { return await saveKhalfounFile(`${title}.docx`, await buildDocx(plan, { digits: settings.digits || 'arabic' })); } catch (err) { return { ok: false, error: String(err?.message || err).slice(0, 120) }; }
    },
    saveFile: (name, bytes) => saveKhalfounFile(name, bytes),
    pickWord: async () => {
      if (SMOKE || !win) return { ok: false, error: 'cancelled' };
      const pick = await dialog.showOpenDialog(win, { title: 'اختار قالب المدرسة (وورد)', properties: ['openFile'], filters: [{ name: 'Word', extensions: ['docx'] }] });
      if (pick.canceled || !pick.filePaths[0]) return { ok: false, error: 'cancelled' };
      try {
        const st = await stat(pick.filePaths[0]);
        if (st.size > 20e6) return { ok: false, error: 'too_big' };
        return { ok: true, name: basename(pick.filePaths[0]), bytes: await readFile(pick.filePaths[0]) };
      } catch { return { ok: false, error: 'unreadable' }; }
    },
    // a lesson prepared from a page: a Word file in Documents\خلفون, opened for the teacher
    saveLesson: async (l) => {
      try {
        const dir = join(SMOKE ? app.getPath('temp') : app.getPath('documents'), 'خلفون');
        await mkdir(dir, { recursive: true });
        const safe = String(l.title).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim().slice(0, 60) || 'درس';
        const file = join(dir, `تحضير - ${safe}.docx`);
        const order = { سهل: 0, متوسط: 1, صعب: 2 };
        const qs = [...l.questions].sort((a, b) => order[a.level] - order[b.level]);
        const plan = {
          kind: 'document', title: `تحضير درس: ${l.title}${l.grade ? ` — ${l.grade}` : ''}`,
          blocks: [
            { type: 'heading', text: 'الأهداف' }, { type: 'bullets', items: l.objectives },
            { type: 'heading', text: 'خطوات العرض' }, { type: 'numbered', items: l.steps },
            { type: 'heading', text: 'أسئلة متدرجة' }, { type: 'questions', items: qs.map((q) => ({ q: `(${q.level}) ${q.q}`, choices: q.choices || [], answer: q.answer })) },
            { type: 'heading', text: 'بطاقة الخروج' }, { type: 'numbered', items: l.exit_ticket },
          ],
        };
        await writeFile(file, await buildDocx(plan, { digits: settings.digits || 'arabic' }));
        if (!SMOKE) shell.openPath(file).catch(() => {});
        diag.write('lesson prepared', file);
        return { ok: true, file };
      } catch (err) { return { ok: false, error: String(err?.message || err).slice(0, 120) }; }
    },
    fetchFn: (url, init) => net.fetch(url, init),
    // 5.9: the lesson studied before class (its prepared lines, and a short line for every turn)
    study: () => studyFacade,
    learner: () => learner, // 5.13: what he does without the mind, and what joins it
    ...(SMOKE && process.env.KHALFOUN_CLAUDE_EXE ? { exePath: process.env.KHALFOUN_CLAUDE_EXE } : (() => {
      // Claude's program already downloaded by Khalfoun 2 is used as it is (no second download)
      const own = claudeExePath(app.getPath('userData')); const old = claudeExePath(v2Dir(app.getPath('userData')));
      return !SMOKE && own && old && !existsSync(own) && existsSync(old) ? { exePath: old } : {};
    })()),
  });
  setupStudy();
  registerStudyIpc();
  setupLearner(stores);
  setupIpc(stores, executor);
  createWindow();
  // The Claude mind starts in the background (its program, the screen reader) so the first
  // sentence does not wait for it.
  // the class list and «إخفاء أسماء الطلاب», before the first sentence (a period's summary, a prepared lesson, the standing instructions)
  await stores.memory.read().then((m) => mind.setNames(m?.classroom?.students, m?.hideNames === true)).catch(() => {});
  if (settings.mind === 'claude' && !SMOKE) setTimeout(() => mind.warm().catch(() => {}), 4000);
  setTimeout(handsReady, 6000); // 5.13
  if (!SMOKE) setTimeout(() => mathEngine.warm(), 9000);
  if (!SMOKE) {
    watchDownloads(downloadsDir);
    powerMonitor.on('resume', () => send('resume'));
    await startUpdates(stores);
    buildTray();
    registerShortcuts();
    foregroundPid().catch(() => {}); // warm up the helper so the first Ctrl+Shift+K is instant
  } else {
    win.webContents.once('did-finish-load', () => runSmokeTest(stores));
  }
  screen.on('display-metrics-changed', fitToWorkArea);
  screen.on('display-added', fitToWorkArea);
  screen.on('display-removed', fitToWorkArea);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (settingsStore && bringBack()) send('come'); }); // (not while he is still starting)
  app.whenReady().then(start).catch((err) => {
    console.error('Khalfoun could not start:', err);
    diag.write('could not start:', String(err?.stack || err));
    app.exit(1);
  });
  // What he told him in the last seconds is on the disk before Khalfoun goes: Electron waits for nothing after this.
  let saved = false;
  app.on('before-quit', (e) => {
    if (saved) return;
    e.preventDefault();
    const go = () => { if (!saved) { saved = true; app.quit(); } };
    setTimeout(go, 1500);
    lastPageSave().then(() => Promise.all([memoryDb?.flush(), settingsStore?.queue, learner?.stop()])).then(go, go);
  });
  app.on('will-quit', () => {
    mathEngine.close();
    globalShortcut.unregisterAll();
    if (fgHelper) { try { fgHelper.child.kill(); } catch { /* gone */ } }
    officeHost?.close();
    handsHost?.close();
    keysHost?.close();
    phoneMic?.stop();
    mind?.close();
    myVoice?.stop();
    if (watcher) watcher.stop();
    if (reminderScheduler) reminderScheduler.stop();
  });
  app.on('window-all-closed', () => app.quit());
}


// ---------------------------------------------------------------- 5.13 «يتعلم من استعمالك»

let learner = null;
/** The learner, its file, and its copy in his own OneDrive (nothing of his pupils is in either). */
function setupLearner(stores) {
  const userData = app.getPath('userData');
  const dev = createHash('sha256').update(`${hostname()}\u0000${userData}`).digest('hex').slice(0, 8); // this PC, without saying which
  /** The orders he taught (core/learned-orders.js), without any that names a pupil. */
  const orders = async () => {
    const m = await stores.memory.read(); const names = (m?.classroom?.students || []).map((n) => plainArabic(String(n)).split(' ')[0]).filter((n) => n.length > 1);
    return (Array.isArray(m?.orders) ? m.orders : []).filter((o) => { const words = new Set(plainArabic(JSON.stringify(o)).split(/[^\u0621-\u064a]+/)); return !names.some((n) => words.has(n)); });
  };
  learner = createLearner({
    store: new JsonStore(userData, 'khalfoon-learned.json', {}, { log: (...a) => diag.write(...a), failed: notSaved }),
    oneShot: (system, prompt, o) => mind?.oneShot(system, prompt, o) ?? Promise.resolve(null),
    math: mathEngine, dev, orders, bank: LESSON_ANSWERS,
    ...(SMOKE ? {} : { cloud: createCloudCopy({ folder: () => (process.platform === 'win32' ? oneDriveFolder() : { dir: null, why: 'none' }), dev, log: (...a) => diag.write(...a) }) }),
    busy: () => Date.now() - voiceBusyAt < 60000,
    log: (...a) => diag.write(...a),
  });
  if (!SMOKE) { learner.start(); setInterval(() => { learner.pull().catch(() => {}); }, 20 * 60000).unref?.(); } else learner.load().catch(() => {});
  const plan = (p) => (p && typeof p === 'object' ? { lesson: String(p.lesson || '').slice(0, 40), way: String(p.way || '').slice(0, 20) } : null);
  ipcMain.handle('learn:list', async (event) => (fromApp(event) ? { items: (await learner.load(), learner.list()), totals: learner.totals(), cloud: learner.cloud() } : null));
  ipcMain.handle('learn:forget', (event, id) => (fromApp(event) ? learner.forget(String(id || '').slice(0, 60)) : false));
  ipcMain.handle('learn:approve', (event, id) => (fromApp(event) ? learner.approve(String(id || '').slice(0, 60)) : false));
  ipcMain.handle('learn:orders', async (event) => (fromApp(event) ? (await learner.others()).slice(-400) : []));
  ipcMain.on('learn:laugh', (event, ok) => { if (fromApp(event)) learner.laughed(ok === true); });
  ipcMain.on('learn:plan', (event, p) => { if (fromApp(event)) learner.plan(plan(p)); });
  ipcMain.handle('learn:rank', async (event, key, ways) => (fromApp(event) && Array.isArray(ways) ? (await learner.load(), learner.rank(String(key || '').slice(0, 40), ways.slice(0, 20).map((way) => ({ way: String(way).slice(0, 20) })))[0]?.way ?? null) : null));
  ipcMain.on('learn:result', (event, p, ok) => { if (fromApp(event)) learner.result(plan(p), ok); });
}

// ---------------------------------------------------------------- 5.9 «خلفون يذاكر الدرس قبل الحصة»

/** The pieces the page will ask for when it says this line (the same cut as voice-out.js). */
function studyPieces(text) {
  const info = voice?.info?.() || {};
  const line = prepareForTTS(teacherMath(speechHygiene(String(text ?? ''))), {});
  if (!line) return [];
  const f = Number(info.first) || 0;
  const cut = f >= 30 && f < 120 ? { firstMax: f, firstClause: Math.round(f * 0.6) } : {};
  return voiceChunks(line, { max: Math.max(200, Number(info.max) || 1500), firstAlone: true, ...cut });
}

let studyFacade = null;
function setupStudy() {
  study = createStudy({
    dir: join(app.getPath('userData'), 'study'),
    oneShot: (system, prompt, o) => mind?.oneShot(system, prompt, o) ?? Promise.resolve(null),
    books: bookStore ? { lookup: (q) => bookStore.lookup(q), studyText: (b, sec) => bookStore.studyText(b, sec) } : undefined,
    math: mathEngine,
    voice: {
      // each piece is made in the voice in use and lands in the voice cache: in class it plays from disk
      render: async (text) => {
        if (!voice || voice.provider() === 'windows') return { ok: false };
        const p = voice.provider(); const v = voice.voiceFor(p);
        if (p === 'edge') return { ok: true, keys: [], made: 0 }; // 5.17: the online voice starts at once: nothing to make ahead
        const keys = []; let made = 0;
        for (const piece of studyPieces(text)) {
          const r = await voice.speak(piece);
          if (!r?.ok) return { ok: false, keys, made };
          keys.push(voice.keyFor(p, r.voice || v, piece));
          if (!r.cached) made += 1;
        }
        return { ok: true, keys, made };
      },
      keep: (keys) => studyCache?.keep?.(keys, 'study'),
    },
    // never while he is talking or Khalfoun is speaking: the lesson comes first
    busy: () => Date.now() - voiceBusyAt < 15000,
    log: (...a) => diag.write(...a),
  });
  study.load().catch(() => {});
  const told = (text) => send('study', { text });
  studyFacade = {
    summary: (period) => study?.summary(period) || '',
    learn: (text, reply, period) => study?.learn(text, reply, period),
    prepare: (title, grade) => studyCommand({ op: 'prepare', title: String(title || '').slice(0, 120), grade: String(grade || '').slice(0, 20) }, told),
    /** A study command, or a sentence answered from the lesson studied; null for anything else. */
    async handle(text, ctx = {}) {
      const cmd = parseStudyCommand(text);
      if (cmd) return { say: await studyCommand(cmd, told) };
      const hit = study.match(text, { period: ctx.period || '' });
      return hit ? { say: hit.line.say, line: hit.line.id } : null;
    },
  };
}

/** 5.9 «ذاكر من PDF»: Windows' own file box (the page never gives a path). */
async function pickStudyPdf() {
  if (SMOKE || !win) return null;
  const pick = await dialog.showOpenDialog(win, { title: 'اختار ملف PDF يذاكر منه خلفون', properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  return pick.canceled ? null : pick.filePaths[0] || null;
}

const BOOK_ERRORS = { busy: 'فيه كتاب ثاني ينقرا الحين، جرب بعد شوي.', too_big: 'الملف كبير وايد (أكثر من ٢٠٠ ميجا).', scanned_no_ocr: 'الملف صور بدون نص، وقارئ الصور العربي في ويندوز مو مركّب.', no_text: 'ما لقيت نص في الملف.' };

/**
 * A PDF picked to study from: read into the books (once), then a short PDF (one lesson or none) is
 * studied at once; a book with many lessons waits for him to pick the lesson.
 * @returns {Promise<{ok: boolean, error?: string, say?: string, bookId?: string, title?: string, lessons?: object[]}>}
 */
async function studyFromPdf(told, path) {
  if (!bookStore || !study) return { ok: false, error: 'unavailable', say: 'مكتبة الكتب مو متاحة الحين.' };
  const file = path || await pickStudyPdf();
  if (!file) return { ok: false, error: 'cancelled' };
  const added = await bookStore.addPdf(file, {});
  if (!added.ok) return { ok: false, error: added.error, say: BOOK_ERRORS[added.error] || 'ما قدرت أقرا الملف.' };
  const lessons = await bookStore.lessons(added.id);
  if (lessons.length <= 1) {
    const say = await studyCommand({ op: 'prepare', bookId: added.id, sectionId: lessons[0]?.id || '', title: lessons[0]?.title || added.title }, told);
    return { ok: true, bookId: added.id, title: added.title, lessons, studying: true, say };
  }
  return { ok: true, bookId: added.id, title: added.title, lessons, say: `قريت «${added.title}»: فيه ${lessons.length} درس. اختار الدرس اللي أذاكره، أو قول «ذاكر درس ${lessons[0].code || lessons[0].title}».` };
}

async function studyCommand(cmd, told) {
  if (cmd.op === 'list') {
    const list = await study.list();
    if (!list.length) return 'للحين ما ذاكرت ولا درس. قول مثلاً: «ذاكر درس الكسور للصف السابع».';
    const names = list.slice(0, 6).map((p) => `«${p.title}»`).join('، ');
    const on = list.find((p) => p.active);
    return `ذاكرت ${list.length === 1 ? 'درس واحد' : `${list.length} دروس`}: ${names}.${on && !study.off ? ` الشغال الحين «${on.title}».` : ''}`;
  }
  if (cmd.op === 'off') { await study.setOff(true); return 'بطّلت المذاكرة. بجاوب كل شي من المخ مباشرة، وترجعها بـ«استخدم مذاكرة درس …».'; }
  if (cmd.op === 'use') {
    const p = await study.choose(cmd.title);
    return p ? `تمام، شغّلت مذاكرة درس «${p.title}».` : `ما لقيت درس ذاكرته بهالاسم. قول «وش ذاكرت؟» وأقولك الدروس.`;
  }
  if (cmd.op === 'next') return 'قول لي اسم الدرس، مثلاً: «ذاكر درس المتباينات للصف الثامن».';
  if (cmd.op === 'pdf') {
    // the file box opens on his screen; what it says comes back when he picked (or closed it)
    studyFromPdf(told).then((r) => { if (r.say && !r.studying) told(r.say); else if (!r.ok && r.error !== 'cancelled') told(r.say || 'ما قدرت أقرا الملف.'); }).catch(() => {});
    return 'اختار ملف الـ PDF من النافذة اللي انفتحت.';
  }
  if (study.working) return `للحين أذاكر درس «${study.working}». أخلص منه وبعدين أذاكر الثاني.`;
  // the study runs on its own; he is told when it is ready, then the voice is made quietly
  study.prepare({ title: cmd.title, grade: cmd.grade, bookId: cmd.bookId, sectionId: cmd.sectionId }).then(async (r) => {
    if (!r.ok) {
      told(r.say ? r.say : r.error === 'no_mind' ? 'ما قدرت أذاكر الدرس: المخ مو متصل الحين. جرب بعدين.' : r.error === 'no_lesson' ? 'ما لقيت نص هالدرس في الكتاب.' : 'ما قدرت أذاكر الدرس هالمرة. جرب مرة ثانية بعد شوي.');
      return;
    }
    const checked = r.solutions ? ` وحليت ${r.solutions} مسائل${r.verified ? `، ${r.verified} منها تأكدت منها بالحساب` : ''}` : '';
    told(`خلصت مذاكرة درس «${r.title}»: جهزت ${r.lines} جملة${checked}. الحين أسجل صوتها على هدوء.${r.waits ? ` ودرس «${r.waits}» باقي شغال، ولما تبغى الجديد قول «استخدم مذاكرة درس ${r.title}».` : ''}`);
    const v = await study.render(r.id).catch(() => null);
    if (v?.total && v.ready === v.total) told(`صوت درس «${r.title}» جاهز كله، فبرد في الحصة على طول.`);
  }).catch(() => {});
  return `أبشر، بذاكر درس «${cmd.title}» الحين${cmd.grade ? ` للصف ال${cmd.grade}` : ''}${cmd.bookId ? ' من الملف' : ''}، وأقولك لما أخلص.`;
}

/** 5.9: the panel's «🎓 المذاكرة» tab (only the app's own page may call). */
function registerStudyIpc() {
  const told = (text) => send('study', { text });
  const isId = (v) => typeof v === 'string' && /^[a-f0-9]{16}$/.test(v);
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  ipcMain.handle('study:list', async (event) => {
    if (!fromApp(event) || !study) return { packs: [], lessons: [], working: null };
    const lessons = bookStore ? (await bookStore.lessons().catch(() => [])).slice(0, 200) : [];
    const books = bookStore ? await bookStore.list().catch(() => []) : [];
    return { packs: await study.list(), lessons, books, working: study.working, off: study.off };
  });
  ipcMain.handle('study:prepare', async (event, o) => {
    if (!fromApp(event) || !study) return { ok: false };
    const cmd = isId(o?.bookId) ? { op: 'prepare', bookId: o.bookId, sectionId: str(o.sectionId, 40), title: str(o.title, 120) || 'درس' } : { op: 'prepare', title: str(o?.title, 120).trim(), grade: str(o?.grade, 20) };
    if (!cmd.bookId && cmd.title.length < 2) return { ok: false, error: 'no_title' };
    return { ok: true, say: await studyCommand(cmd, told) };
  });
  ipcMain.handle('study:pdf', async (event) => {
    if (!fromApp(event)) return { ok: false };
    const r = await studyFromPdf(told);
    return { ok: r.ok, error: r.error, say: r.say || '', bookId: r.bookId, title: r.title, lessons: r.lessons || [], studying: Boolean(r.studying) };
  });
  ipcMain.handle('study:use', async (event, id) => (fromApp(event) && study && isId(id) ? study.useId(id) : false));
  ipcMain.handle('study:off', async (event, v) => { if (fromApp(event) && study) await study.setOff(v !== false); return true; });
  ipcMain.handle('study:remove', async (event, id) => (fromApp(event) && study && isId(id) ? study.remove(id) : false));
}
