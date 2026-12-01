# Khalfoun "my voice": installs the voice engine for this user only (no admin): a private Python
# environment with Chatterbox (CPU) and its model, in %LOCALAPPDATA%\Khalfoun3\voice-clone.
# Started by Khalfoun with fixed arguments; prints one progress word per line for the settings.
param([string]$Base)
$ErrorActionPreference = 'Continue'
New-Item -ItemType Directory -Force -Path $Base | Out-Null
$env:HF_HOME = Join-Path $Base 'models'
$venv = Join-Path $Base 'venv'
$py = Join-Path $venv 'Scripts\python.exe'
if (-not (Test-Path $py)) {
  Write-Output 'STEP python'
  $sys = $null
  foreach ($v in '3.11', '3.10', '3.12') { try { & py "-$v" -c "print(1)" 2>$null | Out-Null; if ($LASTEXITCODE -eq 0) { $sys = @('py', "-$v"); break } } catch {} }
  if (-not $sys) {
    winget install -e --id Python.Python.3.11 --scope user --accept-package-agreements --accept-source-agreements --disable-interactivity | Out-Null
    $cand = Join-Path $env:LOCALAPPDATA 'Programs\Python\Python311\python.exe'
    if (Test-Path $cand) { $sys = @($cand) }
  }
  if (-not $sys) { Write-Output 'FAIL no_python'; exit 1 }
  if ($sys.Count -gt 1) { & $sys[0] $sys[1] -m venv $venv } else { & $sys[0] -m venv $venv }
}
if (-not (Test-Path (Join-Path $venv 'ok.txt'))) {
  Write-Output 'STEP packages'
  & $py -m pip install --upgrade pip --quiet
  & $py -m pip install torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cpu --quiet
  & $py -m pip install chatterbox-tts==0.1.7 --quiet
  if ($LASTEXITCODE -ne 0) { Write-Output 'FAIL packages'; exit 1 }
  'ok' | Out-File (Join-Path $venv 'ok.txt')
}
Write-Output 'STEP model'
& $py -c "from chatterbox.mtl_tts import ChatterboxMultilingualTTS as M; M.from_pretrained(device='cpu'); print('model ok')"
if ($LASTEXITCODE -ne 0) { Write-Output 'FAIL model'; exit 1 }
Write-Output 'DONE'
