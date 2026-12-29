// The only bridge between Khalfoun's page and the system. The page cannot use
// Node or Electron directly; it can only call these functions.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('khalfoun', {
  platform: process.platform,
  loadState: () => ipcRenderer.invoke('state:load'),
  saveMemory: (data) => ipcRenderer.invoke('memory:save', data),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  ear: {
    save: (kind, bytes) => ipcRenderer.invoke('ear:save', String(kind || ''), bytes instanceof Uint8Array ? bytes : new Uint8Array(0)),
    stats: () => ipcRenderer.invoke('ear:stats'),
    voices: () => ipcRenderer.invoke('ear:tts'),
    models: () => ipcRenderer.invoke('ear:models'),
  },
  // 3.38 «أذن الصف»: one second of the room → the names of its sounds (on this PC)
  roomEar: {
    status: () => ipcRenderer.invoke('roomEar:status'),
    install: () => ipcRenderer.invoke('roomEar:install'),
    tag: (samples) => ipcRenderer.invoke('roomEar:tag', samples instanceof Float32Array ? samples : new Float32Array(0)),
  },
  // 3.39 «بصمة صوتك»: whose voice a sentence is (numbers on this PC, never a recording kept)
  voicePrint: {
    status: () => ipcRenderer.invoke('voicePrint:status'),
    install: () => ipcRenderer.invoke('voicePrint:install'),
    enroll: () => ipcRenderer.invoke('voicePrint:enroll'),
    settings: (patch) => ipcRenderer.invoke('voicePrint:settings', patch),
    note: (wav) => ipcRenderer.invoke('voicePrint:note', wav instanceof Uint8Array ? wav : new Uint8Array(0)),
    wake: () => ipcRenderer.invoke('voicePrint:wake'),
  },
  // 3.39 «اختبار السمع العُماني»: his recorded sentences and the board of the engines' mistakes
  bench: {
    sentences: () => ipcRenderer.invoke('bench:sentences'),
    save: (n, wav) => ipcRenderer.invoke('bench:save', Number(n), wav instanceof Uint8Array ? wav : new Uint8Array(0)),
    run: () => ipcRenderer.invoke('bench:run'),
    forget: () => ipcRenderer.invoke('bench:forget'),
  },
  phone: {
    start: () => ipcRenderer.invoke('phone:start'),
    stop: () => ipcRenderer.invoke('phone:stop'),
    info: () => ipcRenderer.invoke('phone:info'),
    state: (st) => ipcRenderer.send('phone:state', st && typeof st === 'object' ? st : {}),
    unpair: () => ipcRenderer.invoke('phone:unpair'),
  },
  steps: {
    keys: (on) => ipcRenderer.send('steps:keys', on === true),
  },
  safety: {
    answer: (id, ok) => ipcRenderer.send('soft-confirm:answer', { id: String(id || ''), ok: ok !== false }),
    emergency: (on) => ipcRenderer.invoke('emergency:set', on === true),
    undo: () => ipcRenderer.invoke('actions:undo'),
  },
  lesson: {
    save: (st) => ipcRenderer.send('lesson:save', st && typeof st === 'object' ? st : {}),
    load: () => ipcRenderer.invoke('lesson:load'),
  },
  metrics: {
    note: (kind, ms) => ipcRenderer.send('metrics:note', { kind: String(kind || ''), ms: Number(ms) }),
    report: () => ipcRenderer.invoke('metrics:report'),
  },
  stt: {
    streamStart: (toHim) => ipcRenderer.invoke('stt:stream-start', toHim === true),
    streamPush: (samples) => { if (samples instanceof Float32Array) ipcRenderer.send('stt:stream-push', samples); },
    streamEnd: () => ipcRenderer.invoke('stt:stream-end'),
    streamCancel: () => ipcRenderer.send('stt:stream-cancel'),
  },
  live: { state: (o) => ipcRenderer.send('live:state', { open: o?.open === true, hires: o?.hires === true }), onFrame: (fn) => { ipcRenderer.removeAllListeners('khalfoun:live-frame'); ipcRenderer.on('khalfoun:live-frame', (_e, bytes) => fn(bytes)); } },
  screen: {
    state: (o) => ipcRenderer.invoke('screen:state', o && typeof o === 'object' ? { maxAge: Number(o.maxAge) || 0, ...(Array.isArray(o.own) ? { own: o.own.slice(0, 12) } : {}) } : {}),
    region: (r) => ipcRenderer.invoke('screen:region', r && typeof r === 'object' ? { x: Number(r.x), y: Number(r.y), w: Number(r.w), h: Number(r.h) } : {}),
    present: (p) => ipcRenderer.invoke('screen:present', p && typeof p === 'object' ? { op: String(p.op || ''), style: String(p.style || ''), target: String(p.target || '').slice(0, 60) } : {}),
  },
  actions: { recent: () => ipcRenderer.invoke('actions:recent') },
  // 5.4 «اضغط على زر حفظ»: found and pressed on the PC (main/ui-voice.js)
  // 5.13 «الطيّار»: the steps of a spoken order
  pilot: {
    step: (s) => ipcRenderer.invoke('pilot:step', s), begin: () => ipcRenderer.send('pilot:begin'),
    stop: () => ipcRenderer.send('pilot:stop'), done: (lines) => ipcRenderer.send('pilot:done', lines),
    plan: (o) => ipcRenderer.invoke('pilot:plan', o),
  },
  // 5.15 «عين حية»: he began to speak; look: his words are for Khalfoun
  eye: { soon: (look) => ipcRenderer.send('eye:soon', { look: look === true }) },
  hands: { pressNamed: (sentence) => ipcRenderer.invoke('hands:press-named', String(sentence || '').slice(0, 200)) },
  inbox: { add: (it) => ipcRenderer.invoke('inbox:add', it && typeof it === 'object' ? it : {}) },
  report: { weekly: (data) => ipcRenderer.invoke('report:weekly', data && typeof data === 'object' ? data : {}) },
  math: {
    solve: (task, expr, opts) => ipcRenderer.invoke('math:solve', { task: String(task || ''), expr: String(expr || '').slice(0, 300), opts: opts && typeof opts === 'object' ? opts : {} }),
  },
  remote: {
    set: (accel) => ipcRenderer.invoke('remote:set', accel === null ? null : String(accel || '').slice(0, 40)),
    pause: (on) => ipcRenderer.invoke('remote:pause', on === true),
  },
  runAction: (action) => ipcRenderer.invoke('action:run', action),
  compose: (req) => ipcRenderer.invoke('office:compose', req && typeof req === 'object' ? { kind: String(req.kind || ''), topic: String(req.topic || ''), count: Number(req.count) || null, raw: String(req.raw || ''), digits: req.digits === 'latin' ? 'latin' : 'arabic' } : {}),
  camera: (payload) => ipcRenderer.invoke('vision:camera', { image: String(payload?.image || ''), mode: payload?.mode === 'look' ? 'look' : 'solve' }),
  speak: (text, turn, opts) => ipcRenderer.invoke('voice:speak', String(text || '').slice(0, 6000), Number.isSafeInteger(turn) ? turn : undefined, { feeling: String(opts?.feeling || '').slice(0, 16) }),
  avatar: {
    pick: () => ipcRenderer.invoke('avatar:pick'),
    load: () => ipcRenderer.invoke('avatar:load'),
  },
  myVoice: {
    status: () => ipcRenderer.invoke('myvoice:status'),
    importFound: () => ipcRenderer.invoke('myvoice:import'),
    record: (wav) => ipcRenderer.invoke('myvoice:record', wav instanceof Uint8Array ? wav : new Uint8Array(wav || [])),
    reference: () => ipcRenderer.invoke('myvoice:reference'),
    build: () => ipcRenderer.invoke('myvoice:build'),
    install: () => ipcRenderer.invoke('myvoice:install'),
  },
  previewVoice: (voice) => ipcRenderer.invoke('voice:preview', String(voice || '').slice(0, 40)),
  voiceInfo: () => ipcRenderer.invoke('voice:info'),
  localVoice: {
    status: () => ipcRenderer.invoke('localvoice:status'),
    install: () => ipcRenderer.invoke('localvoice:install'),
    preview: (id) => ipcRenderer.invoke('localvoice:preview', String(id || '').slice(0, 16)),
    onReady: (fn) => { const h = () => fn(); ipcRenderer.on('localvoice:ready', h); return () => ipcRenderer.removeListener('localvoice:ready', h); },
  },
  // 5.17: the online voice: Edge says it (main/voice/edge-voice.js), its events come back as 'edge-voice'
  edgeVoice: {
    say: (id, text) => ipcRenderer.invoke('edge-voice:say', Number(id), String(text || '').slice(0, 3000)),
    hush: () => ipcRenderer.invoke('edge-voice:hush'),
    ready: () => ipcRenderer.invoke('edge-voice:ready'),
  },
  // 5.17: Audar's cloud voices with his own key
  audarCloud: {
    status: () => ipcRenderer.invoke('audarcloud:status'),
    preview: (id) => ipcRenderer.invoke('audarcloud:preview', String(id || '').slice(0, 24)),
  },
  // 5.2: the Audar Gulf voice (trial): free Hugging Face token, install, a sample
  audarVoice: {
    status: () => ipcRenderer.invoke('audar:status'),
    catchToken: () => ipcRenderer.invoke('audar:catch-token'),
    stopCatch: () => ipcRenderer.invoke('audar:catch-stop'),
    forgetToken: () => ipcRenderer.invoke('audar:forget-token'),
    install: () => ipcRenderer.invoke('audar:install'),
    preview: () => ipcRenderer.invoke('audar:preview'),
  },
  compareVoices: () => ipcRenderer.invoke('voice:compare'),
  cloud: {
    status: () => ipcRenderer.invoke('cloud:status'),
    set: (patch) => ipcRenderer.invoke('cloud:set', patch),
    test: () => ipcRenderer.invoke('cloud:test'),
    catchKey: (id) => ipcRenderer.invoke('cloud:catch-key', String(id || '').slice(0, 16)), // 4.8
    catchStop: () => ipcRenderer.invoke('cloud:catch-stop'),
  },
  motions: { // 5.0 «آلاف الحركات»
    status: () => ipcRenderer.invoke('motions:status'),
    importFolder: () => ipcRenderer.invoke('motions:import'),
    search: (t, cat) => ipcRenderer.invoke('motions:search', String(t || '').slice(0, 80), cat ? String(cat).slice(0, 20) : null),
    catalogue: () => ipcRenderer.invoke('motions:catalogue'),
    exportTeach: () => ipcRenderer.invoke('motions:exportTeach'),
    get: (id) => ipcRenderer.invoke('motions:get', String(id || '').slice(0, 60)),
    clear: () => ipcRenderer.invoke('motions:clear'),
  },
  mind: {
    status: () => ipcRenderer.invoke('mind:status'),
    install: () => ipcRenderer.invoke('mind:install'),
    signIn: () => ipcRenderer.invoke('mind:signin'),
    code: (c) => ipcRenderer.invoke('mind:code', String(c || '').slice(0, 500)),
    signOut: () => ipcRenderer.invoke('mind:signout'),
    ask: (text, context, image) => ipcRenderer.invoke('mind:ask', { text: String(text || '').slice(0, 3000), context: context && typeof context === 'object' ? context : {}, image: image && typeof image === 'object' ? { data: String(image.data || ''), mime: String(image.mime || '') } : null }),
    stop: () => ipcRenderer.send('mind:stop'),
    prefetch: (own) => ipcRenderer.send('mind:prefetch', Array.isArray(own) ? own.slice(0, 12) : []),
    learned: () => ipcRenderer.invoke('mind:learned'),
    forget: (id) => ipcRenderer.invoke('mind:forget', id),
    forgetAll: () => ipcRenderer.invoke('mind:forget-all'),
    reset: () => ipcRenderer.send('mind:reset'),
    model: (m) => ipcRenderer.send('mind:model', String(m)),
    // 4.1 «العقول»: the linked minds and the one he picked (null = automatic)
    brains: () => ipcRenderer.invoke('mind:brains'),
    pinBrain: (id) => ipcRenderer.invoke('mind:brain-pin', id == null ? null : String(id)),
    reply: (id, result) => ipcRenderer.send('mind:ui-reply', { id: Number(id), result }),
  },
  // 4.2: ChatGPT on his own ChatGPT plan (OpenAI's Codex program, downloaded once)
  chatgpt: {
    status: () => ipcRenderer.invoke('chatgpt:status'),
    install: () => ipcRenderer.invoke('chatgpt:install'),
    signIn: () => ipcRenderer.invoke('chatgpt:signin'),
    signOut: () => ipcRenderer.invoke('chatgpt:signout'),
  },
  // 4.3: the mind on this PC (downloaded once, works without internet)
  localMind: {
    status: () => ipcRenderer.invoke('local:status'),
    install: () => ipcRenderer.invoke('local:install'),
    warm: () => ipcRenderer.invoke('local:warm'),
    remove: () => ipcRenderer.invoke('local:remove'),
  },
  // 5.4 «مكتبة الكتب» (main/books/books-ipc.js): the PDF is picked in Windows' own file box
  books: {
    list: () => ipcRenderer.invoke('books:list'),
    lessons: (id) => ipcRenderer.invoke('books:lessons', id == null ? null : String(id)),
    add: (meta) => ipcRenderer.invoke('books:add', meta && typeof meta === 'object' ? { subject: String(meta.subject || '').slice(0, 40), grade: String(meta.grade || '').slice(0, 20), title: String(meta.title || '').slice(0, 120) } : {}),
    improve: (id) => ipcRenderer.invoke('books:improve', String(id)),
    remove: (id) => ipcRenderer.invoke('books:remove', String(id)),
    rename: (id, meta) => ipcRenderer.invoke('books:rename', String(id), meta && typeof meta === 'object' ? { title: String(meta.title || '').slice(0, 120) } : {}),
    ask: (q) => ipcRenderer.invoke('books:ask', String(q || '').slice(0, 300)),
  },
  // 5.9 «خلفون يذاكر الدرس قبل الحصة» (main/main.js registerStudyIpc): the PDF is picked in Windows' own file box
  study: {
    list: () => ipcRenderer.invoke('study:list'),
    prepare: (o) => ipcRenderer.invoke('study:prepare', o && typeof o === 'object' ? { title: String(o.title || '').slice(0, 120), grade: String(o.grade || '').slice(0, 20), bookId: String(o.bookId || '').slice(0, 16), sectionId: String(o.sectionId || '').slice(0, 40) } : {}),
    pdf: () => ipcRenderer.invoke('study:pdf'),
    use: (id) => ipcRenderer.invoke('study:use', String(id)),
    off: (v) => ipcRenderer.invoke('study:off', v !== false),
    remove: (id) => ipcRenderer.invoke('study:remove', String(id)),
  },
  // 5.13 «يتعلم من استعمالك» (main/learn/learner.js)
  learn: {
    list: () => ipcRenderer.invoke('learn:list'),
    forget: (id) => ipcRenderer.invoke('learn:forget', String(id)),
    approve: (id) => ipcRenderer.invoke('learn:approve', String(id)),
    orders: () => ipcRenderer.invoke('learn:orders'),
    laugh: (ok) => ipcRenderer.send('learn:laugh', ok === true),
    plan: (p) => ipcRenderer.send('learn:plan', p && typeof p === 'object' ? { lesson: String(p.lesson || ''), way: String(p.way || '') } : null),
    // the same plans of a lesson, the way that worked with his classes first
    rank: async (key, plans) => { const list = Array.isArray(plans) ? plans : []; const first = await ipcRenderer.invoke('learn:rank', String(key || ''), list.map((p) => String(p?.way || ''))).catch(() => null); const at = list.findIndex((p) => p?.way === first); return at > 0 ? [list[at], ...list.filter((_, i) => i !== at)] : list; },
    result: (p, ok) => ipcRenderer.send('learn:result', p && typeof p === 'object' ? { lesson: String(p.lesson || ''), way: String(p.way || '') } : null, ok),
  },
  // 3.14: the long memory (main/memory-ipc.js)
  memory: {
    list: () => ipcRenderer.invoke('memory:list'),
    search: (q) => ipcRenderer.invoke('memory:search', q && typeof q === 'object' ? { query: String(q.query || '').slice(0, 200), from: Number(q.from) || undefined, to: Number(q.to) || undefined, limit: Number(q.limit) || undefined, history: q.history === true } : {}),
    remember: (text) => ipcRenderer.invoke('memory:remember', String(text || '').slice(0, 300)),
    forget: (text) => ipcRenderer.invoke('memory:forget', String(text || '').slice(0, 200)),
    edit: (id, text) => ipcRenderer.invoke('memory:edit', String(id), String(text || '').slice(0, 600)),
    pin: (id, on) => ipcRenderer.invoke('memory:pin', String(id), Boolean(on)),
    remove: (id) => ipcRenderer.invoke('memory:delete', String(id)),
    encrypt: (on) => ipcRenderer.invoke('memory:encrypt', Boolean(on)),
    downloadModel: () => ipcRenderer.invoke('memory:model'),
    said: (text, period) => ipcRenderer.send('memory:said', String(text || '').slice(0, 200), String(period || '').slice(0, 60)),
  },
  transcribe: (wav, purpose) => ipcRenderer.invoke('voice:transcribe', wav, purpose === 'wake' ? 'wake' : 'command'),
  setup: {
    status: () => ipcRenderer.invoke('setup:status'),
    voice: (pack) => ipcRenderer.invoke('setup:voice', String(pack)),
    cancel: () => ipcRenderer.invoke('setup:cancel'),
  },
  note: (text) => ipcRenderer.send('diag:note', String(text).slice(0, 600)),
  focus: () => ipcRenderer.send('ui:focus'),
  giveBack: () => ipcRenderer.send('ui:give-back'),
  setInteractive: (on) => ipcRenderer.send('ui:interactive', Boolean(on)),
  watchWindows: (on) => ipcRenderer.send('ui:watch-windows', Boolean(on)),
  onEvent: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('khalfoun:event', handler);
    return () => ipcRenderer.removeListener('khalfoun:event', handler);
  },
  quit: () => ipcRenderer.send('app:quit'),
});
