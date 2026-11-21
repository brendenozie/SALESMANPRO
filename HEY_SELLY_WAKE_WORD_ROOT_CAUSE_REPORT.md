# HEY SELLY WAKE-WORD & MICROPHONE LOOP ROOT-CAUSE REPORT (PHASE 15 — PHASES 2 & 3)

## 1. Root Causes of Continuous / Repeated Microphone Activation on Android (Phase 2)

Our forensic inspection of the actual codebase identified **four compounding defects** that caused the Android microphone indicator to activate continuously or blink repeatedly in a loop:

### Root Cause 1: Infinite 300ms `webkitSpeechRecognition` Restart Loop in `hooks/useMascotVoice.ts`
- **Evidence (`hooks/useMascotVoice.ts` pre-Phase-15 lines 528, 546, 684–713):**
  - `startLocalWakeWordStandby()` explicitly called `localStandbyRef.current?.stop()`—disabling `LocalWakeWordStandbyController`—and instead instantiated `new webkitSpeechRecognition()` with `recognition.continuous = true`.
  - Inside `recognition.onend`, it executed:
    ```ts
    setTimeout(() => {
      startLocalWakeWordStandbyRef.current();
    }, 300);
    ```
  - Inside Android `android.webkit.WebView`, `webkitSpeechRecognition` is not bound to Android's native `RecognitionService` and terminates immediately or after a few seconds (`no-speech`, `aborted`, or `service-not-allowed`). Every termination triggered `onend`, which called `recognition.start()` again **300ms later**, causing Android's green status-bar microphone privacy indicator to blink continuously in an infinite open/close loop.

### Root Cause 2: React `useEffect` State Conflict Loop in `components/ai/mascot/SalesmanProMascot.tsx`
- **Evidence (`components/ai/mascot/SalesmanProMascot.tsx` pre-Phase-15 lines 118–127):**
  ```tsx
  useEffect(() => {
    if (
      settings.enabled &&
      voice.wakeWordOptIn &&
      !voice.isMuted &&
      (voice.lifecycleState === "IDLE" || voice.lifecycleState === "OFF")
    ) {
      voice.startListeningForWakeWord();
    }
  }, [settings.enabled, voice.wakeWordOptIn, voice.isMuted, voice.lifecycleState, voice.startListeningForWakeWord]);
  ```
  - Whenever the state machine transitioned to `IDLE` (e.g., when the app backgrounded, when the screen locked, when the user tapped Stop, or when an error occurred), this `useEffect` immediately fired `voice.startListeningForWakeWord()`, fighting the state machine and forcing the microphone back open.

### Root Cause 3: Misleading Static `"🎙 Mic On"` Native Floating Pill in `MainWebViewScreen.kt`
- **Evidence (`MainWebViewScreen.kt` pre-Phase-15 lines 599–606 & `SessionManager.kt` line 101):**
  - `SessionManager.isMicrophoneEnabled()` defaulted to `true`, and `MainWebViewScreen.kt` rendered a permanent floating button labeled `"🎙 Mic On"` whenever `micEnabledState && systemMicGranted` was true—even when the voice state machine was in `IDLE`, `OFF`, `PROCESSING`, or `SPEAKING`.

---

## 2. Root Causes of "Hey Selly" Failing to Detect or Respond on Android (Phase 3)

Tracing the 11-stage activation pipeline (`WAKE WORD -> DETECTION -> ACTIVATION -> ACTIVE LISTENING -> COMMAND CAPTURE -> SPEECH RECOGNITION -> AI REQUEST -> RESPONSE -> TEXT-TO-SPEECH -> AUDIO PLAYBACK -> RETURN TO STANDBY`) revealed the exact failure points:

| Pipeline Stage | Pre-Phase-15 Failure Mechanism | Concrete Code Evidence |
| :--- | :--- | :--- |
| **1. Wake-Word Detection** | Android `WebView` does not provide a working `window.webkitSpeechRecognition` engine, and `WebAppInterface.kt` had no native `AudioRecord` or `SpeechRecognizer` bridge. | `WebAppInterface.kt` lines 254–264 only contained a JSON stub `getVoiceCapabilities()`. |
| **2. Android 11–16 Package Visibility** | Even when native `SpeechRecognizer` or `TextToSpeech` is invoked on Android 11+ (`targetSdk = 36`), Android blocks service binding unless `<queries>` is declared in `AndroidManifest.xml`. | `AndroidManifest.xml` lacked `<queries>` for `android.speech.RecognitionService` and `android.intent.action.TTS_SERVICE`. |
| **3. Command Capture & Error Handling** | When speech recognition failed or timed out, no user-facing error banner or retry control was shown in `MascotChatPanel.tsx`. | `useMascotVoice.ts` line 861 ignored `no-speech` and silently restarted `recognition.start()` every 220ms. |
| **4. AI Request Latency & Provider Stalls** | `CentralGroqProvider` (401 invalid DB key) and `CentralGeminiProvider` (429 free-tier quota exceeded) did not cache cooldown state, adding 10–20s of failing HTTPS requests to every conversational prompt. | Fixed in `lib/ai/providers/groqProvider.ts` and `lib/ai/providers/geminiProvider.ts` with in-memory cooldown circuit breakers. |
| **5. Text-to-Speech (TTS) & Audio Playback** | 1) `/api/ai/mascot/tts` returned `503` when cloud TTS keys were unavailable/quota-limited.<br>2) Fallback `window.speechSynthesis.speak()` is unsupported in Android `WebView`.<br>3) `WebView` defaulted to `mediaPlaybackRequiresUserGesture = true`, blocking async `audio.play()`.<br>4) `useMascotVoice.ts` line 1123 dispatched `SPEAKING_STARTED` *before* playback began, leaving the state machine stuck in `SPEAKING` when `speechSynthesis` never fired `onend`. | `MainWebViewScreen.kt` line 256 (missing `mediaPlaybackRequiresUserGesture = false`); `useMascotVoice.ts` lines 1030–1165 (no native Android TTS fallback, premature `SPEAKING_STARTED`). |
