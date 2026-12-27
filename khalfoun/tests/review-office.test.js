// The review of 5.12: his files in Word, Excel and PowerPoint, his clipboard, and what a late answer means.
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { EventEmitter } from 'node:events';
import { mkdtemp, readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OfficeHost } from '../src/main/office/office-host.js';
import { createExecutor } from '../src/main/actions/index.js';
import { createPlatform } from '../src/main/actions/platform.js';
import { fileDo } from '../src/main/actions/files.js';
import { khalfounTools } from '../src/main/brain/tools.js';
import { HandsGuard } from '../src/core/hands-guard.js';
import { cleanPlan } from '../src/core/office-plan.js';
import { undoFor } from '../src/core/permissions.js';

// (nothing here makes a PowerPoint file: its package may be missing)
const load = Module._load; Module._load = function (id, ...r) { try { return load.call(this, id, ...r); } catch (e) { if (id === 'pptxgenjs') return class {}; throw e; } };
const { createOfficeActions, excelCell } = await import('../src/main/office/index.js');

const PS = (await readFile(new URL('../src/main/office/office-host.ps1', import.meta.url), 'utf8')).replace(/^\ufeff/, '');
const folder = () => mkdtemp(join(tmpdir(), 'kh-off-'));
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** The Office helper as a stand-in: what it was told, and an answer for each kind of request. */
const host = (answers = {}) => { const calls = []; return { available: true, calls, call: async (op, args) => { calls.push({ op, args }); const a = answers[op]; return typeof a === 'function' ? a(args) : a || { ok: true, data: { app: args.app || { EXCEL: 'excel', WINWORD: 'word' }[args.process], hasDoc: true } }; } }; };
const officeOn = async (h, proc = 'EXCEL') => { const dir = await folder(); return { dir, office: createOfficeActions({ host: h, documentsDir: dir, openPath: async () => '', personProcess: async () => proc }) }; };
const files = async (dir) => (await readdir(join(dir, 'خلفون')).catch(() => []));

test('HANDS-9: in the open Excel «1/2» and «3:4» go as words, ١٢ as a number, a formula that points at cells as a formula', async () => {
  assert.deepEqual(['١٢', '3.5', 7, '1/2', '٣:٤', '-س+٥', '=س+١', '=SUM(B2:B5)', '=5', ''].map(excelCell), [12, 3.5, 7, '1/2', '٣:٤', '-س+٥', '=س+١', { f: '=SUM(B2:B5)' }, '=5', '']);
  const h = host(); const { office } = await officeOn(h);
  await office.put({ app: 'excel', plan: cleanPlan('table', { title: 'كسور', columns: ['كسر', 'عدد'], rows: [['1/2', '٢٠']] }) });
  assert.deepEqual(h.calls.find((c) => c.op === 'insert').args.plan.rows, [['1/2', 20]]);
  // the helper writes words as words («@»), and no cell is filled another way
  assert.match(PS, /function Excel-Cell[\s\S]{0,400}NumberFormat = '@'/);
  const insert = PS.slice(PS.indexOf('function Excel-Insert'), PS.indexOf('# ---', PS.indexOf('function Excel-Insert')));
  assert.doesNotMatch(insert, /\.Value2 = /);
  assert.doesNotMatch(PS, /ActiveCell\.Value2 = /);
});

test('HANDS-2: filled cells: he is told it went under his table; a writing that stopped half way is never made again in a second file', async () => {
  const table = cleanPlan('table', { title: '', columns: ['أ'], rows: [['١']] });
  const moved = await officeOn(host({ insert: { ok: true, data: { app: 'excel', moved: true } } }));
  assert.deepEqual((await moved.office.put({ app: 'excel', plan: table })).data, { mode: 'inserted', app: 'excel', moved: true });
  for (const error of ['half_done', 'timeout', 'host_restarted', 'host_exit']) {
    const o = await officeOn(host({ insert: { ok: false, error } }));
    assert.deepEqual(await o.office.put({ app: 'excel', plan: table }), { ok: false, error: 'half_done' }, error);
    assert.deepEqual(await files(o.dir), [], error);
  }
  const refused = await officeOn(host({ insert: { ok: false, error: 'com: protected' } }));
  assert.equal((await refused.office.put({ app: 'excel', plan: table })).data.mode, 'file', 'refused before the first word: a new file, as before');
});

test('HANDS-3: «تراجع» after Excel or a new file says so and presses nothing; later clicks are not undone; one order is one step', async () => {
  let front = 'EXCEL'; const keys = [];
  const o = await officeOn(host(), 'EXCEL');
  const ex = createExecutor({ platform: { pasteHere: async (t, press) => { await press(); return { ok: true }; } }, getSettings: () => ({ level: 3 }), office: o.office,
    hands: { call: async (op, a) => { if (op === 'keys') keys.push(a.keys); return { ok: true }; } }, activeWindow: async () => ({ ok: true, data: { process: front, title: 'x' } }) });
  assert.equal((await ex.run({ type: 'office_do', params: { do: 'delete_col', col: 'C' } })).ok, true);
  assert.deepEqual(await ex.undo(), { ok: false, error: 'nothing', data: { from: 'excel' } }); assert.deepEqual(keys, []);
  await ex.run({ type: 'office_put', params: { app: 'word', plan: cleanPlan('text', { title: 'ن', paragraphs: ['س'] }), fresh: true } });
  assert.equal((await ex.undo()).data.from, 'new_file'); assert.deepEqual(keys, []);
  // typed, then something else was pressed: Ctrl+Z would land in what came after
  await ex.run({ type: 'type_text', params: { text: 'مرحبا', here: true } }); await ex.run({ type: 'mouse_click', params: { x: 5, y: 5 } }); keys.length = 0;
  assert.equal((await ex.undo()).error, 'nothing'); assert.deepEqual(keys, []);
  // in Word it is Ctrl+Z, and the answer knows in which program it was pressed
  front = 'WINWORD'; await ex.run({ type: 'office_format', params: { op: 'bold' } }).catch(() => {});
  await ex.run({ type: 'type_text', params: { text: 'مرحبا', here: true } }); keys.length = 0;
  assert.deepEqual((await ex.undo()).data, { from: 'type_text', keys: true, process: 'WINWORD' }); assert.deepEqual(keys, ['ctrl+z']);
  assert.equal(undoFor({ type: 'office_do', params: { do: 'sort' } }, { ok: true, data: { app: 'excel' } }), null);
  assert.deepEqual(undoFor({ type: 'office_do', params: { do: 'sort' } }, { ok: true, data: { app: 'word' } }), { type: 'key_combo', params: { keys: 'ctrl+z' } });
  for (const op of ['insert', 'draw', 'format', 'act', 'equation', 'circle', 'slide']) assert.match(PS, new RegExp(`      '${op}' \\{[\\s\\S]{0,260}Undo-Start \\$t`), op);
  assert.equal(PS.match(/^    Undo-End$/gm).length, 2, 'closed after an answer and after an error');
});

/** The real OfficeHost, office actions, executor and platform; PowerShell is a stand-in that is up after `start` ms and needs `slow` ms for a slide. */
async function show({ start = 0, slow = 0, warm = false }) {
  let slide = 5; const keys = [];
  const spawnFn = () => {
    const c = new EventEmitter(); c.stdout = Object.assign(new EventEmitter(), { setEncoding() {} }); c.stderr = new EventEmitter(); c.kill = () => {};
    let turn = sleep(start);
    c.stdin = { on() {}, end() {}, write: (l) => { turn = turn.then(async () => {
      const m = JSON.parse(Buffer.from(l.trim(), 'base64').toString());
      if (m.expires && Date.now() > m.expires) return; // what office-host.ps1 does with a line nobody waits for
      if (m.op === 'ppt_show') { await sleep(slow); slide += 1; }
      c.stdout.emit('data', `${Buffer.from(JSON.stringify({ id: m.id, ok: true, data: { index: slide, count: 20, inShow: true } })).toString('base64')}\n`);
    }); } };
    return c;
  };
  const h = new OfficeHost({ tempDir: await folder(), platform: 'win32', spawnFn });
  const office = createOfficeActions({ host: h, documentsDir: tmpdir(), openPath: async () => '', personProcess: async () => 'POWERPNT' });
  const platform = createPlatform({ platform: 'win32', shell: {}, paths: {}, wait: async () => {}, run: async (c, a) => { keys.push(a.join(' ')); slide += 1; return { ok: true, stdout: '' }; } });
  const ex = createExecutor({ platform, getSettings: () => ({ level: 3 }), office, hands: { call: async () => ({ ok: true }) }, activeWindow: async () => ({ ok: true, data: { process: 'POWERPNT', title: 'x' } }) });
  if (warm) await h.call('ping');
  const r = await ex.run({ type: 'press_key', params: { key: 'next_slide' } });
  await sleep(700); h.close(); clearTimeout(h.idleTimer);
  return { slide, r };
}
test('HANDS-10: «الشريحة الجاية» with a helper that is slow to start, or a slow PowerPoint, moves one slide', async () => {
  const [cold, slow] = await Promise.all([show({ start: 3500 }), show({ slow: 3500, warm: true })]);
  assert.equal(cold.slide, 6, 'the helper was starting'); assert.equal(cold.r.ok, true);
  assert.equal(slow.slide, 6, 'PowerPoint was slow'); assert.equal(slow.r.error, 'timeout');
  assert.match(PS, /\$req\.expires -and \[DateTimeOffset\]::UtcNow\.ToUnixTimeMilliseconds\(\) -gt \[double\]\$req\.expires\) \{ continue \}/);
});

test('HANDS-11: his «نعم» is for the button he was asked about, not for what is under the point by then', async () => {
  const SEND = 'Button\tإرسال\t900,600,80,30\t\t'; const DELETE = 'Button\tحذف نهائي\t880,590,120,40\t\tهل تريد حذف الملف؟';
  const click = async (then) => {
    let under = SEND; const pressed = [];
    const ex = createExecutor({ platform: {}, getSettings: () => ({ level: 3, safeClass: true }), checkTargets: true, handsGuard: new HandsGuard(),
      hands: { call: async (op) => { if (op === 'ui_at') return { ok: true, data: under }; if (op === 'click') pressed.push(under.split('\t')[1]); return { ok: true }; } } });
    const tools = khalfounTools({ run: (a) => ex.run(a), screen: { toPhysical: (x, y) => ({ x, y }), toOverlay: (x, y) => ({ x, y }), size: () => ({ width: 1568, height: 882 }) }, sleep: async () => {}, safeClass: () => true,
      ui: async (kind) => { if (kind === 'ask') { under = then; return { answer: 'yes' }; } return { ok: true }; } });
    const r = await tools.find((t) => t.name === 'click').handler({ x: 940, y: 615 });
    return { pressed, told: r.content[0].text };
  };
  assert.deepEqual((await click(SEND)).pressed, ['إرسال']);
  const other = await click(DELETE); assert.deepEqual(other.pressed, []); assert.match(other.told, /صار مكانه شي ثاني/);
  assert.deepEqual((await click('Button\tالتالي\t880,590,120,40\t\t')).pressed, [], 'a harmless one is not what he said yes to either');
});

test('HANDS-12: his picture or table is on the clipboard again after Khalfoun typed or read a selection; for copied files he is told', async () => {
  const clip = (what) => ({ what, readText() { return this.what.text ?? ''; }, readHTML() { return this.what.html ?? ''; }, readRTF() { return ''; }, readImage() { const i = this.what.image; return { isEmpty: () => !i, i }; }, availableFormats() { return this.what.files ? ['text/uri-list'] : []; },
    writeText(t) { this.what = { text: t }; }, write(d) { this.what = { ...(d.text ? { text: d.text } : {}), ...(d.html ? { html: d.html } : {}), ...(d.image ? { image: d.image.i } : {}) }; } });
  let lost = 0;
  for (const his of [{ image: 'لقطة للسؤال' }, { text: 'أ\tب', html: '<table><tr><td>أ<td>ب</table>' }, { text: 'كلام' }, { files: 1 }]) {
    const cb = clip(his); lost = 0;
    const p = createPlatform({ platform: 'win32', shell: {}, paths: {}, clipboard: cb, clipboardLost: () => { lost += 1; }, wait: async () => {}, run: async () => ({ ok: true, stdout: '' }) });
    for (const use of [() => p.pasteHere('مرحبا', async () => ({ ok: true })), () => p.readSelection(), () => p.typeText('مرحبا')]) {
      cb.what = his; await use();
      if (his.files) assert.notEqual(cb.what.text, 'مرحبا'); else assert.deepEqual(cb.what, his);
    }
    assert.equal(lost, his.files ? 3 : 0);
  }
});

test('HANDS-12: what he copies himself while Khalfoun pastes stays on his clipboard', async () => {
  let clip = 'كلامه القديم'; const cb = { readText: () => clip, writeText: (t) => { clip = t; } };
  const p = createPlatform({ platform: 'win32', shell: {}, paths: {}, clipboard: cb, wait: (ms) => (ms < 400 ? Promise.resolve() : new Promise((y) => { setTimeout(y, 20); })), run: async () => ({ ok: true, stdout: '' }) });
  const r = await p.pasteHere('مرحبا', async () => ({ ok: true }), { quick: true }); assert.equal(clip, 'مرحبا');
  clip = 'نسخه الحين'; await r.data.restored; assert.equal(clip, 'نسخه الحين');
  await p.pasteHere('مرحبا', async () => ({ ok: true })); assert.equal(clip, 'نسخه الحين', 'and otherwise it comes back');
});

test('HANDS-8: a file picked in two tabs of one folder window is asked about, never guessed', async () => {
  const dir = await folder(); await mkdir(join(dir, 'a')); await writeFile(join(dir, 'a', 'x.docx'), 'x');
  const r = await fileDo({ do: 'rename', this: true, name: 'خطة' }, { roots: [dir], folderPath: () => null, hands: async () => ({ ok: false, error: 'many_tabs' }) });
  assert.deepEqual(r, { ok: false, error: 'many_tabs' });
});

test('HANDS-13, HANDS-2, N2: what the helper does in Word and PowerPoint (read in its text; run on Windows below)', () => {
  const part = (name) => { const a = PS.indexOf(`function ${name}`); return PS.slice(a, PS.indexOf('\nfunction ', a + 9)); };
  assert.match(part('Word-Insert'), /Word-Below \$w/); assert.match(part('Word-Insert'), /مفتاح الإجابة \(للمعلم\)/);
  assert.match(part('Draw-Word'), /Word-Below \$w/); assert.doesNotMatch(part('Draw-Word'), /EndKey\(5\)/);
  assert.match(part('Do-Word'), /'table' \{\s*Word-Below \$w/); assert.match(part('Ppt-Insert'), /\$q\.choices/);
  // the slide on the projector, everywhere but where a selection in the editing window is meant
  const ppt = part('Do-Ppt'); assert.equal((ppt.match(/ActiveWindow\.View\.Slide/g) || []).length, 1); assert.match(ppt, /'delete_slide' \{[^\n]*Ppt-Here/);
});

// ---------------------------------------------------------------- the helper's own functions, on real Windows PowerShell against stand-in documents
const FAKES = String.raw`
using System; using System.Collections.Generic; using System.Globalization; using System.Linq;
public class GAny { public object Bold; public object Color; public object Size; public object LineStyle; }
public class GCount { public int Count; public int AutoFit() { return 1; } }
public class GCells { public GSheet S; public int R0; public int C0; public GRange Item(int r, int c) { return new GRange { S = S, R1 = R0 + r, C1 = C0 + c, R2 = R0 + r, C2 = C0 + c }; } }
public class GRange {
  public GSheet S; public int R1, C1, R2, C2; public GAny Font = new GAny(); public GAny Interior = new GAny(); public GAny Borders = new GAny(); public object HorizontalAlignment;
  string K { get { return R1 + "," + C1; } }
  public int Row { get { return R1; } } public int Column { get { return C1; } }
  public GCount Rows { get { return new GCount { Count = R2 - R1 + 1 }; } } public GCount Columns { get { return new GCount { Count = C2 - C1 + 1 }; } }
  public GCells Cells { get { return new GCells { S = S, R0 = R1 - 1, C0 = C1 - 1 }; } }
  public object Value2 { get { object v; return S.D.TryGetValue(K, out v) ? v : null; } set { S.D[K] = value; } }
  public string Formula { get { object v; return S.D.TryGetValue(K, out v) ? Convert.ToString(v, CultureInfo.InvariantCulture) : ""; } set { S.D[K] = value; } }
  public string Text { get { return Formula; } }
  public string NumberFormat { get { string v; return S.F.TryGetValue(K, out v) ? v : "General"; } set { S.F[K] = value; } }
  public string Address(bool a, bool b) { return ((char)(64 + C1)).ToString() + R1; }
  public GRange CurrentRegion { get { return S.Region(R1); } }
  public void Select() { S.Picked = K; }
  public void Sort(object key, object order, object k2, object type, object o2, object k3, object o3, object header) { S.Sorted = Address(false, false) + ":" + ((char)(64 + C2)).ToString() + R2 + " by " + ((GRange)key).Address(false, false) + " order " + order + " header " + header; }
}
public class GSheet {
  public Dictionary<string, object> D = new Dictionary<string, object>(); public Dictionary<string, string> F = new Dictionary<string, string>(); public string Picked = ""; public string Sorted = ""; public object DisplayRightToLeft;
  public GCells Cells { get { return new GCells { S = this }; } }
  bool Has(int r) { return D.Keys.Any(k => k.StartsWith(r + ",")); }
  public GRange Region(int r) { int a = r, b = r; while (a > 1 && Has(a - 1)) a--; while (Has(b + 1)) b++; return Around(a, b); }
  GRange Around(int a, int b) { int c1 = 99, c2 = 1; foreach (var k in D.Keys) { var q = k.Split(','); int r = int.Parse(q[0]), c = int.Parse(q[1]); if (r >= a && r <= b) { c1 = Math.Min(c1, c); c2 = Math.Max(c2, c); } } if (c1 == 99) c1 = 1; return new GRange { S = this, R1 = a, C1 = c1, R2 = b, C2 = c2 }; }
  public GRange UsedRange { get { if (D.Count == 0) return Around(1, 1); var rows = D.Keys.Select(k => int.Parse(k.Split(',')[0])).ToList(); return Around(rows.Min(), rows.Max()); } }
  public GRange Range(string a) { int c = a[0] - 64; int r = int.Parse(a.Substring(1)); return new GRange { S = this, R1 = r, C1 = c, R2 = r, C2 = c }; }
  public GRange Range(GRange a, GRange b) { return new GRange { S = this, R1 = a.R1, C1 = a.C1, R2 = b.R1, C2 = b.C1 }; }
}
public class GFn { public int CountA(GRange r) { int n = 0; for (int i = r.R1; i <= r.R2; i++) for (int j = r.C1; j <= r.C2; j++) if (r.S.D.ContainsKey(i + "," + j)) n++; return n; } }
public class GExcel { public GCount Workbooks = new GCount { Count = 1 }; public GSheet ActiveSheet = new GSheet(); public GRange ActiveCell; public GRange Selection; public GFn WorksheetFunction = new GFn(); }

public class WRange { public WDoc D; public int Start; public int End; public string Text { get { return D.T.Substring(Start, End - Start); } } public void InsertParagraphAfter() { D.T = D.T.Insert(End, "\r"); End++; } }
public class WPara { public WRange Range; }
public class WParas { public List<WPara> L = new List<WPara>(); public int Count { get { return L.Count; } } public WPara Item(int n) { return L[n - 1]; } }
public class WCell { public WText Range; } public class WText { public string Text; }
public class WColumn { public WTable T; public int I; public void Delete() { T.Gone = I; } }
public class WColumns { public WTable T; public int Count { get { return T.Rs[0].Length; } } public WColumn Item(int n) { return new WColumn { T = T, I = n }; } public void Delete() { T.Gone = -1; } }
public class WTable { public string[][] Rs; public int Gone; public string Sorted = ""; public WColumns Columns { get { return new WColumns { T = this }; } } public GCount Rows { get { return new GCount { Count = Rs.Length }; } }
  public WCell Cell(int r, int c) { return new WCell { Range = new WText { Text = Rs[r - 1][c - 1] + "\r\a" } }; } public void Sort(bool names, int col, int type, int order) { Sorted = names + " " + col + " " + type + " " + order; } }
public class WTables { public WTable T; public WTable Item(int n) { return T; } }
public class WDoc { public string T = ""; }
public class WSel { public WDoc D; public int Start; public int End; public bool In; public WTable Table; public WTables Tables { get { return new WTables { T = Table }; } } public WColumns Columns { get { return Table.Columns; } }
  public object Information(int k) { if (k == 12) return In; return 2; } public void Collapse(int d) { if (d == 0) Start = End; else End = Start; } public void SetRange(int a, int b) { Start = a; End = b; }
  public WParas Paragraphs { get { var o = new WParas(); int at = 0; foreach (var line in D.T.Substring(0, D.T.Length - 1).Split('\r')) { int e = at + line.Length + 1; if (at <= Math.Max(Start, End - 1) && e > Start) o.L.Add(new WPara { Range = new WRange { D = D, Start = at, End = e } }); at = e; } return o; } } }
public class WWord { public GCount Documents = new GCount { Count = 1 }; public WDoc ActiveDocument = new WDoc(); public WSel Selection; public WWord(string t, int a, int b) { ActiveDocument.T = t; Selection = new WSel { D = ActiveDocument, Start = a, End = b }; } }

public class PView { public string Slide; } public class PWin { public PView View = new PView(); }
public class PWins { public List<PWin> L = new List<PWin>(); public int Count { get { return L.Count; } } public PWin Item(int n) { return L[n - 1]; } }
public class PPpt { public PWin ActiveWindow = new PWin(); public PWins SlideShowWindows = new PWins(); }
`;
const RUN = String.raw`
param([string]$hostFile, [string]$fakes, [string]$out)
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Core -TypeDefinition ([IO.File]::ReadAllText($fakes))
$tree = [System.Management.Automation.Language.Parser]::ParseFile($hostFile, [ref]$null, [ref]$null)
foreach ($f in $tree.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $false)) { . ([scriptblock]::Create($f.Extent.Text)) }
$o = [ordered]@{}
# a title, an empty row, the names, five pupils (one without a mark), the total
function New-Sheet { $x = New-Object GExcel; $ws = $x.ActiveSheet; $ws.D['1,1'] = 'درجات السابع'; $ws.D['3,1'] = 'الاسم'; $ws.D['3,2'] = 'الصف'; $ws.D['3,3'] = 'الدرجة'
  foreach ($r in 4..8) { $ws.D["$r,1"] = "طالب $r"; $ws.D["$r,2"] = 'سابع'; if ($r -ne 4) { $ws.D["$r,3"] = [double]($r * 2) } }
  $ws.D['9,1'] = 'المجموع'; $ws.D['9,3'] = '=SUM(C4:C8)'; $x.ActiveCell = $ws.Cells.Item(5, 2); $x.Selection = $x.ActiveCell; return $x }
$x = New-Sheet; Do-Excel $x (@{ what = 'sort'; by = 'الدرجة'; desc = $true }) | Out-Null; $o.sortBy = $x.ActiveSheet.Sorted
$x = New-Sheet; Do-Excel $x (@{ what = 'sort'; col = 'C' }) | Out-Null; $o.sortCol = $x.ActiveSheet.Sorted
$x = New-Sheet; Do-Excel $x (@{ what = 'sort' }) | Out-Null; $o.sortHere = $x.ActiveSheet.Sorted
$o.totals = @((Is-Total '=SUM(C4:C8)'), (Is-Total '=SUM(C5:E5)'), (Is-Total '=AVERAGE($C$4:$C$8)'), (Is-Total '12'))
$c = @{ primary = 1; digits = 'arabic'; lines = @() }
$plan = '{"kind":"table","title":"","columns":["كسر","عدد"],"rows":[["1/2",20],["-س+٥",{"f":"=B2*2"}]]}' | ConvertFrom-Json
$x = New-Sheet; $script:moved = $false; Excel-Insert $x $plan $c | Out-Null; $ws = $x.ActiveSheet
$o.moved = $script:moved; $o.kept = $ws.D['5,2']; $o.under = @($ws.D['11,1'], $ws.D['12,1'], $ws.F['12,1'], $ws.D['12,2'], $ws.D['13,2'])
$x = New-Object GExcel; $x.ActiveCell = $x.ActiveSheet.Cells.Item(1, 1); $script:moved = $false; Excel-Insert $x $plan $c | Out-Null; $o.empty = @($script:moved, $x.ActiveSheet.D['1,1'])
# Word: in the middle of a long paragraph, a whole paragraph selected, an empty line, a cell of a table
$t = "أول سطر طويل" + [char]13 + "ثاني" + [char]13 + [char]13
$w = New-Object WWord $t, 4, 4; Word-Below $w; $o.middle = @($w.ActiveDocument.T.Replace([string][char]13, '|'), $w.Selection.Start, $w.Selection.End)
$w = New-Object WWord $t, 0, 13; Word-Below $w; $o.picked = @($w.ActiveDocument.T.Replace([string][char]13, '|'), $w.Selection.Start, $w.Selection.End)
$w = New-Object WWord $t, 18, 18; Word-Below $w; $o.blank = @($w.ActiveDocument.T.Replace([string][char]13, '|'), $w.Selection.Start)
$w = New-Object WWord $t, 2, 5; $w.Selection.In = $true; Word-Below $w; $o.cell = @($w.Selection.Start, $w.Selection.End)
$tb = New-Object WTable; $tb.Rs = [string[][]]@([string[]]@('الاسم', 'الدرجة'), [string[]]@('أ', '٩'), [string[]]@('ب', '١٠')); $w.Selection.Table = $tb
Do-Word $w (@{ what = 'sort'; by = 'الدرجة'; desc = $true }) | Out-Null; $o.table = $tb.Sorted
Do-Word $w (@{ what = 'sort'; col = 'A' }) | Out-Null; $o.tableA = $tb.Sorted
Do-Word $w (@{ what = 'delete_col'; by = 'الدرجة' }) | Out-Null; $o.gone = $tb.Gone
try { Do-Word $w (@{ what = 'delete_col'; by = 'الغياب' }) | Out-Null; $o.none = 'done' } catch { $o.none = $_.Exception.Message }
$p = New-Object PPpt; $p.ActiveWindow.View.Slide = 'editing'; $o.edit = Ppt-Here $p; $sw = New-Object PWin; $sw.View.Slide = 'projector'; $p.SlideShowWindows.L.Add($sw); $o.show = Ppt-Here $p
[IO.File]::WriteAllText($out, ($o | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false))
`;

test('HANDS-2, 7, 9, N2, N4: the helper itself, on real PowerShell', { skip: process.platform !== 'win32' && 'Windows only' }, async () => {
  const dir = await folder(); const at = (n) => join(dir, n);
  await writeFile(at('fakes.cs'), FAKES, 'utf8'); await writeFile(at('run.ps1'), `\ufeff${RUN}`, 'utf8'); await writeFile(at('host.ps1'), `\ufeff${PS}`, 'utf8');
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', at('run.ps1'), at('host.ps1'), at('fakes.cs'), at('out.json')], { encoding: 'utf8', timeout: 90000 });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  const o = JSON.parse(await readFile(at('out.json'), 'utf8'));
  assert.equal(o.sortBy, 'A4:C8 by C4 order 2 header 2'); assert.equal(o.sortCol, 'A4:C8 by C4 order 1 header 2'); assert.equal(o.sortHere, 'A4:C8 by B4 order 1 header 2');
  assert.deepEqual(o.totals, [true, false, true, false]);
  assert.deepEqual([o.moved, o.kept, o.under, o.empty], [true, 'سابع', ['كسر', '1/2', '@', 20, '=B2*2'], [false, 'كسر']]);
  assert.deepEqual(o.middle, ['أول سطر طويل||ثاني||', 13, 13]); assert.deepEqual(o.picked, ['أول سطر طويل||ثاني||', 13, 13]); assert.deepEqual(o.blank, ['أول سطر طويل|ثاني||', 18]); assert.deepEqual(o.cell, [5, 5]);
  assert.equal(o.table, 'True 2 1 1'); assert.equal(o.tableA, 'True 1 0 0'); assert.equal(o.gone, 2); assert.equal(o.none, 'nothing_found');
  assert.deepEqual([o.edit, o.show], ['editing', 'projector']);
});
