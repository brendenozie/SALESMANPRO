"use client";

/**
 * hooks/useMascotVoice.ts
 *
 * Phase 14 & Phase 15 — Authoritative Single-State-Machine Voice Activation,
 * Local On-Device Wake-Word Standby ("Hey Selly"), Native Android Bridge & TTS Controller.
 *
 * Key Guarantees:
 * 1. Single Authoritative VoiceLifecycleMachine supporting all 14 Phase 15 states
 *    (DISABLED, PERMISSION_REQUIRED, INITIALIZING, STANDBY, WAKE_WORD_DETECTED,
 *     ACTIVE_LISTENING, TRANSCRIBING, PROCESSING, EXECUTING_ACTION, WAITING_FOR_APPROVAL,
 *     SPEAKING, RETURNING_TO_STANDBY, ERROR, PAUSED) and Phase 14 canonical states.
 * 2. Native Android Voice Engine Integration (`window.AndroidBridge`):
 *    - Stage 1: Native Android `AudioRecord` (16kHz Mono PCM-16) local acoustic VAD standby.
 *    - Stage 2: Native Android `SpeechRecognizer` triggered ONLY on verified speech onset or Push-to-Talk.
 *    - Stage 3: Native Android `TextToSpeech` with `AudioManager` transient audio focus & 400ms echo guard.
 * 3. Web / Desktop Two-Stage Local Wake-Word Standby:
 *    - Stage 1: `LocalWakeWordStandbyController` (100% local WebAudio `AnalyserNode` VAD at 16kHz).
 *    - Stage 2: Bounded single-utterance `SpeechRecognition` burst ONLY on local speech onset.
 *    - Strictly eliminates continuous 300ms `SpeechRecognition` restart loops.
 * 4. TTS & Echo Prevention:
 *    - Suspends all microphone capture during TTS playback + 400ms post-speech room-echo tail.
 *    - Transitions to `SPEAKING` ONLY when audio playback actually starts (`onplay` / `onstart` / `TTS_STARTED`).
 *    - Enforces a safety completion watchdog so the state machine can never hang in `SPEAKING`.
 * 5. Observability:
 *    - Logs every transition and activation with a correlation ID (`vact_...`) into `voiceDiagnostics`.
 */

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import toast from "react-hot-toast";
import { MascotSettings, MascotVoiceMode } from "@/lib/ai/mascot/types";
import {
  VoiceState,
  MascotVoiceEngine,
  SUPPORTED_VOICE_LANGUAGES,
} from "@/lib/ai/mascot/voiceService";
import {
  VoiceLifecycleMachine,
  VoiceLifecycleState,
  VoiceLifecycleEvent,
  getMicStatusBadge,
  toLegacyVoiceState,
  toPhase15CanonicalState,
} from "@/lib/ai/mascot/voiceLifecycle";
import { LocalWakeWordStandbyController } from "@/lib/ai/mascot/localWakeWordDetector";
import { MascotCrossPlatformAdapter } from "@/lib/ai/mascot/crossPlatformAdapter";
import { voiceDiagnostics, VoiceDiagnosticSnapshot } from "@/lib/ai/mascot/voiceDiagnostics";

export interface UseMascotVoiceOptions {
  settings: MascotSettings;
  conversationId?: string | null;
  onWakeWordDetected?: () => void;
  onTranscriptReady?: (transcript: string, isVoice: boolean) => void;
  onInterrupt?: () => void;
  onStateChange?: (state: VoiceState) => void;
  onLifecycleStateChange?: (state: VoiceLifecycleState) => void;
}

const MUTE_STORAGE_KEY = "salesmanpro_mascot_muted";
const WAKEWORD_OPTIN_STORAGE_KEY = "salesmanpro_mascot_wakeword_optin_v2";
const VOICE_MODE_STORAGE_KEY = "salesmanpro_mascot_voice_mode_v2";
const EXPLICIT_MIC_OFF_STORAGE_KEY = "salesmanpro_mascot_mic_explicit_off_v2";
const VOLUME_STORAGE_KEY = "salesmanpro_mascot_volume_v1";
const VOICE_PROFILE_STORAGE_KEY = "salesmanpro_mascot_voice_profile_v1";
const CHIMES_STORAGE_KEY = "salesmanpro_mascot_chimes_v1";

export function useMascotVoice({
  settings,
  conversationId = null,
  onWakeWordDetected,
  onTranscriptReady,
  onInterrupt,
  onStateChange,
  onLifecycleStateChange,
}: UseMascotVoiceOptions) {
  const platformCapabilities = useMemo(
    () => MascotCrossPlatformAdapter.getPlatformCapabilities(),
    [],
  );

  // Respect user's explicit mode or default to HEY_SELLY ("Hey Selly" wake-word standby) unless explicitly turned off
  const [voiceMode, setVoiceModeState] = useState<MascotVoiceMode>(() => {
    if (typeof window !== "undefined") {
      try {
        if (localStorage.getItem(EXPLICIT_MIC_OFF_STORAGE_KEY) === "true") {
          return "NORMAL";
        }
        const storedMode = localStorage.getItem(VOICE_MODE_STORAGE_KEY) as MascotVoiceMode | null;
        if (storedMode === "NORMAL" || storedMode === "HEY_SELLY" || storedMode === "CONTINUOUS") {
          return storedMode;
        }
        const storedWake = localStorage.getItem(WAKEWORD_OPTIN_STORAGE_KEY);
        if (storedWake === "false") return "NORMAL";
        if (storedWake === "true") return "HEY_SELLY";
      } catch {
        // ignore storage errors
      }
    }
    if (settings.voiceMode === "CONTINUOUS") return "CONTINUOUS";
    if (settings.voiceMode === "HEY_SELLY" || settings.wakeWordEnabled === true) {
      return "HEY_SELLY";
    }
    return "NORMAL";
  });

  const wakeWordOptIn = voiceMode === "HEY_SELLY";

  const [lifecycleState, setLifecycleState] = useState<VoiceLifecycleState>("IDLE");
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [isSupported, setIsSupported] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [permissionStatusLabel, setPermissionStatusLabel] = useState<
    "granted" | "denied" | "prompt" | "unavailable"
  >("prompt");
  const [audioLevel, setAudioLevel] = useState(0);
  const [isHardwareListening, setIsHardwareListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState<string>("");
  const [lastVoiceError, setLastVoiceError] = useState<string | null>(null);
  const [diagnosticTick, setDiagnosticTick] = useState(0);

  const [isMuted, setIsMuted] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        return localStorage.getItem(MUTE_STORAGE_KEY) === "true";
      } catch {
        return false;
      }
    }
    return false;
  });

  const [volume, setVolumeState] = useState<number>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = parseFloat(localStorage.getItem(VOLUME_STORAGE_KEY) || "");
        if (!Number.isNaN(stored) && stored >= 0.1 && stored <= 1.0) return stored;
      } catch { }
    }
    return 1.0;
  });

  const [voiceProfile, setVoiceProfileState] = useState<"friendly" | "professional" | "executive">(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(VOICE_PROFILE_STORAGE_KEY);
        if (stored === "friendly" || stored === "professional" || stored === "executive") {
          return stored;
        }
      } catch { }
    }
    return settings.voiceType || "friendly";
  });

  const [chimesEnabled, setChimesEnabledState] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(CHIMES_STORAGE_KEY);
        if (stored === "false") return false;
      } catch { }
    }
    return true;
  });

  const volumeRef = useRef<number>(volume);
  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  const voiceProfileRef = useRef<"friendly" | "professional" | "executive">(voiceProfile);
  useEffect(() => {
    voiceProfileRef.current = voiceProfile;
  }, [voiceProfile]);

  const chimesEnabledRef = useRef<boolean>(chimesEnabled);
  useEffect(() => {
    chimesEnabledRef.current = chimesEnabled;
  }, [chimesEnabled]);

  // Cross-device DB hydration of user voice preferences (MongoDB AIAgentMemory via /api/ai/mascot/preferences)
  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    fetch("/api/ai/mascot/preferences")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.success || !data.preferences) return;
        const p = data.preferences;
        if (typeof p.voiceVolume === "number" && p.voiceVolume >= 0.1 && p.voiceVolume <= 1.0) {
          setVolumeState(p.voiceVolume);
          volumeRef.current = p.voiceVolume;
        }
        if (p.voiceType === "friendly" || p.voiceType === "professional" || p.voiceType === "executive") {
          setVoiceProfileState(p.voiceType);
          voiceProfileRef.current = p.voiceType;
        }
        if (typeof p.chimesEnabled === "boolean") {
          setChimesEnabledState(p.chimesEnabled);
          chimesEnabledRef.current = p.chimesEnabled;
        }
      })
      .catch(() => {
        // Offline or unauthenticated — keep localStorage defaults seamlessly
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const syncUserVoicePreference = useCallback((patch: Record<string, any>) => {
    if (typeof window === "undefined") return;
    fetch("/api/ai/mascot/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }).catch(() => {
      // Ignore offline/network errors; localStorage remains authoritative locally
    });
  }, []);

  const speechQueueRef = useRef<string[]>([]);
  const speechQueuePlayingRef = useRef<boolean>(false);
  const speechEpochRef = useRef<number>(0);
  const lastSpokenReplyRef = useRef<string>("");
  const onInterruptRef = useRef(onInterrupt);
  onInterruptRef.current = onInterrupt;

  const isMutedRef = useRef<boolean>(isMuted);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const wakeWordOptInRef = useRef<boolean>(wakeWordOptIn);
  useEffect(() => {
    wakeWordOptInRef.current = wakeWordOptIn;
  }, [wakeWordOptIn]);

  // Keep latest callbacks, settings, conversationId, and permission status in refs so
  // lifecycle effects NEVER tear down active microphone hardware on parent re-renders.
  const settingsRef = useRef<MascotSettings>(settings);
  settingsRef.current = settings;
  const conversationIdRef = useRef<string | null>(conversationId);
  conversationIdRef.current = conversationId;
  const onWakeWordDetectedRef = useRef(onWakeWordDetected);
  onWakeWordDetectedRef.current = onWakeWordDetected;
  const onTranscriptReadyRef = useRef(onTranscriptReady);
  onTranscriptReadyRef.current = onTranscriptReady;
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;
  const onLifecycleStateChangeRef = useRef(onLifecycleStateChange);
  onLifecycleStateChangeRef.current = onLifecycleStateChange;
  const permissionStatusLabelRef = useRef(permissionStatusLabel);
  permissionStatusLabelRef.current = permissionStatusLabel;
  const gestureRetryPendingRef = useRef(false);

  const machineRef = useRef<VoiceLifecycleMachine>(
    new VoiceLifecycleMachine({
      voiceMode,
      activeInactivityTimeoutSec: settings.activeInactivityTimeoutSec ?? 45,
      postResponseWindowSec: settings.followUpTimeoutSec ?? 20,
      maxVoiceSessionSec: settings.maxVoiceSessionSec ?? 300,
      wakeWordOptIn,
      wakeWordSensitivity: settings.wakeWordSensitivity ?? 0.6,
      autoListenFollowUp: settings.autoListenFollowUp ?? true,
      backgroundListeningEnabled: settings.backgroundListeningEnabled ?? false,
      supportsLocalWakeWord: platformCapabilities.hasLocalWakeWord,
      supportsBackgroundWakeWord: platformCapabilities.supportsBackgroundWakeWord,
      interruptionEnabled: settings.interruptionEnabled ?? true,
      deviceAvailable: true,
      permissionGranted: null,
    }),
  );

  // Stage-1 Local WebAudio VAD Standby Controller (for Web & Desktop)
  const localStandbyRef = useRef<LocalWakeWordStandbyController | null>(null);
  const bargeInMonitorRef = useRef<LocalWakeWordStandbyController | null>(null);
  const bargeInGraceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wakeVerifyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsWatchdogTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captureReadyWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync voiceMode when store settings load asynchronously
  const userOverrodeModeRef = useRef(false);
  useEffect(() => {
    if (userOverrodeModeRef.current) return;
    try {
      if (localStorage.getItem(EXPLICIT_MIC_OFF_STORAGE_KEY) === "true") return;
      if (localStorage.getItem(VOICE_MODE_STORAGE_KEY) !== null) return;
    } catch { }

    if (settings.voiceEnabled === false) {
      setVoiceModeState("NORMAL");
      wakeWordOptInRef.current = false;
      machineRef.current.updateConfig({ voiceMode: "NORMAL", wakeWordOptIn: false });
      return;
    }

    const targetMode: MascotVoiceMode =
      settings.voiceMode === "CONTINUOUS"
        ? "CONTINUOUS"
        : settings.voiceMode === "HEY_SELLY" || settings.wakeWordEnabled === true
          ? "HEY_SELLY"
          : "NORMAL";
    if (targetMode !== voiceMode) {
      setVoiceModeState(targetMode);
      wakeWordOptInRef.current = targetMode === "HEY_SELLY";
      machineRef.current.updateConfig({
        voiceMode: targetMode,
        wakeWordOptIn: targetMode === "HEY_SELLY",
      });
    }
  }, [settings.voiceMode, settings.wakeWordEnabled, settings.voiceEnabled, voiceMode]);

  // Sync settings into state machine whenever settings change
  useEffect(() => {
    const sensitivity = settings.wakeWordSensitivity ?? 0.6;
    localStandbyRef.current?.setSensitivity(sensitivity);
    machineRef.current.updateConfig({
      voiceMode,
      activeInactivityTimeoutSec: settings.activeInactivityTimeoutSec ?? 45,
      postResponseWindowSec: settings.followUpTimeoutSec ?? 20,
      maxVoiceSessionSec: settings.maxVoiceSessionSec ?? 300,
      wakeWordOptIn: wakeWordOptInRef.current && settings.voiceEnabled !== false,
      wakeWordSensitivity: sensitivity,
      autoListenFollowUp: settings.autoListenFollowUp ?? true,
      backgroundListeningEnabled: settings.backgroundListeningEnabled ?? false,
      supportsLocalWakeWord: platformCapabilities.hasLocalWakeWord,
      supportsBackgroundWakeWord: platformCapabilities.supportsBackgroundWakeWord,
      interruptionEnabled: settings.interruptionEnabled ?? true,
    });
  }, [
    voiceMode,
    settings.activeInactivityTimeoutSec,
    settings.followUpTimeoutSec,
    settings.maxVoiceSessionSec,
    settings.wakeWordSensitivity,
    settings.autoListenFollowUp,
    settings.backgroundListeningEnabled,
    settings.interruptionEnabled,
    settings.voiceEnabled,
    platformCapabilities.hasLocalWakeWord,
    platformCapabilities.supportsBackgroundWakeWord,
  ]);

  const recognitionRef = useRef<any>(null);
  const recognitionActiveRef = useRef(false);
  const nativeStandbyActiveRef = useRef(false);
  const nativeCommandActiveRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const lastTtsFinishedAtRef = useRef(0);
  const consecutiveStandbyErrorsRef = useRef(0);
  const lastStandbyAttemptAtRef = useRef(0);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const lastDispatchedRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const inactivityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxSessionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const standbyTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const permissionRef = useRef<boolean | null>(null);

  const hasAndroidNativeVoice = useCallback((): boolean => {
    return (
      typeof window !== "undefined" &&
      Boolean((window as any).AndroidBridge?.startNativeWakeWordStandby)
    );
  }, []);

  // Notify Desktop WebView2 / Android native shell whenever voice state changes
  const notifyNativeShellState = useCallback((nextLifecycle: VoiceLifecycleState) => {
    if (typeof window === "undefined") return;
    const badge = getMicStatusBadge(nextLifecycle);
    const payload = {
      type: "VOICE_STATE_CHANGED",
      state: nextLifecycle,
      canonicalState: toPhase15CanonicalState(nextLifecycle),
      label: badge.label,
      micActive: badge.micActive,
      standbyActive: badge.standbyActive,
    };
    try {
      if ((window as any).chrome?.webview?.postMessage) {
        (window as any).chrome.webview.postMessage(payload);
      }
      if ((window as any).AndroidBridge?.postMessage) {
        (window as any).AndroidBridge.postMessage(JSON.stringify(payload));
      }
    } catch {
      // Ignore native bridge transport errors on standard web browsers
    }
  }, []);

  const syncStateFromMachine = useCallback(
    (nextLifecycle: VoiceLifecycleState) => {
      setLifecycleState(nextLifecycle);
      const legacy = toLegacyVoiceState(nextLifecycle);
      setVoiceState(legacy);
      notifyNativeShellState(nextLifecycle);
      setDiagnosticTick((t) => t + 1);
      if (onLifecycleStateChangeRef.current) onLifecycleStateChangeRef.current(nextLifecycle);
      if (onStateChangeRef.current) onStateChangeRef.current(legacy);
    },
    [notifyNativeShellState],
  );

  const clearAllTimers = useCallback(() => {
    if (inactivityTimerRef.current) {
      clearTimeout(inactivityTimerRef.current);
      inactivityTimerRef.current = null;
    }
    if (maxSessionTimerRef.current) {
      clearTimeout(maxSessionTimerRef.current);
      maxSessionTimerRef.current = null;
    }
    if (standbyTransitionTimerRef.current) {
      clearTimeout(standbyTransitionTimerRef.current);
      standbyTransitionTimerRef.current = null;
    }
    if (wakeVerifyTimerRef.current) {
      clearTimeout(wakeVerifyTimerRef.current);
      wakeVerifyTimerRef.current = null;
    }
    if (ttsWatchdogTimerRef.current) {
      clearTimeout(ttsWatchdogTimerRef.current);
      ttsWatchdogTimerRef.current = null;
    }
    if (captureReadyWatchdogRef.current) {
      clearTimeout(captureReadyWatchdogRef.current);
      captureReadyWatchdogRef.current = null;
    }
    if (bargeInGraceTimerRef.current) {
      clearTimeout(bargeInGraceTimerRef.current);
      bargeInGraceTimerRef.current = null;
    }
  }, []);

  const stopBargeInMonitor = useCallback(() => {
    if (bargeInGraceTimerRef.current) {
      clearTimeout(bargeInGraceTimerRef.current);
      bargeInGraceTimerRef.current = null;
    }
    if (bargeInMonitorRef.current) {
      bargeInMonitorRef.current.stop();
      bargeInMonitorRef.current = null;
    }
  }, []);

  const stopSpeechRecognitionOnly = useCallback(() => {
    setIsHardwareListening(false);
    if (captureReadyWatchdogRef.current) {
      clearTimeout(captureReadyWatchdogRef.current);
      captureReadyWatchdogRef.current = null;
    }
    if (wakeVerifyTimerRef.current) {
      clearTimeout(wakeVerifyTimerRef.current);
      wakeVerifyTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onspeechstart = null;
        recognitionRef.current.onspeechend = null;
        recognitionRef.current.abort();
      } catch {
        try {
          recognitionRef.current.stop();
        } catch {
          // already stopped
        }
      }
      recognitionRef.current = null;
    }
    recognitionActiveRef.current = false;

    if (hasAndroidNativeVoice() && nativeCommandActiveRef.current) {
      try {
        (window as any).AndroidBridge.stopNativeCommandCapture();
      } catch { }
      nativeCommandActiveRef.current = false;
    }
  }, [hasAndroidNativeVoice]);

  // Hard release of ALL microphone hardware (Native Android AudioRecord/SpeechRecognizer + Web SpeechRecognition + Local VAD MediaStream)
  const releaseMicrophoneHardware = useCallback(() => {
    clearAllTimers();
    stopBargeInMonitor();
    setAudioLevel(0);
    stopSpeechRecognitionOnly();
    if (localStandbyRef.current) {
      localStandbyRef.current.stop();
    }
    if (hasAndroidNativeVoice()) {
      try {
        (window as any).AndroidBridge.stopNativeWakeWordStandby();
        (window as any).AndroidBridge.stopNativeCommandCapture();
      } catch { }
      nativeStandbyActiveRef.current = false;
      nativeCommandActiveRef.current = false;
    }
    voiceDiagnostics.endMicSession();
    voiceDiagnostics.setWakeWordDetectorInitialized(false);
    voiceDiagnostics.setActiveListenerCount(0);
    voiceDiagnostics.setActiveAudioSessionCount(0);
  }, [clearAllTimers, stopSpeechRecognitionOnly, hasAndroidNativeVoice]);

  // Immediately halt TTS audio (Native Android TTS + neural + browser) and purge queued speech segments
  const haltAudioOutput = useCallback(() => {
    speechEpochRef.current += 1;
    speechQueueRef.current = [];
    speechQueuePlayingRef.current = false;
    stopBargeInMonitor();
    if (ttsWatchdogTimerRef.current) {
      clearTimeout(ttsWatchdogTimerRef.current);
      ttsWatchdogTimerRef.current = null;
    }
    if (ttsAbortRef.current) {
      try {
        ttsAbortRef.current.abort();
      } catch { }
      ttsAbortRef.current = null;
    }
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        activeAudioRef.current.currentTime = 0;
      } catch { }
      activeAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch { }
    }
    if (hasAndroidNativeVoice()) {
      try {
        (window as any).AndroidBridge.stopNativeTts();
      } catch { }
    }
    isSpeakingRef.current = false;
    lastTtsFinishedAtRef.current = Date.now();
  }, [hasAndroidNativeVoice, stopBargeInMonitor]);

  // Forward declarations for mutual callbacks
  const startActiveSpeechCaptureRef = useRef<() => void>(() => { });
  const startLocalWakeWordStandbyRef = useRef<() => void>(() => { });

  const scheduleStandbyCompletion = useCallback(() => {
    if (standbyTransitionTimerRef.current) {
      clearTimeout(standbyTransitionTimerRef.current);
    }
    standbyTransitionTimerRef.current = setTimeout(() => {
      const done = machineRef.current.transition("STANDBY_TRANSITION_COMPLETE");
      syncStateFromMachine(done.nextState);
      if (done.shouldStartWakeWordStandby && done.nextState === "WAKE_WORD_STANDBY") {
        startLocalWakeWordStandbyRef.current();
      }
    }, 550);
  }, [syncStateFromMachine]);

  const scheduleInactivityTimeout = useCallback(
    (timeoutSec: number | null) => {
      if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
        inactivityTimerRef.current = null;
      }
      if (!timeoutSec || timeoutSec <= 0) return;

      inactivityTimerRef.current = setTimeout(() => {
        const res = machineRef.current.transition("INACTIVITY_TIMEOUT");
        if (res.shouldReleaseMic) releaseMicrophoneHardware();
        syncStateFromMachine(res.nextState);
        if (res.nextState === "RETURNING_TO_STANDBY") {
          scheduleStandbyCompletion();
        }
      }, timeoutSec * 1000);
    },
    [releaseMicrophoneHardware, syncStateFromMachine, scheduleStandbyCompletion],
  );

  const scheduleMaxSessionCap = useCallback(() => {
    if (maxSessionTimerRef.current) clearTimeout(maxSessionTimerRef.current);
    const maxSec = machineRef.current.getConfig().maxVoiceSessionSec || 300;
    maxSessionTimerRef.current = setTimeout(() => {
      const res = machineRef.current.transition("MAX_SESSION_TIMEOUT");
      if (res.shouldReleaseMic) releaseMicrophoneHardware();
      syncStateFromMachine(res.nextState);
      if (res.nextState === "RETURNING_TO_STANDBY") {
        scheduleStandbyCompletion();
      }
    }, maxSec * 1000);
  }, [releaseMicrophoneHardware, syncStateFromMachine, scheduleStandbyCompletion]);

  const dispatchEvent = useCallback(
    (
      event: VoiceLifecycleEvent,
      meta?: { errorReason?: string; isVoiceTurn?: boolean; mode?: MascotVoiceMode },
    ) => {
      const prevState = machineRef.current.getState();
      const res = machineRef.current.transition(event, meta);

      voiceDiagnostics.logEvent({
        platform: platformCapabilities.runtime,
        appVersion: "1.0.15",
        voiceMode: machineRef.current.getConfig().voiceMode,
        prevState,
        nextState: res.nextState,
        event,
        activationReason: res.reason,
        conversationId: conversationIdRef.current,
        error: meta?.errorReason || null,
      });

      if (res.shouldStopSpeaking) haltAudioOutput();
      if (res.shouldReleaseMic) releaseMicrophoneHardware();
      syncStateFromMachine(res.nextState);

      if (res.nextTimeoutSec !== null) {
        scheduleInactivityTimeout(res.nextTimeoutSec);
      } else if (
        res.nextState === "TRANSCRIBING" ||
        res.nextState === "PROCESSING" ||
        res.nextState === "EXECUTING_ACTION" ||
        res.nextState === "WAITING_FOR_APPROVAL" ||
        res.nextState === "SPEAKING" ||
        res.nextState === "OFF" ||
        res.nextState === "DISABLED" ||
        res.nextState === "IDLE" ||
        res.nextState === "PAUSED" ||
        res.nextState === "PERMISSION_DENIED" ||
        res.nextState === "PERMISSION_REQUIRED" ||
        res.nextState === "UNAVAILABLE" ||
        res.nextState === "ERROR"
      ) {
        if (inactivityTimerRef.current) {
          clearTimeout(inactivityTimerRef.current);
          inactivityTimerRef.current = null;
        }
      }

      if (res.nextState === "RETURNING_TO_STANDBY") {
        scheduleStandbyCompletion();
      } else if (
        res.shouldStartActiveCapture ||
        ((res.nextState === "ACTIVE_LISTENING" || res.nextState === "CONTINUOUS_CONVERSATION") &&
          !recognitionActiveRef.current &&
          !nativeCommandActiveRef.current)
      ) {
        // Pause local standby VAD while full active speech capture runs
        localStandbyRef.current?.stop();
        if (hasAndroidNativeVoice() && nativeStandbyActiveRef.current) {
          try {
            (window as any).AndroidBridge.stopNativeWakeWordStandby();
          } catch { }
          nativeStandbyActiveRef.current = false;
        }
        scheduleMaxSessionCap();
        startActiveSpeechCaptureRef.current();
      } else if (
        res.shouldStartWakeWordStandby ||
        (res.nextState === "WAKE_WORD_STANDBY" &&
          !recognitionActiveRef.current &&
          !nativeStandbyActiveRef.current &&
          !localStandbyRef.current?.isRunning())
      ) {
        stopSpeechRecognitionOnly();
        startLocalWakeWordStandbyRef.current();
      }

      return res;
    },
    [
      platformCapabilities.runtime,
      haltAudioOutput,
      releaseMicrophoneHardware,
      syncStateFromMachine,
      scheduleInactivityTimeout,
      scheduleStandbyCompletion,
      scheduleMaxSessionCap,
      stopSpeechRecognitionOnly,
      hasAndroidNativeVoice,
    ],
  );

  // Start AEC-protected local voice barge-in monitor on Web/Desktop while Selly is speaking
  const startWebBargeInMonitor = useCallback(() => {
    if (typeof window === "undefined") return;
    if (hasAndroidNativeVoice()) return; // Android uses native hardware-AEC barge-in in NativeVoiceEngine.kt
    if (settingsRef.current.interruptionEnabled === false || isMutedRef.current) return;
    if (!navigator?.mediaDevices?.getUserMedia) return;

    stopBargeInMonitor();
    bargeInGraceTimerRef.current = setTimeout(() => {
      if (!isSpeakingRef.current || machineRef.current.getState() !== "SPEAKING") return;
      const monitor = new LocalWakeWordStandbyController(0.22); // Strict threshold + browser AEC prevents self-interruption
      bargeInMonitorRef.current = monitor;
      void monitor.start({
        onSpeechOnset: () => {
          if (!isSpeakingRef.current || machineRef.current.getState() !== "SPEAKING") return;
          stopBargeInMonitor();
          haltAudioOutput();
          dispatchEvent("BARGE_IN");
        },
      });
    }, 550);
  }, [hasAndroidNativeVoice, stopBargeInMonitor, haltAudioOutput, dispatchEvent]);

  // Check native AndroidBridge OR Web Speech API support & live Microphone Permission API on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const hasNativeBridge = Boolean((window as any).AndroidBridge);
    const hasMediaDevices = Boolean(navigator?.mediaDevices?.getUserMedia);
    const supported = Boolean(SpeechRecognition || hasNativeBridge || hasMediaDevices);

    setIsSupported(supported);
    if (!supported) {
      setPermissionStatusLabel("unavailable");
      machineRef.current.updateConfig({ deviceAvailable: false });
      dispatchEvent("DEVICE_UNAVAILABLE", { errorReason: "Speech recognition unsupported" });
      return;
    }

    // Initialize machine and start foreground wake-word standby if enabled
    const init = machineRef.current.transition("INITIALIZE");
    syncStateFromMachine(init.nextState);
    if (init.nextState === "WAKE_WORD_STANDBY" && !isMutedRef.current) {
      setTimeout(() => {
        if (
          machineRef.current.getState() === "WAKE_WORD_STANDBY" &&
          !recognitionActiveRef.current &&
          !nativeStandbyActiveRef.current &&
          !isMutedRef.current
        ) {
          startLocalWakeWordStandbyRef.current();
        }
      }, 150);
    }

    // Subscribe to live browser microphone permission changes (detects revocation)
    let permStatus: PermissionStatus | null = null;
    if (navigator?.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((status) => {
          permStatus = status;
          const syncPerm = () => {
            const st = status.state as "granted" | "denied" | "prompt";
            setPermissionStatusLabel(st);
            if (st === "granted") {
              permissionRef.current = true;
              setPermissionGranted(true);
              machineRef.current.updateConfig({ permissionGranted: true });
            } else if (st === "denied") {
              permissionRef.current = false;
              setPermissionGranted(false);
              if (machineRef.current.isMicActive()) {
                dispatchEvent("PERMISSION_REVOKED", {
                  errorReason: "Microphone permission revoked by user/OS",
                });
              } else {
                machineRef.current.updateConfig({ permissionGranted: false });
              }
            } else {
              permissionRef.current = null;
              setPermissionGranted(null);
            }
          };
          syncPerm();
          status.onchange = syncPerm;
        })
        .catch(() => {
          // Permissions API not supported for microphone in this engine
        });
    }

    return () => {
      if (permStatus) permStatus.onchange = null;
    };
  }, [dispatchEvent, syncStateFromMachine]);

  /**
   * Wake-Word Standby Starter ("Hey Selly"):
   * 1. On Android (`window.AndroidBridge.startNativeWakeWordStandby`):
   *    Uses `NativeVoiceEngine.kt` Stage-1 `AudioRecord` 16kHz Mono PCM-16 local acoustic VAD
   *    with hardware EchoCanceler/NoiseSuppressor + Stage-2 on-demand `SpeechRecognizer`.
   * 2. On Web & Desktop:
   *    Uses `LocalWakeWordStandbyController` (Stage-1 WebAudio `AnalyserNode` 16kHz local acoustic VAD,
   *    zero cloud traffic) and only opens a single short-burst `SpeechRecognition` phrase check when
   *    sustained human speech onset is detected locally.
   *    Strictly eliminates continuous 300ms `SpeechRecognition` restart loops!
   */
  const startLocalWakeWordStandby = useCallback(() => {
    if (typeof window === "undefined") return;
    if (settings.voiceEnabled === false || isMutedRef.current) return;
    if (isSpeakingRef.current || Date.now() - lastTtsFinishedAtRef.current < 400) return;

    if (
      typeof document !== "undefined" &&
      document.hidden &&
      !platformCapabilities.supportsBackgroundWakeWord
    ) {
      dispatchEvent("APP_BACKGROUNDED");
      return;
    }

    // Anti-loop backoff guard: never allow rapid re-initialization within 1200ms
    const now = Date.now();
    if (now - lastStandbyAttemptAtRef.current < 1200 && consecutiveStandbyErrorsRef.current > 0) {
      return;
    }
    lastStandbyAttemptAtRef.current = now;

    // 1. NATIVE ANDROID ENGINE PATH (AudioRecord 16kHz Local VAD + SpeechRecognizer)
    if (hasAndroidNativeVoice()) {
      localStandbyRef.current?.stop();
      stopSpeechRecognitionOnly();
      try {
        const started = (window as any).AndroidBridge.startNativeWakeWordStandby(
          JSON.stringify({
            name: settings.name || "Selly",
            language: settings.language || "en-US",
            sensitivity: settings.wakeWordSensitivity ?? 0.6,
          }),
        );
        if (started) {
          nativeStandbyActiveRef.current = true;
          permissionRef.current = true;
          setPermissionGranted(true);
          setPermissionStatusLabel("granted");
          machineRef.current.updateConfig({ permissionGranted: true });
          voiceDiagnostics.setWakeWordDetectorInitialized(true);
          voiceDiagnostics.setActiveListenerCount(1);
          voiceDiagnostics.setActiveAudioSessionCount(1);
          voiceDiagnostics.startMicSession("and_vad");
        }
        return;
      } catch (e: any) {
        voiceDiagnostics.recordError(
          "android-bridge-error",
          e?.message || "Failed to start native Android wake-word standby",
          "Use Push-to-Talk microphone button",
        );
      }
    }

    // 2. WEB & DESKTOP WAKE-WORD STANDBY PATH
    // Keep LocalWakeWordStandbyController reference available while running direct wake-phrase
    // recognition during WAKE_WORD_STANDBY so the first syllable ("Hey") is never clipped by a
    // 160ms VAD delay + 400ms SpeechRecognition cold-start or simultaneous getUserMedia mic contention.
    stopSpeechRecognitionOnly();
    if (!localStandbyRef.current) {
      localStandbyRef.current = new LocalWakeWordStandbyController(
        settings.wakeWordSensitivity ?? 0.6,
      );
    } else {
      localStandbyRef.current.setSensitivity(settings.wakeWordSensitivity ?? 0.6);
      localStandbyRef.current.stop();
    }

    const startWakePhraseStandbySession = () => {
      if (
        machineRef.current.getState() !== "WAKE_WORD_STANDBY" ||
        isMutedRef.current ||
        isSpeakingRef.current ||
        recognitionActiveRef.current ||
        (typeof document !== "undefined" && document.hidden)
      ) {
        return;
      }

      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRecognition) {
        return;
      }

      try {
        const recognition = new SpeechRecognition();
        const langConfig =
          SUPPORTED_VOICE_LANGUAGES[settings.language] || SUPPORTED_VOICE_LANGUAGES["en-US"];
        recognition.lang = langConfig.speechRecognitionLang;
        recognition.interimResults = true;
        recognition.continuous = false;
        recognitionRef.current = recognition;

        let triggeredThisBurst = false;
        let hadFatalStandbyError = false;

        const activateFromWake = (commandSnippet?: string, confidence = 0.95) => {
          if (triggeredThisBurst) return;
          triggeredThisBurst = true;
          localStandbyRef.current?.stop();
          stopSpeechRecognitionOnly();

          voiceDiagnostics.startNewActivation("wake_word_hey_selly", confidence);
          setLastVoiceError(null);
          if (chimesEnabledRef.current && !isMutedRef.current) {
            MascotVoiceEngine.playWakeChime();
          }
          if (onWakeWordDetectedRef.current) onWakeWordDetectedRef.current();
          dispatchEvent("WAKE_WORD_DETECTED");

          const cleanedCmd = (commandSnippet || "").trim();
          if (cleanedCmd.length > 2) {
            setLiveTranscript(cleanedCmd);
            const ts = Date.now();
            const normalized = cleanedCmd.toLowerCase();
            if (
              lastDispatchedRef.current.text === normalized &&
              ts - lastDispatchedRef.current.at < 2000
            ) {
              dispatchEvent("WAKE_WORD_CONFIRMED");
              return;
            }
            lastDispatchedRef.current = { text: normalized, at: ts };
            dispatchEvent("TRANSCRIBING_STARTED");
            dispatchEvent("TRANSCRIPT_FINALIZED", { isVoiceTurn: true });
            if (onTranscriptReadyRef.current) onTranscriptReadyRef.current(cleanedCmd, true);
          } else {
            setLiveTranscript("");
            toast.success(`Listening — go ahead and ask ${settingsRef.current.name || "Selly"}!`, {
              id: "selly-wake-toast",
              duration: 3000,
              icon: "🎙️",
            });
            setTimeout(() => {
              if (machineRef.current.getState() === "WAKE_WORD_DETECTED") {
                dispatchEvent("WAKE_WORD_CONFIRMED");
              }
            }, 180);
          }
        };

        recognition.onstart = () => {
          recognitionActiveRef.current = true;
          consecutiveStandbyErrorsRef.current = 0;
          gestureRetryPendingRef.current = false;
          permissionRef.current = true;
          setPermissionGranted(true);
          setPermissionStatusLabel("granted");
          machineRef.current.updateConfig({ permissionGranted: true });
          voiceDiagnostics.setWakeWordDetectorInitialized(true);
          voiceDiagnostics.setActiveListenerCount(1);
          voiceDiagnostics.setActiveAudioSessionCount(1);
          voiceDiagnostics.startMicSession("web_vad");
        };

        recognition.onresult = (event: any) => {
          if (triggeredThisBurst || machineRef.current.getState() !== "WAKE_WORD_STANDBY") {
            return;
          }
          let combinedTranscript = "";
          let latestIsFinal = false;
          for (let i = 0; i < event.results.length; i++) {
            const seg = (event.results[i]?.[0]?.transcript || "").trim();
            if (seg) combinedTranscript = (combinedTranscript + " " + seg).trim();
            if (event.results[i]?.isFinal) latestIsFinal = true;
          }
          if (!combinedTranscript) return;
          setLiveTranscript(combinedTranscript);

          const curSettings = settingsRef.current;
          const match = MascotVoiceEngine.evaluateWakeWord(combinedTranscript, {
            name: curSettings.name,
            wakePhrases: curSettings.wakePhrases,
            language: curSettings.language,
            wakeWordSensitivity: curSettings.wakeWordSensitivity ?? 0.6,
          });

          if (!match.matched) return;

          if (latestIsFinal) {
            activateFromWake(match.commandSnippet, match.confidence);
            return;
          }

          if (wakeVerifyTimerRef.current) clearTimeout(wakeVerifyTimerRef.current);
          wakeVerifyTimerRef.current = setTimeout(() => {
            activateFromWake(match.commandSnippet, match.confidence);
          }, match.commandSnippet && match.commandSnippet.length > 0 ? 1400 : 450);
        };

        recognition.onerror = (err: any) => {
          recognitionActiveRef.current = false;
          const code = err?.error || "";
          if (code === "not-allowed" || code === "service-not-allowed") {
            hadFatalStandbyError = true;
            consecutiveStandbyErrorsRef.current += 1;
            localStandbyRef.current?.stop();
            if (permissionRef.current !== false && permissionStatusLabelRef.current !== "denied") {
              if (!gestureRetryPendingRef.current) {
                gestureRetryPendingRef.current = true;
                const retryOnGesture = () => {
                  gestureRetryPendingRef.current = false;
                  window.removeEventListener("pointerdown", retryOnGesture);
                  window.removeEventListener("keydown", retryOnGesture);
                  if (wakeWordOptInRef.current && !isMutedRef.current) {
                    consecutiveStandbyErrorsRef.current = 0;
                    lastStandbyAttemptAtRef.current = 0;
                    machineRef.current.updateConfig({ permissionGranted: true });
                    if (machineRef.current.getState() === "WAKE_WORD_STANDBY") {
                      startLocalWakeWordStandbyRef.current();
                    } else {
                      dispatchEvent("USER_ENABLE_WAKE_WORD");
                    }
                  }
                };
                window.addEventListener("pointerdown", retryOnGesture, { once: true });
                window.addEventListener("keydown", retryOnGesture, { once: true });
              }
              return;
            }
            permissionRef.current = false;
            setPermissionGranted(false);
            setPermissionStatusLabel("denied");
            dispatchEvent("PERMISSION_DENIED", { errorReason: "Microphone permission denied" });
            return;
          }
          if (code === "audio-capture") {
            hadFatalStandbyError = true;
            consecutiveStandbyErrorsRef.current += 1;
            setLastVoiceError("No microphone hardware detected for Hey Selly standby.");
            dispatchEvent("DEVICE_UNAVAILABLE", { errorReason: "No microphone hardware detected" });
            return;
          }
          if (code === "network") {
            consecutiveStandbyErrorsRef.current += 1;
            if (consecutiveStandbyErrorsRef.current >= 3) {
              hadFatalStandbyError = true;
              setLastVoiceError("Browser speech service is unreachable. Tap Retry Voice or use text input.");
              dispatchEvent("USER_STOP");
            }
          }
        };

        recognition.onend = () => {
          recognitionActiveRef.current = false;
          if (!triggeredThisBurst) {
            setLiveTranscript("");
            if (
              !hadFatalStandbyError &&
              machineRef.current.getState() === "WAKE_WORD_STANDBY" &&
              !isMutedRef.current &&
              !isSpeakingRef.current &&
              permissionRef.current !== false &&
              (typeof document === "undefined" || !document.hidden)
            ) {
              const restartDelayMs =
                consecutiveStandbyErrorsRef.current > 0
                  ? Math.min(6000, consecutiveStandbyErrorsRef.current * 2000)
                  : 600;
              setTimeout(() => {
                if (
                  machineRef.current.getState() === "WAKE_WORD_STANDBY" &&
                  !isMutedRef.current &&
                  !isSpeakingRef.current &&
                  !recognitionActiveRef.current &&
                  (typeof document === "undefined" || !document.hidden)
                ) {
                  startWakePhraseStandbySession();
                }
              }, restartDelayMs);
            }
          }
        };

        recognition.start();
      } catch {
        recognitionActiveRef.current = false;
      }
    };

    startWakePhraseStandbySession();
  }, [
    settings.voiceEnabled,
    settings.language,
    settings.name,
    settings.wakeWordSensitivity,
    platformCapabilities.supportsBackgroundWakeWord,
    hasAndroidNativeVoice,
    stopSpeechRecognitionOnly,
    dispatchEvent,
  ]);

  startLocalWakeWordStandbyRef.current = startLocalWakeWordStandby;

  /**
   * Full Active Speech Capture Starter (ACTIVE_LISTENING / CONTINUOUS_CONVERSATION):
   * 1. On Android (`window.AndroidBridge.startNativeCommandCapture`):
   *    Delegates to native Android `SpeechRecognizer` on the main thread.
   * 2. On Web & Desktop:
   *    Uses single-turn `SpeechRecognition` with circuit breaker (never loops on repeated errors).
   */
  const startActiveSpeechCapture = useCallback(() => {
    if (typeof window === "undefined") return;
    if (settings.voiceEnabled === false) return;
    if (typeof document !== "undefined" && document.hidden) {
      dispatchEvent("APP_BACKGROUNDED");
      return;
    }

    setLastVoiceError(null);
    setIsHardwareListening(false);
    stopSpeechRecognitionOnly();

    // Readiness watchdog: never leave the UI stuck saying "Listening" if hardware fails to open
    if (captureReadyWatchdogRef.current) clearTimeout(captureReadyWatchdogRef.current);
    captureReadyWatchdogRef.current = setTimeout(() => {
      const curState = machineRef.current.getState();
      if (
        (curState === "ACTIVE_LISTENING" || curState === "CONTINUOUS_CONVERSATION") &&
        !recognitionActiveRef.current &&
        !nativeCommandActiveRef.current
      ) {
        setIsHardwareListening(false);
        setLastVoiceError("Microphone didn't respond in time. Tap Retry Voice to reconnect.");
        dispatchEvent("RECOGNITION_ERROR", { errorReason: "Microphone readiness timeout" });
      }
    }, 4500);

    // 1. NATIVE ANDROID COMMAND CAPTURE
    if (hasAndroidNativeVoice()) {
      try {
        const corrId = voiceDiagnostics.getActiveCorrelationId();
        const started = (window as any).AndroidBridge.startNativeCommandCapture(
          JSON.stringify({
            language: settings.language || "en-US",
            correlationId: corrId,
          }),
        );
        if (started) {
          voiceDiagnostics.startMicSession("and_cmd");
          voiceDiagnostics.setActiveListenerCount(1);
          voiceDiagnostics.setActiveAudioSessionCount(1);
        } else {
          if (captureReadyWatchdogRef.current) {
            clearTimeout(captureReadyWatchdogRef.current);
            captureReadyWatchdogRef.current = null;
          }
          setLastVoiceError("Could not start Android voice capture. Check microphone permission.");
          dispatchEvent("RECOGNITION_ERROR", { errorReason: "Android command capture returned false" });
        }
        return;
      } catch (e: any) {
        setLastVoiceError(e?.message || "Failed to start Android voice capture.");
        dispatchEvent("RECOGNITION_ERROR", {
          errorReason: e?.message || "Failed to start Android voice capture",
        });
        return;
      }
    }

    // 2. WEB / DESKTOP SPEECH RECOGNITION
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setLastVoiceError("Speech recognition is unavailable in this browser. Please type your command below.");
      dispatchEvent("DEVICE_UNAVAILABLE", {
        errorReason: "Speech recognition unavailable in this browser",
      });
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      const langConfig =
        SUPPORTED_VOICE_LANGUAGES[settings.language] || SUPPORTED_VOICE_LANGUAGES["en-US"];
      recognition.lang = langConfig.speechRecognitionLang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognitionRef.current = recognition;

      let hadFatalError = false;
      let finalizedTurn = false;
      let latestCapturedTranscript = "";

      const dispatchCapturedTranscript = (rawText: string) => {
        const cleanedRaw = rawText.trim();
        if (!cleanedRaw) return false;

        const curSettings = settingsRef.current;
        const wakeCheck = MascotVoiceEngine.evaluateWakeWord(cleanedRaw, {
          name: curSettings.name,
          wakePhrases: curSettings.wakePhrases,
          language: curSettings.language,
          wakeWordSensitivity: curSettings.wakeWordSensitivity ?? 0.6,
        });
        const finalCommand =
          wakeCheck.matched && wakeCheck.commandSnippet && wakeCheck.commandSnippet.length > 1
            ? wakeCheck.commandSnippet
            : wakeCheck.matched && (!wakeCheck.commandSnippet || wakeCheck.commandSnippet.length === 0)
              ? ""
              : cleanedRaw;

        if (!finalCommand) return false;

        const now = Date.now();
        const normalized = finalCommand.toLowerCase();
        if (
          lastDispatchedRef.current.text === normalized &&
          now - lastDispatchedRef.current.at < 1500
        ) {
          return false;
        }
        finalizedTurn = true;
        latestCapturedTranscript = "";
        lastDispatchedRef.current = { text: normalized, at: now };
        setLiveTranscript("");
        dispatchEvent("TRANSCRIBING_STARTED");
        dispatchEvent("TRANSCRIPT_FINALIZED", { isVoiceTurn: true });
        if (onTranscriptReadyRef.current) onTranscriptReadyRef.current(finalCommand, true);
        return true;
      };

      recognition.onstart = () => {
        if (captureReadyWatchdogRef.current) {
          clearTimeout(captureReadyWatchdogRef.current);
          captureReadyWatchdogRef.current = null;
        }
        recognitionActiveRef.current = true;
        setIsHardwareListening(true);
        permissionRef.current = true;
        setPermissionGranted(true);
        setPermissionStatusLabel("granted");
        machineRef.current.updateConfig({ permissionGranted: true });
        voiceDiagnostics.startMicSession("web_cmd");
        voiceDiagnostics.setActiveListenerCount(1);
        voiceDiagnostics.setActiveAudioSessionCount(1);
      };

      recognition.onspeechstart = () => {
        setAudioLevel(0.7);
        const current = machineRef.current.getState();
        if (current === "ACTIVE_LISTENING" || current === "CONTINUOUS_CONVERSATION") {
          const res = machineRef.current.transition("SPEECH_ACTIVITY");
          if (res.nextTimeoutSec !== null) {
            scheduleInactivityTimeout(res.nextTimeoutSec);
          }
        }
      };

      recognition.onspeechend = () => {
        setAudioLevel(0);
        const current = machineRef.current.getState();
        if (current === "ACTIVE_LISTENING" || current === "CONTINUOUS_CONVERSATION") {
          const res = machineRef.current.transition("SPEECH_END");
          if (res.nextTimeoutSec !== null) {
            scheduleInactivityTimeout(res.nextTimeoutSec);
          }
        }
      };

      recognition.onresult = (event: any) => {
        if (isSpeakingRef.current && settings.interruptionEnabled !== false) {
          dispatchEvent("BARGE_IN");
        }

        // Concatenate ALL result segments from index 0 so earlier clauses are never dropped
        let fullTranscript = "";
        let allFinal = event.results.length > 0;
        let lastIsFinal = false;
        for (let i = 0; i < event.results.length; i++) {
          const seg = (event.results[i]?.[0]?.transcript || "").trim();
          if (seg) fullTranscript = (fullTranscript + " " + seg).trim();
          const segFinal = Boolean(event.results[i]?.isFinal);
          if (!segFinal) allFinal = false;
          if (i === event.results.length - 1) lastIsFinal = segFinal;
        }

        if (fullTranscript.length > 0) {
          if (!latestCapturedTranscript) {
            voiceDiagnostics.markStage("timeToFirstTranscriptMs");
          }
          latestCapturedTranscript = fullTranscript;
          setLiveTranscript(fullTranscript);
          const current = machineRef.current.getState();
          if (current === "ACTIVE_LISTENING" || current === "CONTINUOUS_CONVERSATION") {
            const res = machineRef.current.transition("SPEECH_ACTIVITY");
            if (res.nextTimeoutSec !== null) {
              scheduleInactivityTimeout(res.nextTimeoutSec);
            }
          }
        }

        if ((!allFinal && !lastIsFinal) || !fullTranscript) return;
        voiceDiagnostics.markStage("timeToFinalTranscriptMs");
        dispatchCapturedTranscript(fullTranscript);
      };

      recognition.onerror = (err: any) => {
        recognitionActiveRef.current = false;
        setIsHardwareListening(false);
        setAudioLevel(0);
        const code = err?.error || "unknown";
        if (code === "not-allowed" || code === "service-not-allowed") {
          hadFatalError = true;
          permissionRef.current = false;
          setPermissionGranted(false);
          setPermissionStatusLabel("denied");
          setLastVoiceError("Microphone permission was denied. Enable microphone access or type your message below.");
          voiceDiagnostics.recordError(code, "Microphone permission denied", "Grant RECORD_AUDIO permission");
          dispatchEvent("PERMISSION_DENIED", { errorReason: "Microphone permission denied" });
        } else if (code === "audio-capture") {
          hadFatalError = true;
          setLastVoiceError("No microphone hardware was detected.");
          voiceDiagnostics.recordError(code, "No microphone hardware detected", "Check audio input device");
          dispatchEvent("DEVICE_UNAVAILABLE", { errorReason: "No microphone hardware detected" });
        } else if (code === "network") {
          hadFatalError = true;
          setLastVoiceError("Network error during speech transcription. Check connection or type below.");
          voiceDiagnostics.recordError(code, "Speech recognition network error", "Retry or use text input");
          dispatchEvent("NETWORK_ERROR", { errorReason: "Speech recognition network error" });
        } else if (code === "no-speech") {
          // Do not immediately loop in <300ms; surface helpful prompt if user hasn't spoken
          setLastVoiceError("Didn't catch any speech. Tap the mic to retry or type your question below.");
        }
      };

      recognition.onend = () => {
        recognitionActiveRef.current = false;
        setIsHardwareListening(false);
        setAudioLevel(0);
        voiceDiagnostics.endMicSession();
        voiceDiagnostics.setActiveListenerCount(0);
        voiceDiagnostics.setActiveAudioSessionCount(0);

        if (hadFatalError || finalizedTurn) return;

        // Flush any captured interim transcript if recognition ended before emitting isFinal
        if (latestCapturedTranscript.trim().length > 1) {
          if (dispatchCapturedTranscript(latestCapturedTranscript)) {
            return;
          }
        }

        // Only continue listening during the active window if no fatal error occurred, with a 900ms calm pause
        const st = machineRef.current.getState();
        if (
          (st === "ACTIVE_LISTENING" || st === "CONTINUOUS_CONVERSATION") &&
          !isMutedRef.current &&
          !isSpeakingRef.current &&
          permissionRef.current !== false &&
          (typeof document === "undefined" || !document.hidden)
        ) {
          setTimeout(() => {
            const cur = machineRef.current.getState();
            if (
              (cur === "ACTIVE_LISTENING" || cur === "CONTINUOUS_CONVERSATION") &&
              !isMutedRef.current &&
              !recognitionActiveRef.current &&
              (typeof document === "undefined" || !document.hidden)
            ) {
              startActiveSpeechCaptureRef.current();
            }
          }, 900);
        }
      };

      recognition.start();
    } catch {
      setLastVoiceError("Could not start voice recognition. You can type your request below.");
      dispatchEvent("DEVICE_UNAVAILABLE", {
        errorReason: "Failed to initialize speech recognition",
      });
    }
  }, [
    settings.voiceEnabled,
    settings.language,
    settings.name,
    settings.wakePhrases,
    settings.wakeWordSensitivity,
    settings.interruptionEnabled,
    hasAndroidNativeVoice,
    stopSpeechRecognitionOnly,
    dispatchEvent,
    scheduleInactivityTimeout,
  ]);

  startActiveSpeechCaptureRef.current = startActiveSpeechCapture;

  // Cross-Platform Lifecycle & Native Android Voice Event Listeners
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        dispatchEvent("APP_BACKGROUNDED");
      } else {
        dispatchEvent("APP_FOREGROUNDED");
      }
    };

    const handleFreeze = () => {
      dispatchEvent("APP_BACKGROUNDED");
    };

    const handleResume = () => {
      dispatchEvent("APP_FOREGROUNDED");
    };

    const handleUnload = () => {
      haltAudioOutput();
      releaseMicrophoneHardware();
      machineRef.current.transition("APP_EXIT");
      notifyNativeShellState("OFF");
    };

    const handleOffline = () => {
      if (machineRef.current.isFullCaptureActive()) {
        dispatchEvent("NETWORK_ERROR", { errorReason: "Network offline — active capture paused" });
      }
    };

    const handleDeviceChange = async () => {
      if (!navigator?.mediaDevices?.enumerateDevices) return;
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const hasAudioInput = devices.some((d) => d.kind === "audioinput");
        if (!hasAudioInput && machineRef.current.isMicActive()) {
          dispatchEvent("DEVICE_UNAVAILABLE", { errorReason: "Microphone disconnected" });
        } else if (hasAudioInput && machineRef.current.getState() === "UNAVAILABLE") {
          dispatchEvent("DEVICE_AVAILABLE");
        }
      } catch {
        // ignore enumerate errors
      }
    };

    // Android Native Lifecycle Events dispatched by MainActivity / WebAppInterface
    const handleAndroidLifecycle = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail || {};
      const action = String(detail.event || "");
      if (action === "backgrounded") dispatchEvent("APP_BACKGROUNDED");
      else if (action === "foregrounded") dispatchEvent("APP_FOREGROUNDED");
      else if (action === "screen_locked") dispatchEvent("SCREEN_LOCKED");
      else if (action === "screen_unlocked") dispatchEvent("SCREEN_UNLOCKED");
      else if (action === "battery_saver_on") dispatchEvent("BATTERY_SAVER_ON");
      else if (action === "battery_saver_off") dispatchEvent("BATTERY_SAVER_OFF");
      else if (action === "mic_revoked") {
        dispatchEvent("PERMISSION_REVOKED", { errorReason: "Android microphone disabled" });
      } else if (action === "mic_enabled") {
        permissionRef.current = true;
        setPermissionGranted(true);
        setPermissionStatusLabel("granted");
        dispatchEvent("PERMISSION_GRANTED");
        if (wakeWordOptInRef.current) {
          dispatchEvent("USER_ENABLE_WAKE_WORD");
        }
      }
    };

    // Native Android Voice Engine Events (NativeVoiceEngine.kt -> WebAppInterface.kt)
    const handleNativeVoiceEvent = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail || {};
      const eventType = String(detail.type || "");

      switch (eventType) {
        case "STANDBY_STARTED": {
          nativeStandbyActiveRef.current = true;
          nativeCommandActiveRef.current = false;
          voiceDiagnostics.setWakeWordDetectorInitialized(true);
          voiceDiagnostics.setActiveListenerCount(1);
          voiceDiagnostics.setActiveAudioSessionCount(1);
          break;
        }
        case "STANDBY_STOPPED": {
          nativeStandbyActiveRef.current = false;
          if (!nativeCommandActiveRef.current) {
            voiceDiagnostics.setActiveListenerCount(0);
            voiceDiagnostics.setActiveAudioSessionCount(0);
          }
          break;
        }
        case "WAKE_WORD_DETECTED": {
          nativeStandbyActiveRef.current = false;
          const confidence = Number(detail.confidence ?? 0.96);
          const snippet = String(detail.commandSnippet || "").trim();
          voiceDiagnostics.startNewActivation("android_native_wake_word", confidence);
          setLastVoiceError(null);
          if (onWakeWordDetectedRef.current) onWakeWordDetectedRef.current();
          dispatchEvent("WAKE_WORD_DETECTED");

          if (snippet.length > 2) {
            setLiveTranscript(snippet);
            dispatchEvent("TRANSCRIBING_STARTED");
            dispatchEvent("TRANSCRIPT_FINALIZED", { isVoiceTurn: true });
            if (onTranscriptReadyRef.current) onTranscriptReadyRef.current(snippet, true);
          } else {
            setLiveTranscript("");
            toast.success(`Listening — go ahead and ask ${settingsRef.current.name || "Selly"}!`, {
              id: "selly-wake-toast",
              duration: 3000,
              icon: "🎙️",
            });
            setTimeout(() => {
              if (machineRef.current.getState() === "WAKE_WORD_DETECTED") {
                dispatchEvent("WAKE_WORD_CONFIRMED");
              }
            }, 150);
          }
          break;
        }
        case "COMMAND_CAPTURE_STARTED": {
          if (captureReadyWatchdogRef.current) {
            clearTimeout(captureReadyWatchdogRef.current);
            captureReadyWatchdogRef.current = null;
          }
          nativeCommandActiveRef.current = true;
          setIsHardwareListening(true);
          voiceDiagnostics.setActiveListenerCount(1);
          voiceDiagnostics.setActiveAudioSessionCount(1);
          break;
        }
        case "SPEECH_ACTIVITY": {
          setAudioLevel(Number(detail.audioLevel ?? 0.7));
          const current = machineRef.current.getState();
          if (current === "ACTIVE_LISTENING" || current === "CONTINUOUS_CONVERSATION") {
            const res = machineRef.current.transition("SPEECH_ACTIVITY");
            if (res.nextTimeoutSec !== null) {
              scheduleInactivityTimeout(res.nextTimeoutSec);
            }
          }
          break;
        }
        case "AUDIO_LEVEL": {
          setAudioLevel(Number(detail.audioLevel ?? 0));
          break;
        }
        case "PARTIAL_TRANSCRIPT": {
          const partial = String(detail.transcript || "").trim();
          if (partial) {
            setLiveTranscript(partial);
          }
          break;
        }
        case "TRANSCRIBING_STARTED": {
          setIsHardwareListening(false);
          setAudioLevel(0);
          dispatchEvent("TRANSCRIBING_STARTED");
          break;
        }
        case "FINAL_TRANSCRIPT": {
          nativeCommandActiveRef.current = false;
          setIsHardwareListening(false);
          setAudioLevel(0);
          const rawTranscript = String(detail.transcript || "").trim();
          if (!rawTranscript) return;

          const curSettings = settingsRef.current;
          const wakeCheck = MascotVoiceEngine.evaluateWakeWord(rawTranscript, {
            name: curSettings.name,
            wakePhrases: curSettings.wakePhrases,
            language: curSettings.language,
            wakeWordSensitivity: curSettings.wakeWordSensitivity ?? 0.6,
          });
          const finalCommand =
            wakeCheck.matched && wakeCheck.commandSnippet && wakeCheck.commandSnippet.length > 1
              ? wakeCheck.commandSnippet
              : rawTranscript;

          const now = Date.now();
          const normalized = finalCommand.toLowerCase();
          if (
            lastDispatchedRef.current.text === normalized &&
            now - lastDispatchedRef.current.at < 1500
          ) {
            return;
          }
          lastDispatchedRef.current = { text: normalized, at: now };
          setLiveTranscript("");
          setLastVoiceError(null);
          dispatchEvent("TRANSCRIPT_FINALIZED", { isVoiceTurn: true });
          if (onTranscriptReadyRef.current) onTranscriptReadyRef.current(finalCommand, true);
          break;
        }
        case "RECOGNITION_ERROR": {
          nativeCommandActiveRef.current = false;
          setIsHardwareListening(false);
          setAudioLevel(0);
          const errCode = String(detail.code || "recognition-error");
          const errMsg = String(
            detail.error || "Didn't catch that. Tap the mic to retry or type below.",
          );
          setLastVoiceError(errMsg);
          voiceDiagnostics.recordError(
            errCode,
            errMsg,
            "Tap the microphone button to retry or enter text",
          );
          dispatchEvent("RECOGNITION_ERROR", { errorReason: errMsg });
          break;
        }
        case "PERMISSION_REQUIRED": {
          nativeStandbyActiveRef.current = false;
          nativeCommandActiveRef.current = false;
          permissionRef.current = false;
          setPermissionGranted(false);
          setPermissionStatusLabel("denied");
          const errMsg = String(detail.error || "Microphone permission is required.");
          setLastVoiceError(errMsg);
          voiceDiagnostics.recordError("permission-denied", errMsg, "Grant RECORD_AUDIO in Android Settings");
          dispatchEvent("PERMISSION_DENIED", { errorReason: errMsg });
          break;
        }
        case "TTS_STARTED": {
          isSpeakingRef.current = true;
          voiceDiagnostics.setTtsState("SPEAKING", "ANDROID_NATIVE_TTS");
          dispatchEvent("SPEAKING_STARTED");
          break;
        }
        case "BARGE_IN": {
          if (ttsWatchdogTimerRef.current) {
            clearTimeout(ttsWatchdogTimerRef.current);
            ttsWatchdogTimerRef.current = null;
          }
          isSpeakingRef.current = false;
          lastTtsFinishedAtRef.current = Date.now();
          voiceDiagnostics.setTtsState("COMPLETED", "ANDROID_NATIVE_TTS");
          if (machineRef.current.getState() === "SPEAKING") {
            dispatchEvent("BARGE_IN");
          }
          break;
        }
        case "TTS_FINISHED":
        case "TTS_STOPPED": {
          if (ttsWatchdogTimerRef.current) {
            clearTimeout(ttsWatchdogTimerRef.current);
            ttsWatchdogTimerRef.current = null;
          }
          isSpeakingRef.current = false;
          lastTtsFinishedAtRef.current = Date.now();
          voiceDiagnostics.setTtsState("COMPLETED", "ANDROID_NATIVE_TTS");
          dispatchEvent("SPEAKING_FINISHED");
          break;
        }
        case "TTS_ERROR": {
          if (ttsWatchdogTimerRef.current) {
            clearTimeout(ttsWatchdogTimerRef.current);
            ttsWatchdogTimerRef.current = null;
          }
          isSpeakingRef.current = false;
          lastTtsFinishedAtRef.current = Date.now();
          voiceDiagnostics.setTtsState("ERROR", "ANDROID_NATIVE_TTS");
          if (machineRef.current.getState() === "SPEAKING") {
            dispatchEvent("SPEAKING_FINISHED");
          } else if (machineRef.current.getState() === "PROCESSING") {
            dispatchEvent("PROCESSING_COMPLETE");
          }
          break;
        }
      }
    };

    // Desktop WebView2 Lifecycle Events dispatched by MainWindow.xaml.cs
    const handleDesktopLifecycle = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail || {};
      const action = String(detail.event || "");
      if (action === "app_exit") {
        handleUnload();
      } else if (action === "minimized") {
        dispatchEvent("APP_BACKGROUNDED");
      } else if (action === "restored") {
        dispatchEvent("APP_FOREGROUNDED");
      } else if (action === "user_disable_mic") {
        dispatchEvent("USER_DISABLE_MIC");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    document.addEventListener("freeze", handleFreeze);
    document.addEventListener("resume", handleResume);
    window.addEventListener("pagehide", handleUnload);
    window.addEventListener("beforeunload", handleUnload);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("SalesmanProAndroidLifecycle", handleAndroidLifecycle);
    window.addEventListener("SalesmanProNativeVoiceEvent", handleNativeVoiceEvent);
    window.addEventListener("SalesmanProDesktopLifecycle", handleDesktopLifecycle);
    navigator?.mediaDevices?.addEventListener?.("devicechange", handleDeviceChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("freeze", handleFreeze);
      document.removeEventListener("resume", handleResume);
      window.removeEventListener("pagehide", handleUnload);
      window.removeEventListener("beforeunload", handleUnload);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("SalesmanProAndroidLifecycle", handleAndroidLifecycle);
      window.removeEventListener("SalesmanProNativeVoiceEvent", handleNativeVoiceEvent);
      window.removeEventListener("SalesmanProDesktopLifecycle", handleDesktopLifecycle);
      navigator?.mediaDevices?.removeEventListener?.("devicechange", handleDeviceChange);
      haltAudioOutput();
      releaseMicrophoneHardware();
    };
  }, [
    dispatchEvent,
    haltAudioOutput,
    releaseMicrophoneHardware,
    notifyNativeShellState,
    scheduleInactivityTimeout,
  ]);

  // Stop Speaking (Manual silent stop)
  const stopSpeaking = useCallback(() => {
    const t0 = Date.now();
    haltAudioOutput();
    onInterruptRef.current?.();
    voiceDiagnostics.markStage("interruptionLatencyMs", Math.max(1, Date.now() - t0));
    if (machineRef.current.getState() === "SPEAKING") {
      dispatchEvent("USER_STOP");
    }
  }, [haltAudioOutput, dispatchEvent]);

  // Interrupt Speaking & Immediately Listen (Barge-In)
  const interruptAndListen = useCallback(() => {
    const t0 = Date.now();
    haltAudioOutput();
    onInterruptRef.current?.();
    voiceDiagnostics.markStage("interruptionLatencyMs", Math.max(1, Date.now() - t0));
    if (machineRef.current.getState() === "SPEAKING") {
      dispatchEvent("BARGE_IN");
    } else {
      dispatchEvent("USER_START_ACTIVE_SESSION");
    }
  }, [haltAudioOutput, dispatchEvent]);

  const handleSpeechFinished = useCallback(
    (onEndCallback?: () => void) => {
      stopBargeInMonitor();
      if (ttsWatchdogTimerRef.current) {
        clearTimeout(ttsWatchdogTimerRef.current);
        ttsWatchdogTimerRef.current = null;
      }
      isSpeakingRef.current = false;
      lastTtsFinishedAtRef.current = Date.now();
      voiceDiagnostics.setTtsState("COMPLETED");
      if (machineRef.current.getState() === "SPEAKING") {
        dispatchEvent("SPEAKING_FINISHED");
      } else if (machineRef.current.getState() === "PROCESSING") {
        dispatchEvent("PROCESSING_COMPLETE");
      }
      if (onEndCallback) onEndCallback();
    },
    [dispatchEvent],
  );

  // Sentence-chunked browser speechSynthesis fallback (with Native Android TTS priority)
  const speakWithBrowserFallback = useCallback(
    (text: string, onEndCallback?: () => void) => {
      if (isMutedRef.current || typeof window === "undefined") {
        handleSpeechFinished(onEndCallback);
        return;
      }

      // 1. Prefer Native Android TextToSpeech when running inside Android WebView!
      if ((window as any).AndroidBridge?.speakNativeTts) {
        try {
          const pitch = settings.voiceType === "friendly" ? 1.02 : 0.98;
          const rate = settings.voiceSpeed || 1.0;
          const ok = (window as any).AndroidBridge.speakNativeTts(
            text,
            settings.language || "en-US",
            rate,
            pitch,
          );
          if (ok) {
            voiceDiagnostics.setTtsState("STARTING", "ANDROID_NATIVE_TTS");
            // Safety watchdog so SPEAKING never hangs if OS interrupts TTS
            const estDurationMs = Math.max(5000, Math.min(45000, text.length * 85));
            if (ttsWatchdogTimerRef.current) clearTimeout(ttsWatchdogTimerRef.current);
            ttsWatchdogTimerRef.current = setTimeout(() => {
              if (isSpeakingRef.current || machineRef.current.getState() === "SPEAKING") {
                handleSpeechFinished(onEndCallback);
              }
            }, estDurationMs);
            return;
          }
        } catch {
          // Fall through to Web SpeechSynthesis
        }
      }

      if (!("speechSynthesis" in window)) {
        handleSpeechFinished(onEndCallback);
        return;
      }

      const chunks = MascotVoiceEngine.splitIntoSpeechChunks(text, 220);
      if (chunks.length === 0) {
        handleSpeechFinished(onEndCallback);
        return;
      }

      const langConfig =
        SUPPORTED_VOICE_LANGUAGES[settings.language] || SUPPORTED_VOICE_LANGUAGES["en-US"];
      const voices = window.speechSynthesis.getVoices?.() || [];
      const bestVoice = MascotVoiceEngine.selectBestBrowserVoice(
        voices,
        langConfig.code,
        settings.voiceType || "friendly",
      );

      // Watchdog in case WebView SpeechSynthesis silently drops onstart/onend callbacks
      const estTotalMs = Math.max(4000, Math.min(40000, text.length * 80));
      if (ttsWatchdogTimerRef.current) clearTimeout(ttsWatchdogTimerRef.current);
      ttsWatchdogTimerRef.current = setTimeout(() => {
        if (isSpeakingRef.current || machineRef.current.getState() === "SPEAKING") {
          handleSpeechFinished(onEndCallback);
        }
      }, estTotalMs);

      let idx = 0;
      const speakNextChunk = () => {
        if (isMutedRef.current) {
          haltAudioOutput();
          dispatchEvent("USER_STOP");
          return;
        }
        if (idx >= chunks.length) {
          handleSpeechFinished(onEndCallback);
          return;
        }
        const utterance = new SpeechSynthesisUtterance(chunks[idx]);
        if (bestVoice) utterance.voice = bestVoice;
        utterance.rate = settings.voiceSpeed || 1.0;
        utterance.pitch = (voiceProfileRef.current || settings.voiceType) === "friendly" ? 1.02 : 0.98;
        utterance.volume = volumeRef.current;
        utterance.lang = langConfig.code;

        utterance.onstart = () => {
          if (isMutedRef.current) {
            window.speechSynthesis.cancel();
            return;
          }
          isSpeakingRef.current = true;
          voiceDiagnostics.setTtsState("SPEAKING", "BROWSER_SYNTHESIS");
          // Phase 9: Only enter SPEAKING when playback actually starts!
          dispatchEvent("SPEAKING_STARTED");
          startWebBargeInMonitor();
        };
        utterance.onend = () => {
          idx += 1;
          speakNextChunk();
        };
        utterance.onerror = () => {
          handleSpeechFinished(onEndCallback);
        };
        window.speechSynthesis.speak(utterance);
      };

      speakNextChunk();
    },
    [settings, dispatchEvent, haltAudioOutput, handleSpeechFinished],
  );

  // Natural TTS (Native Android TTS -> OpenAI/Gemini Neural -> Browser SpeechSynthesis)
  const speak = useCallback(
    (text: string, onEndCallback?: () => void) => {
      if (
        !settings.voiceEnabled ||
        settings.autoSpeak === false ||
        isMutedRef.current ||
        isMuted ||
        typeof window === "undefined"
      ) {
        voiceDiagnostics.setTtsState("MUTED", "NONE");
        if (machineRef.current.getState() === "PROCESSING") {
          dispatchEvent("PROCESSING_COMPLETE");
        }
        if (onEndCallback) onEndCallback();
        return;
      }

      // Suspend all microphone capture before speaking so Selly never detects its own voice (Echo Prevention)
      releaseMicrophoneHardware();
      haltAudioOutput();

      const cleanedText = MascotVoiceEngine.cleanTextForSpeech(text);
      if (!cleanedText) {
        if (machineRef.current.getState() === "PROCESSING") {
          dispatchEvent("PROCESSING_COMPLETE");
        }
        if (onEndCallback) onEndCallback();
        return;
      }
      lastSpokenReplyRef.current = cleanedText;
      const myEpoch = speechEpochRef.current;

      // On Android Native App: use Native Android TextToSpeech directly for instant 0ms local playback & guaranteed AudioFocus!
      if ((window as any).AndroidBridge?.speakNativeTts) {
        speakWithBrowserFallback(cleanedText, onEndCallback);
        return;
      }

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      voiceDiagnostics.setTtsState("STARTING", "OPENAI_NEURAL");

      fetch("/api/ai/mascot/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          text: cleanedText,
          voiceType: voiceProfileRef.current || settings.voiceType || "friendly",
          speed: settings.voiceSpeed || 1.0,
          language: settings.language || "en-KE",
        }),
      })
        .then(async (res) => {
          if (isMutedRef.current || controller.signal.aborted || myEpoch !== speechEpochRef.current) return;
          if (!res.ok) throw new Error("Neural TTS unavailable");
          const blob = await res.blob();
          if (isMutedRef.current || controller.signal.aborted || myEpoch !== speechEpochRef.current) return;
          const audioUrl = URL.createObjectURL(blob);
          const audio = new Audio(audioUrl);
          audio.volume = volumeRef.current;
          activeAudioRef.current = audio;

          // Phase 9: Enter SPEAKING only when audio playback genuinely starts
          audio.onplay = () => {
            isSpeakingRef.current = true;
            voiceDiagnostics.setTtsState("SPEAKING", "OPENAI_NEURAL");
            dispatchEvent("SPEAKING_STARTED");
            startWebBargeInMonitor();
          };
          audio.onended = () => {
            URL.revokeObjectURL(audioUrl);
            activeAudioRef.current = null;
            if (myEpoch === speechEpochRef.current) {
              handleSpeechFinished(onEndCallback);
            }
          };
          audio.onerror = () => {
            URL.revokeObjectURL(audioUrl);
            activeAudioRef.current = null;
            if (!isMutedRef.current && myEpoch === speechEpochRef.current) {
              speakWithBrowserFallback(cleanedText, onEndCallback);
            }
          };
          await audio.play();
        })
        .catch((err) => {
          if (err?.name === "AbortError" || isMutedRef.current || myEpoch !== speechEpochRef.current) {
            isSpeakingRef.current = false;
            return;
          }
          speakWithBrowserFallback(cleanedText, onEndCallback);
        });
    },
    [
      settings,
      isMuted,
      releaseMicrophoneHardware,
      haltAudioOutput,
      dispatchEvent,
      handleSpeechFinished,
      speakWithBrowserFallback,
      startWebBargeInMonitor,
    ],
  );

  // Ordered sentence-boundary streaming TTS queue (prevents audio overlap & starts speaking on first sentence)
  const drainSpeechQueue = useCallback(() => {
    if (speechQueuePlayingRef.current || isMutedRef.current) return;
    const nextSegment = speechQueueRef.current.shift();
    if (!nextSegment) return;
    speechQueuePlayingRef.current = true;
    const myEpoch = speechEpochRef.current;

    const onSegmentDone = () => {
      if (myEpoch !== speechEpochRef.current) {
        speechQueuePlayingRef.current = false;
        return;
      }
      speechQueuePlayingRef.current = false;
      if (speechQueueRef.current.length > 0 && !isMutedRef.current) {
        drainSpeechQueue();
      } else {
        handleSpeechFinished();
      }
    };

    // Play this single segment cleanly without triggering premature return-to-standby if more segments remain
    if (typeof window === "undefined") {
      onSegmentDone();
      return;
    }

    releaseMicrophoneHardware();
    if ((window as any).AndroidBridge?.speakNativeTts) {
      speakWithBrowserFallback(nextSegment, onSegmentDone);
      return;
    }

    const controller = new AbortController();
    ttsAbortRef.current = controller;
    voiceDiagnostics.setTtsState("STARTING", "OPENAI_NEURAL");
    fetch("/api/ai/mascot/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        text: nextSegment,
        voiceType: voiceProfileRef.current || settings.voiceType || "friendly",
        speed: settings.voiceSpeed || 1.0,
        language: settings.language || "en-KE",
      }),
    })
      .then(async (res) => {
        if (isMutedRef.current || controller.signal.aborted || myEpoch !== speechEpochRef.current) {
          speechQueuePlayingRef.current = false;
          return;
        }
        if (!res.ok) throw new Error("Neural TTS unavailable");
        const blob = await res.blob();
        if (isMutedRef.current || controller.signal.aborted || myEpoch !== speechEpochRef.current) {
          speechQueuePlayingRef.current = false;
          return;
        }
        const audioUrl = URL.createObjectURL(blob);
        const audio = new Audio(audioUrl);
        audio.volume = volumeRef.current;
        activeAudioRef.current = audio;
        audio.onplay = () => {
          isSpeakingRef.current = true;
          voiceDiagnostics.setTtsState("SPEAKING", "OPENAI_NEURAL");
          if (machineRef.current.getState() !== "SPEAKING") {
            dispatchEvent("SPEAKING_STARTED");
            startWebBargeInMonitor();
          }
        };
        audio.onended = () => {
          URL.revokeObjectURL(audioUrl);
          activeAudioRef.current = null;
          onSegmentDone();
        };
        audio.onerror = () => {
          URL.revokeObjectURL(audioUrl);
          activeAudioRef.current = null;
          if (!isMutedRef.current && myEpoch === speechEpochRef.current) {
            speakWithBrowserFallback(nextSegment, onSegmentDone);
          } else {
            speechQueuePlayingRef.current = false;
          }
        };
        await audio.play();
      })
      .catch((err) => {
        if (err?.name === "AbortError" || isMutedRef.current || myEpoch !== speechEpochRef.current) {
          speechQueuePlayingRef.current = false;
          return;
        }
        speakWithBrowserFallback(nextSegment, onSegmentDone);
      });
  }, [
    settings.voiceType,
    settings.voiceSpeed,
    settings.language,
    releaseMicrophoneHardware,
    speakWithBrowserFallback,
    dispatchEvent,
    startWebBargeInMonitor,
    handleSpeechFinished,
  ]);

  const enqueueSpeechSegment = useCallback(
    (segment: string) => {
      if (
        !settings.voiceEnabled ||
        settings.autoSpeak === false ||
        isMutedRef.current ||
        typeof window === "undefined"
      ) {
        return;
      }
      const cleaned = MascotVoiceEngine.cleanTextForSpeech(segment);
      if (!cleaned) return;
      lastSpokenReplyRef.current = lastSpokenReplyRef.current
        ? `${lastSpokenReplyRef.current} ${cleaned}`.trim()
        : cleaned;
      speechQueueRef.current.push(cleaned);
      if (!speechQueuePlayingRef.current) {
        drainSpeechQueue();
      }
    },
    [settings.voiceEnabled, settings.autoSpeak, drainSpeechQueue],
  );

  // Persisted Speech Controls (Section 5.3 — localStorage + DB cross-device sync)
  const setVolume = useCallback((nextVolume: number) => {
    const clamped = Math.min(1.0, Math.max(0.1, Number(nextVolume) || 1.0));
    setVolumeState(clamped);
    volumeRef.current = clamped;
    if (activeAudioRef.current) {
      activeAudioRef.current.volume = clamped;
    }
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch { }
  syncUserVoicePreference({ voiceVolume: clamped });
}, [syncUserVoicePreference]);

const setVoiceProfile = useCallback((profile: "friendly" | "professional" | "executive") => {
  setVoiceProfileState(profile);
  voiceProfileRef.current = profile;
  try {
    localStorage.setItem(VOICE_PROFILE_STORAGE_KEY, profile);
  } catch { }
syncUserVoicePreference({ voiceType: profile });
  }, [syncUserVoicePreference]);

const toggleChimes = useCallback(() => {
  setChimesEnabledState((prev) => {
    const next = !prev;
    chimesEnabledRef.current = next;
    try {
      localStorage.setItem(CHIMES_STORAGE_KEY, String(next));
    } catch { }
    syncUserVoicePreference({ chimesEnabled: next });
    return next;
  });
  }, [syncUserVoicePreference]);

const togglePauseVoice = useCallback(() => {
  if (machineRef.current.getState() === "PAUSED") {
    dispatchEvent("RESUME_VOICE");
  } else {
    haltAudioOutput();
    dispatchEvent("PAUSE_VOICE");
  }
}, [dispatchEvent, haltAudioOutput]);

const replayLastResponse = useCallback(() => {
  if (!lastSpokenReplyRef.current) return;
  speak(lastSpokenReplyRef.current);
}, [speak]);

// Switch between the 3 operating modes: NORMAL, HEY_SELLY, CONTINUOUS
const setVoiceMode = useCallback(
  (mode: MascotVoiceMode) => {
    if (settings.voiceEnabled === false && mode !== "NORMAL") {
      toast.error("Enable Voice Assistant in Mascot Settings first.");
      return;
    }
    userOverrodeModeRef.current = true;
    setVoiceModeState(mode);
    wakeWordOptInRef.current = mode === "HEY_SELLY";
    setLastVoiceError(null);
    try {
      localStorage.setItem(VOICE_MODE_STORAGE_KEY, mode);
      localStorage.setItem(WAKEWORD_OPTIN_STORAGE_KEY, String(mode === "HEY_SELLY"));
      if (mode === "HEY_SELLY" || mode === "CONTINUOUS") {
        localStorage.removeItem(EXPLICIT_MIC_OFF_STORAGE_KEY);
      }
    } catch { }

    if (mode === "HEY_SELLY") {
      dispatchEvent("USER_ENABLE_WAKE_WORD");
      toast.success(
        `Hey Selly local standby active — say "${settings.wakePhrases?.[0] || "Hey Selly"}"`,
      );
    } else if (mode === "NORMAL") {
      dispatchEvent("SET_MODE", { mode: "NORMAL" });
      toast("Normal mode (Push-to-Talk) — microphone off until tapped.", { icon: "🔋" });
    } else {
      dispatchEvent("SET_MODE", { mode: "CONTINUOUS" });
      toast.success("Continuous conversation mode enabled (auto-standby after inactivity).");
    }
  },
  [settings.voiceEnabled, settings.wakePhrases, dispatchEvent],
);

// Explicit opt-in wake-word start
const startListeningForWakeWord = useCallback(() => {
  if (isMutedRef.current || !wakeWordOptInRef.current || settings.voiceEnabled === false) return;
  if (machineRef.current.isExplicitlyDisabled()) return;
  dispatchEvent("USER_ENABLE_WAKE_WORD");
}, [settings.voiceEnabled, dispatchEvent]);

// Explicit Push-to-Talk / Active Command start
const startListeningForCommand = useCallback(() => {
  if (settings.voiceEnabled === false) {
    toast.error("Voice assistant is disabled in Mascot Settings.");
    return;
  }
  voiceDiagnostics.startNewActivation("user_push_to_talk", 1.0);
  setLastVoiceError(null);
  dispatchEvent("USER_START_ACTIVE_SESSION");
}, [settings.voiceEnabled, dispatchEvent]);

// Stop active listening
const stopListening = useCallback(() => {
  dispatchEvent("USER_STOP");
}, [dispatchEvent]);

// Immediate privacy kill-switch: disables mic & wake-word standby completely (OFF / DISABLED)
const disableMicrophoneNow = useCallback(() => {
  userOverrodeModeRef.current = true;
  setVoiceModeState("NORMAL");
  wakeWordOptInRef.current = false;
  setLiveTranscript("");
  setLastVoiceError(null);
  try {
    localStorage.setItem(VOICE_MODE_STORAGE_KEY, "NORMAL");
    localStorage.setItem(WAKEWORD_OPTIN_STORAGE_KEY, "false");
    localStorage.setItem(EXPLICIT_MIC_OFF_STORAGE_KEY, "true");
  } catch { }
  dispatchEvent("USER_DISABLE_MIC");
}, [dispatchEvent]);

// Toggle Wake-Word Standby mode ("Hey Selly")
const toggleWakeWord = useCallback(() => {
  setVoiceMode(voiceMode === "HEY_SELLY" ? "NORMAL" : "HEY_SELLY");
}, [voiceMode, setVoiceMode]);

// Toggle Push-to-Talk
const togglePushToTalk = useCallback(() => {
  if (settings.voiceEnabled === false) {
    toast.error("Voice assistant is disabled in Mascot Settings.");
    return;
  }
  if (!machineRef.current.isFullCaptureActive()) {
    voiceDiagnostics.startNewActivation("user_push_to_talk", 1.0);
    setLastVoiceError(null);
  }
  dispatchEvent("USER_TAP_MIC");
}, [settings.voiceEnabled, dispatchEvent]);

// Toggle Mute (synchronous ref + localStorage + immediate audio/mic halt)
const toggleMute = useCallback(() => {
  setIsMuted((prev) => {
    const next = !prev;
    isMutedRef.current = next;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, String(next));
    } catch { }
    if (next) {
      haltAudioOutput();
      dispatchEvent("USER_STOP");
    }
    return next;
  });
}, [haltAudioOutput, dispatchEvent]);

const notifyProcessingStart = useCallback(
  (isVoiceTurn = false) => {
    if (isVoiceTurn || machineRef.current.isMicActive()) {
      dispatchEvent("PROCESSING_STARTED", { isVoiceTurn });
    }
  },
  [dispatchEvent],
);

const notifyExecutingAction = useCallback(() => {
  if (machineRef.current.getState() === "PROCESSING") {
    dispatchEvent("EXECUTING_ACTION_STARTED");
  }
}, [dispatchEvent]);

const notifyWaitingApproval = useCallback(() => {
  const st = machineRef.current.getState();
  if (st === "PROCESSING" || st === "EXECUTING_ACTION") {
    dispatchEvent("WAITING_FOR_APPROVAL_STARTED");
  }
}, [dispatchEvent]);

const notifyProcessingEnd = useCallback(() => {
  const st = machineRef.current.getState();
  if (st === "PROCESSING" || st === "EXECUTING_ACTION" || st === "WAITING_FOR_APPROVAL") {
    dispatchEvent("PROCESSING_COMPLETE");
  }
}, [dispatchEvent]);

// Explicit user-gesture microphone permission request
const requestMicrophoneAccess = useCallback(async () => {
  if (typeof window === "undefined") return false;

  if (hasAndroidNativeVoice()) {
    try {
      (window as any).AndroidBridge.openMicrophoneSettings?.();
    } catch { }
  }

  try {
    if (navigator?.mediaDevices?.getUserMedia) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    } else if (!window.isSecureContext && !hasAndroidNativeVoice()) {
      toast.error("Microphone access requires HTTPS or localhost.");
      return false;
    }
    permissionRef.current = true;
    setPermissionGranted(true);
    setPermissionStatusLabel("granted");
    setLastVoiceError(null);
    try {
      localStorage.removeItem(EXPLICIT_MIC_OFF_STORAGE_KEY);
    } catch { }
    dispatchEvent("PERMISSION_GRANTED");
    if (wakeWordOptInRef.current) {
      dispatchEvent("USER_ENABLE_WAKE_WORD");
      toast.success(`Microphone enabled — say "${settings.wakePhrases?.[0] || "Hey Selly"}" anytime!`);
    } else {
      dispatchEvent("USER_TAP_MIC");
      toast.success("Microphone enabled. Tap the mic anytime to speak.");
    }
    return true;
  } catch (err: any) {
    permissionRef.current = false;
    setPermissionGranted(false);
    setPermissionStatusLabel("denied");
    dispatchEvent("PERMISSION_DENIED", { errorReason: err?.name || "Permission denied" });
    const isAndroidApp =
      typeof navigator !== "undefined" && /SalesmanProAndroid/i.test(navigator.userAgent);
    const isDesktopApp =
      typeof window !== "undefined" && Boolean((window as any).chrome?.webview);
    const blockedHint = isAndroidApp
      ? "Microphone permission was blocked. Allow Microphone in Android App Settings."
      : isDesktopApp
        ? "Microphone permission was blocked. Enable Mic in Windows Privacy > Microphone settings."
        : "Microphone permission was blocked. Allow mic access in your browser site settings.";
    const msg =
      err?.name === "NotAllowedError"
        ? blockedHint
        : err?.name === "NotFoundError"
          ? "No microphone device was detected."
          : "Could not access microphone. Check device permissions and HTTPS.";
    setLastVoiceError(msg);
    toast.error(msg);
    return false;
  }
}, [hasAndroidNativeVoice, settings.wakePhrases, dispatchEvent]);

const micStatusBadge = useMemo(() => getMicStatusBadge(lifecycleState), [lifecycleState]);
const canonicalPhase15State = useMemo(
  () => toPhase15CanonicalState(lifecycleState),
  [lifecycleState],
);

const getVoiceDiagnosticsSnapshot = useCallback((): VoiceDiagnosticSnapshot => {
  const metrics = machineRef.current.getMetrics();
  const hasNative = hasAndroidNativeVoice();
  return voiceDiagnostics.getSnapshot({
    currentState: lifecycleState,
    canonicalPhase15State,
    voiceMode,
    microphoneActive: micStatusBadge.micActive,
    wakeWordEngine: hasNative
      ? "ANDROID_NATIVE_AUDIORECORD_VAD"
      : platformCapabilities.wakeWordEngine,
    speechRecognitionAvailable: isSupported,
    ttsAvailable:
      hasNative || (typeof window !== "undefined" && "speechSynthesis" in window),
    currentSessionId: conversationId,
    currentTimeoutSec: settings.activeInactivityTimeoutSec ?? 45,
    totalSessionsStarted: metrics.sessionsStarted,
    totalWakeWordDetections: metrics.wakeWordActivations,
  });
}, [
  lifecycleState,
  canonicalPhase15State,
  voiceMode,
  micStatusBadge.micActive,
  platformCapabilities.wakeWordEngine,
  isSupported,
  conversationId,
  settings.activeInactivityTimeoutSec,
  hasAndroidNativeVoice,
  diagnosticTick,
]);

return {
  voiceState,
  lifecycleState,
  canonicalPhase15State,
  voiceMode,
  setVoiceMode,
  micStatusBadge,
  isMicActive: micStatusBadge.micActive,
  wakeWordOptIn,
  platformCapabilities,
  isSupported,
  permissionGranted,
  permissionStatusLabel,
  isMuted,
  volume,
  setVolume,
  voiceProfile,
  setVoiceProfile,
  chimesEnabled,
  toggleChimes,
  isVoicePaused: lifecycleState === "PAUSED",
  togglePauseVoice,
  replayLastResponse,
  hasLastSpokenReply: Boolean(lastSpokenReplyRef.current),
  audioLevel,
  isHardwareListening,
  liveTranscript,
  lastVoiceError,
  clearVoiceError: () => setLastVoiceError(null),
  speak,
  enqueueSpeechSegment,
  stopSpeaking,
  interruptAndListen,
  startListeningForWakeWord,
  startListeningForCommand,
  stopListening,
  disableMicrophoneNow,
  toggleWakeWord,
  togglePushToTalk,
  toggleMute,
  requestMicrophoneAccess,
  notifyProcessingStart,
  notifyExecutingAction,
  notifyWaitingApproval,
  notifyProcessingEnd,
  getVoiceMetrics: () => machineRef.current.getMetrics(),
  getVoiceDiagnosticsSnapshot,
};
}
