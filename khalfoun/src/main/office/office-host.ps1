# Khalfoun's hands inside Word, PowerPoint and Excel (Windows, through COM).
# Runs as one long-lived process: each request is one line of base64 JSON on stdin,
# each answer one line of base64 JSON on stdout. Requests only name fixed operations
# (switch below); text from the person is only ever put into documents as text,
# never run as code.

$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$wdStyleNormal = -1; $wdStyleHeading1 = -2; $wdStyleTitle = -63
$wdToggle = 9999998
$ppLayoutText = 2; $ppLayoutTitleOnly = 11; $ppLayoutBlank = 12
$msoTrue = -1; $msoFalse = 0

function Get-App([string]$progId) {
  try { return [Runtime.InteropServices.Marshal]::GetActiveObject($progId) } catch { return $null }
}

function Send-Answer($id, [bool]$ok, $data, [string]$err) {
  $o = [ordered]@{ id = $id; ok = $ok; data = $data; error = $err }
  $json = $o | ConvertTo-Json -Compress -Depth 8
  [Console]::Out.WriteLine([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)))
  [Console]::Out.Flush()
}

# Which Office program the person is working in: the one named, else the one in front.
function Resolve-Target($a) {
  $app = [string]$a.app
  if (-not $app) {
    switch -Regex ([string]$a.process) {
      '^WINWORD$' { $app = 'word' }
      '^POWERPNT$' { $app = 'powerpoint' }
      '^EXCEL$' { $app = 'excel' }
    }
  }
  if (-not $app) { throw 'no_office' }
  $obj = $null
  if ($app -eq 'word') { $obj = Get-App 'Word.Application' }
  elseif ($app -eq 'powerpoint') { $obj = Get-App 'PowerPoint.Application' }
  elseif ($app -eq 'excel') { $obj = Get-App 'Excel.Application' }
  else { throw 'no_office' }
  if ($null -eq $obj) { throw 'not_running' }
  return @{ app = $app; obj = $obj }
}

function Has-Document($t) {
  try {
    if ($t.app -eq 'word') { return $t.obj.Documents.Count -gt 0 }
    if ($t.app -eq 'powerpoint') { return $t.obj.Presentations.Count -gt 0 }
    if ($t.app -eq 'excel') { return $t.obj.Workbooks.Count -gt 0 }
  } catch { }
  return $false
}

# ---------------------------------------------------------------- Word

function Word-Doc($w) {
  if ($w.Documents.Count -eq 0) { [void]$w.Documents.Add() }
  return $w.ActiveDocument
}

function Word-Line($w, [string]$text, [int]$style, [hashtable]$opt) {
  $sel = $w.Selection
  $doc = $w.ActiveDocument
  $sel.Style = $doc.Styles.Item($style)
  $sel.ParagraphFormat.ReadingOrder = 0   # right to left
  if ($opt.center) { $sel.ParagraphFormat.Alignment = 1 }
  if ($opt.bold) { $sel.Font.Bold = 1; $sel.Font.BoldBi = 1 }
  if ($opt.color) { $sel.Font.Color = [int]$opt.color }
  if ($opt.size) { Word-Size $sel.Font ([double]$opt.size) }
  $sel.TypeText($text)
  $sel.TypeParagraph()
  $sel.Font.Bold = 0; $sel.Font.BoldBi = 0
  $sel.Font.Color = -16777216   # automatic
  $sel.Style = $doc.Styles.Item($wdStyleNormal)
}

function Word-List($w, $items, [bool]$numbered) {
  $sel = $w.Selection
  $start = $sel.Range.Start
  foreach ($it in $items) { $sel.ParagraphFormat.ReadingOrder = 0; $sel.TypeText([string]$it); $sel.TypeParagraph() }
  $r = $w.ActiveDocument.Range($start, [Math]::Max($start, $sel.Range.Start - 1))
  if ($numbered) { $r.ListFormat.ApplyNumberDefault() } else { $r.ListFormat.ApplyBulletDefault() }
  $sel.Range.ListFormat.RemoveNumbers()
}

function Word-Table($w, $columns, $rows, [int]$headColor) {
  $doc = $w.ActiveDocument
  $sel = $w.Selection
  $t = $doc.Tables.Add($sel.Range, $rows.Count + 1, $columns.Count)
  $t.Borders.Enable = $true
  try { $t.TableDirection = 0 } catch { }   # right to left
  for ($c = 0; $c -lt $columns.Count; $c++) {
    $cell = $t.Cell(1, $c + 1).Range
    $cell.Text = [string]$columns[$c]
    $cell.Font.Bold = 1; $cell.Font.BoldBi = 1
    $cell.Font.Color = 16777215
    $cell.Shading.BackgroundPatternColor = $headColor
    $cell.ParagraphFormat.Alignment = 1
  }
  for ($r = 0; $r -lt $rows.Count; $r++) {
    $row = $rows[$r]
    for ($c = 0; $c -lt $columns.Count; $c++) {
      $cell = $t.Cell($r + 2, $c + 1).Range
      $cell.Text = [string]$row[$c]
      $cell.ParagraphFormat.Alignment = 1
    }
  }
  $t.AutoFitBehavior(1)
  $sel.EndKey(6) | Out-Null
  $sel.TypeParagraph()
}

function Word-Insert($w, $p, $c) {
  [void](Word-Doc $w)
  if ($p.title) { Word-Line $w $p.title $wdStyleTitle @{ center = $true; color = $c.primary } }
  if ($p.kind -eq 'table') { Word-Table $w $p.columns $p.rows $c.primary; return }
  if ($p.kind -eq 'slides') {
    foreach ($s in $p.slides) { Word-Line $w $s.title $wdStyleHeading1 @{}; Word-List $w $s.bullets $false }
    return
  }
  if ($p.kind -eq 'diagram') { foreach ($n in $p.nodes) { Word-Line $w ('• ' + $n.text) $wdStyleNormal @{} }; return }
  $answers = @()
  foreach ($b in $p.blocks) {
    switch ([string]$b.type) {
      'heading' { Word-Line $w $b.text $wdStyleHeading1 @{} }
      'paragraph' { Word-Line $w $b.text $wdStyleNormal @{} }
      'bullets' { Word-List $w $b.items $false }
      'numbered' { Word-List $w $b.items $true }
      'moral' { Word-Line $w ($c.moral + ' ' + $b.text) $wdStyleNormal @{ bold = $true; color = $c.green } }
      'questions' {
        $i = 0
        foreach ($q in $b.items) {
          $i++
          Word-Line $w ((Num $i $c) + '. ' + $q.q) $wdStyleNormal @{ bold = $true }
          if ($q.choices -and $q.choices.Count -gt 0) {
            $letters = @('أ', 'ب', 'ج', 'د', 'هـ', 'و')
            $line = ''
            for ($k = 0; $k -lt $q.choices.Count; $k++) { $line += $letters[$k] + ') ' + $q.choices[$k] + '      ' }
            Word-Line $w $line.Trim() $wdStyleNormal @{}
          } else {
            $n = [Math]::Max(1, [int]$q.lines)
            for ($l = 0; $l -lt $n; $l++) { Word-Line $w ('.' * 90) $wdStyleNormal @{ color = 9480376 } }
          }
          $answers += [string]$q.answer
        }
      }
    }
  }
}

function Num([int]$n, $c) {
  $s = [string]$n
  if ($c.digits -eq 'arabic') { $d = '٠١٢٣٤٥٦٧٨٩'; $o = ''; foreach ($ch in $s.ToCharArray()) { $o += $d[[int][string]$ch] }; return $o }
  return $s
}

# ---------------------------------------------------------------- PowerPoint

function Ppt-Pres($pp) {
  if ($pp.Presentations.Count -eq 0) { [void]$pp.Presentations.Add() }
  return $pp.ActivePresentation
}

function Ppt-CurrentIndex($pp) {
  try { return [int]$pp.ActiveWindow.View.Slide.SlideIndex } catch { return 0 }
}

function Ppt-RTL($tr) {
  try { $tr.ParagraphFormat.TextDirection = 2 } catch { }
  try { $tr.ParagraphFormat.Alignment = 3 } catch { }
}

function Ppt-AddSlide($pp, [int]$layout) {
  $pres = Ppt-Pres $pp
  $at = (Ppt-CurrentIndex $pp) + 1
  if ($at -lt 1) { $at = $pres.Slides.Count + 1 }
  $s = $pres.Slides.Add($at, $layout)
  try { $pp.ActiveWindow.View.GotoSlide($at) } catch { }
  return $s
}

function Ppt-TextSlide($pp, [string]$title, $lines) {
  $s = Ppt-AddSlide $pp $ppLayoutText
  $s.Shapes.Placeholders.Item(1).TextFrame.TextRange.Text = $title
  Ppt-RTL $s.Shapes.Placeholders.Item(1).TextFrame.TextRange
  $body = $s.Shapes.Placeholders.Item(2).TextFrame.TextRange
  $body.Text = ($lines -join "`r")
  Ppt-RTL $body
  return $s
}

function Ppt-Insert($pp, $p, $c) {
  [void](Ppt-Pres $pp)
  switch ([string]$p.kind) {
    'slides' {
      $first = Ppt-AddSlide $pp 1
      $first.Shapes.Placeholders.Item(1).TextFrame.TextRange.Text = $p.title
      try { $first.Shapes.Placeholders.Item(2).TextFrame.TextRange.Text = $p.subtitle } catch { }
      foreach ($s in $p.slides) { [void](Ppt-TextSlide $pp $s.title $s.bullets) }
    }
    'table' {
      $s = Ppt-AddSlide $pp $ppLayoutTitleOnly
      $s.Shapes.Placeholders.Item(1).TextFrame.TextRange.Text = $p.title
      $sw = $pp.ActivePresentation.PageSetup.SlideWidth
      $tbl = $s.Shapes.AddTable($p.rows.Count + 1, $p.columns.Count, 40, 120, $sw - 80, 40).Table
      for ($k = 0; $k -lt $p.columns.Count; $k++) { $tbl.Cell(1, $k + 1).Shape.TextFrame.TextRange.Text = [string]$p.columns[$k] }
      for ($r = 0; $r -lt $p.rows.Count; $r++) { for ($k = 0; $k -lt $p.columns.Count; $k++) { $tbl.Cell($r + 2, $k + 1).Shape.TextFrame.TextRange.Text = [string]$p.rows[$r][$k] } }
      try { $tbl.TableDirection = 2 } catch { }
    }
    'diagram' {
      $s = Ppt-AddSlide $pp $ppLayoutTitleOnly
      $s.Shapes.Placeholders.Item(1).TextFrame.TextRange.Text = $p.title
      Draw-On $pp.ActivePresentation $s.Shapes $c.items $true
    }
    default {
      $title = [string]$p.title
      $lines = @()
      foreach ($b in $p.blocks) {
        switch ([string]$b.type) {
          'heading' { if ($lines.Count -gt 0 -or $title) { [void](Ppt-TextSlide $pp $title $lines); $lines = @() }; $title = [string]$b.text }
          'paragraph' { $lines += [string]$b.text }
          'moral' { $lines += [string]$b.text }
          'bullets' { $lines += $b.items }
          'numbered' { $lines += $b.items }
          'questions' { foreach ($q in $b.items) { $lines += [string]$q.q } }
        }
      }
      if ($lines.Count -gt 0 -or $title) {
        if ($p.verbatim -and $lines.Count -eq 0) { $s = Ppt-AddSlide $pp $ppLayoutTitleOnly; $s.Shapes.Placeholders.Item(1).TextFrame.TextRange.Text = $title }
        else { [void](Ppt-TextSlide $pp $title $lines) }
      }
    }
  }
}

# Shapes on a PowerPoint slide (or a Word canvas): items have fractions of the drawing area.
function Draw-On($pres, $shapes, $items, [bool]$underTitle) {
  $W = 720; $H = 405; $X0 = 0; $Y0 = 0
  if ($pres) { $W = $pres.PageSetup.SlideWidth; $H = $pres.PageSetup.SlideHeight }
  if ($underTitle) { $X0 = 40; $Y0 = 110; $W = $W - 80; $H = $H - 140 }
  $made = 0
  foreach ($it in $items) {
    if ($it.kind -eq 'arrow') {
      $ln = $shapes.AddLine($X0 + $it.x1 * $W, $Y0 + $it.y1 * $H, $X0 + $it.x2 * $W, $Y0 + $it.y2 * $H)
      $ln.Line.ForeColor.RGB = [int]$it.line
      $ln.Line.Weight = 2.5
      $ln.Line.EndArrowheadStyle = 2
    } elseif ($it.kind -eq 'line') {
      $ln = $shapes.AddLine($X0 + $it.x * $W, $Y0 + $it.y * $H, $X0 + ($it.x + $it.w) * $W, $Y0 + $it.y * $H)
      $ln.Line.ForeColor.RGB = [int]$it.fill
      $ln.Line.Weight = 4
    } else {
      $w0 = $it.w * $W; $h0 = $it.h * $H; $x0 = $X0 + $it.x * $W; $y0 = $Y0 + $it.y * $H
      if ($it.square) { $d = [Math]::Min($w0, $h0); $x0 += ($w0 - $d) / 2; $y0 += ($h0 - $d) / 2; $w0 = $d; $h0 = $d }
      $sh = $shapes.AddShape([int]$it.type, $x0, $y0, $w0, $h0)
      $sh.Fill.ForeColor.RGB = [int]$it.fill
      $sh.Line.ForeColor.RGB = [int]$it.line
      if ($it.text) {
        $tr = $sh.TextFrame.TextRange
        $tr.Text = [string]$it.text
        $tr.Font.Color.RGB = [int]$it.textColor
        $tr.Font.Bold = $msoTrue
        try { $tr.ParagraphFormat.Alignment = 2 } catch { }
        try { $tr.ParagraphFormat.TextDirection = 2 } catch { }
      }
    }
    $made++
  }
  return $made
}

# Word: the drawing gets its own empty lines under the text the person is at, so it never
# splits a sentence; shapes float on those lines, a fixed size, and the cursor goes after them.
function Draw-Word($w, $items) {
  $doc = Word-Doc $w
  $sel = $w.Selection
  $sel.Collapse(0)
  $sel.EndKey(5) | Out-Null
  $sel.TypeParagraph()
  $anchor = $sel.Range
  $ps = $doc.PageSetup
  $W = [double]($ps.PageWidth - $ps.LeftMargin - $ps.RightMargin); $H = 150
  $made = 0
  foreach ($it in $items) {
    if ($it.kind -eq 'line') {
      $sh = $doc.Shapes.AddLine($it.x * $W, $it.y * $H, ($it.x + $it.w) * $W, $it.y * $H, $anchor)
      $sh.Line.ForeColor.RGB = [int]$it.fill; $sh.Line.Weight = 4
    } elseif ($it.kind -eq 'arrow') {
      $sh = $doc.Shapes.AddLine($it.x1 * $W, $it.y1 * $H, $it.x2 * $W, $it.y2 * $H, $anchor)
      $sh.Line.ForeColor.RGB = [int]$it.line; $sh.Line.Weight = 2.5; $sh.Line.EndArrowheadStyle = 2
    } else {
      $w0 = $it.w * $W; $h0 = $it.h * $H; $x0 = $it.x * $W; $y0 = $it.y * $H
      if ($it.square) { $d = [Math]::Min($w0, $h0); $x0 += ($w0 - $d) / 2; $y0 += ($h0 - $d) / 2; $w0 = $d; $h0 = $d }
      $sh = $doc.Shapes.AddShape([int]$it.type, $x0, $y0, $w0, $h0, $anchor)
      $sh.Fill.ForeColor.RGB = [int]$it.fill
      $sh.Line.ForeColor.RGB = [int]$it.line
      if ($it.text) {
        $tr = $sh.TextFrame.TextRange
        $tr.Text = [string]$it.text
        $tr.Font.Color = [int]$it.textColor; $tr.Font.Bold = 1; $tr.Font.BoldBi = 1
        $tr.ParagraphFormat.Alignment = 1
        $tr.ParagraphFormat.ReadingOrder = 0
      }
    }
    try {
      $sh.RelativeHorizontalPosition = 0   # the margin
      $sh.RelativeVerticalPosition = 2     # the paragraph
      $sh.WrapFormat.Type = 4              # text above and below only
    } catch { }
    if ($sh.Type -ne 9) {
      $sh.Left = $x0; $sh.Top = $y0
    }
    $made++
  }
  # room for the drawing, then the cursor under it
  $sel.TypeParagraph()
  return $made
}

# ---------------------------------------------------------------- Excel

function Excel-Insert($x, $p, $c) {
  if ($x.Workbooks.Count -eq 0) { [void]$x.Workbooks.Add() }
  $ws = $x.ActiveSheet
  try { $ws.DisplayRightToLeft = $true } catch { }
  $start = $x.ActiveCell
  $r0 = $start.Row; $c0 = $start.Column
  if ($p.kind -eq 'table') {
    $cols = $p.columns; $rows = $p.rows
    if ($p.title) { $ws.Cells.Item($r0, $c0).Value2 = [string]$p.title; $ws.Cells.Item($r0, $c0).Font.Bold = $true; $ws.Cells.Item($r0, $c0).Font.Size = 14; $r0 += 2 }
    for ($k = 0; $k -lt $cols.Count; $k++) {
      $cell = $ws.Cells.Item($r0, $c0 + $k)
      $cell.Value2 = [string]$cols[$k]
      $cell.Font.Bold = $true; $cell.Font.Color = 16777215; $cell.Interior.Color = $c.primary; $cell.HorizontalAlignment = -4108
    }
    for ($r = 0; $r -lt $rows.Count; $r++) { for ($k = 0; $k -lt $cols.Count; $k++) { $ws.Cells.Item($r0 + 1 + $r, $c0 + $k).Value2 = $rows[$r][$k] } }
    $rng = $ws.Range($ws.Cells.Item($r0, $c0), $ws.Cells.Item($r0 + $rows.Count, $c0 + $cols.Count - 1))
    $rng.Borders.LineStyle = 1
    $rng.Columns.AutoFit() | Out-Null
  } else {
    $r = $r0
    foreach ($line in $c.lines) { $ws.Cells.Item($r, $c0).Value2 = [string]$line; $r++ }
  }
}

# ---------------------------------------------------------------- formatting

# Word keeps Arabic (complex script) bold, italic and size apart from the Latin ones:
# set both or Arabic text does not change.
function Word-Flip($font, [string]$name) {
  $on = -not ([int]$font.($name + 'Bi') -eq -1 -or [int]$font.($name + 'Bi') -eq 1)
  $v = 0; if ($on) { $v = 1 }
  $font.$name = $v; $font.($name + 'Bi') = $v
}

function Word-Size($font, [double]$size) {
  $size = [Math]::Max(8, [Math]::Min(96, $size))
  $font.Size = $size; $font.SizeBi = $size
}

function Word-CurrentSize($font) {
  $s = [double]$font.SizeBi
  if ($s -le 0 -or $s -gt 1000) { $s = [double]$font.Size }
  if ($s -le 0 -or $s -gt 1000) { $s = 12 }
  return $s
}

function Format-Word($w, $a) {
  $sel = $w.Selection
  $f = $sel.Font
  switch ([string]$a.op) {
    'bold' { Word-Flip $f 'Bold' }
    'italic' { Word-Flip $f 'Italic' }
    'underline' { $f.Underline = $wdToggle }
    'grow' { Word-Size $f ((Word-CurrentSize $f) + 4) }
    'shrink' { Word-Size $f ((Word-CurrentSize $f) - 4) }
    'size' { Word-Size $f ([double]$a.value) }
    'color' { $f.Color = [int]$a.rgb }
    'font' { $f.Name = [string]$a.value; $f.NameBi = [string]$a.value }
    'fill' { $sel.Range.Shading.BackgroundPatternColor = [int]$a.rgb }
    'center' { $sel.ParagraphFormat.Alignment = 1 }
    'right' { $sel.ParagraphFormat.Alignment = 2 }
    'left' { $sel.ParagraphFormat.Alignment = 0 }
    'heading' { $sel.Style = $w.ActiveDocument.Styles.Item($wdStyleHeading1) }
    'bullets' { $sel.Range.ListFormat.ApplyBulletDefault() }
    'numbers' { $sel.Range.ListFormat.ApplyNumberDefault() }
    'highlight' { $sel.Range.HighlightColorIndex = 7 }
    default { throw 'bad_op' }
  }
}

function Ppt-TextOf($pp) {
  $sel = $pp.ActiveWindow.Selection
  if ($sel.Type -eq 3) { return @{ tr = $sel.TextRange; shapes = $null } }
  if ($sel.Type -eq 2) { return @{ tr = $sel.ShapeRange.TextFrame.TextRange; shapes = $sel.ShapeRange } }
  throw 'no_selection'
}

function Format-Ppt($pp, $a) {
  $t = Ppt-TextOf $pp
  $tr = $t.tr
  switch ([string]$a.op) {
    'bold' { if ($tr.Font.Bold -eq $msoTrue) { $tr.Font.Bold = $msoFalse } else { $tr.Font.Bold = $msoTrue } }
    'italic' { if ($tr.Font.Italic -eq $msoTrue) { $tr.Font.Italic = $msoFalse } else { $tr.Font.Italic = $msoTrue } }
    'underline' { if ($tr.Font.Underline -eq $msoTrue) { $tr.Font.Underline = $msoFalse } else { $tr.Font.Underline = $msoTrue } }
    'grow' { $tr.Font.Size = $tr.Font.Size + 4 }
    'shrink' { $tr.Font.Size = [Math]::Max(8, $tr.Font.Size - 4) }
    'size' { $tr.Font.Size = [int]$a.value }
    'color' { if ($t.shapes -and $pp.ActiveWindow.Selection.Type -eq 2 -and -not $tr.Text) { $t.shapes.Fill.ForeColor.RGB = [int]$a.rgb } else { $tr.Font.Color.RGB = [int]$a.rgb } }
    'font' { $tr.Font.Name = [string]$a.value; $tr.Font.NameComplexScript = [string]$a.value }
    'fill' { if (-not $t.shapes) { throw 'no_selection' }; $t.shapes.Fill.ForeColor.RGB = [int]$a.rgb }
    'center' { $tr.ParagraphFormat.Alignment = 2 }
    'right' { $tr.ParagraphFormat.Alignment = 3 }
    'left' { $tr.ParagraphFormat.Alignment = 1 }
    'heading' { $tr.Font.Size = 40; $tr.Font.Bold = $msoTrue }
    'bullets' { $tr.ParagraphFormat.Bullet.Visible = $msoTrue }
    'numbers' { $tr.ParagraphFormat.Bullet.Visible = $msoTrue; $tr.ParagraphFormat.Bullet.Type = 2 }
    'highlight' { $tr.Font.Color.RGB = 49407 }
    default { throw 'bad_op' }
  }
}

function Format-Excel($x, $a) {
  $sel = $x.Selection
  switch ([string]$a.op) {
    'bold' { $sel.Font.Bold = -not $sel.Font.Bold }
    'italic' { $sel.Font.Italic = -not $sel.Font.Italic }
    'underline' { if ($sel.Font.Underline -eq 2) { $sel.Font.Underline = -4142 } else { $sel.Font.Underline = 2 } }
    'grow' { $sel.Font.Size = $sel.Font.Size + 2 }
    'shrink' { $sel.Font.Size = [Math]::Max(8, $sel.Font.Size - 2) }
    'size' { $sel.Font.Size = [int]$a.value }
    'color' { $sel.Font.Color = [int]$a.rgb }
    'font' { $sel.Font.Name = [string]$a.value }
    'fill' { $sel.Interior.Color = [int]$a.rgb }
    'center' { $sel.HorizontalAlignment = -4108 }
    'right' { $sel.HorizontalAlignment = -4152 }
    'left' { $sel.HorizontalAlignment = -4131 }
    'heading' { $sel.Font.Bold = $true; $sel.Font.Size = 16 }
    'highlight' { $sel.Interior.Color = 65535 }
    default { throw 'bad_op' }
  }
}

# ---------------------------------------------------------------- a circle around the selection

function Circle-Word($w, [int]$red) {
  $sel = $w.Selection
  if ($sel.Start -eq $sel.End) { throw 'no_selection' }
  $x1 = [double]$sel.Information(5); $y1 = [double]$sel.Information(6)
  $e = $sel.Range.Duplicate; $e.Collapse(0)
  $x2 = [double]$e.Information(5); $y2 = [double]$e.Information(6)
  $size = [double]$sel.Font.Size; if ($size -le 0 -or $size -gt 200) { $size = 14 }
  $left = [Math]::Min($x1, $x2); $width = [Math]::Max(40, [Math]::Abs($x2 - $x1))
  $top = [Math]::Min($y1, $y2); $height = [Math]::Abs($y2 - $y1) + $size * 1.5
  if ([Math]::Abs($y2 - $y1) -gt 2) { $left = 60; $width = $w.ActiveDocument.PageSetup.PageWidth - 120 }   # several lines: the whole width
  $sh = $w.ActiveDocument.Shapes.AddShape(9, $left - 8, $top - 6, $width + 16, $height + 6, $sel.Range)
  $sh.RelativeHorizontalPosition = 1; $sh.RelativeVerticalPosition = 1
  $sh.Left = $left - 8; $sh.Top = $top - 6
  $sh.Fill.Visible = 0
  $sh.Line.ForeColor.RGB = $red
  $sh.Line.Weight = 2.5
  $sh.WrapFormat.Type = 3   # in front of the text
}

function Circle-Ppt($pp, [int]$red) {
  $sel = $pp.ActiveWindow.Selection
  $slide = $pp.ActiveWindow.View.Slide
  if ($sel.Type -eq 3) { $tr = $sel.TextRange; $l = $tr.BoundLeft; $t = $tr.BoundTop; $w = $tr.BoundWidth; $h = $tr.BoundHeight }
  elseif ($sel.Type -eq 2) { $sr = $sel.ShapeRange; $l = $sr.Left; $t = $sr.Top; $w = $sr.Width; $h = $sr.Height }
  else { throw 'no_selection' }
  $sh = $slide.Shapes.AddShape(9, $l - 10, $t - 8, $w + 20, $h + 16)
  $sh.Fill.Visible = $msoFalse
  $sh.Line.ForeColor.RGB = $red
  $sh.Line.Weight = 3
}

# ---------------------------------------------------------------- equations

# Arabic maths (Arabic letters or digits) reads right to left: Word's equation editor lays
# it out left to right, so it goes in as a large centred right-to-left line instead.
function Equation-Word($w, [string]$linear, [string]$shown) {
  [void](Word-Doc $w)
  $sel = $w.Selection
  $sel.Collapse(0)
  if ($sel.Start -gt $sel.Paragraphs.Item(1).Range.Start) { $sel.TypeParagraph() }
  if ($shown -match '[\u0600-\u06FF]') {
    $sel.ParagraphFormat.ReadingOrder = 0
    $sel.ParagraphFormat.Alignment = 1
    Word-Size $sel.Font 20
    $sel.TypeText($shown)
    $sel.TypeParagraph()
    Word-Size $sel.Font 12
    $sel.ParagraphFormat.Alignment = 2
    return
  }
  $r = $sel.Range
  $r.Text = $linear
  try { $m = $w.ActiveDocument.OMaths.Add($r); $m.OMaths.Item(1).BuildUp() } catch { $r.Text = $shown }
  $sel.EndKey(5) | Out-Null
  $sel.TypeParagraph()
}

function Equation-Ppt($pp, [string]$shown) {
  [void](Ppt-Pres $pp)
  $slide = $pp.ActiveWindow.View.Slide
  $sw = $pp.ActivePresentation.PageSetup.SlideWidth; $shH = $pp.ActivePresentation.PageSetup.SlideHeight
  $box = $slide.Shapes.AddTextbox(1, 60, $shH / 2 - 40, $sw - 120, 80)
  $tr = $box.TextFrame.TextRange
  $tr.Text = $shown
  $tr.Font.Name = 'Cambria Math'
  $tr.Font.Size = 44
  $tr.ParagraphFormat.Alignment = 2
}

# ---------------------------------------------------------------- reading a slide, moving through a show
# Read-only: the slide's own text with where each paragraph is (slide points), the speaker notes
# (they go to Claude only, never onto the class screen) and where the slide sits on the screen.

function Ppt-App {
  $pp = Get-App 'PowerPoint.Application'
  if ($null -eq $pp) { throw 'not_running' }
  if ($pp.Presentations.Count -eq 0) { throw 'no_office' }
  return $pp
}

function Ppt-ShowWindow($pp) {
  try { if ($pp.SlideShowWindows.Count -gt 0) { return $pp.SlideShowWindows.Item(1) } } catch { }
  return $null
}

function Ppt-ShapeText($sh) {
  $out = @{ text = ''; paras = @() }
  try {
    if ($sh.HasTextFrame -and $sh.TextFrame.HasText) {
      $tr = $sh.TextFrame.TextRange
      $out.text = [string]$tr.Text
      $count = 0
      try { $count = [int]$tr.Paragraphs(-1, -1).Count } catch { try { $count = [int]$tr.Paragraphs().Count } catch { $count = 0 } }
      $count = [Math]::Min(40, $count)
      for ($i = 1; $i -le $count; $i++) {
        $p = $tr.Paragraphs($i, 1)
        $t = ([string]$p.Text).Trim()
        if ($t) { $out.paras += @{ text = $t; left = [double]$p.BoundLeft; top = [double]$p.BoundTop; width = [double]$p.BoundWidth; height = [double]$p.BoundHeight } }
      }
    }
  } catch { }
  return $out
}

function Ppt-Read {
  $pp = Ppt-App
  $pres = $pp.ActivePresentation
  $ssw = Ppt-ShowWindow $pp
  $slide = $null
  $data = @{ inShow = $false }
  if ($ssw) {
    $slide = $ssw.View.Slide
    $pres = $ssw.Presentation
    $data.inShow = $true
    $data.window = @{ left = [double]$ssw.Left; top = [double]$ssw.Top; width = [double]$ssw.Width; height = [double]$ssw.Height }
  } else {
    $win = $pp.ActiveWindow
    $slide = $win.View.Slide
    $sw = $pres.PageSetup.SlideWidth; $sh = $pres.PageSetup.SlideHeight
    try { $data.edit = @{ x0 = [int]$win.PointsToScreenPixelsX(0); y0 = [int]$win.PointsToScreenPixelsY(0); x1 = [int]$win.PointsToScreenPixelsX($sw); y1 = [int]$win.PointsToScreenPixelsY($sh) } } catch { }
  }
  if ($null -eq $slide) { throw 'no_slide' }
  $data.slideW = [double]$pres.PageSetup.SlideWidth
  $data.slideH = [double]$pres.PageSetup.SlideHeight
  $data.index = [int]$slide.SlideIndex
  $data.count = [int]$pres.Slides.Count
  $data.title = ''
  $titleId = -1
  try { if ($slide.Shapes.HasTitle) { $data.title = [string]$slide.Shapes.Title.TextFrame.TextRange.Text; $titleId = [int]$slide.Shapes.Title.Id } } catch { }
  $data.notes = ''
  try { if ($slide.HasNotesPage) { $data.notes = [string]$slide.NotesPage.Shapes.Placeholders.Item(2).TextFrame.TextRange.Text } } catch { }
  $shapes = @()
  $k = 0
  foreach ($s in $slide.Shapes) {
    if ($k -ge 60) { break }
    $k++
    $t = Ppt-ShapeText $s
    if (-not $t.text) { continue }
    $shapes += @{ text = $t.text; title = ([int]$s.Id -eq $titleId); left = [double]$s.Left; top = [double]$s.Top; width = [double]$s.Width; height = [double]$s.Height; paras = $t.paras }
  }
  $data.shapes = $shapes
  return $data
}

function Ppt-Show($a) {
  $pp = Ppt-App
  $act = [string]$a.action
  $ssw = Ppt-ShowWindow $pp
  if ($ssw) {
    $v = $ssw.View
    $count = [int]$ssw.Presentation.Slides.Count
    switch ($act) {
      'next' { $v.Next() }
      'prev' { $v.Previous() }
      'goto' { $n = [int]$a.n; if ($n -lt 1 -or $n -gt $count) { throw 'bad_slide' }; $v.GotoSlide($n) }
      'start' { }
      'end' { $v.Exit(); return @{ inShow = $false; index = 0; count = $count } }
      default { throw 'bad_op' }
    }
    $idx = 0
    try { $idx = [int]$v.Slide.SlideIndex } catch { }
    return @{ inShow = $true; index = $idx; count = $count }
  }
  $pres = $pp.ActivePresentation
  $count = [int]$pres.Slides.Count
  $cur = Ppt-CurrentIndex $pp
  $n = $cur
  switch ($act) {
    'start' { [void]$pres.SlideShowSettings.Run(); return @{ inShow = $true; index = 1; count = $count } }
    'end' { return @{ inShow = $false; index = $cur; count = $count } }
    'next' { $n = [Math]::Min($count, $cur + 1) }
    'prev' { $n = [Math]::Max(1, $cur - 1) }
    'goto' { $n = [int]$a.n; if ($n -lt 1 -or $n -gt $count) { throw 'bad_slide' } }
    default { throw 'bad_op' }
  }
  if ($n -ge 1) { $pp.ActiveWindow.View.GotoSlide($n) }
  return @{ inShow = $false; index = $n; count = $count }
}

# ---------------------------------------------------------------- 5.18: one thing done to the whole document

$m0 = [Type]::Missing

# «المجموع», «مجموع:» and «المجموع الكلي» read alike
function Plain-Word($t) {
  $o = $t -replace '[\u0623\u0625\u0622]', ([string][char]0x627) -replace ([string][char]0x629), ([string][char]0x647) -replace ([string][char]0x649), ([string][char]0x64A) -replace '[\u064B-\u0652\u0640]', ''
  $o = $o -replace '[^\p{L}\p{N}]+', ' '
  $al = [string][char]0x627 + [char]0x644
  return (($o.Trim() -split ' ' | ForEach-Object { if ($_.Length -gt 4 -and $_.StartsWith($al)) { $_.Substring(2) } else { $_ } }) -join ' ').ToLower()
}
function Excel-Col($x, $a) {
  if ([string]$a.col -match '^[A-Z]{1,2}$') { return [string]$a.col }
  # a column by the name written on top of it: looked for in the first rows of what is on the sheet
  if ([string]$a.by) {
    $want = Plain-Word ([string]$a.by); $u = $x.ActiveSheet.UsedRange; $near = ''
    for ($r = 1; $r -le [Math]::Min(6, $u.Rows.Count); $r++) {
      for ($k = 1; $k -le [Math]::Min(60, $u.Columns.Count); $k++) {
        $cell = $u.Cells.Item($r, $k); $said = Plain-Word ([string]$cell.Text); if (-not $said) { continue }
        $at = [string]$cell.Address($false, $false) -replace '\d', ''
        if ($said -eq $want) { return $at }
        if (-not $near -and (" $said ").Contains(" $want ")) { $near = $at }
      }
    }
    if ($near) { return $near }
    throw 'nothing_found'
  }
  return ([string]$x.ActiveCell.Address($false, $false) -replace '\d', '')
}

# The paragraph that holds these words («السؤال الثاني»), or the document's title: its range without the end mark.
function Word-Place($w, [string]$text) {
  $doc = $w.ActiveDocument
  if ($text -eq 'title') {
    # the paragraph with the title's own style, else the first one with words (after the basmala)
    $own = @(); foreach ($id in -63, -2) { try { $own += [string]$doc.Styles.Item($id).NameLocal } catch { } }
    $k = 0; $first = $null
    foreach ($p in $doc.Paragraphs) {
      $k++; if ($k -gt 40) { break }
      $t = Plain-Word ([string]$p.Range.Text); if (-not $t) { continue }
      if ($own.Count -and $own -contains [string]$p.Style.NameLocal) { $first = $p; break }
      if ($null -eq $first -and -not $t.StartsWith((-join (0x628, 0x633, 0x645, 0x20, 0x627, 0x644, 0x644, 0x647 | ForEach-Object { [char]$_ })))) { $first = $p }
    }
    if ($null -ne $first) { $r = $first.Range; [void]$r.MoveEnd(1, -1); return $r }
    throw 'nothing_found'
  }
  $want = Plain-Word $text; if (-not $want) { throw 'nothing_found' }
  $line = $null
  foreach ($l in (([string]$doc.Content.Text) -split "[\r\x07\x0B\x0C]")) { if ((" $(Plain-Word $l) ").Contains(" $want ")) { $line = $l.Trim(); break } }
  if (-not $line) { throw 'nothing_found' }
  $r = $doc.Content; $f = $r.Find; [void]$f.ClearFormatting()
  $part = $line.Substring(0, [Math]::Min(80, $line.Length)).Replace('^', '^^')
  if (-not $f.Execute($part, $true, $false, $false, $false, $false, $true, 0)) { throw 'nothing_found' }
  $r = $r.Paragraphs.Item(1).Range; [void]$r.MoveEnd(1, -1)
  return $r
}

function Do-Word($w, $a) {
  if ($w.Documents.Count -eq 0) { throw 'no_office' }
  $doc = $w.ActiveDocument; $sel = $w.Selection
  $inTable = [bool]$sel.Information(12)
  switch ([string]$a.what) {
    'table' {
      $t = $doc.Tables.Add($sel.Range, [int]$a.rows, [int]$a.cols)
      $t.Borders.Enable = $true
      try { $t.TableDirection = 0 } catch { }   # right to left
      [void]$t.Cell(1, 1).Select(); [void]$w.Selection.Collapse(1)
    }
    'replace' {
      $f = $doc.Content.Find; [void]$f.ClearFormatting(); [void]$f.Replacement.ClearFormatting()
      $from = ([string]$a.find).Replace('^', '^^'); $to = ([string]$a.with).Replace('^', '^^')
      if (-not $f.Execute($from, $false, $false, $false, $false, $false, $true, 1, $false, $to, 2)) { throw 'nothing_found' }
    }
    'print' { [void]$doc.PrintOut($true, $m0, $m0, $m0, $m0, $m0, $m0, [int]$a.n) }
    'spacing' {
      $n = [double]$a.n; $pf = $sel.ParagraphFormat
      if ($n -eq 1) { $pf.LineSpacingRule = 0 } elseif ($n -eq 1.5) { $pf.LineSpacingRule = 1 } elseif ($n -eq 2) { $pf.LineSpacingRule = 2 } else { $pf.LineSpacingRule = 5; $pf.LineSpacing = 12 * $n }
    }
    'page_break' { [void]$sel.InsertBreak(7) }
    'select' { [void](Word-Place $w ([string]$a.text)).Select() }
    'after' { [void](Word-Place $w ([string]$a.text)).Select(); [void]$w.Selection.Collapse(0); $w.Selection.TypeParagraph() }
    'insert_row' { if (-not $inTable) { throw 'no_table' }; [void]$sel.InsertRowsBelow(1) }
    'insert_col' { if (-not $inTable) { throw 'no_table' }; [void]$sel.InsertColumnsRight() }
    'delete_row' { if (-not $inTable) { throw 'no_table' }; if ($a.n) { [void]$sel.Tables.Item(1).Rows.Item([int]$a.n).Delete() } else { [void]$sel.Rows.Delete() } }
    'delete_col' { if (-not $inTable) { throw 'no_table' }; [void]$sel.Columns.Delete() }
    'borders' { if (-not $inTable) { throw 'no_table' }; $sel.Tables.Item(1).Borders.Enable = $true }
    'merge' { if (-not $inTable -or $sel.Cells.Count -lt 2) { throw 'no_selection' }; [void]$sel.Cells.Merge() }
    'sort' { if (-not $inTable) { throw 'no_table' }; [void]$sel.Tables.Item(1).Sort() }
    default { throw 'no_office' }
  }
}

function Ppt-N($pres, $n) { $k = [int]$n; if ($k -lt 1 -or $k -gt $pres.Slides.Count) { throw 'bad_slide' }; return $k }

function Do-Ppt($pp, $a) {
  $pres = Ppt-Pres $pp
  switch ([string]$a.what) {
    'new_slide' { [void](Ppt-AddSlide $pp $ppLayoutText) }
    'page_break' { [void](Ppt-AddSlide $pp $ppLayoutText) }
    'duplicate_slide' { [void]$pp.ActiveWindow.View.Slide.Duplicate() }
    'delete_slide' { if ($pres.Slides.Count -lt 2) { throw 'only_slide' }; [void]$pp.ActiveWindow.View.Slide.Delete() }
    'table' { [void]$pp.ActiveWindow.View.Slide.Shapes.AddTable([int]$a.rows, [int]$a.cols) }
    'spacing' { (Ppt-TextOf $pp).tr.ParagraphFormat.SpaceWithin = [double]$a.n }
    'select' {
      $slide = $pp.ActiveWindow.View.Slide; $hit = $null
      if ([string]$a.text -eq 'title') { if ($slide.Shapes.HasTitle) { $hit = $slide.Shapes.Title } }
      else { $want = Plain-Word ([string]$a.text); foreach ($sh in $slide.Shapes) { if ($sh.HasTextFrame -and (" $(Plain-Word ([string]$sh.TextFrame.TextRange.Text)) ").Contains(" $want ")) { $hit = $sh; break } } }
      if ($null -eq $hit) { throw 'nothing_found' }
      [void]$hit.TextFrame.TextRange.Select()
    }
    'move_slide' { $n = Ppt-N $pres $a.n; $to = Ppt-N $pres $a.to; [void]$pres.Slides.Item($n).MoveTo($to) }
    'swap_slides' { $p = Ppt-N $pres $a.n; $q = Ppt-N $pres $a.to; if ($p -eq $q) { throw 'bad_slide' }; if ($p -gt $q) { $p, $q = $q, $p }; [void]$pres.Slides.Item($p).MoveTo($q); [void]$pres.Slides.Item($q - 1).MoveTo($p) }
    'hide_slide' { $s = if ($a.n) { $pres.Slides.Item((Ppt-N $pres $a.n)) } else { $pp.ActiveWindow.View.Slide }; $s.SlideShowTransition.Hidden = -1 }
    'show_slide' { $s = if ($a.n) { $pres.Slides.Item((Ppt-N $pres $a.n)) } else { $pp.ActiveWindow.View.Slide }; $s.SlideShowTransition.Hidden = 0 }
    'no_effects' { foreach ($s in $pres.Slides) { $q = $s.TimeLine.MainSequence; while ($q.Count -gt 0) { [void]$q.Item(1).Delete() }; $s.SlideShowTransition.EntryEffect = 0 } }
    'print' { [void]$pres.PrintOut(1, $pres.Slides.Count, '', [int]$a.n) }
    'replace' {
      $count = 0
      foreach ($s in $pres.Slides) { foreach ($sh in $s.Shapes) {
        if (-not $sh.HasTextFrame) { continue }
        $tr = $sh.TextFrame.TextRange; $after = 0
        while ($count -lt 1000) { $r = $tr.Replace([string]$a.find, [string]$a.with, $after); if ($null -eq $r) { break }; $count++; $after = $r.Start + $r.Length - 1 }
      } }
      if ($count -eq 0) { throw 'nothing_found' }
    }
    default { throw 'no_office' }
  }
}

function Do-Excel($x, $a) {
  if ($x.Workbooks.Count -eq 0) { throw 'no_office' }
  $ws = $x.ActiveSheet; $sel = $x.Selection
  switch ([string]$a.what) {
    { $_ -in @('sum', 'average') } {
      $fn = if ([string]$a.what -eq 'sum') { 'SUM' } else { 'AVERAGE' }
      # some cells of one column are selected: those; else the whole column that has numbers
      if (-not $a.col -and -not $a.by -and $sel.Cells.Count -gt 1 -and $sel.Columns.Count -eq 1 -and $sel.Rows.Count -lt 100000) {
        $r1 = $sel.Row; $r2 = $sel.Row + $sel.Rows.Count - 1; $c = Excel-Col $x $a
      } else {
        $c = Excel-Col $x $a
        $r2 = [int]$ws.Range("$c$($ws.Rows.Count)").End(-4162).Row; $r1 = 1
        while ($r2 -gt 1 -and [string]$ws.Range("$c$r2").Formula -match '^=(?:SUM|AVERAGE)\(') { $r2-- }
        while ($r1 -lt $r2 -and -not ($ws.Range("$c$r1").Value2 -is [double])) { $r1++ }
        if (-not ($ws.Range("$c$r1").Value2 -is [double])) { throw 'no_numbers' }
      }
      $to = $r2 + 1; while ([string]$ws.Range("$c$to").Formula -ne '') { $to++ }
      $ws.Range("$c$to").Formula = "=$fn($c$($r1):$c$r2)"
      [void]$ws.Range("$c$to").Select()
    }
    'sort' {
      $c = Excel-Col $x $a
      $region = if ($a.col -or $a.by) { $ws.Range("$($c)1").CurrentRegion } else { $x.ActiveCell.CurrentRegion }
      if ($region.Rows.Count -lt 2) { throw 'no_numbers' }
      $order = if ($a.desc) { 2 } else { 1 }
      [void]$region.Sort($ws.Range("$c$($region.Row)"), $order, $m0, $m0, $m0, $m0, $m0, 0)
    }
    'insert_row' { if ($a.n) { [void]$ws.Rows.Item([int]$a.n).Insert() } else { [void]$x.ActiveCell.EntireRow.Insert() } }
    'insert_col' { if ($a.col) { [void]$ws.Range("$($a.col):$($a.col)").Insert() } else { [void]$x.ActiveCell.EntireColumn.Insert() } }
    'delete_row' { if ($a.n) { [void]$ws.Rows.Item([int]$a.n).Delete() } else { [void]$sel.EntireRow.Delete() } }
    'delete_col' { if ($a.col -or $a.by) { $c = Excel-Col $x $a; [void]$ws.Range("$($c):$c").Delete() } else { [void]$sel.EntireColumn.Delete() } }
    'borders' { $r = if ($sel.Cells.Count -gt 1) { $sel } else { $x.ActiveCell.CurrentRegion }; $r.Borders.LineStyle = 1 }
    'merge' { if ([string]$a.range -match '^[A-Z]{1,2}\d{1,6}:[A-Z]{1,2}\d{1,6}$') { $sel = $ws.Range([string]$a.range) }; if ($sel.Cells.Count -lt 2) { throw 'no_selection' }; if ($x.WorksheetFunction.CountA($sel) -gt 1) { throw 'merge_loses' }; [void]$sel.Merge() }
    'freeze' { $win = $x.ActiveWindow; $win.FreezePanes = $false; $win.ScrollRow = 1; $win.SplitColumn = 0; $win.SplitRow = 1; $win.FreezePanes = $true }
    'autofit' { [void]$ws.UsedRange.Columns.AutoFit() }
    'formula' { $r = $ws.Range([string]$a.range); $r.Formula = [string]$a.text; [void]$r.Select() }
    'color_if' {
      $r = $ws.Range([string]$a.range); $op = @{ less = 6; more = 5; equal = 3 }[[string]$a.when]
      $f = $r.FormatConditions.Add(1, $op, "=$([double]$a.n)"); $f.Font.Color = [int]$a.rgb
    }
    'table' { $r = $x.ActiveCell.Resize([int]$a.rows, [int]$a.cols); $r.Borders.LineStyle = 1; [void]$r.Select() }
    'print' { [void]$ws.PrintOut($m0, $m0, [int]$a.n) }
    'replace' { if ($null -eq $ws.Cells.Find([string]$a.find, $m0, $m0, 2)) { throw 'nothing_found' }; [void]$ws.Cells.Replace([string]$a.find, [string]$a.with, 2) }
    default { throw 'no_office' }
  }
}

# ---------------------------------------------------------------- 5.18: what the document in front holds, in a few lines
# Read only when he has given an order (the small planner must not guess which column holds the names).

function Short-Text([string]$t, [int]$n) { $o = ($t -replace '[\x00-\x1F\x7F]+', ' ').Trim(); if ($o.Length -gt $n) { $o = $o.Substring(0, $n) + [char]0x2026 }; return $o }

function Glance-Excel($x) {
  if ($x.Workbooks.Count -eq 0) { throw 'no_office' }
  $ws = $x.ActiveSheet; $u = $ws.UsedRange; $c1 = [int]$u.Column; $r1 = [int]$u.Row; $nc = [Math]::Min(20, [int]$u.Columns.Count); $nr = [int]$u.Rows.Count
  # the row of names on top: the one of the first six with the most words in it
  $best = 0; $head = $r1
  for ($r = $r1; $r -lt $r1 + [Math]::Min(6, $nr); $r++) { $k = 0; for ($c = $c1; $c -lt $c1 + $nc; $c++) { if ($ws.Cells.Item($r, $c).Value2 -is [string]) { $k++ } }; if ($k -gt $best) { $best = $k; $head = $r } }
  $heads = @(); $last = $head
  for ($c = $c1; $c -lt $c1 + $nc; $c++) {
    $cell = $ws.Cells.Item($head, $c); $at = [string]$cell.Address($false, $false) -replace '\d', ''
    $said = Short-Text ([string]$cell.Text) 30; if ($said) { $heads += "$at=$said" }
    $end = [int]$ws.Cells.Item($ws.Rows.Count, $c).End(-4162).Row; if ($end -gt $last) { $last = $end }
  }
  $picked = ''; try { $picked = [string]$x.Selection.Address($false, $false) } catch { }   # (a picture or a chart is picked)
  return @{ app = 'excel'; sheet = (Short-Text ([string]$ws.Name) 30); cell = [string]$x.ActiveCell.Address($false, $false); picked = $picked; head = $head; heads = $heads; last = $last }
}

function Glance-Word($w) {
  if ($w.Documents.Count -eq 0) { throw 'no_office' }
  $doc = $w.ActiveDocument; $sel = $w.Selection; $here = [int]$sel.Paragraphs.Item(1).Range.Start
  $paras = @(); $seen = @{}
  # the first lines, then the lines around him (walked from where he stands: a long document stays quick)
  $from = $sel.Paragraphs.Item(1); for ($k = 0; $k -lt 5; $k++) { $q = $from.Previous(1); if ($null -eq $q) { break }; $from = $q }
  foreach ($start in @($doc.Paragraphs.Item(1), $from)) {
    $p = $start
    for ($k = 0; $k -lt 14 -and $null -ne $p; $k++) {
      $at = [int]$p.Range.Start; $t = Short-Text ([string]$p.Range.Text) 60
      if (-not $seen[$at] -and ($t -or $at -eq $here)) { $paras += @{ text = $t; here = ($at -eq $here) } }
      $seen[$at] = $true; $p = $p.Next(1)
    }
  }
  return @{ app = 'word'; count = [int]$doc.Paragraphs.Count; table = [bool]$sel.Information(12); picked = (Short-Text ([string]$sel.Text) 60); some = ([int]$sel.End -gt [int]$sel.Start); paras = $paras }
}

function Glance-Ppt($pp) {
  if ($pp.Presentations.Count -eq 0) { throw 'no_office' }
  $pres = $pp.ActivePresentation; $show = $null -ne (Ppt-ShowWindow $pp); $slide = if ($show) { (Ppt-ShowWindow $pp).View.Slide } else { $pp.ActiveWindow.View.Slide }
  $names = @(); $k = 0
  foreach ($s in $pres.Slides) { $k++; if ($k -gt 40) { break }; $t = ''; try { if ($s.Shapes.HasTitle) { $t = Short-Text ([string]$s.Shapes.Title.TextFrame.TextRange.Text) 40 } } catch { }; if ($t) { $names += "$k=$t" } }
  $boxes = @(); $k = 0
  foreach ($sh in $slide.Shapes) { $k++; if ($k -gt 14) { break }; if (-not $sh.HasTextFrame) { continue }; $t = Short-Text ([string]$sh.TextFrame.TextRange.Text) 50; if ($t) { $boxes += $t } }
  return @{ app = 'powerpoint'; show = $show; index = [int]$slide.SlideIndex; count = [int]$pres.Slides.Count; names = $names; boxes = $boxes }
}

# ---------------------------------------------------------------- the loop

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $id = 0
  try {
    $req = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line)) | ConvertFrom-Json
    $id = $req.id
    $a = $req.args
    $data = $null
    switch ([string]$req.op) {
      'ping' { $data = 'pong' }
      'status' {
        try { $t = Resolve-Target $a; $data = @{ app = $t.app; hasDoc = (Has-Document $t) } } catch { $data = @{ app = $null; hasDoc = $false; why = $_.Exception.Message } }
      }
      'insert' {
        $t = Resolve-Target $a
        if ($t.app -eq 'word') { Word-Insert $t.obj $a.plan $a.c }
        elseif ($t.app -eq 'powerpoint') { Ppt-Insert $t.obj $a.plan $a.c }
        else { Excel-Insert $t.obj $a.plan $a.c }
        $data = @{ app = $t.app }
      }
      'draw' {
        $t = Resolve-Target $a
        if ($t.app -eq 'powerpoint') {
          [void](Ppt-Pres $t.obj)
          $slide = $t.obj.ActiveWindow.View.Slide
          $n = Draw-On $t.obj.ActivePresentation $slide.Shapes $a.items $false
        } elseif ($t.app -eq 'word') {
          $n = Draw-Word $t.obj $a.items
        } else {
          $ws = $t.obj.ActiveSheet
          $n = Draw-On $null $ws.Shapes $a.items $false
        }
        $data = @{ app = $t.app; shapes = $n }
      }
      'format' {
        $t = Resolve-Target $a
        if ($t.app -eq 'word') { Format-Word $t.obj $a } elseif ($t.app -eq 'powerpoint') { Format-Ppt $t.obj $a } else { Format-Excel $t.obj $a }
        $data = @{ app = $t.app }
      }
      'glance' {
        $t = Resolve-Target $a
        $data = if ($t.app -eq 'word') { Glance-Word $t.obj } elseif ($t.app -eq 'powerpoint') { Glance-Ppt $t.obj } else { Glance-Excel $t.obj }
      }
      'act' {
        $t = Resolve-Target $a
        if ($t.app -eq 'word') { Do-Word $t.obj $a } elseif ($t.app -eq 'powerpoint') { Do-Ppt $t.obj $a } else { Do-Excel $t.obj $a }
        $data = @{ app = $t.app }
      }
      'circle' {
        $t = Resolve-Target $a
        if ($t.app -eq 'word') { Circle-Word $t.obj ([int]$a.red) } elseif ($t.app -eq 'powerpoint') { Circle-Ppt $t.obj ([int]$a.red) } else { throw 'no_office' }
        $data = @{ app = $t.app }
      }
      'slide' {
        $a | Add-Member -NotePropertyName app -NotePropertyValue 'powerpoint' -Force
        $t = Resolve-Target $a
        if ([string]$a.title) { $s = Ppt-AddSlide $t.obj $ppLayoutTitleOnly; $s.Shapes.Placeholders.Item(1).TextFrame.TextRange.Text = [string]$a.title; Ppt-RTL $s.Shapes.Placeholders.Item(1).TextFrame.TextRange }
        else { [void](Ppt-AddSlide $t.obj $ppLayoutText) }
        $data = @{ app = 'powerpoint' }
      }
      'equation' {
        $t = Resolve-Target $a
        if ($t.app -eq 'word') { Equation-Word $t.obj ([string]$a.linear) ([string]$a.text) }
        elseif ($t.app -eq 'powerpoint') { Equation-Ppt $t.obj ([string]$a.text) }
        else { $t.obj.ActiveCell.Value2 = [string]$a.text }
        $data = @{ app = $t.app }
      }
      'ppt_read' { $data = Ppt-Read }
      'ppt_show' { $data = Ppt-Show $a }
      'pdf' {
        $t = Resolve-Target $a
        $path = [string]$a.path
        if ($t.app -eq 'word') { $t.obj.ActiveDocument.ExportAsFixedFormat($path, 17) }
        elseif ($t.app -eq 'powerpoint') { $t.obj.ActivePresentation.SaveCopyAs($path, 32) }
        else { $t.obj.ActiveWorkbook.ExportAsFixedFormat(0, $path) }
        $data = @{ app = $t.app; file = $path }
      }
      default { throw 'bad_op' }
    }
    Send-Answer $id $true $data ''
  } catch {
    $msg = [string]$_.Exception.Message
    if ($msg -notmatch '^(no_office|not_running|no_selection|bad_op|no_slide|bad_slide|nothing_found|no_table|no_numbers|only_slide|merge_loses)$') { $msg = 'com: ' + $msg }
    Send-Answer $id $false $null $msg
  }
}
