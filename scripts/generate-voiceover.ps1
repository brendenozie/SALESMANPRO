Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer

$outDir = "c:\Users\Brenden\Desktop\SalesForce\SalesmanPro-Marketing\10-Audio-Voiceovers"
if (!(Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

$voiceoverWav = Join-Path $outDir "voiceover_master.wav"

# Select installed English voice (e.g., David, Mark, Zira)
$voices = $synth.GetInstalledVoices()
foreach ($v in $voices) {
    Write-Host "Found voice: $($v.VoiceInfo.Name) ($($v.VoiceInfo.Culture))"
}

# Configure synthesizer rate and volume
$synth.Rate = 0  # Natural conversational pacing
$synth.Volume = 100

$synth.SetOutputToWaveFile($voiceoverWav)

$text = @"
Still writing customer sales in paper books or losing hours to manual receipts?
Miscalculated totals, lost receipts, and long checkout queues are costing your shop real money.
Watch what happens with SalesmanPro. Just tap your products or scan the barcode. Totals, discounts, and inventory update instantly.
Accept Cash, Card, or mobile payments with zero fuss. Receipts generate automatically, and stock is deducted in real time.
No more manual guesswork at closing time. You know your exact daily profit before you lock the doors.
Your business deserves better. Create your store today at salesmanpro.store.
"@

$synth.Speak($text)
$synth.Dispose()

Write-Host "Voiceover generated successfully at: $voiceoverWav"
Get-Item $voiceoverWav | Select-Object Name, Length

