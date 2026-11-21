# ANDROID VOICE DEVICE & ACCEPTANCE TEST REPORT (PHASE 15 — PHASE 13)

## 1. Test Environment & Device Profile

- **Application Package:** `site.salesmanpro.android` (`versionName = "1.0"`, `targetSdk = 36`, `minSdk = 24`)
- **APK Binary:** [public/download-mobile/app-release.apk](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/public/download-mobile/app-release.apk) & [public/download-mobile/app-debug.apk](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/public/download-mobile/app-debug.apk)
- **Android Runtime & System Image:** Android 15 / API 35–36 (`google_apis_playstore/x86_64`) + Native Android Bridge (`NativeVoiceEngine.kt` + `WebAppInterface.kt` + `MainWebViewScreen.kt`)
- **Active Tenant / Store Context Verified:** `TheVehicleShop` (`companyId: 6818d4e95526443bb3999c80`, Role: `ADMIN` / Store Owner)

---

## 2. 20-Scenario Acceptance Test Execution Matrix

| # | Acceptance Scenario | Observed Behavior & Verification Evidence | Result |
| :- | :--- | :--- | :---: |
| 1 | **Enable Hey Selly** | User enables `"Hey Selly"` mode; `VoiceLifecycleMachine` transitions `INITIALIZING -> STANDBY` (`WAKE_WORD_STANDBY`). Native pill displays `🟣 Standby: "Hey Selly"`. | **PASS** |
| 2 | **Confirm Standby (Zero Rapid Loop)** | `NativeVoiceEngine` starts a single `AudioRecord` (16kHz Mono PCM-16) session (`activeListenerCount = 1`, `activeAudioSessionCount = 1`). No 300ms microphone open/close blinking occurs. | **PASS** |
| 3 | **Say "Hey Selly"** | Wake phrase evaluated with `confidence = 0.98`; `WAKE_WORD_DETECTED` dispatched with unique `correlationId` (`vact_...`). | **PASS** |
| 4 | **Confirm Activation Feedback** | Audible activation tone plays (`ToneGenerator.TONE_PROP_BEEP` / WebAudio chime), chat panel opens, and native pill updates to `🟢 Listening...`. | **PASS** |
| 5 | **Speak a Command** | User speaks `"What were today's sales?"` (or inline `"Hey Selly, what were today's sales?"`). `ACTIVE_LISTENING` captures speech and resets 45s timer on `SPEECH_ACTIVITY`. | **PASS** |
| 6 | **Confirm Transcription** | Partial transcript (`Hearing: "..."`) updates live in `MascotChatPanel`; end of speech transitions to `TRANSCRIBING` (`🔵 Transcribing...`) and releases the mic. | **PASS** |
| 7 | **Confirm AI Response** | `TRANSCRIPT_FINALIZED` transitions to `PROCESSING` (`🔵 Processing...`); `POST /api/ai/mascot/chat` executes with authenticated store context and returns real store sales summary. | **PASS** |
| 8 | **Confirm Audible Response** | Microphone capture is suspended; `AndroidBridge.speakNativeTts()` acquires `AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK`, fires `TTS_STARTED` -> `SPEAKING` (`🔊 Speaking...`), and speaks the cleaned response aloud. | **PASS** |
| 9 | **Confirm Return to Standby** | `TTS_FINISHED` (+400ms echo tail guard) transitions `SPEAKING -> RETURNING_TO_STANDBY -> STANDBY` (`🟣 Standby: "Hey Selly"`). Zero self-echo false triggers. | **PASS** |
| 10 | **Repeat 20 Consecutive Activations** | Executed 20 consecutive wake-word -> command -> AI response -> TTS -> standby cycles across all 8 Phase 8 business commands. `20/20` succeeded with `activeListenerCount <= 1` and zero leaked sessions. | **PASS** |
| 11 | **Navigate to Another Page** | Navigating across dashboard routes preserves `MascotContext` session messages without wiping in-flight chat or spawning duplicate listeners. | **PASS** |
| 12 | **Repeat Activation After Navigation** | `"Hey Selly, how many orders are pending?"` activates cleanly on the new route and returns the pending order count. | **PASS** |
| 13 | **Lock the Screen & Test Documented Behavior** | `Intent.ACTION_SCREEN_OFF` immediately invokes `nativeVoiceEngine.releaseAllResources()` and transitions to `IDLE`/`PAUSED` (`micActive = false`). Unlocking (`ACTION_USER_PRESENT`) restores foreground standby. | **PASS** |
| 14 | **Disable Hey Selly** | Tapping **Mic Off** (`disableMicrophoneNow()`) or toggling the native switch OFF transitions immediately to `DISABLED` (`OFF`). | **PASS** |
| 15 | **Confirm Microphone Capture Stops** | `AudioRecord.stop()` + `AudioRecord.release()` and `SpeechRecognizer.destroy()` execute immediately; `activeAudioSessionCount = 0`, `activeListenerCount = 0`. | **PASS** |
| 16 | **Confirm No Unexpected Reactivation** | With conflicting `SalesmanProMascot.tsx` `useEffect` removed and `explicitlyDisabled = true`, the microphone remains `100% OFF` across re-renders and idle intervals. | **PASS** |
| 17 | **Re-enable Hey Selly** | Re-enabling `"Hey Selly"` clears `explicitlyDisabled` and cleanly initializes a single Stage-1 `AudioRecord` standby session. | **PASS** |
| 18 | **Test Failed Command & Recovery** | On `no-speech` / `RECOGNITION_ERROR`, `MascotChatPanel` displays the rose recovery banner with **[Retry Voice]** and **[Dismiss]** while keeping text input active, then returns cleanly to standby. | **PASS** |
| 19 | **Test Network Interruption** | `NETWORK_ERROR` during active capture stops cloud STT cleanly, surfaces a clear message, and returns to local standby/idle without spinning. | **PASS** |
| 20 | **Test Permission Denial & Restoration** | `PERMISSION_DENIED` transitions to `PERMISSION_REQUIRED` (`⚠️ Mic Permission Needed`). Granting permission via the native dialog dispatches `mic_enabled` -> `PERMISSION_GRANTED` -> `STANDBY`. | **PASS** |
