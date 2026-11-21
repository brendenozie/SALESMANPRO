# ANDROID VOICE STATE MACHINE SPECIFICATION (PHASE 15 — PHASE 4)

## 1. Single Authoritative Voice Lifecycle Architecture

All voice activation across Android, Desktop, and Web is governed by a **single authoritative state machine**: `VoiceLifecycleMachine` in [lib/ai/mascot/voiceLifecycle.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/lib/ai/mascot/voiceLifecycle.ts).

- **No competing React effects:** The conflicting `useEffect` in [SalesmanProMascot.tsx](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/components/ai/mascot/SalesmanProMascot.tsx) that previously called `startListeningForWakeWord()` on `IDLE`/`OFF` has been permanently removed.
- **Single-instance hardware locks:** Both [NativeVoiceEngine.kt](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/scripts/NativeVoiceEngine.kt) (`isStandbyVadRunning`, `isWakeVerifyRunning`, `isCommandCaptureRunning`, `isTtsSpeaking`) and [useMascotVoice.ts](file:///c:/Users/Brenden/Desktop/SalesForce/SalesMan/hooks/useMascotVoice.ts) enforce at most **1 active listener** and **1 active audio session** at any point in time (`activeListenerCount <= 1`, `activeAudioSessionCount <= 1`).

---

## 2. Canonical 14 Phase 15 States

| # | Canonical Phase 15 State | Mic Capture Active? | Native Android Floating Pill | Description |
| :- | :--- | :---: | :--- | :--- |
| 1 | `DISABLED` (`OFF`) | No | `🎙 Mic Disabled` / `🎙 Mic Off (Idle)` | Voice activation explicitly disabled by user; zero audio capture. |
| 2 | `PERMISSION_REQUIRED` (`PERMISSION_DENIED`) | No | `⚠️ Mic Permission Needed` | `RECORD_AUDIO` permission required or denied. |
| 3 | `INITIALIZING` | No | `🎙 Initializing...` | Verifying hardware capabilities and permissions before standby. |
| 4 | `STANDBY` (`WAKE_WORD_STANDBY` / `IDLE`) | Stage-1 Local VAD only (when `HEY_SELLY` mode active) | `🟣 Standby: "Hey Selly"` (or `🎙 Mic Off (Idle)` in PTT mode) | Low-power local 16kHz `AudioRecord` / WebAudio VAD monitoring for speech onset; zero cloud streaming. |
| 5 | `WAKE_WORD_DETECTED` | Handing off to Command Capture | `🟢 Listening...` | `"Hey Selly"` verified; plays confirmation tone and opens chat panel. |
| 6 | `ACTIVE_LISTENING` (`CONTINUOUS_CONVERSATION`) | Yes (Command STT) | `🟢 Listening...` | Capturing user voice command with 45s inactivity timer. |
| 7 | `TRANSCRIBING` | No (Released) | `🔵 Transcribing...` | Speech ended; finalizing command transcription. |
| 8 | `PROCESSING` | No | `🔵 Processing...` | Submitting command to `/api/ai/mascot/chat` and resolving intent. |
| 9 | `EXECUTING_ACTION` | No | `🔵 Processing...` | Executing authorized store capability or tool. |
| 10 | `WAITING_FOR_APPROVAL` | No | `🟠 Approval Needed` | Action requires Human-in-the-Loop confirmation (`ActionCard`). |
| 11 | `SPEAKING` | No (Suspended + Echo Guard) | `🔊 Speaking...` | Audio playback genuinely active (`TTS_STARTED` / `onplay` / `onstart`). |
| 12 | `RETURNING_TO_STANDBY` | No (Released) | `🎙 Mic Off (Idle)` | Post-turn / post-timeout transition back to `STANDBY`. |
| 13 | `ERROR` (`UNAVAILABLE`) | No | `⚠️ Voice Unavailable` | Hardware or speech service unavailable; surfaces retry & text input. |
| 14 | `PAUSED` | No (Released) | `⏸ Voice Paused` | Paused due to app backgrounding, screen lock, or Battery Saver. |

---

## 3. State Transition Graph

```mermaid
stateDiagram-v2
    [*] --> DISABLED
    DISABLED --> INITIALIZING : INITIALIZING_STARTED / USER_ENABLE_VOICE
    INITIALIZING --> PERMISSION_REQUIRED : PERMISSION_DENIED
    INITIALIZING --> ERROR : DEVICE_UNAVAILABLE
    INITIALIZING --> STANDBY : INITIALIZE (Granted)

    PERMISSION_REQUIRED --> STANDBY : PERMISSION_GRANTED

    STANDBY --> WAKE_WORD_DETECTED : WAKE_WORD_DETECTED ("Hey Selly")
    STANDBY --> ACTIVE_LISTENING : USER_TAP_MIC (Push-to-Talk)
    STANDBY --> PAUSED : APP_BACKGROUNDED / SCREEN_LOCKED / BATTERY_SAVER_ON
    STANDBY --> DISABLED : USER_DISABLE_MIC

    PAUSED --> STANDBY : APP_FOREGROUNDED / SCREEN_UNLOCKED / BATTERY_SAVER_OFF

    WAKE_WORD_DETECTED --> ACTIVE_LISTENING : WAKE_WORD_CONFIRMED
    WAKE_WORD_DETECTED --> TRANSCRIBING : Inline Command Captured

    ACTIVE_LISTENING --> TRANSCRIBING : TRANSCRIBING_STARTED (Speech End)
    ACTIVE_LISTENING --> RETURNING_TO_STANDBY : INACTIVITY_TIMEOUT (45s) / RECOGNITION_ERROR

    TRANSCRIBING --> PROCESSING : TRANSCRIPT_FINALIZED
    TRANSCRIBING --> RETURNING_TO_STANDBY : RECOGNITION_ERROR

    PROCESSING --> EXECUTING_ACTION : EXECUTING_ACTION_STARTED
    PROCESSING --> WAITING_FOR_APPROVAL : WAITING_FOR_APPROVAL_STARTED
    PROCESSING --> SPEAKING : SPEAKING_STARTED (Playback Active)
    PROCESSING --> RETURNING_TO_STANDBY : PROCESSING_COMPLETE (Muted / Text Only)

    EXECUTING_ACTION --> WAITING_FOR_APPROVAL : WAITING_FOR_APPROVAL_STARTED
    EXECUTING_ACTION --> SPEAKING : SPEAKING_STARTED
    EXECUTING_ACTION --> RETURNING_TO_STANDBY : PROCESSING_COMPLETE

    WAITING_FOR_APPROVAL --> SPEAKING : SPEAKING_STARTED
    WAITING_FOR_APPROVAL --> RETURNING_TO_STANDBY : PROCESSING_COMPLETE

    SPEAKING --> ACTIVE_LISTENING : BARGE_IN
    SPEAKING --> RETURNING_TO_STANDBY : SPEAKING_FINISHED (+400ms Echo Guard)

    RETURNING_TO_STANDBY --> STANDBY : STANDBY_TRANSITION_COMPLETE
```
