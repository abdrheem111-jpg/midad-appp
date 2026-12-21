# 5.10 «يد ثابتة»: Khalfoun's quick keyboard actions (a shortcut in the person's window, the
# volume keys, show desktop, closing folder windows, the Start menu list) in ONE PowerShell
# that stays open, instead of a new PowerShell for every press.
# Each request is one line of base64 JSON on stdin, each answer one line of base64 JSON on
# stdout (the same as office-host.ps1). Only the fixed operations below exist; key strings,
# process ids and numbers are checked, nothing from a request is ever run as code.

$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$shell = New-Object -ComObject WScript.Shell

function Send-Answer($id, [bool]$ok, $data, [string]$err) {
  $o = [ordered]@{ id = $id; ok = $ok; data = $data; error = $err }
  $json = $o | ConvertTo-Json -Compress -Depth 4
  [Console]::Out.WriteLine([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)))
  [Console]::Out.Flush()
}

# A SendKeys string from Khalfoun's fixed table: letters, digits, space and the SendKeys signs only.
function Check-Keys($k) {
  $s = [string]$k
  if ($s.Length -lt 1 -or $s.Length -gt 24 -or $s -notmatch '^[A-Za-z0-9 \^\+%\{\}]+$') { throw 'bad_keys' }
  return $s
}

# Brings the person's program (by process id) to the front first, as the one-off commands did.
function Bring-Front($p) {
  if ($null -eq $p) { return }
  $n = 0
  if (-not [int]::TryParse([string]$p, [ref]$n) -or $n -le 0) { throw 'bad_pid' }
  $null = $shell.AppActivate($n)
  Start-Sleep -Milliseconds 200
}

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
      'keys' {
        $k = Check-Keys $a.keys
        Bring-Front $a.pid
        $shell.SendKeys($k)
        $data = 'sent'
      }
      'desktop' {
        (New-Object -ComObject Shell.Application).ToggleDesktop()
        $data = 'toggled'
      }
      'volume' {
        $key = [int]$a.key; $times = [int]$a.times
        if ($key -lt 173 -or $key -gt 175 -or $times -lt 1 -or $times -gt 10) { throw 'bad_volume' }
        1..$times | ForEach-Object { $shell.SendKeys([string][char]$key) }
        $data = 'sent'
      }
      'close_folders' {
        $n = 0
        (New-Object -ComObject Shell.Application).Windows() | Where-Object { $_.FullName -like '*explorer.exe' } | ForEach-Object { $_.Quit(); $n++ }
        $data = $n
      }
      'start_apps' {
        # the same JSON text the one-off command printed, so it is read the same way
        $data = [string](Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress)
      }
      default { throw 'bad_op' }
    }
    Send-Answer $id $true $data ''
  } catch {
    $msg = [string]$_.Exception.Message
    if ($msg -notmatch '^(bad_op|bad_keys|bad_pid|bad_volume)$') { $msg = 'ps: ' + $msg }
    Send-Answer $id $false $null $msg
  }
}
