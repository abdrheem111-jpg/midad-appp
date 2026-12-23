// 5.13 «الطيّار» (main/actions/pilot.js): an order runs as fast as the programs do, and never ahead of them.
// A pretend PC: windows come to the front after a while, buttons show up after a while, and time is counted, not slept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTarget } from '../src/core/ui-resolve.js';
import { createPilot, parseFront, POLL_MS } from '../src/main/actions/pilot.js';

/** A PC with a clock. `opens`: action type/param → [ms, window]; `lists`: hwnd → items (with the time they appear). */
function pc({ opens = {}, lists = {}, front = null, refuse = {}, wins = '', files = [], focus = null, boxAt = null, ready = null } = {}) {
  let t = 1000; let win = front; const later = []; const did = []; let stops = 0;
  const tick = (ms) => { t += ms; for (const l of later.filter((x) => !x.done && x.at <= t)) { l.done = true; l.go(); } };
  const lineOf = (w) => (w ? `${w.hwnd}\t${w.pid || 7}\t${w.process}\t${w.cls || 'X'}\t0,0,1000,800\t${w.title || ''}` : '');
  const run = async (a) => {
    tick(5);
    did.push({ ...a, t });
    if (refuse[a.type]) { const e = refuse[a.type]; return { ok: false, error: typeof e === 'function' ? e(a) : e }; }
    if (a.type === 'ui_list') {
      const l = (lists[win?.hwnd] || []).filter((e) => (e.at || 0) <= t);
      return { ok: true, data: `gen\t${lists.gen || 1}\n${l.map((e, i) => `${i}\t${e.type}\t${e.name}\t${e.rect || '10,10,80,20'}\t${e.flags || ''}`).join('\n')}` };
    }
    if (a.type === 'find_files') return { ok: true, data: files };
    const key = a.params?.app || a.params?.name || a.params?.path || a.type;
    if (opens[key]) { const [ms, w] = opens[key]; later.push({ at: t + ms, go: () => { win = w; } }); }
    return { ok: true };
  };
  const hands = async (op, a) => {
    tick(5);
    if (op === 'front') return { ok: true, data: `${stops}\n${lineOf(win)}` };
    if (op === 'win_list') return { ok: true, data: typeof wins === 'function' ? wins() : wins };
    if (op === 'win_do') { focus?.(a.hwnd); return { ok: true, data: true }; }
    if (op === 'cursor') return { ok: true, data: { x: 5, y: 5 } };
    return { ok: false, error: 'bad_op' };
  };
  const pilot = createPilot({ run, hands, platform: 'win32', now: () => t, wait: async (ms) => tick(ms), ownPids: () => [99], ...(boxAt ? { boxAt } : {}), ...(ready ? { ready } : {}) });
  return { pilot, did, acts: () => did.filter((a) => !['ui_list', 'find_files'].includes(a.type)), esc: () => { stops += 1; }, time: () => t, at: (ms, go) => later.push({ at: t + ms, go }), show: (w) => { win = w; } };
}
const DESK = { hwnd: '1', process: 'explorer', cls: 'Progman', title: 'Program Manager' };
const NOTE = { hwnd: '20', process: 'notepad', title: 'Untitled - Notepad' };
const WORD = { hwnd: '30', process: 'WINWORD', title: 'Word' };

test('the front window line is read, titles with tabs too', () => {
  assert.deepEqual(parseFront('2\n77\t12\tnotepad\tNotepad\t-8,0,900,700\tA\tB').win, { hwnd: '77', pid: 12, process: 'notepad', cls: 'Notepad', rect: { x: -8, y: 0, w: 900, h: 700 }, title: 'A\tB' });
  assert.equal(parseFront('0\n').win, null);
});

test('«افتح المفكرة واكتب مرحبا»: he types as soon as Notepad is in front, not before', async () => {
  const p = pc({ front: DESK, opens: { notepad: [400, NOTE] }, lists: { 20: [{ type: 'Document', name: 'Text editor', flags: 'v' }] } });
  assert.equal((await p.pilot.step({ op: 'open', app: 'notepad' })).ok, true);
  const opened = p.did.find((a) => a.type === 'open_app').t;
  assert.equal((await p.pilot.step({ op: 'type', text: 'مرحبا' })).ok, true);
  const typed = p.did.find((a) => a.type === 'type_text').t;
  assert.ok(typed >= opened + 400, 'not before the window');
  assert.ok(typed - opened < 400 + 6 * POLL_MS, `soon after it (${typed - opened} ms)`);
});

test('Windows opens it behind his window: he brings it to the front, then writes', async () => {
  const behind = { ...NOTE, hwnd: '21' };
  const p = pc({ front: WORD, lists: { 21: [{ type: 'Edit', name: '', flags: 'v' }] }, wins: () => (p.time() > 1500 ? '30\tWINWORD\tmax\t0,0,9,9\tWord\n21\tnotepad\tnormal\t0,0,9,9\tUntitled - Notepad' : '30\tWINWORD\tmax\t0,0,9,9\tWord'), focus: (h) => { if (h === '21') p.show(behind); } });
  await p.pilot.step({ op: 'open', app: 'notepad' });
  const r = await p.pilot.step({ op: 'type', text: 'x' });
  assert.equal(r.ok, true, r.why);
  assert.ok(p.did.find((a) => a.type === 'type_text').t < 2300);
});

test('the end of an order is «done» when the program is in front, and a new order does not wait for it', async () => {
  const p = pc({ front: DESK, opens: { notepad: [700, NOTE] } });
  await p.pilot.step({ op: 'open', app: 'notepad' });
  assert.equal((await p.pilot.step({ op: 'land' })).ok, true); assert.ok(p.time() > 1700);
  assert.equal((await p.pilot.step({ op: 'land' })).ok, true, 'nothing awaited: done at once');
  const q = pc({ front: DESK });
  await q.pilot.step({ op: 'open', app: 'paint' }); const t = q.time();
  const first = q.pilot.step({ op: 'land' });
  await q.pilot.step({ op: 'open', app: 'notepad' });
  assert.equal((await first).ok, false); assert.ok(q.time() - t < 3000, 'the old wait ends when something new is asked for');
});

test('a slow PC: he waits as long as the program needs', async () => {
  const p = pc({ front: DESK, opens: { notepad: [9000, NOTE] }, lists: { 20: [{ type: 'Edit', name: '', flags: 'v' }] } });
  await p.pilot.step({ op: 'open', app: 'notepad' });
  assert.equal((await p.pilot.step({ op: 'type', text: 'x' })).ok, true);
  assert.ok(p.did.find((a) => a.type === 'type_text').t > 9000);
});

test('a program that never comes: nothing is typed anywhere else, the mind takes over', async () => {
  const p = pc({ front: DESK });
  await p.pilot.step({ op: 'open', app: 'notepad' });
  const r = await p.pilot.step({ op: 'type', text: 'سر' });
  assert.deepEqual([r.ok, r.handOff, r.why], [false, true, 'not_opened']);
  assert.equal(p.did.some((a) => a.type === 'type_text'), false);
});

test('another window that jumps up while Notepad is opening is not mistaken for it', async () => {
  const p = pc({ front: DESK, opens: { notepad: [900, NOTE] }, lists: { 20: [{ type: 'Edit', name: '', flags: 'v' }] } });
  await p.pilot.step({ op: 'open', app: 'notepad' });
  p.at(200, () => p.show({ hwnd: '66', process: 'teams', title: 'Meeting' }));
  await p.pilot.step({ op: 'type', text: 'x' });
  assert.ok(p.did.find((a) => a.type === 'type_text').t > 1900);
});

test('Word starts on its templates: the empty page is chosen, then he writes', async () => {
  const lists = { 30: [{ type: 'ListItem', name: 'Blank document', rect: '100,100,50,50' }] };
  const p = pc({ front: DESK, opens: { word: [300, WORD], mouse_click: [200, { ...WORD, hwnd: '31', title: 'Document1 - Word' }] }, lists: { ...lists, 31: [{ type: 'Document', name: 'Page 1', flags: 'v' }] } });
  await p.pilot.step({ op: 'open', app: 'word' });
  const r = await p.pilot.step({ op: 'type', text: 'عنوان الدرس' });
  assert.equal(r.ok, true);
  assert.deepEqual(p.acts().map((a) => a.type), ['open_app', 'mouse_click', 'type_text']);
  assert.deepEqual(p.acts()[1].params, { x: 125, y: 125 });
});

test('a press waits for its button, and presses once', async () => {
  const p = pc({ front: NOTE, lists: { 20: [{ type: 'Button', name: 'Insert', at: 0 }, { type: 'Button', name: 'Table', at: 1700 }] } });
  assert.equal((await p.pilot.step({ op: 'press', target: parseTarget('Insert') })).ok, true);
  const r = await p.pilot.step({ op: 'press', target: parseTarget('Table') });
  assert.equal(r.ok, true, r.why);
  assert.equal(p.did.filter((a) => a.type === 'ui_do').length, 2);
});

test('a button that sends or deletes goes to the mind, which asks him', async () => {
  const p = pc({ front: NOTE, lists: { 20: [{ type: 'Button', name: 'إرسال' }] } });
  const r = await p.pilot.step({ op: 'press', target: parseTarget('إرسال') });
  assert.deepEqual([r.ok, r.handOff, r.why], [false, true, 'risky']);
  assert.equal(p.did.some((a) => a.type === 'ui_do'), false);
});

test('a password box is refused outright', async () => {
  const p = pc({ front: NOTE, lists: { 20: [{ type: 'Edit', name: 'Password', flags: 'p' }] }, refuse: { ui_do: 'secure', type_text: 'secure' } });
  const r = await p.pilot.step({ op: 'type', text: '1234' });
  assert.deepEqual([r.ok, r.handOff, r.why], [false, undefined, 'secure']);
});

test('Esc twice while he waits stops the order before the next step', async () => {
  const p = pc({ front: DESK, opens: { notepad: [3000, NOTE] } });
  await p.pilot.step({ op: 'open', app: 'notepad' });
  p.at(500, () => p.esc());
  const r = await p.pilot.step({ op: 'type', text: 'x' });
  assert.deepEqual([r.ok, r.why, r.by], [false, 'stopped', 'esc']);
  assert.equal(p.did.some((a) => a.type === 'type_text'), false);
});

test('«وقف» while he waits: the same, and a new order starts clean', async () => {
  const p = pc({ front: DESK, opens: { notepad: [3000, NOTE] }, lists: { 20: [{ type: 'Edit', name: '', flags: 'v' }] } });
  await p.pilot.step({ op: 'open', app: 'notepad' });
  p.at(300, () => p.pilot.stop());
  assert.equal((await p.pilot.step({ op: 'type', text: 'x' })).why, 'stopped');
  p.show(NOTE); p.pilot.begin();
  assert.equal((await p.pilot.step({ op: 'type', text: 'y' })).ok, true);
});

test('two files that fit: he does not guess', async () => {
  const p = pc({ front: DESK, files: [{ path: 'C:/a/unit1.pptx', score: 0.9 }, { path: 'C:/a/unit2.pptx', score: 0.9 }] });
  const r = await p.pilot.step({ op: 'file', query: 'unit' });
  assert.deepEqual([r.handOff, r.why], [true, 'ambiguous']);
  assert.equal(p.did.some((a) => a.type === 'open_file'), false);
});

test('a file opens by its own name: a page whose title changes meanwhile is not it, and nothing is written there', async () => {
  const tube = { hwnd: '40', process: 'chrome', title: 'درس - YouTube' };
  const files = [{ path: 'C:/a/كشف الدرجات.xlsx', score: 1 }];
  const p = pc({ front: tube, files, opens: { 'C:/a/كشف الدرجات.xlsx': [2000, { hwnd: '41', process: 'EXCEL', title: 'كشف الدرجات.xlsx - Excel' }] }, lists: { 41: [{ type: 'Edit', name: '', flags: 'v' }] } });
  await p.pilot.step({ op: 'file', query: 'كشف الدرجات' });
  p.at(300, () => p.show({ ...tube, title: '(1) درس - YouTube' }));
  const r = await p.pilot.step({ op: 'type', text: 'أحمد' }); assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(p.did.find((a) => a.type === 'type_text').t > 3000, 'only after Excel came');
});

test('a strange window that comes instead: he does not write in it', async () => {
  const p = pc({ front: DESK, files: [{ path: 'C:/a/خطة.docx', score: 1 }], opens: { 'C:/a/خطة.docx': [400, { hwnd: '51', process: 'teams', title: 'Meeting now' }] } });
  await p.pilot.step({ op: 'file', query: 'خطة' });
  const r = await p.pilot.step({ op: 'type', text: 'سر' });
  assert.deepEqual([r.ok, r.handOff, r.why], [false, true, 'not_sure']);
  assert.equal(p.did.some((a) => a.type === 'type_text'), false);
});

test('a message that jumps in front while he waits for the page: the words do not go into it', async () => {
  const p = pc({ front: DESK, opens: { notepad: [300, NOTE] }, lists: { 20: [{ type: 'Edit', name: '', flags: 'v', at: 2600 }], 60: [{ type: 'Edit', name: '', flags: 'v' }] } });
  await p.pilot.step({ op: 'open', app: 'notepad' });
  p.at(900, () => p.show({ hwnd: '60', process: 'whatsapp', title: 'WhatsApp' }));
  assert.equal((await p.pilot.step({ op: 'type', text: 'سر' })).why, 'lost_window');
  assert.equal(p.did.some((a) => a.type === 'type_text'), false);
});

test('closing goes by the program: his document about zoom is not Zoom', async () => {
  const p = pc({ front: WORD, wins: '30\tWINWORD\tmax\t0,0,9,9\tzoom lesson.docx - Word' });
  assert.equal((await p.pilot.step({ op: 'window', do: 'close', name: 'zoom' })).why, 'no_window');
  assert.equal(p.acts().length, 0);
  assert.equal((await p.pilot.step({ op: 'window', do: 'close', name: 'powershell' })).why, 'bad_step', 'a refused name never means «the window in front»');
});

test('«صغر النافذة» then «رجعها»: the same window comes back', async () => {
  const p = pc({ front: NOTE });
  await p.pilot.step({ op: 'window', do: 'minimize' });
  p.show(DESK);
  await p.pilot.step({ op: 'window', do: 'restore' });
  assert.deepEqual(p.acts().map((a) => [a.type, a.params.hwnd, a.params.op]), [['window_op', '20', 'minimize'], ['window_op', '20', 'restore']]);
});

test('typed in his own box: Khalfoun is in front for a moment, and the step waits for the teacher\'s window', async () => {
  const own = { hwnd: '9', pid: 99, process: 'Khalfoun3', title: 'خلفون' };
  const p = pc({ front: own }); p.at(300, () => p.show(NOTE));
  assert.equal((await p.pilot.step({ op: 'window', do: 'close' })).ok, true);
  assert.deepEqual(p.acts().map((a) => [a.type, a.params.hwnd]), [['window_op', '20']]);
  // he never gave it back: the window under him is brought forward, never his own closed
  const q = pc({ front: own, wins: '9\tKhalfoun3\tnormal\t0,0,9,9\tخلفون\n20\tnotepad\tnormal\t0,0,9,9\tUntitled', focus: (h) => { if (h === '20') q.show(NOTE); } });
  assert.equal((await q.pilot.step({ op: 'window', do: 'minimize' })).ok, true);
  assert.equal(q.acts()[0].params.hwnd, '20');
});

test('the desktop itself is never closed or moved', async () => {
  const p = pc({ front: DESK });
  assert.equal((await p.pilot.step({ op: 'window', do: 'close' })).why, 'no_window');
  assert.equal(p.acts().length, 0);
});

test('a step from outside the list is not done, on Windows or not', async () => {
  const p = pc({ front: NOTE });
  for (const bad of [{ op: 'shell', cmd: 'del' }, { op: 'combo', keys: 'win+r' }, { op: 'url', url: 'file:///c:/' }, null, 'open']) assert.equal((await p.pilot.step(bad)).ok, false);
  assert.equal(p.acts().length, 0);
});

const BAR = { hwnd: '3', process: 'explorer', cls: 'Shell_TrayWnd', title: '' };
const BOX = { hwnd: '9', pid: 99, process: 'electron', title: 'خلفون' };

test('the taskbar has the focus (he closed a window): «سكرها» is about the window he sees, not the taskbar', async () => {
  const p = pc({ front: BAR, wins: '20\tnotepad\tnormal\t0,0,9,9\tUntitled - Notepad', focus: () => p.show(NOTE) });
  assert.equal((await p.pilot.step({ op: 'window', do: 'close' })).ok, true);
  assert.deepEqual(p.acts().map((a) => a.params), [{ hwnd: '20', op: 'close' }]);
});

test('he opened the box to type the next order while the program is still coming up: nothing is brought over it', async () => {
  let at = 0; const brought = [];
  const p = pc({ front: DESK, boxAt: () => at, wins: () => (p.time() > 1200 ? '20\tnotepad\tnormal\t0,0,9,9\tUntitled - Notepad' : ''), focus: (h) => brought.push(h) });
  await p.pilot.step({ op: 'open', app: 'notepad' });
  at = p.time() + 1; p.show(BOX);
  const r = await p.pilot.step({ op: 'land' });
  assert.equal(r.ok, true); assert.ok(r.ms < 1000, `it does not wait (${r.ms} ms)`);
  assert.deepEqual(brought, []);
});

test('his hands are still starting: the step waits for them, and «وقف» meanwhile ends it', async () => {
  let up; const p = pc({ front: NOTE, ready: () => new Promise((r) => { up = r; }) });
  const first = p.pilot.step({ op: 'key', key: 'select_all' });
  assert.equal(p.acts().length, 0);
  up(); assert.equal((await first).ok, true);
  const second = p.pilot.step({ op: 'key', key: 'copy' });
  p.pilot.stop(); up();
  assert.equal((await second).why, 'stopped');
  assert.equal(p.acts().length, 1);
});

test('5.18 «اكتب مرحبا باللون الأحمر»: coloured in Word and Excel, on the screen itself when no Office is in front', async () => {
  const red = { op: 'type', text: 'مرحبا', color: '#E63946' };
  const w = pc({ front: WORD }); assert.equal((await w.pilot.step(red)).ok, true);
  const list = w.acts().map((a) => (a.type === 'office_format' ? `${a.params.op}:${a.params.value}` : a.type === 'key_combo' ? a.params.keys : a.type));
  assert.deepEqual(list, ['type_text', 'ctrl+shift+up', 'color:red', 'end']);
  const x = pc({ front: { hwnd: '40', process: 'EXCEL', title: 'Book1' } }); await x.pilot.step(red);
  assert.deepEqual(x.acts().map((a) => a.type), ['office_format', 'type_text']); // the cell first: a cell being written in takes no colour
  const n = pc({ front: { hwnd: '50', process: 'msedge', title: 'كتاب' } }); const r = await n.pilot.step(red);
  assert.deepEqual([r.ok, r.ink?.do, r.ink?.color, n.acts().length], [true, 'write', '#E63946', 0]);
  // «افتح المفكرة واكتب … بالأحمر»: Notepad has no colours, the words still go where he said
  const p = pc({ front: DESK, opens: { notepad: [100, NOTE] }, lists: { 20: [{ type: 'Document', name: 'x', flags: 'v' }] } });
  await p.pilot.step({ op: 'open', app: 'notepad' }); const q = await p.pilot.step(red);
  assert.equal(q.ok && !q.ink && p.acts().some((a) => a.type === 'type_text'), true);
});

test('5.18: a place in Excel, a page of a PDF, his newest file, a folder, the PC\'s own dials', async () => {
  const EXCEL = { hwnd: '40', process: 'EXCEL', title: 'Book1 - Excel' };
  const x = pc({ front: EXCEL });
  assert.equal((await x.pilot.step({ op: 'cell', ref: 'B5' })).ok, true);
  assert.deepEqual(x.acts().map((a) => a.params.keys || a.params.text), ['ctrl+g', 'B5', 'enter']);
  assert.equal((await pc({ front: NOTE }).pilot.step({ op: 'cell', ref: 'B5' })).handOff, true); // not Excel: nothing is typed anywhere
  const EDGE = { hwnd: '50', process: 'msedge', title: 'book.pdf - Edge' };
  const e = pc({ front: EDGE, lists: { 50: [{ type: 'Edit', name: 'Address and search bar', flags: 'v' }, { type: 'Edit', name: 'Page number', flags: 'v' }] } });
  assert.equal((await e.pilot.step({ op: 'page', n: 89 })).ok, true);
  assert.equal(e.acts()[0].params.index, 1); assert.deepEqual(e.acts().slice(1).map((a) => a.params.keys || a.params.text), ['ctrl+a', '89', 'enter']);
  assert.equal((await pc({ front: EDGE }).pilot.step({ op: 'page', n: 89 })).why, 'not_found');
  const n = pc({ front: DESK, files: [{ path: 'C:\\d\\new.pdf', score: 1 }] });
  assert.equal((await n.pilot.step({ op: 'newest', folder: 'downloads' })).ok, true);
  assert.deepEqual(n.did.find((a) => a.type === 'find_files').params, { newest: true, folder: 'downloads' }); assert.equal(n.did.find((a) => a.type === 'open_file').params.path, 'C:\\d\\new.pdf');
  await n.pilot.step({ op: 'mkdir', name: 'تاسع أ', folder: 'desktop' }); await n.pilot.step({ op: 'pc', what: 'volume', value: 60 });
  assert.deepEqual(n.did.slice(-2).map((a) => [a.type, a.params]), [['new_folder', { folder: 'desktop', name: 'تاسع أ' }], ['pc_set', { what: 'volume', value: 60 }]]);
  const f = pc({ front: DESK, files: [{ path: 'C:\\d\\الصف التاسع', score: 1 }] }); await f.pilot.step({ op: 'file', query: 'الصف التاسع', kind: 'folder' });
  assert.equal(f.did.find((a) => a.type === 'open_file').params.folder, true);
});

test('5.18: while words go into his program it says so, so the command box he opens waits for them', async () => {
  let let_ = null; const pilot = createPilot({ run: (a) => (a.type === 'type_text' ? new Promise((r) => { let_ = () => r({ ok: true }); }) : Promise.resolve({ ok: true, data: '' })), hands: async (op) => ({ ok: true, data: op === 'front' ? '0\n20\t7\tnotepad\tX\t0,0,9,9\tN' : '' }), platform: 'win32', wait: async () => {} });
  assert.equal(pilot.writing, null);
  const s = pilot.step({ op: 'type', text: 'x' }); for (let i = 0; i < 50 && !let_; i += 1) await new Promise((r) => { setTimeout(r, 1); });
  assert.ok(pilot.writing instanceof Promise); let_(); assert.equal((await s).ok, true); assert.equal(pilot.writing, null);
});
