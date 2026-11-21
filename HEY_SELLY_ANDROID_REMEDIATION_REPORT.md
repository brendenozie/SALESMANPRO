# HEY SELLY ANDROID REMEDIATION REPORT (PHASE 15 — PHASE 14)

## 1. Priority Remediation Matrix (P0 – P3)

### P0 — Critical Privacy, Resource Release & Loop Elimination
1. **Eliminated Continuous 300ms `SpeechRecognition` Restart Loop ([hooks/useMascotVoice.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/hooks/useMascotVoice.ts)):**
   - Removed `recognition.continuous = true` and the 300ms `onend` restart loop from `startLocalWakeWordStandby`.
   - On Android, wake-word standby now runs natively via `AndroidBridge.startNativeWakeWordStandby()` using Stage-1 local `AudioRecord` (16kHz Mono PCM-16) acoustic VAD with a 2,200ms verification cooldown and a 3-strike error circuit breaker.
   - On Web/Desktop, wake-word standby runs Stage-1 `LocalWakeWordStandbyController` (16kHz WebAudio `AnalyserNode` local VAD) and only triggers a single bounded `SpeechRecognition` verification burst on sustained human speech onset.
2. **Removed Conflicting React Re-Activation Loop ([components/ai/mascot/SalesmanProMascot.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/ai/mascot/SalesmanProMascot.tsx)):**
   - Removed the `useEffect` that watched `voice.lifecycleState === "IDLE" || voice.lifecycleState === "OFF"` and forced `voice.startListeningForWakeWord()` back open.
3. **Guaranteed Native Hardware Release ([scripts/NativeVoiceEngine.kt](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/scripts/NativeVoiceEngine.kt), [scripts/MainActivity.kt](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/scripts/MainActivity.kt)):**
   - `nativeVoiceEngine.releaseAllResources()` is called immediately on `onPause()`, `Intent.ACTION_SCREEN_OFF`, `PowerManager.ACTION_POWER_SAVE_MODE_CHANGED`, `onToggleMicrophone(false)`, `onLogout`, and `USER_DISABLE_MIC`.
   - `nativeVoiceEngine.shutdown()` is called on `onDestroy()`.
4. **Preserved Authenticated Tenant, Store, Role, Session & Credit Context ([contexts/MascotContext.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/contexts/MascotContext.tsx), [app/api/ai/mascot/chat/route.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/api/ai/mascot/chat/route.ts)):**
   - Voice transcripts flow through the exact same `sendMessage(transcript, true)` -> `POST /api/ai/mascot/chat` pipeline as text chat, preserving NextAuth session cookies, `companyId`, `storeSlug`, role capability boundaries, `AIAgentMemory` conversation history, human approval gates, and AI credit accounting.

### P1 — Native Wake-Word Detection, Command Capture, AI Response & Native TTS
1. **Implemented Native Android Voice Engine ([scripts/NativeVoiceEngine.kt](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/scripts/NativeVoiceEngine.kt)):**
   - **Stage 1 (`AudioRecord` 16kHz Mono PCM-16 Local VAD):** Attaches hardware `AcousticEchoCanceler`, `NoiseSuppressor`, and `AutomaticGainControl`; processes 512-sample (32ms) frames locally via RMS, ZCR, adaptive noise floor, and Goertzel speech-band spectral ratio (300–3400 Hz).
   - **Stage 2 (`android.speech.SpeechRecognizer`):** Evaluates `"Hey Selly"` (including phonetic variants `"Hey Sally"`, `"Hey Shelly"`, `"Hi Selly"`, `"Habari Selly"`) and captures spoken commands with live partial transcripts and structured error recovery.
   - **Stage 3 (`android.speech.tts.TextToSpeech`):** Speaks responses natively on Android with `AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK`, full microphone suspension during speech, and a 400ms post-speech echo tail guard.
2. **Added Android 11–16 (`targetSdk = 36`) Package Visibility Queries ([AndroidManifest.xml](file:///C:/Users/Brenden/AndroidStudioProjects/Salesmanpro/app/src/main/AndroidManifest.xml)):**
   - Added `<queries>` for `android.speech.RecognitionService`, `android.speech.action.RECOGNIZE_SPEECH`, and `android.intent.action.TTS_SERVICE`.
3. **Fixed Premature/Stuck `SPEAKING` State ([hooks/useMascotVoice.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/hooks/useMascotVoice.ts)):**
   - `SPEAKING_STARTED` is now dispatched **only** when playback genuinely starts (`TTS_STARTED`, `audio.onplay`, or `utterance.onstart`), and a duration-calibrated watchdog timer guarantees `SPEAKING` can never hang even if the OS interrupts an audio callback.

### P2 & P3 — UI Status Distinction, Error Recovery & Developer Diagnostics
1. **Live Native Android Voice Status Pill ([scripts/MainWebViewScreen.kt](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/scripts/MainWebViewScreen.kt)):**
   - Replaced the static `"🎙 Mic On"` pill with a real-time color-coded status indicator driven by `VOICE_STATE_CHANGED` (`🎙 Mic Off (Idle)`, `🟣 Standby: "Hey Selly"`, `🟢 Listening...`, `🔵 Transcribing...`, `🔵 Processing...`, `🟠 Approval Needed`, `🔊 Speaking...`, `⏸ Voice Paused`, `⚠️ Mic Permission Needed`).
2. **Speech Recognition Failure & Retry Banner ([components/ai/mascot/MascotChatPanel.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/ai/mascot/MascotChatPanel.tsx)):**
   - Displays a clear error banner when speech recognition fails (`no-speech`, `network`, `permission-denied`) with one-tap **[Retry Voice]** and **[Dismiss]** controls while keeping the text input immediately usable.
3. **Developer Voice Lifecycle Diagnostics Modal ([lib/ai/mascot/voiceDiagnostics.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/ai/mascot/voiceDiagnostics.ts), [components/ai/mascot/VoiceDiagnosticsModal.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/ai/mascot/VoiceDiagnosticsModal.tsx)):**
   - Exposes all 13 required Phase 11 indicators and a live correlation-ID event stream (`vact_...`).

---

## 2. Files Changed

| File | Summary of Changes |
| :--- | :--- |
| [AndroidManifest.xml](file:///C:/Users/Brenden/AndroidStudioProjects/Salesmanpro/app/src/main/AndroidManifest.xml) | Added Android 11–16 `<queries>` for `RecognitionService`, `RECOGNIZE_SPEECH`, and `TTS_SERVICE`. |
| [scripts/NativeVoiceEngine.kt](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/scripts/NativeVoiceEngine.kt) | New native Android voice engine (`AudioRecord` 16kHz local VAD, `SpeechRecognizer`, `TextToSpeech`, `AudioFocus`, echo guard, diagnostics). |
| [scripts/WebAppInterface.kt](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/scripts/WebAppInterface.kt) | Added `@JavascriptInterface` methods for native wake-word standby, command capture, native TTS, diagnostics, and `onVoiceStateChanged`. |
| [scripts/MainActivity.kt](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/scripts/MainActivity.kt) | Wired `NativeVoiceEngine` lifecycle (`onPause`, `onResume`, `onDestroy`, screen lock, Battery Saver, logout, ADB test intent hook). |
| [scripts/MainWebViewScreen.kt](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/scripts/MainWebViewScreen.kt) | Set `mediaPlaybackRequiresUserGesture = false` and replaced static mic pill with live state-machine status pill. |
| [lib/ai/mascot/voiceLifecycle.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/ai/mascot/voiceLifecycle.ts) | Expanded state machine to all 14 Phase 15 canonical states (`toPhase15CanonicalState`) and transitions. |
| [lib/ai/mascot/voiceDiagnostics.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/ai/mascot/voiceDiagnostics.ts) | New structured correlation logger and 13-indicator diagnostic snapshot registry. |
| [hooks/useMascotVoice.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/hooks/useMascotVoice.ts) | Integrated `AndroidBridge` native voice events, two-stage local VAD standby, echo-safe TTS, and correlation diagnostics. |
| [components/ai/mascot/SalesmanProMascot.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/ai/mascot/SalesmanProMascot.tsx) | Removed conflicting `useEffect` reactivation loop; wired approval/execution states into voice state machine. |
| [components/ai/mascot/MascotChatPanel.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/ai/mascot/MascotChatPanel.tsx) | Added voice error/retry banner and Developer Diagnostics button/modal. |
| [components/ai/mascot/VoiceDiagnosticsModal.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/ai/mascot/VoiceDiagnosticsModal.tsx) | New developer diagnostic modal showing live voice state, listener counts, correlation logs, and recovery actions. |
