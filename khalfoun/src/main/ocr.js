// Reading text from a screenshot with Windows' own OCR engine
// (Windows.Media.Ocr, built into Windows 10 and 11, works offline). The Arabic
// engine (when Arabic is installed in Windows) and the English one both read the
// picture: Arabic words come from the first, Latin letters, digits and maths from
// the second. Without either, the languages of the user's profile.

import { execFile } from 'node:child_process';
import { mergeOcr } from '../core/screen-text.js';
import { cutText } from '../core/screen-clean.js';

/** At most max words, never half a line of them (a long page loses its last lines whole). */
function wholeLines(words, max) {
  if (words.length <= max) return words;
  const cut = words.slice(0, max);
  const last = cut[cut.length - 1].line;
  if (words[max].line !== last) return cut;
  const whole = cut.filter((w) => w.line !== last);
  return whole.length ? whole : cut;
}

/** PowerShell (Windows PowerShell 5.1, which can reach WinRT) that prints one line of text per OCR line. */
export function ocrScript(imagePath, { words = false } = {}) {
  // PowerShell takes the curly quotes ‘ ’ ‚ ‛ as quotes too: each one is doubled, like '
  const path = String(imagePath).replace(/['\u2018\u2019\u201A\u201B]/g, (q) => q + q);
  return `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await($op, [Type]$type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync('${path}')) ([Windows.Storage.StorageFile])
$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$engines = @()
if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported([Windows.Globalization.Language]::new('ar'))) { $e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('ar')); if ($e) { $engines += $e } }
foreach ($tag in @('en-US', 'en-GB', 'en')) { if ($engines.Count -lt 2 -and [Windows.Media.Ocr.OcrEngine]::IsLanguageSupported([Windows.Globalization.Language]::new($tag))) { $e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($tag)); if ($e) { $engines += $e; break } } }
if ($engines.Count -eq 0) { $e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages(); if ($e) { $engines += $e } }
if ($engines.Count -eq 0) { Write-Output '#NOENGINE'; exit 0 }
Write-Output ('#LANG ' + $engines[0].RecognizerLanguage.LanguageTag)
${words ? "Write-Output ('#LANGS ' + (($engines | ForEach-Object { $_.RecognizerLanguage.LanguageTag }) -join ' '))" : ''}
$first = $true
foreach ($engine in $engines) {
  $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  $tag = $engine.RecognizerLanguage.LanguageTag
  if ($first) { foreach ($line in $result.Lines) { Write-Output $line.Text } }
  $first = $false
${words ? `  $n = 0
  foreach ($line in $result.Lines) {
    foreach ($w in $line.Words) { $r = $w.BoundingRect; Write-Output ('#W ' + $tag + ' ' + $n + ' ' + [int]$r.X + ' ' + [int]$r.Y + ' ' + [int]$r.Width + ' ' + [int]$r.Height + ' ' + $w.Text) }
    $n++
  }` : '  break'}
}
`;
}

/**
 * Splits the script's output into {language, text, words} or an error. Two formats of word lines:
 * the old «#W line x y w h word» (one engine) and «#W lang line x y w h word» (one line per engine
 * and word; the Arabic and English readings are merged by script, see core/screen-text.js).
 */
export function parseOcrOutput(stdout) {
  const lines = String(stdout || '').replace(/\r/g, '').split('\n');
  if (lines.some((l) => l.trim() === '#NOENGINE')) return { ok: false, error: 'no_ocr_language' };
  const lang = (lines.find((l) => l.startsWith('#LANG ')) || '').slice(6).trim() || null;
  const langsLine = lines.find((l) => l.startsWith('#LANGS '));
  const languages = langsLine ? langsLine.slice(7).trim().split(/\s+/).filter(Boolean) : null;
  let text = lines.filter((l) => !l.startsWith('#')).map((l) => l.trim()).filter(Boolean).join('\n');
  // where each word is, in the picture's pixels
  let words = [];
  const tagged = new Map();
  for (const l of lines) {
    const t = l.trim();
    const m = /^#W (\d+) (-?\d+) (-?\d+) (\d+) (\d+) (.+)$/.exec(t);
    if (m) { words.push({ line: Number(m[1]), x: Number(m[2]), y: Number(m[3]), w: Number(m[4]), h: Number(m[5]), text: m[6] }); continue; }
    const n = /^#W ([A-Za-z]{2,3}(?:-[A-Za-z0-9]+)*) (\d+) (-?\d+) (-?\d+) (\d+) (\d+) (.+)$/.exec(t);
    if (n) {
      const k = n[1].toLowerCase().startsWith('ar') ? 'ar' : 'en';
      if (!tagged.has(k)) tagged.set(k, []);
      tagged.get(k).push({ line: Number(n[2]), x: Number(n[3]), y: Number(n[4]), w: Number(n[5]), h: Number(n[6]), text: n[7], lang: k });
    }
  }
  if (tagged.size) {
    words = mergeOcr(tagged.get('ar') || [], tagged.get('en') || []);
    if (tagged.size > 1) {
      const byLine = new Map();
      for (const w of words) { if (!byLine.has(w.line)) byLine.set(w.line, []); byLine.get(w.line).push(w.text); }
      text = [...byLine.values()].map((ws) => ws.join(' ')).join('\n');
    }
  }
  // 5.3: a huge page is cut at a whole line (it was cut in the middle of a word)
  return { ok: true, data: { text: cutText(text, 6000), language: lang, ...(languages ? { languages } : {}), ...(words.length ? { words: wholeLines(words, 4000) } : {}) } };
}

/**
 * @param {string} imagePath PNG on disk
 * @param {{run?: typeof execFile, platform?: string}} [opts]
 */
export function ocrImage(imagePath, opts = {}) {
  if ((opts.platform || process.platform) !== 'win32') return Promise.resolve({ ok: false, error: 'unsupported' });
  const run = opts.run || execFile;
  const encoded = Buffer.from(ocrScript(imagePath, { words: Boolean(opts.words) }), 'utf16le').toString('base64');
  return new Promise((resolve) => {
    run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true, timeout: 45000, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8' }, (err, stdout) => {
        if (err && !stdout) { resolve({ ok: false, error: `ocr_failed: ${err.message}` }); return; }
        resolve(parseOcrOutput(stdout));
      });
  });
}
