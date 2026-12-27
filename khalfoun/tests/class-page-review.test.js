// The review of 5.12, a lesson with Khalfoun: the whole real page (fixtures/ears-page.mjs), what the teacher
// types or says in, what he shows, says and does out. Claude is linked (his answers here are quiet).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage, run } from './fixtures/ears-page.mjs';

const p = await openPage({ claude: true, voice: true });
const claude = (on) => { p.k.mind.info = { ...p.k.mind.info, on }; assert.equal(p.k.mind.on, on); };
/** He types it (the same road as a sentence heard): what came of it. */
const says = async (text, ms = 600, opts = { typed: true }) => { p.k.hear(text, opts); await run(ms); return p.take(); };

test('BOOKS-16: a lesson number of his own book is not a grade 11 unit', async () => {
  for (const t of ['ذاكر درس 1-1', 'ذاكر درس ٣-١', 'اشرح الدرس ١-٢', 'اشرح الدرس ٤-٢', 'اشرح الدرس ٣-١ من الكتاب', 'اشرح الوحدة الثالثة', 'اشرح الدرس ٣-٢ للصف السابع']) {
    const r = await says(t);
    assert.deepEqual(r.asked, [t], `${t} → ${r.shown.join(' | ')}`);
    assert.ok(!r.shown.some((x) => /الحادي عشر|الثاني عشر/.test(x)), t);
  }
  // with the grade said, the index is right there
  const r = await says('اشرح الدرس ١-٢ للصف الحادي عشر أساسي');
  assert.deepEqual(r.asked, []);
  assert.match(r.shown.join(' '), /الحادي عشر/);
  p.k.liveExplain?.close?.();
});

// ---------------------------------------------------------------- the lesson itself, Claude off (his own rules)
const saved = p.k.brain.memory;
const set = (patch) => saved.set(patch);
const session = async () => { claude(false); p.k.voiceOut.setEnabled(false); p.k.endSession('test'); await p.room(600); await p.says('يا خلفون'); await p.room(5000); p.take(); assert.equal(p.k.inSession, true); };
const timerOn = () => !p.$('timer').hidden;

test('CLASS-2: «وقف» and «خلاص» stop a routine: its next steps are not done', async () => {
  claude(false);
  set({ voiceRoutines: { 'ابدا الحصه': { name: 'ابدأ الحصة', steps: ['مؤقت دقيقتين', 'مؤقت ثلاث دقايق', 'مؤقت أربع دقايق', 'مؤقت ست دقايق', 'مؤقت سبع دقايق', 'مؤقت ثمان دقايق', 'سو العاب نارية'], at: 1 } } });
  for (const how of ['typed', 'وقف', 'خلاص', 'over him', 'emergency']) {
    if (!['typed', 'emergency'].includes(how)) await session();
    if (how === 'over him') { p.k.voiceOut.setEnabled(true); p.k.turn.barge.begin(); p.k.turn.barge.kNoRef = 0.05; p.k.turn.barge.learnedNoRefMs = 5000; }
    p.k.hear('وقف المؤقت', { typed: true }); await run(500);
    p.k.recentSituations.length = 0;
    p.k.hear('ابدأ الحصة', { typed: true }); await p.room(how === 'over him' ? 1800 : 300);
    if (how === 'typed') p.k.hear('وقف', { typed: true }); else if (how === 'emergency') p.b._emit({ type: 'emergency', on: true }); else await p.says(how === 'over him' ? 'وقف خلاص' : how, { after: 600 });
    await p.room(9000);
    assert.ok(!p.k.recentSituations.includes('effect_fireworks'), `${how}: ${p.k.recentSituations.join(' ')}`);
    if (how === 'emergency') p.b._emit({ type: 'emergency', on: false });
    await run(500);
  }
  // left alone, all its steps are done
  p.k.recentSituations.length = 0; p.k.voiceOut.setEnabled(false); p.k.hear('ابدأ الحصة', { typed: true }); await run(9000);
  assert.ok(p.k.recentSituations.includes('effect_fireworks'));
  p.k.hear('وقف المؤقت', { typed: true }); await run(300); p.take();
});

test('CLASS-2: «وقف» while the maths engine works: its answer does not come up over the lesson; a dead engine leaves no «يفكر»', async () => {
  claude(false);
  const real = p.b.math.solve; let go;
  p.b.math.solve = () => new Promise((yes, no) => { go = { yes, no }; });
  p.k.hear('حل ٢س + ٣ = ١١', { typed: true }); await run(500);
  assert.equal(p.k.statusNow, 'thinking');
  p.k.hear('وقف', { typed: true }); await run(300);
  go.yes({ ok: true, answer: 'x = 4', steps: [{ expr: '2x + 3 = 11', why: 'المسألة' }, { expr: 'x = 4', why: 'الحل' }] }); await run(1500);
  assert.equal(p.k.stepsDeck.active, false);
  assert.notEqual(p.k.statusNow, 'thinking');
  p.k.hear('حل ٢س + ٣ = ١٣', { typed: true }); await run(500); go.no(new Error('ipc')); await run(1500);
  assert.notEqual(p.k.statusNow, 'thinking');
  p.b.math.solve = real; p.take();
});

test('CLASS-11: the timer is the time he asked for', async () => {
  claude(false);
  for (const [said, shown] of [['مؤقت ٣٠ ثانية', '٠٠:٣٠'], ['مؤقت خمس وأربعين ثانية', '٠٠:٤٥'], ['مؤقت ٤٥ ثانية', '٠٠:٤٥'], ['مؤقت دقيقة ونص', '٠١:٣٠'], ['مؤقت دقيقتين ونص', '٠٢:٣٠'], ['مؤقت دقيقتين ونصف', '٠٢:٣٠'], ['مؤقت خمس دقايق ونص', '٠٥:٣٠'], ['مؤقت خمسطعشر دقيقة', '١٥:٠٠'], ['مؤقت ثلاثطعشر دقيقة', '١٣:٠٠'],
    ['مؤقت عشرين دقيقة وعشر ثواني', '٢٠:١٠'], ['مؤقت دقيقة وثلاثين ثانية', '٠١:٣٠'], ['مؤقت نص دقيقة', '٠٠:٣٠'], ['مؤقت ربع ساعة', '١٥:٠٠'], ['مؤقت ساعة ونص', '٩٠:٠٠'], ['مؤقت ٥ دقايق', '٠٥:٠٠'], ['مؤقت دقيقة', '٠١:٠٠']]) {
    p.k.hear(said, { typed: true }); await run(60);
    assert.equal(p.$('timer').textContent, `⏱ ${shown}`, said);
  }
  p.take();
  p.k.hear('مؤقت دقيقتين ونص', { typed: true }); await run(100);
  assert.match(p.take().shown.join(' '), /دقيقتين ونص/);
  // «وقت تفكير دقيقتين» is two minutes on the sign too
  p.k.hear('وقت تفكير دقيقتين', { typed: true }); await run(200);
  assert.equal(p.k.signs?.current?.seconds ?? 120, 120);
  p.k.hear('وقف المؤقت', { typed: true }); await run(200); p.take();
});

test('CLASS-11: «وقف» with only the timer running stops it; beside something else it goes on, and he says so', async () => {
  await session();
  await p.says('مؤقت خمس دقايق'); await p.room(7000); p.take(); assert.equal(timerOn(), true);
  await p.says('وقف'); await run(300);
  assert.equal(timerOn(), false);
  assert.match(p.take().shown.join(' '), /المؤقت/);
  p.k.hear('مؤقت خمس دقايق', { typed: true }); await run(6000); p.take();
  p.k.hear('الغي', { typed: true }); await run(300); assert.equal(timerOn(), false); p.take();
  // «خلاص» ends his listening, not the pupils' time: he says that it goes on
  await session();
  await p.says('مؤقت خمس دقايق'); await p.room(7000); p.take();
  await p.says('خلاص'); await run(300);
  assert.equal(p.k.inSession, false); assert.equal(timerOn(), true);
  assert.match(p.take().shown.join(' '), /المؤقت مكمل/);
  // the red key stops everything
  p.b._emit({ type: 'emergency', on: true }); await run(300); assert.equal(timerOn(), false);
  p.b._emit({ type: 'emergency', on: false }); await run(300);
  p.k.hear('مؤقت خمس دقايق', { typed: true }); await run(6000); p.k.onPhoneCommand('stop'); await run(300);
  assert.equal(timerOn(), false, 'the phone\'s ✋ button');
  p.take();
});

/** His own idle talk is on, as in the app (the room's harness turns it off). */
const alive = () => { delete p.k.brain.tick; delete p.k.brain.chatter; p.k.brain.rng = () => 0.1; };
const quietNow = () => { p.k.brain.tick = () => null; p.k.brain.chatter = () => null; };
const minutes = async (n) => { for (let i = 0; i < n * 6; i += 1) await run(10000); };
/** What he said by himself: every bubble and every word aloud, but for the clock's own business. */
const byHimself = () => { const t = p.take(); return [...t.shown, ...t.said]; };
const hour = () => { const d = new Date(p.clock.now); return { days: [d.getDay()], hour: d.getHours(), minute: d.getMinutes() }; };

test('CLASS-4: in a lesson he does not chat by himself: serious mode, after «خلاص», a contest, a lesson on the timetable, the red key', async () => {
  set({ humor: 2, schedule: [] }); alive();
  await session(); p.k.voiceOut.setEnabled(true);
  await p.says('وضع جاد'); await p.room(1500); await p.says('خلاص'); await p.room(4000); p.take();
  await minutes(14);
  assert.deepEqual(byHimself(), [], 'serious mode');
  await says('رجع المزح'); p.take();
  await minutes(12);
  assert.deepEqual(byHimself(), [], 'he used him in class a little while ago');
  await minutes(40); p.take();
  p.k.gameShow.show({ title: 'م', teams: 2, seconds: 600, questions: [{ q: '٢+٢', choices: ['٣', '٤'], answer: 1 }] }); p.take();
  await minutes(9);
  assert.deepEqual(byHimself(), [], 'a contest'); p.k.gameShow.close(true);
  set({ schedule: [{ id: 'z', ...hour(), subject: 'رياضيات', command: null, notified: new Date(p.clock.now).toDateString() }] });
  await minutes(12);
  assert.deepEqual(byHimself(), [], 'a lesson by his timetable');
  set({ schedule: [] });
  p.b._emit({ type: 'emergency', on: true }); await run(500); p.take(); await minutes(12);
  assert.deepEqual(byHimself(), [], 'stopped by the red key');
  p.b._emit({ type: 'emergency', on: false }); await run(500); p.take();
  // alone at his desk he still chats, in a bubble, not aloud (he had fallen asleep by now)
  await says('هلا'); await minutes(12); const t = p.take();
  assert.ok(t.shown.length > 0); assert.deepEqual(t.said, []);
  quietNow(); set({ humor: 1 });
});

test('CLASS-4: no remark on the windows opened in class, nor on the one he opened himself', async () => {
  const W = (id, t) => ({ id, x: 100, y: 100, w: 800, h: 500, t }); let list = [W(1, 'سطح')];
  const opens = async (t) => { list = [...list, W(list.length + 1, t)]; p.k.noticeWindows(list); await run(1500); return byHimself(); };
  p.k.noticeWindows(list); await minutes(1); await session(); p.k.voiceOut.setEnabled(true);
  for (const t of ['كشف درجات العاشر.xlsx - Excel', 'فيلم الدرس - YouTube - Google Chrome']) { assert.deepEqual(await opens(t), [], t); await run(40000); p.take(); }
  p.k.endSession('test'); await minutes(50); p.take();
  await says('افتح الوورد'); await run(1500); p.take();
  assert.deepEqual(await opens('مستند١ - Word'), [], 'he opened it himself');
  await minutes(3); p.take(); p.k.desktop.lastAny = -Infinity;
  p.k.noticeWindows(list = [...list, W(90, 'الكتاب.pdf - Adobe Acrobat')]); await run(1500);
  const t = p.take(); assert.equal(t.shown.length, 1); assert.deepEqual(t.said, [], 'a remark is shown, never said');
});

test('CLASS-3: the reminder before a lesson comes while he is being used too, and opens what it was told to', async () => {
  alive(); await session();
  const at = new Date(p.clock.now + 5 * 60000);
  set({ schedule: [{ id: 'soon', days: [at.getDay()], hour: at.getHours(), minute: at.getMinutes(), subject: 'رياضيات تاسع', command: 'افتح الحاسبة', notified: null }] });
  const a = p.b._actions.length; let shown = '';
  for (let i = 0; i < 6; i += 1) { await p.says('الساعة كم'); await run(20000); shown += p.take().shown.join(' | '); }
  assert.match(shown, /رياضيات تاسع/);
  assert.ok(p.b._actions.slice(a).some((x) => x.params?.app === 'calculator'), JSON.stringify(p.b._actions.slice(a)));
  set({ schedule: [] }); p.take();
  // a dictation left on ends by itself in a session too
  await p.says('ابدأ الإملاء'); await run(1500); assert.ok(p.k.brain.dictation); p.k.startSession(); await minutes(4); p.k.startSession(); await minutes(4); p.k.startSession(); await minutes(3);
  assert.equal(p.k.brain.dictation, null); quietNow(); p.take();
});

test('CLASS-5: «نعم» to his offer opens the new file at once; a «صح» to a pupil later does not', async () => {
  const opened = async (fn) => { const a = p.b._actions.length; await fn(); return p.b._actions.slice(a).filter((x) => x.type === 'open_download').length; };
  const comes = async (name) => { p.b._emit({ type: 'download', name, kind: 'pdf' }); await run(800); return p.take(); };
  for (const on of [true, false]) {
    claude(on); p.k.brain.pending = null;
    await comes('ورقة عمل.pdf');
    assert.equal(await opened(async () => { const r = await says('نعم'); assert.deepEqual(r.asked, []); }), 1, `Claude ${on ? 'on' : 'off'}`);
    await comes('ورقة عمل ٢.pdf'); await minutes(3); p.take();
    for (const w of ['صح', 'زين', 'نعم']) assert.equal(await opened(() => says(w)), 0, `«${w}» minutes later`);
  }
  // the marks' file is offered without its name on the projector
  const t = await comes('كشف درجات العاشر ٣.pdf');
  assert.doesNotMatch([...t.shown, ...t.said].join(' '), /درجات/);
  assert.equal(await opened(() => says('لا')), 0); claude(false); p.take();
});

test('CLASS-9: what he teaches with «لما أقول …» is learned, not done; and it is forgotten when he says so', async () => {
  for (const on of [true, false]) {
    claude(on); set({ aliases: {}, dictionary: {} });
    const a = p.b._actions.length;
    await says('لما أقول بداية الحصة: افتح الحاسبة وبعدين شغل مؤقت ٤٠ دقيقة', 2500);
    assert.equal(p.b._actions.length, a, 'nothing was done now'); assert.equal(timerOn(), false);
    assert.equal(Object.keys(p.k.brain.memory.data.aliases).length, 1);
    const r = await says('بداية الحصة', 6000);
    assert.deepEqual(r.asked, []); assert.equal(timerOn(), true, `Claude ${on ? 'on' : 'off'}`);
    p.k.hear('وقف المؤقت', { typed: true }); await run(300);
    await says('لما أقول صباحو يعني افتح المتصفح'); 
    const f = await says('انس كلمة صباحو');
    assert.deepEqual(f.asked, []);
    assert.ok(!JSON.stringify([p.k.brain.memory.data.aliases, p.k.brain.memory.data.dictionary]).includes('صباحو'), f.shown.join(' '));
  }
  // the guide's own example, word for word: «افتح العرض» is an order his hands know, not the small rules
  for (const on of [true, false]) {
    claude(on); set({ aliases: {}, dictionary: {}, voiceRoutines: {} }); const a = p.b._actions.length;
    const r = await says('لما أقول بداية الحصة: افتح العرض وبعدين شغل مؤقت ٤٠ دقيقة', 2500);
    assert.deepEqual(r.asked, []); assert.equal(p.b._actions.length, a); assert.equal(timerOn(), false); assert.match(r.shown.join(' '), /بداية الحصة/);
    await says('بداية الحصة', 9000); assert.equal(timerOn(), true, `Claude ${on ? 'on' : 'off'}`);
    p.k.hear('وقف المؤقت', { typed: true }); await run(300);
    const f = await says('انس كلمة بداية الحصة'); assert.deepEqual(f.asked, []);
    assert.ok(!JSON.stringify([p.k.brain.memory.data.aliases, p.k.brain.memory.data.voiceRoutines]).includes('الحصة'), f.shown.join(' '));
    // what nobody can do is still said to be so
    await says('لما أقول صباحو يعني قرنبيط بنفسجي'); assert.deepEqual([p.k.brain.memory.data.aliases, p.k.brain.memory.data.voiceRoutines], [{}, {}]);
  }
  claude(false); set({ aliases: {}, dictionary: {} }); p.take();
});

test('CLASS-10: a whisper from the phone is not read aloud, and its answer goes to the phone', async () => {
  p.k.voiceOut.setEnabled(true); const sent = []; const add = p.b.inbox?.add; p.b.inbox = { ...(p.b.inbox || {}), add: async (it) => { sent.push(it); return { id: 'x' }; } };
  set({ attendance: { days: { '2026-01-01': { absent: ['أحمد'], late: [] } } } });
  for (const on of [false, true]) {
    claude(on);
    for (const t of ['كم الساعة', ...(on ? [] : ['كم مرة غاب أحمد'])]) {
      p.b._emit({ type: 'phone-whisper', text: t }); await run(3000);
      const r = p.take(); assert.deepEqual(r.said, [], t); assert.deepEqual(r.shown, [], `${t}: not on the class screen`);
    }
  }
  assert.equal(sent.length, 3); assert.match(sent[1].body, /أحمد/);
  if (add) p.b.inbox.add = add; claude(false); p.k.voiceOut.setEnabled(false);
});

test('CLASS-14: dictation ends with the words people use; the phone\'s buttons do their work; it is not left on in silence', async () => {
  const start = async () => { claude(false); if (!p.k.brain.dictation) { await says('ابدأ الإملاء'); assert.ok(p.k.brain.dictation); } p.take(); };
  for (const s of ['خلاص', 'سكر الإملاء', 'انتهى الإملاء', 'وقف الكتابة', 'خلاص الكتابة', 'طفي الإملاء', 'طيب خلاص', 'خلاص شكرا', 'خلاص وقف', 'يا خلفون وقف الإملاء', 'يلا خلصنا', 'بس يا خلفون', 'شكرا خلاص']) {
    await start(); const a = p.b._actions.length; await says(s);
    assert.equal(p.k.brain.dictation, null, s); assert.equal(p.b._actions.length, a, `«${s}» was typed`);
  }
  // sentences of the lesson are still typed
  await start(); for (const s of ['وقف القطار في المحطة', 'خلاص الطالب من الواجب', 'انتهى الدرس الأول']) { const a = p.b._actions.length; await says(s); assert.equal(p.b._actions.slice(a).at(-1)?.type, 'type_text', s); }
  // the phone's buttons are not dictated
  const a = p.b._actions.length; p.b._emit({ type: 'phone-cmd', name: 'timer_1' }); await run(500); assert.equal(timerOn(), true);
  p.b._emit({ type: 'phone-cmd', name: 'random_student' }); await run(500); assert.ok(p.k.recentSituations.some((x) => x === 'pick_result' || x === 'pick_new_round'));
  assert.equal(p.b._actions.length, a); assert.ok(p.k.brain.dictation, 'and the dictation goes on');
  await says('خلاص'); p.k.hear('وقف المؤقت', { typed: true }); await run(300); p.take();
  // the session does not say «وقفت السماع» while he goes on writing
  await session(); await p.says('ابدأ الإملاء'); await p.room(1500); p.take();
  for (let i = 0; i < 9; i += 1) { await run(50000); await p.says('السطر التالي'); assert.ok(p.k.brain.dictation); }
  assert.ok(!p.take().shown.some((x) => /سماع/.test(x))); await p.says('خلاص'); await p.room(1000); assert.equal(p.k.brain.dictation, null); p.take();
});

test('CLASS-15 BOOKS-17: the contest\'s end: a tie, nobody right, and one more press', async () => {
  const g = p.k.gameShow; p.k.voiceOut.setEnabled(true); const Q = [{ q: '٢+٢', choices: ['٣', '٤'], answer: 1 }];
  const play = async (fn) => { g.show({ title: 'م', teams: 2, seconds: 20, questions: Q }); g.start(); fn(); await run(25000); await p.room(12000); p.take(); g.next(); await run(300); const t = p.take(); return [...t.said, ...t.shown].join(' '); };
  const none = await play(() => {});
  assert.doesNotMatch(none, /الفايز|مبروك/); assert.match(none, /ما فيه فايز/);
  assert.equal(g.view, 'podium'); g.key('Enter'); await run(300); assert.equal(g.view, 'podium', 'one more press keeps the result'); g.close(true);
  const tie = await play(() => { g.answer(1, 1); g.answer(2, 1); });
  const [x, y] = g.g.leaderboard(); assert.ok(x.score === y.score && tie.includes(x.name) && tie.includes(y.name), tie); g.close(true);
  p.k.voiceOut.setEnabled(false); p.take();
});

test('CLASS-15: a routine is recorded from orders only, and not after the session; «رجّع المؤثرات»; no «أبشر» to a sad word', async () => {
  claude(true); await p.room(500); p.k.voiceOut.setEnabled(false); p.k.startSession(); p.take(); set({ voiceRoutines: {} });
  for (const s of ['سجل روتين بداية الدرس', 'مؤقت خمس دقايق', 'محمد اقعد مكانك', 'لا مو كذا', 'وقف المؤقت', 'مين يعرف الجواب', 'اختار طالب', 'خلاص الروتين']) await says(s, 2500, { session: true, quietIfUnknown: true });
  assert.deepEqual(Object.values(p.k.brain.memory.data.voiceRoutines)[0]?.steps, ['مؤقت خمس دقايق', 'وقف المؤقت', 'اختار طالب']);
  p.k.startSession(); await says('سجل روتين ثاني'); p.k.endSession('words'); await run(300); await says('مؤقت دقيقة'); await says('خلاص الروتين');
  assert.equal(Object.keys(p.k.brain.memory.data.voiceRoutines).length, 1, 'closed with the session');
  p.k.hear('وقف المؤقت', { typed: true }); await run(300);
  set({ fxEnabled: false }); const r = await says('رجّع المؤثرات'); assert.deepEqual(r.asked, []); assert.equal(p.k.brain.memory.data.fxEnabled, true);
  p.take(); const sad = await says('يا خلفون توفى أبوي', 300); assert.ok(!sad.shown.some((x) => /أبشر|عيوني/.test(x)), sad.shown.join(' '));
  claude(false); p.take();
});

test('CLASS-15: a routine he left open is kept when his listening ends, and he says so; a sad word gets no joke', async () => {
  claude(false); p.k.voiceOut.setEnabled(false); p.k.startSession(); p.take(); set({ voiceRoutines: {} });
  for (const s of ['سجل روتين نهاية الدرس', 'مؤقت دقيقة', 'وقف المؤقت']) await says(s, 1500, { session: true, quietIfUnknown: true });
  p.k.endSession('words'); await run(500);
  assert.match(p.take().shown.join(' '), /حفظت روتين «نهاية الدرس»/);
  assert.deepEqual(Object.values(p.k.brain.memory.data.voiceRoutines)[0].steps, ['مؤقت دقيقة', 'وقف المؤقت']);
  set({ voiceRoutines: {} });
  for (let i = 0; i < 4; i += 1) { const r = await says('أنا زعلان جدتي ماتت'); assert.ok(r.shown.length && !r.shown.some((x) => /نكتة|تضحك|بكرة أحلى/.test(x)), r.shown.join(' ')); }
});
