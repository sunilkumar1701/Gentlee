param([Parameter(Mandatory=$true)][string]$OutputDir)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$cases = @(
  @{Name='short'; Text='Open the notes app.'; Rate=0},
  @{Name='long'; Text='Please remind me to call Arun tomorrow morning, and add the meeting notes to my draft message.'; Rate=0},
  @{Name='slow'; Text='Search for the nearest railway station.'; Rate=-3}
)
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
foreach ($item in $cases) {
  $voice.Rate = $item.Rate
  $voice.SetOutputToWaveFile((Join-Path $OutputDir ($item.Name + '.wav')), $format)
  $voice.Speak($item.Text)
  $voice.SetOutputToNull()
}
$voice.Dispose()
