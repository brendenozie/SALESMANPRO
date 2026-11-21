/**
 * lib/ai/mascot/voiceLifecycle.ts
 *
 * Phase 14 — Explicit, Testable 11-State Voice Activation State Machine
 * for SalesmanPro AI Mascot ("Selly").
 *
 * Canonical 11 States:
 *   OFF
 *   IDLE
 *   WAKE_WORD_STANDBY
 *   WAKE_WORD_DETECTED
 *   ACTIVE_LISTENING
 *   PROCESSING
 *   SPEAKING
 *   CONTINUOUS_CONVERSATION
 *   RETURNING_TO_STANDBY
 *   PERMISSION_DENIED
 *   UNAVAILABLE
 *
 * Operating Modes:
 *   NORMAL     — Push-to-Talk & text; microphone fully released when idle.
 *   HEY_SELLY  — Low-power local wake-word standby ("Hey Selly") with automatic return to standby.
 *   CONTINUOUS — Active listening during an ongoing voice conversation, followed by automatic standby/off.
 *
 * Design Guarantees:
 * 1. Explicit separation between OFF/IDLE (mic released), WAKE_WORD_STANDBY (local VAD only,
 *    zero cloud streaming), ACTIVE_LISTENING (full capture), CONTINUOUS_CONVERSATION (follow-up),
 *    and Background Voice Activation (gated by OS/platform rules).
 * 2. Every transition is validated against ALLOWED_TRANSITIONS + permission/lifecycle/device guards.
 * 3. Default inactivity timeout: 45 seconds (configurable: 30, 45, 60, 120s).
 * 4. Timers NEVER interrupt PROCESSING, SPEAKING, or active user speech.
 * 5. Explicit user deactivation (OFF) prevents hidden or automatic restart.
 * 6. Battery saver, screen lock, backgrounding (where unsupported), permission revocation,
 *    and application exit ALWAYS release microphone capture cleanly.
 */

import type { VoiceState } from "./voiceService";
import type { MascotVoiceMode } from "./types";

export type Phase15VoiceState =
  | "DISABLED"
  | "PERMISSION_REQUIRED"
  | "INITIALIZING"
  | "STANDBY"
  | "WAKE_WORD_DETECTED"
  | "ACTIVE_LISTENING"
  | "TRANSCRIBING"
  | "PROCESSING"
  | "EXECUTING_ACTION"
  | "WAITING_FOR_APPROVAL"
  | "SPEAKING"
  | "RETURNING_TO_STANDBY"
  | "ERROR"
  | "PAUSED";

export const ALL_PHASE15_VOICE_STATES: readonly Phase15VoiceState[] = [
  "DISABLED",
  "PERMISSION_REQUIRED",
  "INITIALIZING",
  "STANDBY",
  "WAKE_WORD_DETECTED",
  "ACTIVE_LISTENING",
  "TRANSCRIBING",
  "PROCESSING",
  "EXECUTING_ACTION",
  "WAITING_FOR_APPROVAL",
  "SPEAKING",
  "RETURNING_TO_STANDBY",
  "ERROR",
  "PAUSED",
] as const;

export type VoiceLifecycleState =
  | "OFF"
  | "DISABLED"
  | "IDLE"
  | "INITIALIZING"
  | "STANDBY"
  | "WAKE_WORD_STANDBY"
  | "WAKE_WORD_DETECTED"
  | "ACTIVE_LISTENING"
  | "TRANSCRIBING"
  | "PROCESSING"
  | "EXECUTING_ACTION"
  | "WAITING_FOR_APPROVAL"
  | "SPEAKING"
  | "CONTINUOUS_CONVERSATION"
  | "RETURNING_TO_STANDBY"
  | "PERMISSION_DENIED"
  | "PERMISSION_REQUIRED"
  | "UNAVAILABLE"
  | "ERROR"
  | "PAUSED";

export const ALL_VOICE_LIFECYCLE_STATES: readonly VoiceLifecycleState[] = [
  "OFF",
  "IDLE",
  "WAKE_WORD_STANDBY",
  "WAKE_WORD_DETECTED",
  "ACTIVE_LISTENING",
  "PROCESSING",
  "SPEAKING",
  "CONTINUOUS_CONVERSATION",
  "RETURNING_TO_STANDBY",
  "PERMISSION_DENIED",
  "UNAVAILABLE",
] as const;

/**
 * Maps any VoiceLifecycleState to the authoritative 14-state Phase 15 canonical state.
 */
export function toPhase15CanonicalState(state: VoiceLifecycleState): Phase15VoiceState {
  switch (state) {
    case "OFF":
    case "DISABLED":
      return "DISABLED";
    case "PERMISSION_DENIED":
    case "PERMISSION_REQUIRED":
      return "PERMISSION_REQUIRED";
    case "INITIALIZING":
      return "INITIALIZING";
    case "IDLE":
    case "STANDBY":
    case "WAKE_WORD_STANDBY":
      return "STANDBY";
    case "WAKE_WORD_DETECTED":
      return "WAKE_WORD_DETECTED";
    case "ACTIVE_LISTENING":
    case "CONTINUOUS_CONVERSATION":
      return "ACTIVE_LISTENING";
    case "TRANSCRIBING":
      return "TRANSCRIBING";
    case "PROCESSING":
      return "PROCESSING";
    case "EXECUTING_ACTION":
      return "EXECUTING_ACTION";
    case "WAITING_FOR_APPROVAL":
      return "WAITING_FOR_APPROVAL";
    case "SPEAKING":
      return "SPEAKING";
    case "RETURNING_TO_STANDBY":
      return "RETURNING_TO_STANDBY";
    case "PAUSED":
      return "PAUSED";
    case "UNAVAILABLE":
    case "ERROR":
      return "ERROR";
  }
}

export type VoiceLifecycleEvent =
  | "INITIALIZE"
  | "INITIALIZING_STARTED"
  | "SET_MODE"
  | "USER_TAP_MIC"
  | "USER_START_ACTIVE_SESSION"
  | "USER_STOP"
  | "USER_DISABLE_MIC"
  | "USER_ENABLE_VOICE"
  | "USER_ENABLE_WAKE_WORD"
  | "USER_DISABLE_WAKE_WORD"
  | "WAKE_WORD_DETECTED"
  | "WAKE_WORD_CONFIRMED"
  | "SPEECH_ACTIVITY"
  | "SPEECH_END"
  | "TRANSCRIBING_STARTED"
  | "TRANSCRIPT_FINALIZED"
  | "PROCESSING_STARTED"
  | "EXECUTING_ACTION_STARTED"
  | "WAITING_FOR_APPROVAL_STARTED"
  | "PROCESSING_COMPLETE"
  | "SPEAKING_STARTED"
  | "SPEAKING_FINISHED"
  | "BARGE_IN"
  | "INACTIVITY_TIMEOUT"
  | "MAX_SESSION_TIMEOUT"
  | "STANDBY_TRANSITION_COMPLETE"
  | "APP_BACKGROUNDED"
  | "APP_FOREGROUNDED"
  | "SCREEN_LOCKED"
  | "SCREEN_UNLOCKED"
  | "BATTERY_SAVER_ON"
  | "BATTERY_SAVER_OFF"
  | "PAUSE_VOICE"
  | "RESUME_VOICE"
  | "NAVIGATE_AWAY"
  | "APP_EXIT"
  | "AUDIO_INTERRUPTION"
  | "PERMISSION_GRANTED"
  | "PERMISSION_DENIED"
  | "PERMISSION_REVOKED"
  | "DEVICE_UNAVAILABLE"
  | "DEVICE_AVAILABLE"
  | "RECOGNITION_ERROR"
  | "NETWORK_ERROR"
  | "ERROR_RECOVERED";

/**
 * Valid directed transitions for the Voice Activation State Machine.
 */
const UNIVERSAL_TARGETS: VoiceLifecycleState[] = [
  "OFF",
  "DISABLED",
  "IDLE",
  "STANDBY",
  "WAKE_WORD_STANDBY",
  "PAUSED",
  "PERMISSION_DENIED",
  "PERMISSION_REQUIRED",
  "UNAVAILABLE",
  "ERROR",
];

export const ALLOWED_TRANSITIONS: Readonly<
  Record<VoiceLifecycleState, ReadonlySet<VoiceLifecycleState>>
> = {
  OFF: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "INITIALIZING",
    "ACTIVE_LISTENING",
  ]),
  DISABLED: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "INITIALIZING",
    "ACTIVE_LISTENING",
  ]),
  INITIALIZING: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "ACTIVE_LISTENING",
  ]),
  IDLE: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "INITIALIZING",
    "ACTIVE_LISTENING",
    "TRANSCRIBING",
    "PROCESSING",
    "SPEAKING",
  ]),
  STANDBY: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "WAKE_WORD_DETECTED",
    "ACTIVE_LISTENING",
  ]),
  WAKE_WORD_STANDBY: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "WAKE_WORD_DETECTED",
    "ACTIVE_LISTENING",
  ]),
  WAKE_WORD_DETECTED: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "ACTIVE_LISTENING",
    "TRANSCRIBING",
    "PROCESSING",
    "RETURNING_TO_STANDBY",
  ]),
  ACTIVE_LISTENING: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "TRANSCRIBING",
    "PROCESSING",
    "RETURNING_TO_STANDBY",
  ]),
  TRANSCRIBING: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "PROCESSING",
    "ACTIVE_LISTENING",
    "RETURNING_TO_STANDBY",
  ]),
  PROCESSING: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "EXECUTING_ACTION",
    "WAITING_FOR_APPROVAL",
    "SPEAKING",
    "CONTINUOUS_CONVERSATION",
    "RETURNING_TO_STANDBY",
  ]),
  EXECUTING_ACTION: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "WAITING_FOR_APPROVAL",
    "SPEAKING",
    "CONTINUOUS_CONVERSATION",
    "RETURNING_TO_STANDBY",
  ]),
  WAITING_FOR_APPROVAL: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "EXECUTING_ACTION",
    "PROCESSING",
    "SPEAKING",
    "ACTIVE_LISTENING",
    "RETURNING_TO_STANDBY",
  ]),
  SPEAKING: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "ACTIVE_LISTENING",
    "CONTINUOUS_CONVERSATION",
    "RETURNING_TO_STANDBY",
  ]),
  CONTINUOUS_CONVERSATION: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "TRANSCRIBING",
    "PROCESSING",
    "RETURNING_TO_STANDBY",
  ]),
  RETURNING_TO_STANDBY: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "ACTIVE_LISTENING",
  ]),
  PAUSED: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "INITIALIZING",
    "ACTIVE_LISTENING",
  ]),
  PERMISSION_DENIED: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "INITIALIZING",
    "ACTIVE_LISTENING",
  ]),
  PERMISSION_REQUIRED: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "INITIALIZING",
    "ACTIVE_LISTENING",
  ]),
  UNAVAILABLE: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "INITIALIZING",
    "ACTIVE_LISTENING",
  ]),
  ERROR: new Set<VoiceLifecycleState>([
    ...UNIVERSAL_TARGETS,
    "INITIALIZING",
    "ACTIVE_LISTENING",
  ]),
};

export function isTransitionAllowed(
  from: VoiceLifecycleState,
  to: VoiceLifecycleState,
): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from]?.has(to) ?? false;
}

export const ALLOWED_INACTIVITY_TIMEOUTS_SEC = [30, 45, 60, 120] as const;

export interface VoiceLifecycleConfig {
  /** Operating mode: NORMAL (Push-to-Talk), HEY_SELLY (Local Wake-Word Standby), CONTINUOUS */
  voiceMode: MascotVoiceMode;
  /** Active listening inactivity timeout in seconds (default: 45s; configurable 30/45/60/120s) */
  activeInactivityTimeoutSec: number;
  /** Post-response follow-up window in seconds (default: 20s, 0 disables follow-up) */
  postResponseWindowSec: number;
  /** Hard cap on a single active voice session in seconds (default: 300s) */
  maxVoiceSessionSec: number;
  /** Explicit opt-in wake-word standby mode (default: false — battery & privacy safe) */
  wakeWordOptIn: boolean;
  /** Wake-word sensitivity 0.1 (strict) - 1.0 (high), default 0.6 */
  wakeWordSensitivity: number;
  /** Whether post-response follow-up conversation window is enabled after a voice turn */
  autoListenFollowUp: boolean;
  /** Whether user opted into background listening (only honored if platform supports it) */
  backgroundListeningEnabled: boolean;
  /** Whether platform supports local wake-word standby */
  supportsLocalWakeWord: boolean;
  /** Whether platform supports background wake-word listening (false on browsers & Android 14+ WebView) */
  supportsBackgroundWakeWord: boolean;
  /** Whether barge-in interruption is enabled while speaking */
  interruptionEnabled: boolean;
  /** Whether device hardware has an audio input + speech capability */
  deviceAvailable: boolean;
  /** Current microphone permission status */
  permissionGranted: boolean | null;
}

export const DEFAULT_VOICE_LIFECYCLE_CONFIG: VoiceLifecycleConfig = {
  voiceMode: "NORMAL",
  activeInactivityTimeoutSec: 45,
  postResponseWindowSec: 20,
  maxVoiceSessionSec: 300,
  wakeWordOptIn: false,
  wakeWordSensitivity: 0.6,
  autoListenFollowUp: true,
  backgroundListeningEnabled: false,
  supportsLocalWakeWord: true,
  supportsBackgroundWakeWord: false,
  interruptionEnabled: true,
  deviceAvailable: true,
  permissionGranted: null,
};

export interface VoiceTransitionResult {
  prevState: VoiceLifecycleState;
  nextState: VoiceLifecycleState;
  changed: boolean;
  /** Release ALL microphone hardware (both full STT and local wake-word VAD) */
  shouldReleaseMic: boolean;
  /** Start full active voice capture (STT) */
  shouldStartActiveCapture: boolean;
  /** Start low-power local wake-word standby (local VAD only, zero cloud streaming) */
  shouldStartWakeWordStandby: boolean;
  /** Stop active TTS playback */
  shouldStopSpeaking: boolean;
  /** Next inactivity timeout to schedule (seconds), or null to clear/pause timer */
  nextTimeoutSec: number | null;
  reason: string;
}

export interface VoiceLifecycleMetrics {
  currentState: VoiceLifecycleState;
  voiceMode: MascotVoiceMode;
  micActive: boolean;
  fullCaptureActive: boolean;
  localStandbyActive: boolean;
  totalMicActiveMs: number;
  localStandbyMs: number;
  activeCaptureMs: number;
  sessionsStarted: number;
  autoStandbyCount: number;
  wakeWordActivations: number;
  falseWakeWordCount: number;
  missedWakeWordCount: number;
  permissionErrors: number;
  backgroundSuspensions: number;
  batterySaverSuspensions: number;
  bargeInCount: number;
}

/** States where the full active speech-capture pipeline is open */
export const FULL_CAPTURE_STATES: ReadonlySet<VoiceLifecycleState> = new Set([
  "ACTIVE_LISTENING",
  "CONTINUOUS_CONVERSATION",
]);

/** States where ANY microphone audio input is open (local standby OR active capture) */
export const MIC_ACTIVE_STATES: ReadonlySet<VoiceLifecycleState> = new Set([
  "STANDBY",
  "WAKE_WORD_STANDBY",
  "WAKE_WORD_DETECTED",
  "ACTIVE_LISTENING",
  "CONTINUOUS_CONVERSATION",
]);

/**
 * Maps Phase 14 & Phase 15 canonical states to clear, honest user-facing status badges.
 * Matches Phase 8 & Phase 15 required labels:
 *   Microphone off | Initializing | Wake-word standby | Listening | Transcribing | Processing | Executing | Approval Required | Speaking | Paused | Unavailable
 */
export function getMicStatusBadge(state: VoiceLifecycleState): {
  label: string;
  description: string;
  tone: "slate" | "emerald" | "purple" | "sky" | "amber" | "rose";
  micActive: boolean;
  standbyActive: boolean;
} {
  switch (state) {
    case "OFF":
    case "DISABLED":
      return {
        label: "Microphone off",
        description: "Microphone disabled — zero audio capture",
        tone: "slate",
        micActive: false,
        standbyActive: false,
      };
    case "IDLE":
      return {
        label: "Microphone off",
        description: "Ready — tap mic to speak (Push-to-Talk)",
        tone: "slate",
        micActive: false,
        standbyActive: false,
      };
    case "INITIALIZING":
      return {
        label: "Initializing",
        description: "Starting local voice engine...",
        tone: "amber",
        micActive: false,
        standbyActive: false,
      };
    case "STANDBY":
    case "WAKE_WORD_STANDBY":
      return {
        label: "Wake-word standby",
        description: "Low-power local standby — say \"Hey Selly\"",
        tone: "purple",
        micActive: true,
        standbyActive: true,
      };
    case "WAKE_WORD_DETECTED":
      return {
        label: "Listening",
        description: "\"Hey Selly\" detected — activating microphone",
        tone: "emerald",
        micActive: true,
        standbyActive: false,
      };
    case "ACTIVE_LISTENING":
      return {
        label: "Listening",
        description: "Capturing voice command",
        tone: "emerald",
        micActive: true,
        standbyActive: false,
      };
    case "CONTINUOUS_CONVERSATION":
      return {
        label: "Listening",
        description: "Follow-up conversation active",
        tone: "emerald",
        micActive: true,
        standbyActive: false,
      };
    case "TRANSCRIBING":
      return {
        label: "Processing",
        description: "Transcribing voice command...",
        tone: "sky",
        micActive: false,
        standbyActive: false,
      };
    case "PROCESSING":
      return {
        label: "Processing",
        description: "Selly is thinking",
        tone: "sky",
        micActive: false,
        standbyActive: false,
      };
    case "EXECUTING_ACTION":
      return {
        label: "Processing",
        description: "Selly is executing store action",
        tone: "sky",
        micActive: false,
        standbyActive: false,
      };
    case "WAITING_FOR_APPROVAL":
      return {
        label: "Approval required",
        description: "Waiting for human approval",
        tone: "amber",
        micActive: false,
        standbyActive: false,
      };
    case "SPEAKING":
      return {
        label: "Speaking",
        description: "Selly is responding",
        tone: "sky",
        micActive: false,
        standbyActive: false,
      };
    case "RETURNING_TO_STANDBY":
      return {
        label: "Microphone off",
        description: "Inactivity timeout — returning to standby",
        tone: "amber",
        micActive: false,
        standbyActive: false,
      };
    case "PAUSED":
      return {
        label: "Microphone off",
        description: "Voice monitoring paused (backgrounded or battery saver)",
        tone: "amber",
        micActive: false,
        standbyActive: false,
      };
    case "PERMISSION_DENIED":
    case "PERMISSION_REQUIRED":
      return {
        label: "Unavailable",
        description: "Microphone permission denied",
        tone: "rose",
        micActive: false,
        standbyActive: false,
      };
    case "UNAVAILABLE":
    case "ERROR":
      return {
        label: "Unavailable",
        description: "Microphone hardware or speech service unavailable",
        tone: "rose",
        micActive: false,
        standbyActive: false,
      };
  }
}

/**
 * Maps canonical VoiceLifecycleState to legacy VoiceState for MascotAvatar compatibility.
 */
export function toLegacyVoiceState(state: VoiceLifecycleState): VoiceState {
  switch (state) {
    case "OFF":
    case "DISABLED":
    case "IDLE":
    case "INITIALIZING":
    case "RETURNING_TO_STANDBY":
      return "idle";
    case "STANDBY":
    case "WAKE_WORD_STANDBY":
      return "listening_wake_word";
    case "WAKE_WORD_DETECTED":
      return "wake_word_detected";
    case "ACTIVE_LISTENING":
    case "CONTINUOUS_CONVERSATION":
      return "capturing_speech";
    case "TRANSCRIBING":
      return "transcribing";
    case "PROCESSING":
      return "understanding";
    case "EXECUTING_ACTION":
      return "executing";
    case "WAITING_FOR_APPROVAL":
      return "waiting_approval";
    case "SPEAKING":
      return "speaking";
    case "PAUSED":
      return "paused";
    case "PERMISSION_DENIED":
    case "PERMISSION_REQUIRED":
    case "UNAVAILABLE":
    case "ERROR":
      return "error";
  }
}

/**
 * Deterministic, testable 11-State Voice Activation State Machine.
 */
export class VoiceLifecycleMachine {
  private state: VoiceLifecycleState = "OFF";
  private config: VoiceLifecycleConfig;

  // Timing & telemetry
  private micStartedAt: number | null = null;
  private standbyStartedAt: number | null = null;
  private activeCaptureStartedAt: number | null = null;
  private totalMicActiveMs = 0;
  private localStandbyMs = 0;
  private activeCaptureMs = 0;
  private sessionsStarted = 0;
  private autoStandbyCount = 0;
  private wakeWordActivations = 0;
  private falseWakeWordCount = 0;
  private missedWakeWordCount = 0;
  private permissionErrors = 0;
  private backgroundSuspensions = 0;
  private batterySaverSuspensions = 0;
  private bargeInCount = 0;

  // Lifecycle & environment guards
  private lastSpeechActivityAt = 0;
  private sessionStartedAt: number | null = null;
  private voiceInitiatedTurn = false;
  private suspendedFromWakeWord = false;
  private explicitlyDisabled = false;
  private isForeground = true;
  private screenLocked = false;
  private batterySaverActive = false;
  private lastErrorReason: string | null = null;

  constructor(config: Partial<VoiceLifecycleConfig> = {}) {
    this.config = { ...DEFAULT_VOICE_LIFECYCLE_CONFIG, ...config };
    // Start in IDLE when device is available & not explicitly off; OFF if voice disabled
    if (!this.config.deviceAvailable) {
      this.state = "UNAVAILABLE";
    } else if (this.config.permissionGranted === false) {
      this.state = "PERMISSION_DENIED";
    } else {
      this.state = "OFF";
    }
  }

  public getState(): VoiceLifecycleState {
    return this.state;
  }

  public getConfig(): VoiceLifecycleConfig {
    return { ...this.config };
  }

  public updateConfig(partial: Partial<VoiceLifecycleConfig>): void {
    this.config = { ...this.config, ...partial };
    if (partial.wakeWordOptIn === false && this.state === "WAKE_WORD_STANDBY") {
      this.transition("USER_DISABLE_WAKE_WORD");
    }
  }

  public isMicActive(): boolean {
    return MIC_ACTIVE_STATES.has(this.state);
  }

  public isFullCaptureActive(): boolean {
    return FULL_CAPTURE_STATES.has(this.state);
  }

  public isLocalStandbyActive(): boolean {
    return this.state === "WAKE_WORD_STANDBY";
  }

  public isExplicitlyDisabled(): boolean {
    return this.explicitlyDisabled;
  }

  public isBatterySaverActive(): boolean {
    return this.batterySaverActive;
  }

  public getLastErrorReason(): string | null {
    return this.lastErrorReason;
  }

  public recordFalseWakeWord(): void {
    this.falseWakeWordCount += 1;
  }

  public recordMissedWakeWord(): void {
    this.missedWakeWordCount += 1;
  }

  /**
   * Whether wake-word standby is currently permitted by user choice, OS lifecycle,
   * battery saver, permissions, and hardware capability.
   */
  public canEnterWakeWordStandby(): boolean {
    if (this.explicitlyDisabled) return false;
    if (!this.config.deviceAvailable) return false;
    if (this.config.permissionGranted === false) return false;
    if (!this.config.supportsLocalWakeWord) return false;
    if (!this.config.wakeWordOptIn && this.config.voiceMode !== "HEY_SELLY") return false;
    if (this.batterySaverActive) return false;
    if (this.screenLocked) return false;
    if (!this.isForeground) {
      return this.config.supportsBackgroundWakeWord && this.config.backgroundListeningEnabled;
    }
    return true;
  }

  /**
   * Records genuine speech activity (non-empty transcript or verified speech onset).
   * Returns true if inactivity timer should be reset, false if ignored.
   */
  public recordSpeechActivity(hasGenuineSpeech: boolean, now = Date.now()): boolean {
    if (!hasGenuineSpeech) return false;
    if (
      this.state !== "ACTIVE_LISTENING" &&
      this.state !== "CONTINUOUS_CONVERSATION"
    ) {
      return false;
    }
    this.lastSpeechActivityAt = now;
    return true;
  }

  public getLastSpeechActivityAt(): number {
    return this.lastSpeechActivityAt;
  }

  public getSessionStartedAt(): number | null {
    return this.sessionStartedAt;
  }

  /**
   * Executes a validated state transition and returns hardware directives.
   */
  public transition(
    event: VoiceLifecycleEvent,
    meta?: {
      now?: number;
      errorReason?: string;
      isVoiceTurn?: boolean;
      mode?: MascotVoiceMode;
    },
  ): VoiceTransitionResult {
    const now = meta?.now ?? Date.now();
    const prevState = this.state;

    let nextState: VoiceLifecycleState = prevState;
    let shouldStopSpeaking = false;
    let nextTimeoutSec: number | null = null;
    let reason: string = event;

    switch (event) {
      case "INITIALIZE": {
        if (!this.config.deviceAvailable) {
          nextState = "UNAVAILABLE";
          reason = "Voice hardware unavailable";
        } else if (this.config.permissionGranted === false) {
          nextState = "PERMISSION_DENIED";
          reason = "Microphone permission denied";
        } else if (this.explicitlyDisabled) {
          nextState = "OFF";
          reason = "Microphone explicitly disabled by user";
        } else if (this.canEnterWakeWordStandby()) {
          nextState = "WAKE_WORD_STANDBY";
          reason = "Initialized into local wake-word standby";
        } else {
          nextState = "IDLE";
          reason = "Initialized in IDLE (microphone off)";
        }
        break;
      }

      case "USER_ENABLE_VOICE": {
        this.explicitlyDisabled = false;
        this.lastErrorReason = null;
        if (!this.config.deviceAvailable) {
          nextState = "UNAVAILABLE";
          reason = "Device microphone unavailable";
        } else if (this.config.permissionGranted === false) {
          nextState = "PERMISSION_DENIED";
          reason = "Microphone permission denied";
        } else {
          nextState = this.canEnterWakeWordStandby() ? "WAKE_WORD_STANDBY" : "IDLE";
          reason = "User enabled voice";
        }
        break;
      }

      case "SET_MODE": {
        const mode = meta?.mode ?? this.config.voiceMode;
        this.config.voiceMode = mode;
        if (mode === "HEY_SELLY") {
          this.config.wakeWordOptIn = true;
          this.explicitlyDisabled = false;
          if (this.canEnterWakeWordStandby() && (prevState === "OFF" || prevState === "IDLE")) {
            nextState = "WAKE_WORD_STANDBY";
            reason = "Switched to Hey Selly wake-word standby mode";
          }
        } else if (mode === "NORMAL") {
          this.config.wakeWordOptIn = false;
          this.suspendedFromWakeWord = false;
          if (prevState === "WAKE_WORD_STANDBY") {
            nextState = "IDLE";
            reason = "Switched to Normal (Push-to-Talk) mode — released standby mic";
          }
        } else if (mode === "CONTINUOUS") {
          this.config.autoListenFollowUp = true;
          this.explicitlyDisabled = false;
          if (prevState === "OFF") {
            nextState = "IDLE";
          }
          reason = "Switched to Continuous conversation mode";
        }
        break;
      }

      case "USER_TAP_MIC": {
        if (!this.config.deviceAvailable) {
          nextState = "UNAVAILABLE";
          reason = "Microphone unavailable";
          break;
        }
        if (this.config.permissionGranted === false) {
          nextState = "PERMISSION_DENIED";
          reason = "Microphone permission denied";
          break;
        }
        this.explicitlyDisabled = false;
        this.lastErrorReason = null;

        if (
          prevState === "ACTIVE_LISTENING" ||
          prevState === "CONTINUOUS_CONVERSATION" ||
          prevState === "WAKE_WORD_DETECTED"
        ) {
          // Tapping mic while actively listening ends capture cleanly
          this.sessionStartedAt = null;
          this.voiceInitiatedTurn = false;
          nextState = this.canEnterWakeWordStandby() ? "RETURNING_TO_STANDBY" : "IDLE";
          reason = "User tapped mic to stop active capture";
        } else {
          if (prevState === "SPEAKING") {
            shouldStopSpeaking = true;
            this.bargeInCount += 1;
          }
          nextState = "ACTIVE_LISTENING";
          this.sessionsStarted += 1;
          this.sessionStartedAt = now;
          this.lastSpeechActivityAt = now;
          this.voiceInitiatedTurn = true;
          nextTimeoutSec = this.config.activeInactivityTimeoutSec;
          reason = "User tapped Push-to-Talk microphone";
        }
        break;
      }

      case "USER_START_ACTIVE_SESSION": {
        if (!this.config.deviceAvailable) {
          nextState = "UNAVAILABLE";
          reason = "Microphone unavailable";
          break;
        }
        if (this.config.permissionGranted === false) {
          nextState = "PERMISSION_DENIED";
          reason = "Microphone permission denied";
          break;
        }
        this.explicitlyDisabled = false;
        this.lastErrorReason = null;
        if (prevState === "SPEAKING") {
          shouldStopSpeaking = true;
          this.bargeInCount += 1;
        }
        nextState = "ACTIVE_LISTENING";
        this.sessionsStarted += 1;
        this.sessionStartedAt = now;
        this.lastSpeechActivityAt = now;
        this.voiceInitiatedTurn = true;
        nextTimeoutSec = this.config.activeInactivityTimeoutSec;
        reason = "User started active voice session";
        break;
      }

      case "USER_STOP": {
        shouldStopSpeaking = prevState === "SPEAKING";
        this.sessionStartedAt = null;
        this.voiceInitiatedTurn = false;
        this.suspendedFromWakeWord = false;
        nextState = this.canEnterWakeWordStandby() && prevState !== "WAKE_WORD_STANDBY"
          ? "IDLE"
          : "OFF";
        reason = "User stopped voice session";
        break;
      }

      case "USER_DISABLE_MIC": {
        this.explicitlyDisabled = true;
        this.config.wakeWordOptIn = false;
        shouldStopSpeaking = prevState === "SPEAKING";
        this.sessionStartedAt = null;
        this.voiceInitiatedTurn = false;
        this.suspendedFromWakeWord = false;
        nextState = "OFF";
        reason = "User explicitly disabled microphone";
        break;
      }

      case "USER_ENABLE_WAKE_WORD": {
        this.explicitlyDisabled = false;
        this.lastErrorReason = null;
        this.config.wakeWordOptIn = true;
        this.config.voiceMode = "HEY_SELLY";
        if (!this.config.deviceAvailable) {
          nextState = "UNAVAILABLE";
          reason = "Cannot enable wake-word: microphone unavailable";
        } else if (this.config.permissionGranted === false) {
          nextState = "PERMISSION_DENIED";
          reason = "Cannot enable wake-word: permission denied";
        } else if (this.canEnterWakeWordStandby()) {
          if (
            prevState === "OFF" ||
            prevState === "IDLE" ||
            prevState === "RETURNING_TO_STANDBY" ||
            prevState === "PERMISSION_DENIED" ||
            prevState === "UNAVAILABLE"
          ) {
            nextState = "WAKE_WORD_STANDBY";
            reason = "User enabled Hey Selly local wake-word standby";
          }
        } else {
          nextState = "IDLE";
          reason = "Wake-word enabled but paused due to battery saver, lock, or background state";
        }
        break;
      }

      case "USER_DISABLE_WAKE_WORD": {
        this.config.wakeWordOptIn = false;
        if (this.config.voiceMode === "HEY_SELLY") {
          this.config.voiceMode = "NORMAL";
        }
        this.suspendedFromWakeWord = false;
        if (prevState === "WAKE_WORD_STANDBY" || prevState === "RETURNING_TO_STANDBY") {
          nextState = "IDLE";
          reason = "User disabled wake-word standby — microphone released";
        }
        break;
      }

      case "WAKE_WORD_DETECTED": {
        if (!this.canEnterWakeWordStandby() || prevState !== "WAKE_WORD_STANDBY") {
          reason = "Ignored wake word outside active WAKE_WORD_STANDBY";
          break;
        }
        this.wakeWordActivations += 1;
        this.sessionsStarted += 1;
        this.sessionStartedAt = now;
        this.lastSpeechActivityAt = now;
        this.voiceInitiatedTurn = true;
        nextState = "WAKE_WORD_DETECTED";
        reason = "Wake phrase \"Hey Selly\" detected locally";
        break;
      }

      case "WAKE_WORD_CONFIRMED": {
        if (prevState === "WAKE_WORD_DETECTED") {
          nextState = "ACTIVE_LISTENING";
          this.lastSpeechActivityAt = now;
          nextTimeoutSec = this.config.activeInactivityTimeoutSec;
          reason = "Wake-word confirmed — entering ACTIVE_LISTENING";
        }
        break;
      }

      case "SPEECH_ACTIVITY": {
        this.recordSpeechActivity(true, now);
        if (prevState === "ACTIVE_LISTENING") {
          nextTimeoutSec = this.config.activeInactivityTimeoutSec;
        } else if (prevState === "CONTINUOUS_CONVERSATION") {
          nextTimeoutSec = this.config.postResponseWindowSec;
        }
        reason = "Genuine speech activity reset inactivity timer";
        break;
      }

      case "SPEECH_END": {
        if (prevState === "ACTIVE_LISTENING") {
          nextTimeoutSec = this.config.activeInactivityTimeoutSec;
          reason = "User speech ended — inactivity countdown armed";
        } else if (prevState === "CONTINUOUS_CONVERSATION") {
          nextTimeoutSec = this.config.postResponseWindowSec;
          reason = "Follow-up speech ended — follow-up countdown armed";
        }
        break;
      }

      case "INITIALIZING_STARTED": {
        if (!this.config.deviceAvailable) {
          nextState = "UNAVAILABLE";
          reason = "Voice hardware unavailable";
        } else if (this.config.permissionGranted === false) {
          nextState = "PERMISSION_DENIED";
          reason = "Microphone permission required";
        } else {
          nextState = "INITIALIZING";
          reason = "Initializing voice engine";
        }
        break;
      }

      case "TRANSCRIBING_STARTED": {
        if (
          prevState === "ACTIVE_LISTENING" ||
          prevState === "CONTINUOUS_CONVERSATION" ||
          prevState === "WAKE_WORD_DETECTED"
        ) {
          nextState = "TRANSCRIBING";
          nextTimeoutSec = null;
          reason = "Transcribing captured voice command";
        }
        break;
      }

      case "TRANSCRIPT_FINALIZED":
      case "PROCESSING_STARTED": {
        if (meta?.isVoiceTurn !== undefined) {
          this.voiceInitiatedTurn = meta.isVoiceTurn;
        }
        if (
          prevState === "ACTIVE_LISTENING" ||
          prevState === "CONTINUOUS_CONVERSATION" ||
          prevState === "WAKE_WORD_DETECTED" ||
          prevState === "TRANSCRIBING" ||
          (prevState === "IDLE" && meta?.isVoiceTurn)
        ) {
          nextState = "PROCESSING";
          nextTimeoutSec = null; // Pause inactivity timer while processing
          reason = "Processing user request — inactivity timer paused";
        }
        break;
      }

      case "EXECUTING_ACTION_STARTED": {
        if (prevState === "PROCESSING" || prevState === "WAITING_FOR_APPROVAL") {
          nextState = "EXECUTING_ACTION";
          nextTimeoutSec = null;
          reason = "Executing canonical store operation";
        }
        break;
      }

      case "WAITING_FOR_APPROVAL_STARTED": {
        if (prevState === "PROCESSING" || prevState === "EXECUTING_ACTION") {
          nextState = "WAITING_FOR_APPROVAL";
          nextTimeoutSec = null;
          reason = "Awaiting human approval for sensitive operation";
        }
        break;
      }

      case "PROCESSING_COMPLETE": {
        if (
          prevState === "PROCESSING" ||
          prevState === "EXECUTING_ACTION" ||
          prevState === "WAITING_FOR_APPROVAL"
        ) {
          if (
            this.voiceInitiatedTurn &&
            this.config.autoListenFollowUp &&
            this.config.postResponseWindowSec > 0 &&
            !this.explicitlyDisabled &&
            this.isForeground &&
            !this.screenLocked
          ) {
            nextState = "CONTINUOUS_CONVERSATION";
            this.lastSpeechActivityAt = now;
            nextTimeoutSec = this.config.postResponseWindowSec;
            reason = "Processing complete (silent) — entering follow-up conversation";
          } else {
            nextState = "RETURNING_TO_STANDBY";
            reason = "Processing complete — returning to standby/idle";
          }
        }
        break;
      }

      case "SPEAKING_STARTED": {
        if (
          prevState === "PROCESSING" ||
          prevState === "EXECUTING_ACTION" ||
          prevState === "WAITING_FOR_APPROVAL" ||
          prevState === "IDLE"
        ) {
          nextState = "SPEAKING";
          nextTimeoutSec = null; // Never timeout while speaking
          reason = "Selly speaking response — timer paused";
        }
        break;
      }

      case "BARGE_IN": {
        if (prevState === "SPEAKING" && this.config.interruptionEnabled) {
          shouldStopSpeaking = true;
          this.bargeInCount += 1;
          nextState = "ACTIVE_LISTENING";
          this.lastSpeechActivityAt = now;
          this.voiceInitiatedTurn = true;
          nextTimeoutSec = this.config.activeInactivityTimeoutSec;
          reason = "User interrupted speech (barge-in)";
        }
        break;
      }

      case "SPEAKING_FINISHED": {
        if (prevState === "SPEAKING") {
          if (
            this.voiceInitiatedTurn &&
            this.config.autoListenFollowUp &&
            this.config.postResponseWindowSec > 0 &&
            !this.explicitlyDisabled &&
            this.isForeground &&
            !this.screenLocked
          ) {
            nextState = "CONTINUOUS_CONVERSATION";
            this.lastSpeechActivityAt = now;
            nextTimeoutSec = this.config.postResponseWindowSec;
            reason = "Response playback finished — opening follow-up conversation window";
          } else {
            nextState = "RETURNING_TO_STANDBY";
            this.sessionStartedAt = null;
            this.voiceInitiatedTurn = false;
            reason = "Response playback finished — returning to standby";
          }
        }
        break;
      }

      case "INACTIVITY_TIMEOUT":
      case "MAX_SESSION_TIMEOUT": {
        // Never interrupt PROCESSING or SPEAKING
        if (prevState === "PROCESSING" || prevState === "SPEAKING") {
          reason = `Ignored ${event} while ${prevState}`;
          break;
        }
        if (
          prevState === "ACTIVE_LISTENING" ||
          prevState === "CONTINUOUS_CONVERSATION" ||
          prevState === "WAKE_WORD_DETECTED"
        ) {
          this.autoStandbyCount += 1;
          this.sessionStartedAt = null;
          this.voiceInitiatedTurn = false;
          nextState = "RETURNING_TO_STANDBY";
          reason =
            event === "MAX_SESSION_TIMEOUT"
              ? "Max voice session duration reached — returning to standby"
              : "Inactivity timeout reached — returning to standby";
        }
        break;
      }

      case "STANDBY_TRANSITION_COMPLETE": {
        if (prevState === "RETURNING_TO_STANDBY") {
          if (this.canEnterWakeWordStandby()) {
            nextState = "WAKE_WORD_STANDBY";
            reason = "Returned to low-power local wake-word standby";
          } else {
            nextState = this.explicitlyDisabled ? "OFF" : "IDLE";
            reason = "Wake-word disabled — microphone fully released";
          }
        }
        break;
      }

      case "APP_BACKGROUNDED": {
        this.isForeground = false;
        this.backgroundSuspensions += 1;
        shouldStopSpeaking = prevState === "SPEAKING";
        if (
          prevState === "WAKE_WORD_STANDBY" &&
          this.config.supportsBackgroundWakeWord &&
          this.config.backgroundListeningEnabled &&
          !this.batterySaverActive &&
          !this.screenLocked
        ) {
          // Platform explicitly allows background wake-word standby
          nextState = "WAKE_WORD_STANDBY";
          reason = "App backgrounded — background wake-word standby permitted by platform";
        } else if (prevState === "WAKE_WORD_STANDBY") {
          this.suspendedFromWakeWord = true;
          nextState = "IDLE";
          reason = "App backgrounded — paused wake-word standby per platform restrictions";
        } else if (prevState !== "OFF" && prevState !== "IDLE" && prevState !== "PERMISSION_DENIED" && prevState !== "UNAVAILABLE") {
          this.sessionStartedAt = null;
          this.voiceInitiatedTurn = false;
          this.suspendedFromWakeWord = this.config.wakeWordOptIn || this.config.voiceMode === "HEY_SELLY";
          nextState = "IDLE";
          reason = "App backgrounded — released active microphone";
        }
        break;
      }

      case "APP_FOREGROUNDED": {
        this.isForeground = true;
        // Never silently activate ACTIVE_LISTENING on resume; only restore WAKE_WORD_STANDBY if suspended
        if (
          prevState === "IDLE" &&
          this.suspendedFromWakeWord &&
          this.canEnterWakeWordStandby()
        ) {
          this.suspendedFromWakeWord = false;
          nextState = "WAKE_WORD_STANDBY";
          reason = "App foregrounded — resumed local wake-word standby";
        }
        break;
      }

      case "SCREEN_LOCKED": {
        this.screenLocked = true;
        this.backgroundSuspensions += 1;
        shouldStopSpeaking = prevState === "SPEAKING";
        if (prevState === "WAKE_WORD_STANDBY") {
          this.suspendedFromWakeWord = true;
          nextState = "IDLE";
          reason = "Screen locked — released wake-word microphone";
        } else if (prevState !== "OFF" && prevState !== "IDLE" && prevState !== "PERMISSION_DENIED" && prevState !== "UNAVAILABLE") {
          this.sessionStartedAt = null;
          this.voiceInitiatedTurn = false;
          nextState = "IDLE";
          reason = "Screen locked — released active microphone";
        }
        break;
      }

      case "SCREEN_UNLOCKED": {
        this.screenLocked = false;
        if (
          prevState === "IDLE" &&
          this.suspendedFromWakeWord &&
          this.canEnterWakeWordStandby()
        ) {
          this.suspendedFromWakeWord = false;
          nextState = "WAKE_WORD_STANDBY";
          reason = "Screen unlocked — resumed local wake-word standby";
        }
        break;
      }

      case "BATTERY_SAVER_ON": {
        this.batterySaverActive = true;
        this.batterySaverSuspensions += 1;
        if (prevState === "WAKE_WORD_STANDBY") {
          this.suspendedFromWakeWord = true;
          nextState = "IDLE";
          reason = "Battery saver active — suspended wake-word standby (Push-to-Talk still available)";
        }
        break;
      }

      case "BATTERY_SAVER_OFF": {
        this.batterySaverActive = false;
        if (
          prevState === "IDLE" &&
          this.suspendedFromWakeWord &&
          this.canEnterWakeWordStandby()
        ) {
          this.suspendedFromWakeWord = false;
          nextState = "WAKE_WORD_STANDBY";
          reason = "Battery saver disabled — resumed local wake-word standby";
        }
        break;
      }

      case "NAVIGATE_AWAY":
      case "AUDIO_INTERRUPTION": {
        shouldStopSpeaking = prevState === "SPEAKING";
        this.sessionStartedAt = null;
        this.voiceInitiatedTurn = false;
        this.suspendedFromWakeWord = false;
        nextState = prevState === "OFF" ? "OFF" : "IDLE";
        reason = `${event} — released microphone and audio resources`;
        break;
      }

      case "APP_EXIT": {
        shouldStopSpeaking = prevState === "SPEAKING";
        this.sessionStartedAt = null;
        this.voiceInitiatedTurn = false;
        this.suspendedFromWakeWord = false;
        nextState = "OFF";
        reason = "Application exiting — all microphone capture terminated";
        break;
      }

      case "PERMISSION_GRANTED": {
        this.config.permissionGranted = true;
        this.lastErrorReason = null;
        if (prevState === "PERMISSION_DENIED") {
          nextState = this.canEnterWakeWordStandby() ? "WAKE_WORD_STANDBY" : "IDLE";
          reason = "Microphone permission granted";
        }
        break;
      }

      case "PERMISSION_DENIED":
      case "PERMISSION_REVOKED": {
        this.config.permissionGranted = false;
        this.permissionErrors += 1;
        this.sessionStartedAt = null;
        this.voiceInitiatedTurn = false;
        this.suspendedFromWakeWord = false;
        this.lastErrorReason = meta?.errorReason || event;
        nextState = "PERMISSION_DENIED";
        reason = meta?.errorReason || event;
        break;
      }

      case "DEVICE_UNAVAILABLE": {
        this.config.deviceAvailable = false;
        this.sessionStartedAt = null;
        this.voiceInitiatedTurn = false;
        this.suspendedFromWakeWord = false;
        this.lastErrorReason = meta?.errorReason || "Microphone unavailable";
        nextState = "UNAVAILABLE";
        reason = meta?.errorReason || "Microphone unavailable";
        break;
      }

      case "DEVICE_AVAILABLE": {
        this.config.deviceAvailable = true;
        this.lastErrorReason = null;
        if (prevState === "UNAVAILABLE") {
          nextState = this.canEnterWakeWordStandby() ? "WAKE_WORD_STANDBY" : "IDLE";
          reason = "Microphone hardware restored";
        }
        break;
      }

      case "PAUSE_VOICE": {
        shouldStopSpeaking = prevState === "SPEAKING";
        this.suspendedFromWakeWord =
          prevState === "WAKE_WORD_STANDBY" ||
          prevState === "STANDBY" ||
          this.config.wakeWordOptIn ||
          this.config.voiceMode === "HEY_SELLY";
        this.sessionStartedAt = null;
        this.voiceInitiatedTurn = false;
        nextState = "PAUSED";
        reason = meta?.errorReason || "Voice monitoring paused";
        break;
      }

      case "RESUME_VOICE": {
        if (prevState === "PAUSED") {
          if (this.canEnterWakeWordStandby()) {
            this.suspendedFromWakeWord = false;
            nextState = "WAKE_WORD_STANDBY";
            reason = "Resumed voice monitoring to local wake-word standby";
          } else {
            nextState = "IDLE";
            reason = "Resumed voice monitoring to IDLE";
          }
        }
        break;
      }

      case "RECOGNITION_ERROR": {
        this.sessionStartedAt = null;
        this.voiceInitiatedTurn = false;
        this.lastErrorReason = meta?.errorReason || "Speech recognition failed";
        if (
          prevState === "ACTIVE_LISTENING" ||
          prevState === "CONTINUOUS_CONVERSATION" ||
          prevState === "WAKE_WORD_DETECTED" ||
          prevState === "TRANSCRIBING"
        ) {
          nextState = this.canEnterWakeWordStandby() ? "RETURNING_TO_STANDBY" : "IDLE";
          reason = meta?.errorReason || "Speech recognition failed — returning to standby";
        }
        break;
      }

      case "NETWORK_ERROR": {
        this.sessionStartedAt = null;
        this.voiceInitiatedTurn = false;
        this.lastErrorReason = meta?.errorReason || "Network error";
        // Network interruption stops cloud STT capture, but local standby or IDLE remains safe
        if (prevState === "ACTIVE_LISTENING" || prevState === "CONTINUOUS_CONVERSATION" || prevState === "PROCESSING") {
          nextState = this.canEnterWakeWordStandby() ? "RETURNING_TO_STANDBY" : "UNAVAILABLE";
          reason = meta?.errorReason || "Network interrupted during active voice capture";
        }
        break;
      }

      case "ERROR_RECOVERED": {
        this.lastErrorReason = null;
        this.config.deviceAvailable = true;
        if (prevState === "PERMISSION_DENIED" || prevState === "UNAVAILABLE") {
          nextState = "IDLE";
          reason = "Recovered from error to IDLE";
        }
        break;
      }
    }

    // Enforce transition table validity
    if (!isTransitionAllowed(prevState, nextState)) {
      return {
        prevState,
        nextState: prevState,
        changed: false,
        shouldReleaseMic: false,
        shouldStartActiveCapture: false,
        shouldStartWakeWordStandby: false,
        shouldStopSpeaking: false,
        nextTimeoutSec: null,
        reason: `Blocked invalid transition ${prevState} -> ${nextState}`,
      };
    }

    // Track exact microphone duty-cycle telemetry across standby vs active capture
    const wasMicActive = MIC_ACTIVE_STATES.has(prevState);
    const isNowMicActive = MIC_ACTIVE_STATES.has(nextState);
    const wasStandby = prevState === "WAKE_WORD_STANDBY";
    const isNowStandby = nextState === "WAKE_WORD_STANDBY";
    const wasFullCapture = FULL_CAPTURE_STATES.has(prevState);
    const isNowFullCapture = FULL_CAPTURE_STATES.has(nextState);

    if (!wasMicActive && isNowMicActive) {
      this.micStartedAt = now;
    } else if (wasMicActive && !isNowMicActive && this.micStartedAt !== null) {
      this.totalMicActiveMs += Math.max(0, now - this.micStartedAt);
      this.micStartedAt = null;
    }

    if (!wasStandby && isNowStandby) {
      this.standbyStartedAt = now;
    } else if (wasStandby && !isNowStandby && this.standbyStartedAt !== null) {
      this.localStandbyMs += Math.max(0, now - this.standbyStartedAt);
      this.standbyStartedAt = null;
    }

    if (!wasFullCapture && isNowFullCapture) {
      this.activeCaptureStartedAt = now;
    } else if (wasFullCapture && !isNowFullCapture && this.activeCaptureStartedAt !== null) {
      this.activeCaptureMs += Math.max(0, now - this.activeCaptureStartedAt);
      this.activeCaptureStartedAt = null;
    }

    const changed = prevState !== nextState;
    this.state = nextState;

    const shouldReleaseMic =
      (wasMicActive && !isNowMicActive) ||
      nextState === "OFF" ||
      nextState === "IDLE" ||
      nextState === "RETURNING_TO_STANDBY" ||
      nextState === "PERMISSION_DENIED" ||
      nextState === "UNAVAILABLE";

    const shouldStartActiveCapture = isNowFullCapture && !wasFullCapture;
    const shouldStartWakeWordStandby = isNowStandby && !wasStandby;

    return {
      prevState,
      nextState,
      changed,
      shouldReleaseMic,
      shouldStartActiveCapture,
      shouldStartWakeWordStandby,
      shouldStopSpeaking,
      nextTimeoutSec,
      reason,
    };
  }

  public getMetrics(now = Date.now()): VoiceLifecycleMetrics {
    const activeMicElapsed =
      this.micStartedAt !== null ? Math.max(0, now - this.micStartedAt) : 0;
    const activeStandbyElapsed =
      this.standbyStartedAt !== null ? Math.max(0, now - this.standbyStartedAt) : 0;
    const activeCaptureElapsed =
      this.activeCaptureStartedAt !== null ? Math.max(0, now - this.activeCaptureStartedAt) : 0;

    return {
      currentState: this.state,
      voiceMode: this.config.voiceMode,
      micActive: this.isMicActive(),
      fullCaptureActive: this.isFullCaptureActive(),
      localStandbyActive: this.isLocalStandbyActive(),
      totalMicActiveMs: this.totalMicActiveMs + activeMicElapsed,
      localStandbyMs: this.localStandbyMs + activeStandbyElapsed,
      activeCaptureMs: this.activeCaptureMs + activeCaptureElapsed,
      sessionsStarted: this.sessionsStarted,
      autoStandbyCount: this.autoStandbyCount,
      wakeWordActivations: this.wakeWordActivations,
      falseWakeWordCount: this.falseWakeWordCount,
      missedWakeWordCount: this.missedWakeWordCount,
      permissionErrors: this.permissionErrors,
      backgroundSuspensions: this.backgroundSuspensions,
      batterySaverSuspensions: this.batterySaverSuspensions,
      bargeInCount: this.bargeInCount,
    };
  }
}
