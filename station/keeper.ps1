# ATLAS 46 Home Base helper for the Station 1 and Station 2 computers (Windows 10 or 11).
# Setup : makes the shortcuts, stops the computer from going to sleep, keeps the default printer from changing by itself.
# Keep  : runs quietly while somebody is signed in. If Home Base is closed, it opens it again in about a minute.
# Form  : a member pressed a website button or Google Chat in Home Base. Opens it in a window of its own that remembers nobody.
# Remove: takes all of it out again. Nothing here needs an administrator, and no password, code or PIN is in it.
param([ValidateSet('Setup', 'Keep', 'Remove', 'Form', 'Test')][string]$Mode = 'Setup', [string]$Link = '')

$Site = 'https://atlas46.ahco1.com'
$Data = 'C:\ATLAS'
$Home46 = Join-Path $env:LOCALAPPDATA 'ATLAS46'
$Flags = '--kiosk-printing --disable-popup-blocking --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --hide-crash-restore-bubble --no-first-run --no-default-browser-check --user-data-dir="' + $Data + '" --app=' + $Site + '/#station-helper'

# The website and Google both remember who signed in. On a shared computer that would let the next member in, or send messages, as the last one.
# So the website forms and Google Chat each open in a Chrome folder of their own that is emptied each time, in a private window. Everybody signs in as themselves.
# Idle: minutes with nobody at the mouse or keyboard before the window is closed. Chat gets longer, because people sit and watch it during a call.
$Rooms = @{
  form = @{ Dir = (Join-Path $Home46 'form-window'); Idle = 10; Name = 'A company website window' }
  chat = @{ Dir = (Join-Path $Home46 'chat-window'); Idle = 60; Name = 'Google Chat' }
}
$FormKey = 'HKCU:\Software\Classes\atlas46-form'
$ChatSite = 'https://mail.google.com/chat/u/0/'

# Only two pages of the company website and Google Chat can be opened this way. Anything else is refused.
function Get-RoomAddress([string]$Text) {
  if ($Text -cmatch '\Aatlas46-form:chat/?\z') { return @('chat', $ChatSite) }
  if ($Text -cmatch '\Aatlas46-form:(members|mem-resources)/([a-z0-9-]{0,40})/?\z') { $spot = $Matches[2]; return @('form', ('https://www.ahco1.com/' + $Matches[1] + '.html' + $(if ($spot) { '#' + $spot }))) }
  return $null
}
function Get-RoomChrome([string]$Room) { $dir = $Rooms[$Room].Dir; @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" -ErrorAction Stop | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($dir) }) }
function Close-Room([string]$Room) {
  $dir = $Rooms[$Room].Dir; $p = @(Get-RoomChrome $Room); $p | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  if ($p.Count) { Start-Sleep -Milliseconds 700 }
  for ($i = 0; $i -lt 5 -and (Test-Path $dir); $i++) { Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue; if (Test-Path $dir) { Start-Sleep -Milliseconds 400 } }
}
# Somebody is still signed in. The person at the computer says whether that is them. No is the button that is already picked.
function Ask-Mine([string]$Name) {
  Add-Type -AssemblyName System.Windows.Forms
  $top = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }
  $say = "$Name is still open, and somebody is signed in.`n`nIs that you?`n`nYes: keep going, no need to sign in again.`nNo: close it and sign in as yourself."
  try { return [System.Windows.Forms.MessageBox]::Show($top, $say, 'ATLAS 46', 'YesNo', 'Question', 'Button2') -eq 'Yes' } finally { $top.Dispose() }
}
function Show-Room([string]$Room) {
  if (-not ('Atlas46.Front' -as [type])) {
    Add-Type -Namespace Atlas46 -Name Front -MemberDefinition @'
[DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
[DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int how);
[DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
public static void Bring(IntPtr h) { if (IsIconic(h)) ShowWindow(h, 9); SetForegroundWindow(h); }
'@
  }
  foreach ($p in Get-RoomChrome $Room) { $h = (Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue).MainWindowHandle; if ($h -and $h -ne [IntPtr]::Zero) { [Atlas46.Front]::Bring($h); return } }
}
# Google Chat takes the right half of the screen, so Home Base stays in view. A form gets the whole screen.
function Get-RoomPlace([string]$Room) {
  if ($Room -ne 'chat') { return '--start-maximized' }
  Add-Type -AssemblyName System.Windows.Forms; $a = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; $half = [int]($a.Width / 2)
  return "--window-position=$($a.X + $half),$($a.Y) --window-size=$($a.Width - $half),$($a.Height)"
}
function Open-Room([string]$Text) {
  $mine = $false; $lock = New-Object System.Threading.Mutex($true, 'Local\ATLAS46Open', [ref]$mine)
  if (-not $mine) { return } # pressed twice
  try {
    $to = Get-RoomAddress $Text; $c = Find-Chrome
    if (-not $to -or -not $c) { Write-Log 'A link was refused.'; return }
    $room = $to[0]; $keep = @(Get-RoomChrome $room).Count -gt 0 -and (Ask-Mine $Rooms[$room].Name)
    if ($keep -and $room -eq 'chat') { Show-Room $room; return }
    if (-not $keep) { Close-Room $room }
    $page = if ($room -eq 'chat') { '--app=' + $to[1] } else { '"' + $to[1] + '"' }
    Start-Process -FilePath $c -ArgumentList ('--incognito --kiosk-printing --no-first-run --no-default-browser-check ' + (Get-RoomPlace $room) + ' --user-data-dir="' + $Rooms[$room].Dir + '" ' + $page)
  } finally { $lock.ReleaseMutex(); $lock.Dispose() }
}
# Minutes since anybody touched the mouse or the keyboard.
function Get-IdleMinutes {
  if (-not ('Atlas46.Idle' -as [type])) {
    Add-Type -Namespace Atlas46 -Name Idle -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] struct Last { public uint size; public uint time; }
[DllImport("user32.dll")] static extern bool GetLastInputInfo(ref Last l);
public static double Minutes() { var l = new Last(); l.size = 8; GetLastInputInfo(ref l); return unchecked((uint)Environment.TickCount - l.time) / 60000.0; }
'@
  }
  return [Atlas46.Idle]::Minutes()
}
# Somebody walked away while signed in: close it, so the next person does not find it open.
function Step-Rooms { $idle = Get-IdleMinutes; foreach ($r in 'form', 'chat') { if ($idle -ge $Rooms[$r].Idle -and @(Get-RoomChrome $r).Count -gt 0) { Close-Room $r; Write-Log "$($Rooms[$r].Name) was left open. Closed." } } }

function Find-Chrome {
  foreach ($root in $env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) {
    if ($root) { $c = Join-Path $root 'Google\Chrome\Application\chrome.exe'; if (Test-Path $c) { return $c } }
  }
  return $null
}

# The main Chrome program that uses the ATLAS folder. Everybody's normal Chrome is a different one and is never touched.
function Get-AtlasChrome {
  @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" -ErrorAction Stop | Where-Object {
    $_.CommandLine -and $_.CommandLine -match '--user-data-dir="?C:\\ATLAS"?(\s|$)' -and $_.CommandLine -notmatch '--type=' })
}

function Test-AtlasWindow([int[]]$Ids) {
  if (-not ('Atlas46.Win' -as [type])) {
    Add-Type -Namespace Atlas46 -Name Win -UsingNamespace System.Text, System.Collections.Generic -MemberDefinition @'
public delegate bool Each(IntPtr h, IntPtr p);
[DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr p);
[DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint id);
[DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
public static string[] Titles(int[] ids) {
  var found = new List<string>();
  EnumWindows(delegate(IntPtr h, IntPtr p) {
    uint id; GetWindowThreadProcessId(h, out id);
    if (Array.IndexOf(ids, (int)id) >= 0 && IsWindowVisible(h)) { var s = new StringBuilder(512); GetWindowText(h, s, 512); found.Add(s.ToString()); }
    return true;
  }, IntPtr.Zero);
  return found.ToArray();
}
'@
  }
  return @([Atlas46.Win]::Titles($Ids) | Where-Object { $_ -match 'ATLAS 46' }).Count -gt 0
}

# ok = Home Base is open. none = Chrome is not running. half = only the I Am Responding window is left.
function Get-AtlasState {
  $p = @(Get-AtlasChrome)
  if ($p.Count -eq 0) { return 'none' }
  if (Test-AtlasWindow @($p | ForEach-Object { [int]$_.ProcessId })) { return 'ok' }
  return 'half'
}

function Stop-Atlas { Get-AtlasChrome | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep -Seconds 3 }
function Start-Atlas { $c = Find-Chrome; if ($c) { Start-Process -FilePath $c -ArgumentList $Flags } }
function Write-Log([string]$Text) {
  $f = Join-Path $Home46 'log.txt'
  if ((Test-Path $f) -and (Get-Item $f).Length -gt 200KB) { Get-Content $f -Tail 300 | Set-Content "$f.new"; Move-Item "$f.new" $f -Force }
  Add-Content $f ((Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '  ' + $Text)
}

# One look. It has to be missing twice in a row, so a page that is just loading is left alone. Returns how many looks in a row it has been missing.
function Step-Keeper([int]$Missing) {
  $s = Get-AtlasState
  if ($s -eq 'ok') { return 0 }
  if ($Missing -lt 1) { return 1 }
  if ($s -eq 'half') { Stop-Atlas }
  Start-Atlas; Write-Log "Home Base was closed ($s). Opened again."
  return 0
}

function Start-Keeper {
  $mine = $false; $lock = New-Object System.Threading.Mutex($true, 'Local\ATLAS46Keeper', [ref]$mine)
  if (-not $mine) { return }
  Write-Log 'Helper started.'
  if ((Get-AtlasState) -eq 'none') { Start-Atlas; Start-Sleep -Seconds 20 }
  $n = 0
  while ($true) { Start-Sleep -Seconds 25; try { $n = Step-Keeper $n; Step-Rooms } catch { Write-Log "Could not look: $_" } }
}

function Stop-Keeper {
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -match 'ATLAS46\\keeper\.ps1' -and $_.ProcessId -ne $PID } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

function New-Link([string]$Path, [string]$Target, [string]$Arguments, [string]$Icon, [int]$Style) {
  $l = (New-Object -ComObject WScript.Shell).CreateShortcut($Path)
  $l.TargetPath = $Target; $l.Arguments = $Arguments; $l.IconLocation = $Icon; $l.WindowStyle = $Style; $l.Save()
}
function Get-Links { @{ Desk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'ATLAS Home Base.lnk'; Start = Join-Path ([Environment]::GetFolderPath('Startup')) 'ATLAS Home Base helper.lnk' } }

function Install-Atlas {
  $chrome = Find-Chrome
  if (-not $chrome) { Write-Host 'STOP: Google Chrome is not on this computer. Install it, then run this again.' -ForegroundColor Red; return }
  New-Item -ItemType Directory -Force -Path $Home46 | Out-Null
  Stop-Keeper
  $kept = Join-Path $Home46 'keeper.ps1'
  Copy-Item $PSCommandPath $kept -Force; Unblock-File $kept -ErrorAction SilentlyContinue
  $links = Get-Links; $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $run = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $kept + '" -Mode Keep'
  New-Link $links.Desk $chrome $Flags $chrome 1
  New-Link $links.Start $ps $run $chrome 7
  New-Item "$FormKey\shell\open\command" -Force | Out-Null
  Set-ItemProperty $FormKey '(default)' 'URL:ATLAS 46 member form'; Set-ItemProperty $FormKey 'URL Protocol' ''
  Set-ItemProperty "$FormKey\shell\open\command" '(default)' ('"' + $ps + '" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $kept + '" -Mode Form -Link "%1"')
  Write-Host 'OK    Website forms and Google Chat open in private windows, so nobody is left signed in.' -ForegroundColor Green
  Write-Host 'OK    Home Base opens by itself when somebody signs in, and comes back if it is closed.' -ForegroundColor Green

  & powercfg.exe /change standby-timeout-ac 0; $a = $LASTEXITCODE; & powercfg.exe /change hibernate-timeout-ac 0
  if ($a -eq 0 -and $LASTEXITCODE -eq 0) { Write-Host 'OK    This computer no longer goes to sleep while it is plugged in. The screen can still turn off.' -ForegroundColor Green }
  else { Write-Host 'LOOK  Windows did not let me turn off sleep. Do it by hand: Settings, System, Power, Sleep: Never.' -ForegroundColor Yellow }

  try { Set-ItemProperty 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Windows' -Name LegacyDefaultPrinterMode -Value 1 -Type DWord -ErrorAction Stop
    Write-Host 'OK    Windows no longer changes the default printer by itself.' -ForegroundColor Green }
  catch { Write-Host 'LOOK  Turn off "Let Windows manage my default printer" in Settings, Printers and scanners.' -ForegroundColor Yellow }

  $d = Get-CimInstance Win32_Printer -Filter 'Default=TRUE' | Select-Object -First 1
  if (-not $d) { Write-Host 'LOOK  No default printer is set. Set the station printer as the default, or nothing will print.' -ForegroundColor Red }
  elseif ($d.Name -match 'PDF|XPS|OneNote|Fax') { Write-Host ('LOOK  The default printer is "' + $d.Name + '". That is not a real printer. Pick the station printer as the default.') -ForegroundColor Red }
  else { Write-Host ('OK    It will print on: ' + $d.Name) -ForegroundColor Green; Write-Host '      If that is not the station printer, change the default printer in Windows.' }

  if ((Get-AtlasState) -ne 'none') { Stop-Atlas }
  Start-Process -FilePath $ps -ArgumentList $run -WindowStyle Hidden
  Write-Host ''; Write-Host 'Home Base is opening. The first time, type the station code from Master Control.'
}

function Remove-Atlas {
  Stop-Keeper; Close-Room form; Close-Room chat; Remove-Item $FormKey -Recurse -Force -ErrorAction SilentlyContinue; $l = Get-Links; Remove-Item $l.Desk, $l.Start -ErrorAction SilentlyContinue; Remove-Item $Home46 -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host 'The helper is gone. Home Base stays closed once you close it. Sleep and printer settings were left as they are.' -ForegroundColor Green
}

switch ($Mode) { 'Setup' { Install-Atlas } 'Keep' { Start-Keeper } 'Remove' { Remove-Atlas } 'Form' { Open-Room $Link } }
