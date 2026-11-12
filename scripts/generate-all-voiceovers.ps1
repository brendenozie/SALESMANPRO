Add-Type -AssemblyName System.Speech

function Generate-Speech($text, $outFile, $rate = 0) {
    $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
    $synth.Rate = $rate
    $synth.Volume = 100
    
    # Try selecting Zira (female) or Mark/David (male)
    $voices = $synth.GetInstalledVoices()
    $selected = $null
    foreach ($v in $voices) {
        if ($v.VoiceInfo.Name -match "Zira") {
            $selected = $v.VoiceInfo.Name
            break
        }
    }
    if ($selected) {
        $synth.SelectVoice($selected)
        Write-Host "Using voice: $selected"
    }
    
    $synth.SetOutputToWaveFile($outFile)
    $synth.Speak($text)
    $synth.Dispose()
    Write-Host "Generated audio: $outFile ($(Get-Item $outFile | Select-Object -ExpandProperty Length) bytes)"
}

$spCutDir = "c:\Users\Brenden\Desktop\SalesForce\SalesmanPro-Marketing\10-Audio-Voiceovers"
$ghDir = "c:\Users\Brenden\Desktop\SalesForce\SalesMan\docs\creative-studio\ASSETS\ghuba"

# 1. SalesmanPro 15s Cutdown
$spCutText = "Tired of slow checkouts and messy paper books? SalesmanPro gives you 1-tap checkout, instant M-Pesa payments, and automatic stock sync. Know your exact daily profits before you lock the doors. Upgrade today at salesmanpro.store."
Generate-Speech -text $spCutText -outFile (Join-Path $spCutDir "sp_voiceover_15s.wav") -rate 1

# 2. Ghuba 32s Master
$ghMasterText = "Selling online shouldn't mean spending your entire day typing 'check your DM'! With Ghuba, list your products or services in under sixty seconds. Snap, price, and publish. Buyers discover verified local items, compare real prices, and find trusted services in their neighborhood. No middlemen. No hidden charges. Connect directly on WhatsApp and close the deal instantly. Join thousands of buyers and sellers today at ghuba.shop!"
Generate-Speech -text $ghMasterText -outFile (Join-Path $ghDir "ghuba_voiceover_32s.wav") -rate 0

# 3. Ghuba 15s Cutdown
$ghCutText = "Tired of answering a thousand 'Price in DM' messages? With Ghuba, list what you sell in sixty seconds. Snap, price, and publish free. Buyers connect directly to your WhatsApp with zero middleman fees. Join today at ghuba.shop!"
Generate-Speech -text $ghCutText -outFile (Join-Path $ghDir "ghuba_voiceover_15s.wav") -rate 1

