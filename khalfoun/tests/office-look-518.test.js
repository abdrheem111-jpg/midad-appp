// 5.18: the Office helper's new looks and hands, run on real Windows PowerShell against stand-in documents (the test
// machines have no Office): the same calls Word, PowerPoint and Excel answer, in small C# classes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const FAKES = String.raw`
using System; using System.Collections; using System.Collections.Generic; using System.Linq;
public class FCount { public int Count; }
public class FFont { public int Color; }
public class FCond { public string F; public int Op; public FFont Font = new FFont(); }
public class FConds { public List<FCond> All = new List<FCond>(); public FCond Add(int t, int op, string f) { var c = new FCond { F = f, Op = op }; All.Add(c); return c; } }
public class FCell { public FSheet S; public int R, C; public int Row { get { return R; } }
  public object Value2 { get { object v; return S.D.TryGetValue(R + "," + C, out v) ? v : null; } }
  public string Text { get { return Convert.ToString(Value2); } }
  public string Address(bool a, bool b) { return ((char)(64 + C)).ToString() + R; }
  public FCell End(int d) { int last = 1; foreach (var k in S.D.Keys) { var q = k.Split(','); if (int.Parse(q[1]) == C) last = Math.Max(last, int.Parse(q[0])); } return new FCell { S = S, R = last, C = C }; } }
public class FCells { public FSheet S; public FCell Item(int r, int c) { return new FCell { S = S, R = r, C = c }; } }
public class FUsed { public int Column = 1, Row = 1; public FCount Columns, Rows; }
public class FXRange { public string Formula; public bool Picked; public FConds FormatConditions = new FConds(); public void Select() { Picked = true; } }
public class FSheet { public string Name = "Sheet1"; public Dictionary<string, object> D = new Dictionary<string, object>(); public FUsed UsedRange; public FCount Rows = new FCount { Count = 1048576 };
  public FCells Cells { get { return new FCells { S = this }; } } public Dictionary<string, FXRange> Rs = new Dictionary<string, FXRange>(); public FXRange Range(string a) { if (!Rs.ContainsKey(a)) Rs[a] = new FXRange(); return Rs[a]; } }
public class FExcel { public FCount Workbooks = new FCount { Count = 1 }; public FSheet ActiveSheet = new FSheet(); public FCell ActiveCell, Selection; }

public class FDoc { public List<string> L = new List<string>(); public FSel Sel; public FParas Paragraphs { get { return new FParas { D = this }; } } public FRange Content { get { return new FRange { D = this, Start = 0, End = Text.Length }; } }
  public string Text { get { return string.Join("\r", L) + "\r"; } } public int At(int i) { return L.Take(i).Sum(x => x.Length + 1); } }
public class FParas : IEnumerable { public FDoc D; public int Count { get { return D.L.Count; } } public FPara Item(int n) { return new FPara { D = D, I = n - 1 }; } public IEnumerator GetEnumerator() { for (int i = 1; i <= Count; i++) yield return Item(i); } }
public class FPara { public FDoc D; public int I; public FRange Range { get { return new FRange { D = D, Start = D.At(I), End = D.At(I) + D.L[I].Length + 1 }; } }
  public FPara Previous(int n) { return I - n < 0 ? null : new FPara { D = D, I = I - n }; } public FPara Next(int n) { return I + n >= D.L.Count ? null : new FPara { D = D, I = I + n }; } }
public class FParaOf { public FRange R; public FPara Item(int n) { int i = 0; while (i + 1 < R.D.L.Count && R.D.At(i + 1) <= R.Start) i++; return new FPara { D = R.D, I = i }; } }
public class FFind { public FRange R; public void ClearFormatting() { } public bool Execute(string t, bool mc, bool ww, bool wc, bool sl, bool af, bool fw, int wrap) { int k = R.D.Text.IndexOf(t.Replace("^^", "^"), R.Start, StringComparison.Ordinal); if (k < 0) return false; R.Start = k; R.End = k + t.Length; return true; } }
public class FRange { public FDoc D; public int Start, End; public string Text { get { return D.Text.Substring(Start, End - Start); } } public FFind Find { get { return new FFind { R = this }; } } public FParaOf Paragraphs { get { return new FParaOf { R = this }; } }
  public int MoveEnd(int u, int n) { End += n; return n; } public void Select() { D.Sel.Start = Start; D.Sel.End = End; } }
public class FSel { public FDoc D; public int Start, End; public FParaOf Paragraphs { get { return new FParaOf { R = new FRange { D = D, Start = Start, End = End } }; } } public string Text { get { return D.Text.Substring(Start, Math.Max(1, End - Start)); } }
  public object Information(int k) { return false; } public void Collapse(int d) { if (d == 0) Start = End; else End = Start; }
  public void TypeParagraph() { int i = 0; while (i + 1 < D.L.Count && D.At(i + 1) <= Start) i++; int off = Start - D.At(i); string s = D.L[i]; D.L[i] = s.Substring(0, off); D.L.Insert(i + 1, s.Substring(off)); Start = End = D.At(i + 1); } }
public class FWord { public FCount Documents = new FCount { Count = 1 }; public FDoc ActiveDocument = new FDoc(); public FSel Selection; public FWord(string[] lines, int at) { ActiveDocument.L.AddRange(lines); Selection = new FSel { D = ActiveDocument }; ActiveDocument.Sel = Selection; Selection.Start = Selection.End = ActiveDocument.At(at); } }

public class FText { public string Text; public bool Picked; public void Select() { Picked = true; } }
public class FFrame { public FText TextRange; }
public class FShape { public bool HasTextFrame = true; public FFrame TextFrame; public FShape(string t) { TextFrame = new FFrame { TextRange = new FText { Text = t } }; } }
public class FShapes : IEnumerable { public List<FShape> L = new List<FShape>(); public bool HasTitle { get { return L.Count > 0; } } public FShape Title { get { return L[0]; } } public IEnumerator GetEnumerator() { return L.GetEnumerator(); } }
public class FEffect { public FSeq Q; public void Delete() { Q.L.Remove(this); } }
public class FSeq { public List<FEffect> L = new List<FEffect>(); public int Count { get { return L.Count; } } public FEffect Item(int n) { return L[n - 1]; } }
public class FTime { public FSeq MainSequence = new FSeq(); }
public class FTrans { public int Hidden; public int EntryEffect = 5; }
public class FSlide { public FSlides P; public FShapes Shapes = new FShapes(); public FTime TimeLine = new FTime(); public FTrans SlideShowTransition = new FTrans(); public int SlideIndex { get { return P.L.IndexOf(this) + 1; } } public void MoveTo(int n) { P.L.Remove(this); P.L.Insert(n - 1, this); } }
public class FSlides : IEnumerable { public List<FSlide> L = new List<FSlide>(); public int Count { get { return L.Count; } } public FSlide Item(int n) { return L[n - 1]; } public IEnumerator GetEnumerator() { return L.GetEnumerator(); } }
public class FPres { public FSlides Slides = new FSlides(); }
public class FView { public FSlide Slide; }
public class FWin { public FView View = new FView(); }
public class FPpt { public FCount Presentations = new FCount { Count = 1 }; public FPres ActivePresentation = new FPres(); public FWin ActiveWindow = new FWin(); public FCount SlideShowWindows = new FCount { Count = 0 };
  public FPpt(string[] titles, int at) { foreach (var t in titles) { var s = new FSlide { P = ActivePresentation.Slides }; s.Shapes.L.Add(new FShape(t)); s.Shapes.L.Add(new FShape("body of " + t)); var e = new FEffect { Q = s.TimeLine.MainSequence }; s.TimeLine.MainSequence.L.Add(e); ActivePresentation.Slides.L.Add(s); } ActiveWindow.View.Slide = ActivePresentation.Slides.L[at - 1]; } }
`;

const RUN = String.raw`
param([string]$hostFile, [string]$fakes, [string]$out)
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Core -TypeDefinition ([IO.File]::ReadAllText($fakes))
# only the functions of the helper, not its loop
$tree = [System.Management.Automation.Language.Parser]::ParseFile($hostFile, [ref]$null, [ref]$null)
foreach ($f in $tree.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $false)) { . ([scriptblock]::Create($f.Extent.Text)) }
$o = [ordered]@{}
$x = New-Object FExcel; $ws = $x.ActiveSheet
$ws.D['1,2'] = 'درجات الصف'
$k = 1; foreach ($t in @('م', 'اسم الطالب', 'القصير')) { $ws.D["2,$k"] = $t; $k++ }
foreach ($r in 3..8) { $ws.D["$r,1"] = [double]($r - 2); $ws.D["$r,2"] = "طالب $r"; if ($r -lt 7) { $ws.D["$r,3"] = [double]($r * 9) } }
$u = New-Object FUsed; $u.Columns = New-Object FCount; $u.Columns.Count = 3; $u.Rows = New-Object FCount; $u.Rows.Count = 8; $ws.UsedRange = $u
$x.ActiveCell = $ws.Cells.Item(3, 3); $x.Selection = $x.ActiveCell
$o.excel = Glance-Excel $x
Do-Excel $x (@{ what = 'formula'; range = 'D3:D8'; text = '=C3*5' }) | Out-Null; $o.formula = $ws.Range('D3:D8').Formula
Do-Excel $x (@{ what = 'color_if'; range = 'C3:C8'; when = 'less'; n = 50; rgb = 255 }) | Out-Null; $c = $ws.Range('C3:C8').FormatConditions.All[0]; $o.cond = "$($c.Op) $($c.F) $($c.Font.Color)"
$lines = @('بسم الله الرحمن الرحيم', 'ورقة عمل: الجذور', '', 'السؤال الأول: أوجد الناتج', '٣ + ٤', 'السؤال الثانى: بسّط', '٢س + ٣س') + @(1..60 | ForEach-Object { "سطر $_" })
$w = New-Object FWord ([string[]]$lines), 40
$o.word = Glance-Word $w
Do-Word $w (@{ what = 'select'; text = 'title' }) | Out-Null; $o.title = $w.Selection.Text
Do-Word $w (@{ what = 'after'; text = 'السؤال الثاني' }) | Out-Null; $o.after = @($w.ActiveDocument.L[5], $w.ActiveDocument.L[6], $w.ActiveDocument.L[7]); $o.stands = $w.Selection.Start -eq $w.ActiveDocument.At(6)
try { Do-Word $w (@{ what = 'select'; text = 'السؤال العاشر' }) | Out-Null; $o.missing = 'done' } catch { $o.missing = $_.Exception.Message }
$p = New-Object FPpt ([string[]]@('أ', 'ب', 'ج', 'د', 'هـ')), 3
$o.ppt = Glance-Ppt $p
$names = { (@($p.ActivePresentation.Slides.L | ForEach-Object { $_.Shapes.L[0].TextFrame.TextRange.Text }) -join '') }
Do-Ppt $p (@{ what = 'swap_slides'; n = 4; to = 2 }) | Out-Null; $o.swap = & $names
Do-Ppt $p (@{ what = 'move_slide'; n = 5; to = 1 }) | Out-Null; $o.move = & $names
Do-Ppt $p (@{ what = 'hide_slide'; n = 2 }) | Out-Null; $o.hidden = $p.ActivePresentation.Slides.Item(2).SlideShowTransition.Hidden
Do-Ppt $p (@{ what = 'select'; text = 'title' }) | Out-Null; $o.picked = $p.ActiveWindow.View.Slide.Shapes.L[0].TextFrame.TextRange.Picked
Do-Ppt $p (@{ what = 'no_effects' }) | Out-Null; $o.effects = (@($p.ActivePresentation.Slides.L | ForEach-Object { $_.TimeLine.MainSequence.Count + $_.SlideShowTransition.EntryEffect }) | Measure-Object -Sum).Sum
try { Do-Ppt $p (@{ what = 'move_slide'; n = 9; to = 1 }) | Out-Null; $o.far = 'done' } catch { $o.far = $_.Exception.Message }
[IO.File]::WriteAllText($out, ($o | ConvertTo-Json -Depth 8), (New-Object Text.UTF8Encoding $false))
`;

test('the document in front in a few lines, and the new hands, on real PowerShell', { skip: process.platform !== 'win32' && 'Windows only' }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kh-look-')); const at = (n) => join(dir, n);
  await writeFile(at('fakes.cs'), FAKES, 'utf8'); await writeFile(at('run.ps1'), `\ufeff${RUN}`, 'utf8');
  await writeFile(at('host.ps1'), `\ufeff${(await readFile(new URL('../src/main/office/office-host.ps1', import.meta.url), 'utf8')).replace(/^\ufeff/, '')}`, 'utf8');
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', at('run.ps1'), at('host.ps1'), at('fakes.cs'), at('out.json')], { encoding: 'utf8', timeout: 90000 });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  const o = JSON.parse(await readFile(at('out.json'), 'utf8'));
  assert.deepEqual([o.excel.heads, o.excel.head, o.excel.last, o.excel.cell], [['A=م', 'B=اسم الطالب', 'C=القصير'], 2, 8, 'C3']);
  assert.equal(o.formula, '=C3*5'); assert.equal(o.cond, '6 =50 255');
  assert.equal(o.word.paras[1].text, 'ورقة عمل: الجذور'); assert.equal(o.word.paras.find((p) => p.here).text, 'سطر 34'); assert.ok(o.word.paras.length <= 28);
  assert.equal(o.title, 'ورقة عمل: الجذور'); assert.deepEqual(o.after, ['السؤال الثانى: بسّط', '', '٢س + ٣س']); assert.equal(o.stands, true); assert.equal(o.missing, 'nothing_found');
  assert.deepEqual([o.ppt.index, o.ppt.count, o.ppt.names[2], o.ppt.boxes[0]], [3, 5, '3=ج', 'ج']);
  assert.equal(o.swap, 'أدجبهـ'); assert.equal(o.move, 'هـأدجب'); assert.equal(o.hidden, -1); assert.equal(o.picked, true); assert.equal(o.effects, 0); assert.equal(o.far, 'bad_slide');
});
