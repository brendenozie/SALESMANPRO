Add-Type -AssemblyName System.Speech

# 1. SP 15s Cutdown
$spCutFile = "c:\Users\Brenden\Desktop\SalesForce\SalesmanPro-Marketing\10-Audio-Voiceovers\sp_voiceover_15s.wav"
$synth1 = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth1.Rate = 1
$synth1.Volume = 100
$synth1.SetOutputToWaveFile($spCutFile)
$synth1.Speak("Tired of slow checkouts and messy paper books? SalesmanPro gives you one tap checkout, instant M-Pesa payments, and automatic stock sync. Know your exact daily profits before you lock the doors. Upgrade today at salesmanpro.store.")
$synth1.Dispose()
Write-Host "Generated: $spCutFile"

# 2. Ghuba 32s Master
$ghMasterFile = "c:\Users\Brenden\Desktop\SalesForce\SalesMan\docs\creative-studio\ASSETS\ghuba\ghuba_voiceover_32s.wav"
$synth2 = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth2.Rate = 0
$synth2.Volume = 100
$synth2.SetOutputToWaveFile($ghMasterFile)
$synth2.Speak("Selling online should not mean spending your entire day typing check your DM! With Ghuba, list your products or services in under sixty seconds. Snap, price, and publish. Buyers discover verified local items, compare real prices, and find trusted services in their neighborhood. No middlemen. No hidden charges. Connect directly on WhatsApp and close the deal instantly. Join thousands of buyers and sellers today at ghuba.shop!")
$synth2.Dispose()
Write-Host "Generated: $ghMasterFile"

# 3. Ghuba 15s Cutdown
$ghCutFile = "c:\Users\Brenden\Desktop\SalesForce\SalesMan\docs\creative-studio\ASSETS\ghuba\ghuba_voiceover_15s.wav"
$synth3 = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth3.Rate = 1
$synth3.Volume = 100
$synth3.SetOutputToWaveFile($ghCutFile)
$synth3.Speak("Tired of answering a thousand Price in DM messages? With Ghuba, list what you sell in sixty seconds. Snap, price, and publish free. Buyers connect directly to your WhatsApp with zero middleman fees. Join today at ghuba.shop!")
$synth3.Dispose()
Write-Host "Generated: $ghCutFile"

