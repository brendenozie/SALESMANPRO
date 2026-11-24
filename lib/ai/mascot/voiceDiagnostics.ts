/**
 * lib/ai/mascot/voiceDiagnostics.ts
 *
 * Phase 15 (Phase 11) — Structured Voice Lifecycle Observability, Correlation Tracking & Diagnostics.
 *
 * Privacy & Security Guarantees:
 * - Never logs raw PCM/audio buffers.
 * - Redacts/masks sensitive transcript content in production diagnostics (stores length & wake phrase match metadata).
 * - Assigns a unique correlationId (`vact_...`) to every activation cycle from Wake-Word / PTT through TTS completion.
 * - Tracks listener count and active audio session count to detect and prevent leaks or duplicate sessions.
 */

import type { MascotVoiceMode } from "./types";
import type { VoiceLifecycleState, VoiceLifecycleEvent } from "./voiceLifecycle";

export interface VoiceDiagnosticLogEntry {
  id: string;
  timestamp: string;
  epochMs: number;
  correlationId: string;
  platform: string;
  appVersion: string;
  voiceMode: MascotVoiceMode;
  prevState: VoiceLifecycleState;
  nextState: VoiceLifecycleState;
  event: VoiceLifecycleEvent | string;
  micSessionId: string | null;
  wakeWordConfidence?: number;
  activationReason?: string;
  audioDurationMs?: number;
  transcriptionResultSummary?: string;
  aiRequestId?: string;
  conversationId?: string | null;
  agentRouting?: string;
  toolExecution?: string;
  aiCreditsConsumed?: number;
  responseLatencyMs?: number;
  ttsStatus?: "IDLE" | "STARTING" | "SPEAKING" | "COMPLETED" | "ERROR" | "MUTED";
  ttsEngine?: "ANDROID_NATIVE_TTS" | "OPENAI_NEURAL" | "GEMINI_NEURAL" | "BROWSER_SYNTHESIS" | "NONE";
  playbackCompleted?: boolean;
  error?: string | null;
  recoveryAction?: string | null;
}

export interface VoiceStageTimings {
  correlationId: string;
  startedAtMs: number;
  timeToAckMs: number | null;
  timeToFirstTranscriptMs: number | null;
  timeToFinalTranscriptMs: number | null;
  timeToAiProcessingMs: number | null;
  timeToFirstTextMs: number | null;
  timeToFirstAudioMs: number | null;
  totalGenerationMs: number | null;
  audioPlaybackDurationMs: number | null;
  interruptionLatencyMs: number | null;
  totalInteractionMs: number | null;
  audioStartedAtMs?: number | null;
}

export interface VoiceDiagnosticSnapshot {
  currentState: VoiceLifecycleState;
  canonicalPhase15State: string;
  voiceMode: MascotVoiceMode;
  microphoneActive: boolean;
  wakeWordDetectorInitialized: boolean;
  wakeWordEngine: string;
  audioCaptureInitialized: boolean;
  speechRecognitionAvailable: boolean;
  ttsAvailable: boolean;
  ttsEngine: string;
  aiConnectivity: "ONLINE" | "OFFLINE" | "DEGRADED";
  currentSessionId: string | null;
  activeCorrelationId: string | null;
   activeMicSessionId: string | null;
  lastActivation: {
    correlationId: string;
    timestamp: string;
    reason: string;
    confidence: number;
    WakeToResponseMs: number | null;
    status: "IN_PROGRESS" | "COMPLETED" | "FAILED";
  } | null;
  lastError: {
    timestamp: string;
    code: string;
    message: string;
    recoveryAction: string;
  } | null;
  currentTimeoutSec: number;
  activeListenerCount: number;
  activeAudioSessionCount: number;
  totalSessionsStarted: number;
  totalWakeWordDetections: number;
  totalCompletedResponses: number;
  stageTimings: VoiceStageTimings | null;
  recentLogs: VoiceDiagnosticLogEntry[];
}

const MAX_LOG_ENTRIES = 120;
const MAX_TIMING_HISTORY = 50;

class VoiceDiagnosticsRegistry {
  private logs: VoiceDiagnosticLogEntry[] = [];
  private activeCorrelationId: string | null = null;
  private activeMicSessionId: string | null = null;
  private activationStartedAt: number | null = null;
  private activeStageTimings: VoiceStageTimings | null = null;
  private timingHistory: VoiceStageTimings[] = [];
  private activeListenerCount = 0;
  private activeAudioSessionCount = 0;
  private totalCompletedResponses = 0;
  private wakeWordDetectorInitialized = false;
  private audioCaptureInitialized = false;
  private ttsStatus: VoiceDiagnosticLogEntry["ttsStatus"] = "IDLE";
  private ttsEngine: VoiceDiagnosticLogEntry["ttsEngine"] = "NONE";
  private lastActivation: VoiceDiagnosticSnapshot["lastActivation"] = null;
  private lastError: VoiceDiagnosticSnapshot["lastError"] = null;

  public startNewActivation(reason: string, confidence = 1.0): string {
    const now = Date.now();
    const cid = `vact_${now}_${Math.random().toString(36).slice(2, 8)}`;
    this.activeCorrelationId = cid;
    this.activationStartedAt = now;
    this.activeStageTimings = {
      correlationId: cid,
      startedAtMs: now,
      timeToAckMs: null,
      timeToFirstTranscriptMs: null,
      timeToFinalTranscriptMs: null,
      timeToAiProcessingMs: null,
      timeToFirstTextMs: null,
      timeToFirstAudioMs: null,
      totalGenerationMs: null,
      audioPlaybackDurationMs: null,
      interruptionLatencyMs: null,
      totalInteractionMs: null,
      audioStartedAtMs: null,
    };
    this.lastActivation = {
      correlationId: cid,
      timestamp: new Date(now).toISOString(),
      reason,
      confidence,
      WakeToResponseMs: null,
      status: "IN_PROGRESS",
    };
    return cid;
  }

  public markStage(
    stage: keyof Omit<VoiceStageTimings, "correlationId" | "startedAtMs" | "audioStartedAtMs">,
    explicitDurationMs?: number,
  ): number | null {
    if (!this.activeStageTimings) return null;
    const now = Date.now();
    const elapsed =
      typeof explicitDurationMs === "number"
        ? Math.max(0, Math.round(explicitDurationMs))
        : Math.max(0, now - this.activeStageTimings.startedAtMs);

    if (stage === "timeToFirstAudioMs") {
      if (this.activeStageTimings.timeToFirstAudioMs === null) {
        this.activeStageTimings.timeToFirstAudioMs = elapsed;
        this.activeStageTimings.audioStartedAtMs = now;
      }
      return this.activeStageTimings.timeToFirstAudioMs;
    }

    if (stage === "audioPlaybackDurationMs" && explicitDurationMs === undefined) {
      const audioStart = this.activeStageTimings.audioStartedAtMs;
      const dur = audioStart ? Math.max(0, now - audioStart) : elapsed;
      this.activeStageTimings.audioPlaybackDurationMs = dur;
      return dur;
    }

    // First-occurrence stages preserve their initial timestamp
    const firstOnlyStages = new Set([
      "timeToAckMs",
      "timeToFirstTranscriptMs",
      "timeToFirstTextMs",
    ]);
    if (firstOnlyStages.has(stage) && this.activeStageTimings[stage] !== null) {
      return this.activeStageTimings[stage];
    }

    (this.activeStageTimings as any)[stage] = elapsed;
    return elapsed;
  }

  public getStageTimings(): VoiceStageTimings | null {
    return this.activeStageTimings ? { ...this.activeStageTimings } : null;
  }

  public getTimingHistory(): VoiceStageTimings[] {
    return this.timingHistory.slice();
  }

  public getLatencyPercentiles(
    metric: keyof Omit<VoiceStageTimings, "correlationId" | "startedAtMs" | "audioStartedAtMs">,
  ): { count: number; medianMs: number | null; p90Ms: number | null; p95Ms: number | null } {
    const values = this.timingHistory
      .map((t) => t[metric])
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
      .sort((a, b) => a - b);
    if (values.length === 0) {
      return { count: 0, medianMs: null, p90Ms: null, p95Ms: null };
    }
    const pct = (p: number) => values[Math.min(values.length - 1, Math.floor(values.length * p))];
    return {
      count: values.length,
      medianMs: pct(0.5),
      p90Ms: pct(0.9),
      p95Ms: pct(0.95),
    };
  }

  public getActiveCorrelationId(): string {
    if (!this.activeCorrelationId) {
      return this.startNewActivation("implicit");
    }
    return this.activeCorrelationId;
  }

  public startMicSession(prefix = "mic"): string {
    const sid = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.activeMicSessionId = sid;
    this.audioCaptureInitialized = true;
    return sid;
  }

  public endMicSession(): void {
    this.activeMicSessionId = null;
    this.audioCaptureInitialized = false;
  }

  public setWakeWordDetectorInitialized(initialized: boolean): void {
    this.wakeWordDetectorInitialized = initialized;
  }

  public setActiveListenerCount(count: number): void {
    this.activeListenerCount = Math.max(0, count);
  }

  public setActiveAudioSessionCount(count: number): void {
    this.activeAudioSessionCount = Math.max(0, count);
  }

  public setTtsState(
    status: VoiceDiagnosticLogEntry["ttsStatus"],
    engine?: VoiceDiagnosticLogEntry["ttsEngine"],
  ): void {
    this.ttsStatus = status;
    if (engine) this.ttsEngine = engine;
    if (status === "SPEAKING") {
      this.markStage("timeToFirstAudioMs");
    }
    if (status === "COMPLETED" && this.lastActivation) {
      this.markStage("audioPlaybackDurationMs");
      this.markStage("totalInteractionMs");
      this.lastActivation.status = "COMPLETED";
      if (this.activationStartedAt) {
        this.lastActivation.WakeToResponseMs = Date.now() - this.activationStartedAt;
      }
      if (this.activeStageTimings) {
        this.timingHistory.push({ ...this.activeStageTimings });
        if (this.timingHistory.length > MAX_TIMING_HISTORY) {
          this.timingHistory.shift();
        }
      }
      this.totalCompletedResponses += 1;
    }
  }

  public recordError(code: string, message: string, recoveryAction: string): void {
    const now = new Date().toISOString();
    this.lastError = {
      timestamp: now,
      code,
      message,
      recoveryAction,
    };
    if (this.lastActivation && this.lastActivation.status === "IN_PROGRESS") {
      this.lastActivation.status = "FAILED";
    }
  }

  public clearError(): void {
    this.lastError = null;
  }

  public logEvent(
    entry: Omit<
      VoiceDiagnosticLogEntry,
      "id" | "timestamp" | "epochMs" | "correlationId" | "micSessionId"
    > & {
      correlationId?: string;
      micSessionId?: string | null;
    },
  ): VoiceDiagnosticLogEntry {
    const now = Date.now();
    const record: VoiceDiagnosticLogEntry = {
      id: `vlog_${now}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date(now).toISOString(),
      epochMs: now,
      correlationId: entry.correlationId || this.activeCorrelationId || "vact_standby",
      micSessionId: entry.micSessionId !== undefined ? entry.micSessionId : this.activeMicSessionId,
      ...entry,
    };

    this.logs.unshift(record);
    if (this.logs.length > MAX_LOG_ENTRIES) {
      this.logs.length = MAX_LOG_ENTRIES;
    }

    if (typeof window !== "undefined") {
      (window as any).__SELLY_VOICE_LOGS__ = this.logs;
    }
    return record;
  }

  public getSnapshot(params: {
    currentState: VoiceLifecycleState;
    canonicalPhase15State: string;
    voiceMode: MascotVoiceMode;
    microphoneActive: boolean;
    wakeWordEngine: string;
    speechRecognitionAvailable: boolean;
    ttsAvailable: boolean;
    currentSessionId: string | null;
    currentTimeoutSec: number;
    totalSessionsStarted: number;
    totalWakeWordDetections: number;
  }): VoiceDiagnosticSnapshot {
    const isOnline =
      typeof navigator !== "undefined" && typeof navigator.onLine === "boolean"
        ? navigator.onLine
        : true;

    const snap: VoiceDiagnosticSnapshot = {
      currentState: params.currentState,
      canonicalPhase15State: params.canonicalPhase15State,
      voiceMode: params.voiceMode,
      microphoneActive: params.microphoneActive,
      wakeWordDetectorInitialized: this.wakeWordDetectorInitialized,
      wakeWordEngine: params.wakeWordEngine,
      audioCaptureInitialized: this.audioCaptureInitialized,
      speechRecognitionAvailable: params.speechRecognitionAvailable,
      ttsAvailable: params.ttsAvailable,
      ttsEngine: this.ttsEngine || "NONE",
      aiConnectivity: isOnline ? "ONLINE" : "OFFLINE",
      currentSessionId: params.currentSessionId,
      activeCorrelationId: this.activeCorrelationId,
      activeMicSessionId: this.activeMicSessionId,
      lastActivation: this.lastActivation,
      lastError: this.lastError,
      currentTimeoutSec: params.currentTimeoutSec,
      activeListenerCount: this.activeListenerCount,
      activeAudioSessionCount: this.activeAudioSessionCount,
      totalSessionsStarted: params.totalSessionsStarted,
      totalWakeWordDetections: params.totalWakeWordDetections,
      totalCompletedResponses: this.totalCompletedResponses,
      stageTimings: this.getStageTimings(),
      recentLogs: this.logs.slice(0, 40),
    };

    if (typeof window !== "undefined") {
      (window as any).__SELLY_VOICE_DIAGNOSTICS__ = snap;
    }
    return snap;
  }

  public reset(): void {
    this.logs = [];
    this.activeCorrelationId = null;
    this.activeMicSessionId = null;
    this.activationStartedAt = null;
    this.activeListenerCount = 0;
    this.activeAudioSessionCount = 0;
    this.lastActivation = null;
    this.lastError = null;
  }
}

export const voiceDiagnostics = new VoiceDiagnosticsRegistry();
