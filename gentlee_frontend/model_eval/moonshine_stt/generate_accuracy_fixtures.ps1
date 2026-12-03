param(
  [Parameter(Mandatory=$true)][string]$OutputDir
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$cases = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'accuracy_cases.json') | ConvertFrom-Json
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  foreach ($item in $cases) {
    if ($item.source -or $item.silence_s) { continue }
    $voice.Rate = [int]$item.rate
    $path = Join-Path $OutputDir ($item.id + '.wav')
    $voice.SetOutputToWaveFile($path, $format)
    if ($item.pause_after) {
      $prompt = New-Object System.Speech.Synthesis.PromptBuilder
      $prompt.AppendText([string]$item.pause_after)
      $prompt.AppendBreak([TimeSpan]::FromMilliseconds([int]$item.pause_ms))
      $tail = ([string]$item.text).Substring(([string]$item.pause_after).Length).Trim()
      $prompt.AppendText($tail)
      $voice.Speak($prompt)
    } else {
      $voice.Speak([string]$item.text)
    }
    $voice.SetOutputToNull()
    Write-Output $path
  }
} finally {
  $voice.Dispose()
}
