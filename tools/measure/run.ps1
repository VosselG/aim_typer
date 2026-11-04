param(
  [Parameter(Mandatory = $true)][string]$Root,
  [string]$Label = "run",
  [string]$Harness = "$PSScriptRoot\harness.js",
  [string]$Pre = "",
  [string]$Query = "",
  [string]$SaveJson = "",
  [int]$DeadlineSeconds = 130
)
$ErrorActionPreference = "Stop"
$work = Join-Path $env:TEMP "aim_typer_033"
$profileDir = Join-Path $work "ffprofile"
$result = Join-Path $work "result.json"
$cpuLog = Join-Path $work "cpu.csv"
if (Test-Path $work) { Remove-Item -Recurse -Force $work }
New-Item -ItemType Directory -Force $profileDir | Out-Null
@'
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("datareporting.policy.dataSubmissionEnabled", false);
user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("widget.windows.window_occlusion_tracking.enabled", false);
'@ | Set-Content -Encoding ascii (Join-Path $profileDir "user.js")

$serverArgs = @("`"$PSScriptRoot\ffserver.py`"", "`"$Root`"", "`"$Harness`"", "`"$result`"")
if ($Pre) { $serverArgs += "`"$Pre`"" }
$server = Start-Process python -ArgumentList $serverArgs -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 1
$url = "http://127.0.0.1:8766/"
if ($Query) { $url = $url + "?" + $Query }
Start-Process "C:\Program Files\Mozilla Firefox\firefox.exe" -ArgumentList @("-no-remote", "-profile", "`"$profileDir`"", "-new-window", "`"$url`"") | Out-Null

# The test instance is found by its private profile folder name. The user's Firefox never matches it.
function Get-TestFirefoxIds {
  $all = Get-CimInstance Win32_Process -Filter "Name='firefox.exe'"
  $ids = @($all | Where-Object { $_.CommandLine -match 'aim_typer_033' } | ForEach-Object { [int]$_.ProcessId })
  do {
    $added = $false
    foreach ($p in $all) {
      if (($ids -contains [int]$p.ParentProcessId) -and -not ($ids -contains [int]$p.ProcessId)) { $ids += [int]$p.ProcessId; $added = $true }
    }
  } while ($added)
  return $ids
}

try {
  "ms,tab,gfx,gpu" | Set-Content $cpuLog
  $deadline = (Get-Date).AddSeconds($DeadlineSeconds)
  while ((Get-Date) -lt $deadline) {
    if ((Test-Path $result) -and ((Get-Content $result -Raw) -match '"done":true')) { break }
    $ids = @(Get-TestFirefoxIds)
    $cim = Get-CimInstance Win32_Process -Filter "Name='firefox.exe'"
    $tab = 0.0; $gfx = 0.0
    foreach ($id in $ids) {
      $p = Get-Process -Id $id -ErrorAction SilentlyContinue
      if ($p) {
        $t = $p.TotalProcessorTime.TotalMilliseconds
        $cl = ($cim | Where-Object { $_.ProcessId -eq $id }).CommandLine
        if ($cl -match '\stab\s*$') { $tab += $t } elseif ($cl -match '\sgpu\s*$') { $gfx += $t }
      }
    }
    $ms = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $gpu = 0.0
    if ($ids.Count -gt 0) {
      $pattern = 'pid_(' + ($ids -join '|') + ')_'
      $samples = (Get-Counter '\GPU Engine(*engtype_3D)\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples
      $gpu = ($samples | Where-Object { $_.InstanceName -match $pattern } | Measure-Object CookedValue -Sum).Sum
    }
    "$ms,$tab,$gfx,$gpu" | Add-Content $cpuLog
  }
} finally {
  foreach ($id in @(Get-TestFirefoxIds)) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
  Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
}

if ($SaveJson -and (Test-Path $result)) { Copy-Item $result $SaveJson -Force }
if (-not ((Test-Path $result) -and ((Get-Content $result -Raw) -match '"done":true'))) { "NO COMPLETE RESULT for $Label"; if (Test-Path $result) { Get-Content $result -Raw }; exit 1 }
$r = Get-Content $result -Raw | ConvertFrom-Json
if (-not $r.stages -or @($r.stages).Count -eq 0) {
  "== $Label | $($r.page) | $($r.ua) | $($r.w)x$($r.h) | no stage table (replay run)"
  Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
  exit 0
}
$log = Import-Csv $cpuLog | ForEach-Object { [pscustomobject]@{ ms = [double]$_.ms; tab = [double]$_.tab; gfx = [double]$_.gfx; gpu = [double]$_.gpu } }
"== $Label | $($r.page) | $($r.ua) | $($r.w)x$($r.h)"
"keys: " + ($r.keys | ConvertTo-Json -Compress)
foreach ($s in $r.stages) {
  $win = @($log | Where-Object { $_.ms -ge $s.start -and $_.ms -le $s.end })
  $d = [math]::Max(1, $win[-1].ms - $win[0].ms)
  $cpu = 100 * (($win[-1].tab - $win[0].tab) + ($win[-1].gfx - $win[0].gfx)) / $d
  $g = ($win | Measure-Object gpu -Average).Average
  "{0,-10} lines={1,-4} fps={2,-4} worst={3,-4}ms  cpu={4,5:N0}%  gpu={5,5:N1}%  hidden={6}" -f $s.label, $s.lines, $s.fps, $s.worstMs, $cpu, $g, $s.hidden
}
Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
