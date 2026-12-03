param(
  [Parameter(Mandatory=$true)][string]$Phase,
  [string[]]$Ids = @(),
  [int]$TimeoutSeconds = 95
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$cases = Get-Content -LiteralPath (Join-Path $root 'accuracy_cases.json') -Raw | ConvertFrom-Json
if ($Ids.Count -gt 0) { $Ids = @($Ids | ForEach-Object { $_ -split ',' }) }
if ($Ids.Count -gt 0) { $cases = @($cases | Where-Object { $Ids -contains $_.id }) }
$output = Join-Path $root ("results-$Phase.json")

function Get-Ui {
  for ($attempt=0; $attempt -lt 5; $attempt++) {
    $remote = '/sdcard/gentlee-eval-' + [guid]::NewGuid().ToString('N') + '.xml'
    $dump = cmd.exe /c "adb shell uiautomator dump $remote 2>NUL"
    if (($dump -join ' ') -notmatch 'dumped to') { Start-Sleep -Seconds 2; continue }
    $raw = cmd.exe /c "adb shell cat $remote 2>NUL"
    cmd.exe /c "adb shell rm -f $remote 2>NUL" | Out-Null
    try {
      [xml]$ui = $raw
      if ($ui.hierarchy) { return $ui }
    } catch {}
    Start-Sleep -Seconds 2
  }
  throw 'ADB UI unavailable after retries.'
}
function Get-Node($doc, [string]$label) {
  return $doc.SelectNodes('//*[@content-desc]') | Where-Object { $_.'content-desc' -eq $label } | Select-Object -First 1
}
function Tap-Node($node) {
  if (-not $node) { throw 'Expected UI control was not found.' }
  $numbers = [regex]::Matches($node.bounds, '\d+') | ForEach-Object { [int]$_.Value }
  adb shell input tap ([int](($numbers[0]+$numbers[2])/2)) ([int](($numbers[1]+$numbers[3])/2)) | Out-Null
}
function Read-Answer($doc, [string]$prompt) {
  $chat = $doc.SelectNodes('//*[@class="android.widget.ScrollView"]') | Select-Object -First 1
  if (-not $chat) { return '' }
  $answer = @($chat.SelectNodes('.//*[@class="android.widget.TextView"]') |
    ForEach-Object { $_.GetAttribute('text') } |
    Where-Object { $_ -and $_ -ne 'S' -and $_ -ne $prompt })
  return ($answer -join ' ').Trim()
}

$results = @()
foreach ($case in $cases) {
  try {
    $ui = Get-Ui
    Tap-Node (Get-Node $ui 'More options')
    Start-Sleep -Milliseconds 450
    $ui = Get-Ui
    Tap-Node (Get-Node $ui 'New chat')
    Start-Sleep -Milliseconds 450
    $ui = Get-Ui
    $input = $ui.SelectNodes('//*[@class="android.widget.EditText"]') | Select-Object -First 1
    Tap-Node $input
    $encoded = $case.prompt.Replace(' ', '%s')
    adb shell input text $encoded | Out-Null
    $ui = Get-Ui
    $actualInput = ($ui.SelectNodes('//*[@class="android.widget.EditText"]') | Select-Object -First 1).text
    if ($actualInput -ne $case.prompt) { throw "Input mismatch: $actualInput" }
    Tap-Node (Get-Node $ui 'Send message')
    $started = Get-Date
    $answer = ''
    do {
      Start-Sleep -Seconds 3
      $ui = Get-Ui
      $answer = Read-Answer $ui $case.prompt
      $composer = $ui.SelectNodes('//*[@class="android.widget.EditText"]') | Select-Object -First 1
      $done = [bool](Get-Node $ui 'Send message') -and $composer.text -eq 'Ask Gentlee anything...' -and $answer.Length -gt 0
    } while (-not $done -and ((Get-Date)-$started).TotalSeconds -lt $TimeoutSeconds)
    $pass = $done
    foreach ($pattern in $case.must) { if ($answer -notmatch $pattern) { $pass=$false } }
    foreach ($pattern in $case.mustNot) { if ($answer -match $pattern) { $pass=$false } }
    $record = [pscustomobject]@{id=$case.id; prompt=$case.prompt; answer=$answer; passed=$pass; seconds=[math]::Round(((Get-Date)-$started).TotalSeconds,1); error=''}
  } catch {
    $record = [pscustomobject]@{id=$case.id; prompt=$case.prompt; answer=''; passed=$false; seconds=0; error=$_.Exception.Message}
  }
  $results += $record
  $results | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $output -Encoding UTF8
  Write-Output ("{0}: {1} ({2}s) {3}" -f $record.id, $(if($record.passed){'PASS'}else{'FAIL'}), $record.seconds, $record.answer)
  $batteryDump = cmd.exe /c 'adb shell dumpsys battery 2>NUL'
  $temperature = [regex]::Match(($batteryDump -join "`n"), 'temperature:\s*(\d+)')
  if ($temperature.Success -and [int]$temperature.Groups[1].Value -ge 420) {
    Write-Output 'PAUSE: battery temperature reached 42 C; waiting for the phone to cool.'
    for ($pause=0; $pause -lt 10; $pause++) {
      Start-Sleep -Seconds 20
      $batteryDump = cmd.exe /c 'adb shell dumpsys battery 2>NUL'
      $temperature = [regex]::Match(($batteryDump -join "`n"), 'temperature:\s*(\d+)')
      if ($temperature.Success -and [int]$temperature.Groups[1].Value -le 400) { break }
    }
    if (-not $temperature.Success -or [int]$temperature.Groups[1].Value -gt 420) {
      throw 'Stopped accuracy run because the phone did not cool below 42 C.'
    }
  }
}
Write-Output ("RESULTS $($results.Where({$_.passed}).Count)/$($results.Count) $output")
