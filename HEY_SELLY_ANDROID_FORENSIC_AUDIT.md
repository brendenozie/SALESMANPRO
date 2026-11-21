# HEY SELLY ANDROID FORENSIC AUDIT (PHASE 15 — PHASE 1)

## 1. Executive Summary

This forensic audit traces the **actual implemented code** of the SalesmanPro Android application (`C:\Users\Brenden\AndroidStudioProjects\Salesmanpro`) and the embedded Next.js AI Mascot web application (`c:\Users\Brenden\Desktop\SalesForce\SalesMan`) from the Android UI layer through audio capture, wake-word evaluation, AI request execution, and Text-to-Speech (TTS) output.

Prior to Phase 15 remediation, the Android app (`targetSdk = 36`, `minSdk = 24`) was a hybrid Jetpack Compose + `android.webkit.WebView` container (`MainWebViewScreen.kt`) that relied almost entirely on browser-side JavaScript Web Speech APIs (`window.webkitSpeechRecognition` and `window.speechSynthesis`) inside the Android WebView, with no native Android `AudioRecord`, `SpeechRecognizer`, or `TextToSpeech` implementation wired to `AndroidBridge`.

---

## 2. Subsystem-by-Subsystem Forensic Inventory

| Subsystem | Pre-Phase-15 Actual Implementation | Phase-15 Remediated Implementation |
| :--- | :--- | :--- |
| **Android Microphone Permissions** | `Manifest.permission.RECORD_AUDIO` & `MODIFY_AUDIO_SETTINGS` in `AndroidManifest.xml`; runtime permission requested via `ActivityResultContracts.RequestPermission()` in `MainActivity.kt` and bridged to `WebChromeClient.onPermissionRequest`. Missing Android 11+ `<queries>` for `RecognitionService` and `TTS_SERVICE`. | Added Android 11–16 (`targetSdk = 36`) `<queries>` declarations in `AndroidManifest.xml` for `android.speech.RecognitionService`, `android.speech.action.RECOGNIZE_SPEECH`, and `android.intent.action.TTS_SERVICE`. |
| **Android Foreground Services** | None declared (intentionally omitted due to Android 14–16 `FOREGROUND_SERVICE_MICROPHONE` background start restrictions). | Strictly foreground-only microphone lifecycle; immediately releases `AudioRecord` and `SpeechRecognizer` on `onPause()`, `ACTION_SCREEN_OFF`, and `ACTION_POWER_SAVE_MODE_CHANGED`. |
| **Wake-Word Detection** | `useMascotVoice.ts` called `localStandbyRef.current?.stop()` and attempted to run `new webkitSpeechRecognition()` with `continuous = true` and a 300ms `onend` restart loop inside WebView. | **Native Android (`NativeVoiceEngine.kt`)**: Stage-1 `AudioRecord` (16kHz Mono PCM-16) local acoustic VAD + Stage-2 on-demand `android.speech.SpeechRecognizer` burst on verified speech onset (`>= 5` consecutive speech frames, 2,200ms cooldown, 3-strike circuit breaker). **Web/Desktop**: Stage-1 `LocalWakeWordStandbyController` (16kHz WebAudio `AnalyserNode` local VAD) + bounded single-utterance phrase check. |
| **Audio Capture & `AudioRecord`** | No native `AudioRecord` existed in the Android project. WebView relied on `webkitSpeechRecognition`. | `NativeVoiceEngine.kt` uses `android.media.AudioRecord` (`MediaRecorder.AudioSource.VOICE_RECOGNITION`, `16000 Hz`, `CHANNEL_IN_MONO`, `ENCODING_PCM_16BIT`) with hardware `AcousticEchoCanceler`, `NoiseSuppressor`, and `AutomaticGainControl`. |
| **Speech Recognition** | Browser `window.webkitSpeechRecognition` inside Android `WebView` (unsupported or immediately errors out in Android System WebView). | Native `android.speech.SpeechRecognizer` on `Dispatchers.Main` via `AndroidBridge.startNativeCommandCapture()`, streaming `PARTIAL_TRANSCRIPT` and `FINAL_TRANSCRIPT` events to `useMascotVoice.ts`. |
| **Voice Activity Detection (VAD)** | `LocalAcousticVadProcessor` existed in `lib/ai/mascot/localWakeWordDetector.ts` but was bypassed (`localStandbyRef.current?.stop()`) by `startLocalWakeWordStandby` in `useMascotVoice.ts`. | Active in both native Kotlin (`NativeVoiceEngine.kt`) and WebAudio (`LocalWakeWordStandbyController`): RMS energy, adaptive noise floor, Zero-Crossing Rate (ZCR `0.015..0.42`), and Goertzel speech-band spectral ratio (`300–3400 Hz >= 0.42`). |
| **Audio Buffering & Preprocessing** | In-place 512-sample (`32ms` at `16kHz`) frame analysis. Zero disk persistence. | Hardware DSP (`AcousticEchoCanceler`, `NoiseSuppressor`, `AutomaticGainControl`) attached to `AudioRecord.audioSessionId`; 512-sample `ShortArray` analyzed in-place and immediately discarded. |
| **Mascot Voice State** | 11-state `VoiceLifecycleMachine`, undermined by a conflicting `useEffect` in `SalesmanProMascot.tsx` (lines 118–127) that re-triggered `startListeningForWakeWord()` whenever state entered `IDLE` or `OFF`. | Single authoritative 14-state Phase 15 `VoiceLifecycleMachine` (`lib/ai/mascot/voiceLifecycle.ts`); conflicting React `useEffect` removed from `SalesmanProMascot.tsx`; live state synchronized to the native Android floating pill (`MainWebViewScreen.kt`). |
| **AI Chat Request & Tool Execution** | `MascotContext.sendMessage()` -> `POST /api/ai/mascot/chat` -> `MascotContextResolver` -> `MascotTaskPlanner` -> `MascotActionEngine`. | Same authoritative pipeline with fast-circuit provider cooldowns (`groqProvider.ts`, `geminiProvider.ts`), in-flight hydration locks (`inFlightRequestsRef`), and 8-second duplicate-turn idempotency in `/api/ai/mascot/chat`. |
| **Text-to-Speech (TTS) & Audio Playback** | `POST /api/ai/mascot/tts` (returned `503` when OpenAI key was absent and Gemini hit `429`), falling back to `window.speechSynthesis` (non-functional in Android WebView), while `WebView` had `mediaPlaybackRequiresUserGesture = true` (default). | Native Android `android.speech.tts.TextToSpeech` via `AndroidBridge.speakNativeTts()` with `UtteranceProgressListener`, transient `AudioFocusRequest` (`AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK`), full microphone suspension during speech, 400ms echo tail guard, and `mediaPlaybackRequiresUserGesture = false` on `WebView`. |
| **Session Persistence** | `MascotConversationMemory` (`AIAgentMemory` in MongoDB) + `sessionStorage`/`localStorage` scoped by `companyId`. | Protected against scope-flip race conditions (`platform` -> `companyId`) and stale `refreshConversations()` closures during active voice/text turns. |

---

## 3. End-to-End Android Voice Architecture Data Flow

```mermaid
flowchart TD
    A["Android Hardware Mic (16kHz Mono PCM-16)"] --> B["NativeVoiceEngine.kt Stage-1 AudioRecord + Hardware AEC/NS/AGC"]
    B -->|"32ms Frame Goertzel + ZCR + Adaptive Noise Floor"| C{"Sustained Speech Onset (>=160ms)?"}
    C -->|"No (Silence / Noise)"| B
    C -->|"Yes (Cooldown >= 2200ms)"| D["Release AudioRecord & Start Stage-2 Native SpeechRecognizer"]
    D --> E{"Evaluate Wake Phrase ('Hey Selly')"}
    E -->|"Not Matched"| B
    E -->|"Matched"| F["Play Native Tone + Dispatch WAKE_WORD_DETECTED to WebView"]
    F --> G["VoiceLifecycleMachine -> ACTIVE_LISTENING (or Inline Command)"]
    G --> H["Native SpeechRecognizer Captures Command -> TRANSCRIBING"]
    H --> I["FINAL_TRANSCRIPT -> MascotContext.sendMessage(transcript, isVoice=true)"]
    I --> J["POST /api/ai/mascot/chat (Preserves User, Company, Store, Role, Credits)"]
    J --> K["MascotTaskPlanner + MascotActionEngine -> Response / Approval Card"]
    K --> L["Suspend Mic Capture + AndroidBridge.speakNativeTts() (AudioFocus + Echo Guard)"]
    L --> M["TTS_STARTED -> SPEAKING -> TTS_FINISHED (+400ms Echo Tail)"]
    M --> N["RETURNING_TO_STANDBY -> Stage-1 Local AudioRecord STANDBY"]
```
