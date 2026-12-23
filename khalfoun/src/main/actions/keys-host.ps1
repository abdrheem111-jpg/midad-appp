# 5.10 «يد ثابتة»: Khalfoun's quick keyboard actions (a shortcut in the person's window, the
# volume keys, show desktop, closing folder windows) in ONE PowerShell
# that stays open, instead of a new PowerShell for every press.
# Each request is one line of base64 JSON on stdin, each answer one line of base64 JSON on
# stdout (the same as office-host.ps1). Only the fixed operations below exist; key strings,
# process ids and numbers are checked, nothing from a request is ever run as code.

$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$shell = New-Object -ComObject WScript.Shell
Add-Type -Name F -Namespace KK -MemberDefinition @'
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
[DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
[DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint f, UIntPtr extra);
[DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
'@

function Front-Pid {
  $p = [uint32]0
  [void][KK.F]::GetWindowThreadProcessId([KK.F]::GetForegroundWindow(), [ref]$p)
  return [int]$p
}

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

# Brings the person's program (by process id) to the front first, as the one-off commands did,
# and checks that it really is in front: a helper that has been open for a while is not always
# allowed to change the window in front (Windows keeps that for the program the person used
# last), so it borrows the front window's input for a moment, like the focus helper does
# (foreground-script.js). If it is still not in front, nothing is pressed (not_front) and
# Khalfoun makes the press the old way, so keys never land in a window the person was not using.
function Bring-Front($p) {
  if ($null -eq $p) { return }
  $n = 0
  if (-not [int]::TryParse([string]$p, [ref]$n) -or $n -le 0) { throw 'bad_pid' }
  if ((Front-Pid) -eq $n) { return }
  [void]$shell.AppActivate($n)
  Start-Sleep -Milliseconds 120
  if ((Front-Pid) -ne $n) {
    $w = [IntPtr]::Zero
    try { $w = (Get-Process -Id $n -ErrorAction Stop).MainWindowHandle } catch { throw 'not_front' }
    if ($w -eq [IntPtr]::Zero) { throw 'not_front' }
    if ([KK.F]::IsIconic($w)) { [void][KK.F]::ShowWindow($w, 9) }
    $x = [uint32]0
    $fgt = [KK.F]::GetWindowThreadProcessId([KK.F]::GetForegroundWindow(), [ref]$x)
    $me = [KK.F]::GetCurrentThreadId()
    $att = $false
    if ($fgt -ne 0 -and $fgt -ne $me) { $att = [KK.F]::AttachThreadInput($me, $fgt, $true) }
    [void][KK.F]::BringWindowToTop($w)
    [void][KK.F]::SetForegroundWindow($w)
    if ($att) { [void][KK.F]::AttachThreadInput($me, $fgt, $false) }
    Start-Sleep -Milliseconds 80
    if ((Front-Pid) -ne $n) {
      # an unassigned key (0xE8, means nothing to any program) counts as input for Windows
      [KK.F]::keybd_event(0xE8, 0, 0, [UIntPtr]::Zero); [KK.F]::keybd_event(0xE8, 0, 2, [UIntPtr]::Zero)
      [void][KK.F]::SetForegroundWindow($w)
      Start-Sleep -Milliseconds 80
    }
    if ((Front-Pid) -ne $n) { throw 'not_front' }
  }
  Start-Sleep -Milliseconds 80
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
      'with_window' {
        # the programs of these names that have a window he sees (a browser out of sight has none)
        $names = @($a.names | ForEach-Object { if ([string]$_ -notmatch '^[A-Za-z]{2,20}$') { throw 'bad_name' }; [string]$_ })
        $data = (@(Get-Process -Name $names -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { $_.Id }) -join ' ')
      }
      default { throw 'bad_op' }
    }
    Send-Answer $id $true $data ''
  } catch {
    $msg = [string]$_.Exception.Message
    if ($msg -notmatch '^(bad_op|bad_keys|bad_pid|bad_volume|bad_name|not_front)$') { $msg = 'ps: ' + $msg }
    Send-Answer $id $false $null $msg
  }
}
