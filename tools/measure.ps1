param(
  [Parameter(Mandatory=$true)][int]$ProcessId,
  [int]$WaitSeconds = 300
)
$ErrorActionPreference = 'Stop'
if ($WaitSeconds -lt 300) { throw 'WaitSeconds must be at least 300.' }
$start = Get-Process -Id $ProcessId -ErrorAction Stop
$startTime = $start.StartTime.ToUniversalTime()
Write-Host 'Enable rain in the window; sampling after 5 minutes.'
Start-Sleep -Seconds $WaitSeconds
$root = Get-Process -Id $ProcessId -ErrorAction Stop
if ($root.StartTime.ToUniversalTime() -ne $startTime) { throw 'Process ID was reused during measurement.' }
$processes = @(Get-CimInstance Win32_Process)
$descendants = [System.Collections.Generic.HashSet[int]]::new()
[void]$descendants.Add($ProcessId)
do {
  $changed = $false
  foreach ($p in $processes) {
    if ($descendants.Contains([int]$p.ParentProcessId) -and $descendants.Add([int]$p.ProcessId)) { $changed = $true }
  }
} while ($changed)
$ids = @($ProcessId) + @($processes | Where-Object { $_.Name -ieq 'msedgewebview2.exe' -and $descendants.Contains([int]$_.ProcessId) } | ForEach-Object { [int]$_.ProcessId })
$rows = @(Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids -contains [int]$_.IDProcess })
if (($ids | Where-Object { $_ -notin @($rows | ForEach-Object { [int]$_.IDProcess }) }).Count -gt 0) { throw 'A target exited or performance counters are unavailable; retry the measurement.' }
$main = @($rows | Where-Object { [int]$_.IDProcess -eq $ProcessId })
if ($main.Count -ne 1) { throw 'Main process performance counter unavailable.' }
$a = [int64]$main[0].WorkingSetPrivate
$b = [int64](($rows | Measure-Object -Property WorkingSetPrivate -Sum).Sum)
[pscustomobject]@{ sampled_at = (Get-Date).ToUniversalTime().ToString('o'); process_id = $ProcessId; waited_seconds = $WaitSeconds; metric = 'Private Working Set'; main_bytes = $a; total_bytes = $b; main_mib = [math]::Round($a / 1MB, 2); total_mib = [math]::Round($b / 1MB, 2); webview2_process_ids = @($ids | Where-Object { $_ -ne $ProcessId }) } | ConvertTo-Json -Depth 4
