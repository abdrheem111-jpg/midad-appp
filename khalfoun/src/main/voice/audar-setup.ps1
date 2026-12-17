# Khalfoun 5.2: installs the Audar Gulf-Arabic voice (trial) for this user only (no admin): a private
# Python environment with llama.cpp and NeuCodec (CPU), the Audar model and the sound decoder, in
# %LOCALAPPDATA%\Khalfoun3\audar-voice. Started by Khalfoun with fixed arguments; his Hugging Face
# read token comes in the environment (HF_TOKEN), is used for the download only and is not saved here.
# Prints one progress word per line for the settings.
param([string]$Base)
$ErrorActionPreference = 'Continue'
New-Item -ItemType Directory -Force -Path $Base | Out-Null
$env:HF_HOME = Join-Path $Base 'models\hf'
$env:PYTHONUTF8 = '1'
$venv = Join-Path $Base 'venv'
$py = Join-Path $venv 'Scripts\python.exe'
if (-not (Test-Path $py)) {
  Write-Output 'STEP python'
  $sys = $null
  foreach ($v in '3.11', '3.12', '3.10') { try { & py "-$v" -c "print(1)" 2>$null | Out-Null; if ($LASTEXITCODE -eq 0) { $sys = @('py', "-$v"); break } } catch {} }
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
  & $py -m pip install torch==2.8.0 torchaudio==2.8.0 --index-url https://download.pytorch.org/whl/cpu --quiet
  if ($LASTEXITCODE -ne 0) { Write-Output 'FAIL packages'; exit 1 }
  # llama.cpp for Python, ready-made for the CPU (no compiler needed)
  & $py -m pip install llama-cpp-python --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cpu --only-binary llama-cpp-python --quiet
  if ($LASTEXITCODE -ne 0) { Write-Output 'FAIL packages'; exit 1 }
  & $py -m pip install torchao==0.13.0 torchtune==0.6.1 neucodec==0.0.6 librosa soundfile huggingface_hub numpy --quiet
  if ($LASTEXITCODE -ne 0) { Write-Output 'FAIL packages'; exit 1 }
  'ok' | Out-File (Join-Path $venv 'ok.txt')
}
$models = Join-Path $Base 'models\audar'
if (-not (Test-Path (Join-Path $models 'Audar-TTS-V1-Flash-Q4_K_M.gguf'))) {
  Write-Output 'STEP model'
  & $py -c "import sys; from huggingface_hub import hf_hub_download as d; d('audarai/Audar-TTS-V1-Flash', 'Audar-TTS-V1-Flash-Q4_K_M.gguf', local_dir=sys.argv[1]); print('model ok')" $models
  if ($LASTEXITCODE -ne 0) { Write-Output 'FAIL model'; exit 1 }
}
Write-Output 'STEP codec'
& $py -c "from neucodec import NeuCodec; NeuCodec.from_pretrained('neuphonic/neucodec'); print('codec ok')"
if ($LASTEXITCODE -ne 0) { Write-Output 'FAIL codec'; exit 1 }
Write-Output 'STEP check'
& $py -c "import llama_cpp, neucodec, librosa; print('check ok')"
if ($LASTEXITCODE -ne 0) { Write-Output 'FAIL packages'; exit 1 }
'ok' | Out-File (Join-Path $Base 'ready.txt')
Write-Output 'DONE'
