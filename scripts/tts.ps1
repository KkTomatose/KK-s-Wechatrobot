# Windows TTS — 用系统自带语音生成WAV
param([string]$text, [string]$output = "output.wav")

Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.Rate = 1
$synth.SetOutputToWaveFile($output)
$synth.Speak($text)
$synth.Dispose()
Write-Output "OK:$output"
