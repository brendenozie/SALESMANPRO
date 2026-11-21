"use client";

/**
 * hooks/useMascotVoice.ts
 *
 * Phase 14 — Intelligent Voice Activation, Local Wake-Word Standby & Battery Optimization Controller.
 *
 * Guarantees:
 * - Implements the canonical 11-state VoiceLifecycleMachine:
 *   OFF | IDLE | WAKE_WORD_STANDBY | WAKE_WORD_DETECTED | ACTIVE_LISTENING |
 *   PROCESSING | SPEAKING | CONTINUOUS_CONVERSATION | RETURNING_TO_STANDBY |
 *   PERMISSION_DENIED | UNAVAILABLE
 * - Supports 3 explicit operating modes:
 *   NORMAL (Push-to-Talk, mic off when idle)
 *   HEY_SELLY (Local zero-cloud-streaming VAD wake-word standby + auto return to standby)
 *   CONTINUOUS (Active conversation follow-up + auto return to standby/off)
 * - Default inactivity timeout: 45 seconds (configurable: 30, 45, 60, 120s).
 * - Never terminates while user is speaking, PROCESSING, or SPEAKING.
 * - Releases all microphone hardware (MediaStream tracks, AudioContext, SpeechRecognition)
 *   on app backgrounding, screen lock, battery saver, tab suspension, unload/exit,
 *   permission denial/revocation, device removal, or explicit user deactivation.
 * - Syncs live microphone state to Desktop WebView2 & Android WebAppInterface shells.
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
} from "@/lib/ai/mascot/voiceLifecycle";
import { LocalWakeWordStandbyController } from "@/lib/ai/mascot/localWakeWordDetector";
import { MascotCrossPlatformAdapter } from "@/lib/ai/mascot/crossPlatformAdapter";

export interface UseMascotVoiceOptions {
  settings: MascotSettings;
  onWakeWordDetected?: () => void;
  onTranscriptReady?: (transcript: string, isVoice: boolean) => void;
  onStateChange?: (state: VoiceState) => void;
  onLifecycleStateChange?: (state: VoiceLifecycleState) => void;
}

const MUTE_STORAGE_KEY = "salesmanpro_mascot_muted";
const WAKEWORD_OPTIN_STORAGE_KEY = "salesmanpro_mascot_wakeword_optin_v2";
const VOICE_MODE_STORAGE_KEY = "salesmanpro_mascot_voice_mode_v2";
const EXPLICIT_MIC_OFF_STORAGE_KEY = "salesmanpro_mascot_mic_explicit_off_v2";

export function useMascotVoice({
  settings,
  onWakeWordDetected,
  onTranscriptReady,
  onStateChange,
  onLifecycleStateChange,
}: UseMascotVoiceOptions) {
  const platformCapabilities = useMemo(
    () => MascotCrossPlatformAdapter.getPlatformCapabilities(),
    [],
  );

  // Foreground Hey Selly wake-word standby is enabled by default unless user explicitly turned mic/wake-word off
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
    return "HEY_SELLY";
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
  const [liveTranscript, setLiveTranscript] = useState<string>("");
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

  const isMutedRef = useRef<boolean>(isMuted);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const wakeWordOptInRef = useRef<boolean>(wakeWordOptIn);
  useEffect(() => {
    wakeWordOptInRef.current = wakeWordOptIn;
  }, [wakeWordOptIn]);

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

  // Local Stage-1 zero-cloud-streaming wake-word standby controller
  const localStandbyRef = useRef<LocalWakeWordStandbyController | null>(null);
  const wakeVerifyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync voiceMode when store settings load asynchronously from /api/ai/mascot/settings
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

    // Default to HEY_SELLY foreground wake-word standby when voice is enabled
    const targetMode: MascotVoiceMode =
      settings.voiceMode === "CONTINUOUS" ? "CONTINUOUS" : "HEY_SELLY";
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
  const isSpeakingRef = useRef(false);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const lastDispatchedRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const inactivityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxSessionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const standbyTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const permissionRef = useRef<boolean | null>(null);

  // Notify Desktop WebView2 / Android native shell whenever voice state changes
  const notifyNativeShellState = useCallback((nextLifecycle: VoiceLifecycleState) => {
    if (typeof window === "undefined") return;
    const badge = getMicStatusBadge(nextLifecycle);
    const payload = {
      type: "VOICE_STATE_CHANGED",
      state: nextLifecycle,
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
      if (onLifecycleStateChange) onLifecycleStateChange(nextLifecycle);
      if (onStateChange) onStateChange(legacy);
    },
    [notifyNativeShellState, onLifecycleStateChange, onStateChange],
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
  }, []);

  const stopSpeechRecognitionOnly = useCallback(() => {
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
  }, []);

  // Hard release of ALL microphone hardware (SpeechRecognition + Local VAD MediaStream + AudioContext)
  const releaseMicrophoneHardware = useCallback(() => {
    clearAllTimers();
    setAudioLevel(0);
    stopSpeechRecognitionOnly();
    if (localStandbyRef.current) {
      localStandbyRef.current.stop();
    }
  }, [clearAllTimers, stopSpeechRecognitionOnly]);

  // Immediately halt TTS audio (neural + browser)
  const haltAudioOutput = useCallback(() => {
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
    isSpeakingRef.current = false;
  }, []);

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
    }, 650);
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
      const res = machineRef.current.transition(event, meta);
      if (res.shouldStopSpeaking) haltAudioOutput();
      if (res.shouldReleaseMic) releaseMicrophoneHardware();
      syncStateFromMachine(res.nextState);

      if (res.nextTimeoutSec !== null) {
        scheduleInactivityTimeout(res.nextTimeoutSec);
      } else if (
        res.nextState === "PROCESSING" ||
        res.nextState === "SPEAKING" ||
        res.nextState === "OFF" ||
        res.nextState === "IDLE" ||
        res.nextState === "PERMISSION_DENIED" ||
        res.nextState === "UNAVAILABLE"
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
          !recognitionActiveRef.current)
      ) {
        // Pause local standby VAD while full active speech capture runs
        localStandbyRef.current?.stop();
        scheduleMaxSessionCap();
        startActiveSpeechCaptureRef.current();
      } else if (
        res.shouldStartWakeWordStandby ||
        (res.nextState === "WAKE_WORD_STANDBY" && !recognitionActiveRef.current)
      ) {
        stopSpeechRecognitionOnly();
        startLocalWakeWordStandbyRef.current();
      }

      return res;
    },
    [
      haltAudioOutput,
      releaseMicrophoneHardware,
      syncStateFromMachine,
      scheduleInactivityTimeout,
      scheduleStandbyCompletion,
      scheduleMaxSessionCap,
      stopSpeechRecognitionOnly,
    ],
  );

  // Check Web Speech API support & live Microphone Permission API on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const supported = Boolean(SpeechRecognition);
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
          !isMutedRef.current
        ) {
          startLocalWakeWordStandbyRef.current();
        }
      }, 120);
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
   * - Uses native on-device KWS bridge when available (AndroidBridge / electronAPI).
   * - Otherwise runs foreground-only wake-word phrase standby with zero competing
   *   getUserMedia streams and immediate interim+final "Hey Selly" matching (so the
   *   phrase is never clipped by SpeechRecognition cold-start latency).
   * - Never invokes the AI engine until "Hey Selly" is matched; immediately releases
   *   the microphone when backgrounded, screen-locked, in Battery Saver, or disabled.
   */
  const startLocalWakeWordStandby = useCallback(() => {
    if (typeof window === "undefined") return;
    if (settings.voiceEnabled === false || isMutedRef.current) return;
    if (
      typeof document !== "undefined" &&
      document.hidden &&
      !platformCapabilities.supportsBackgroundWakeWord
    ) {
      dispatchEvent("APP_BACKGROUNDED");
      return;
    }

    // Ensure no competing getUserMedia stream holds the mic hardware
    localStandbyRef.current?.stop();
    stopSpeechRecognitionOnly();

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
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
      recognition.continuous = true;
      recognitionRef.current = recognition;

      let triggeredThisSession = false;
      let pendingWakeTimer: ReturnType<typeof setTimeout> | null = null;

      const clearPendingWake = () => {
        if (pendingWakeTimer) {
          clearTimeout(pendingWakeTimer);
          pendingWakeTimer = null;
        }
      };

      const activateFromWake = (commandSnippet?: string) => {
        if (triggeredThisSession) return;
        triggeredThisSession = true;
        clearPendingWake();
        stopSpeechRecognitionOnly();

        MascotVoiceEngine.playWakeChime();
        if (onWakeWordDetected) onWakeWordDetected();
        dispatchEvent("WAKE_WORD_DETECTED");

        const cleanedCmd = (commandSnippet || "").trim();
        if (cleanedCmd.length > 2) {
          setLiveTranscript(cleanedCmd);
          const now = Date.now();
          const normalized = cleanedCmd.toLowerCase();
          if (
            lastDispatchedRef.current.text === normalized &&
            now - lastDispatchedRef.current.at < 2000
          ) {
            dispatchEvent("WAKE_WORD_CONFIRMED");
            return;
          }
          lastDispatchedRef.current = { text: normalized, at: now };
          dispatchEvent("TRANSCRIPT_FINALIZED", { isVoiceTurn: true });
          if (onTranscriptReady) onTranscriptReady(cleanedCmd, true);
        } else {
          setLiveTranscript("");
          toast.success(`Listening — go ahead and ask ${settings.name || "Selly"}!`, {
            id: "selly-wake-toast",
            duration: 3000,
            icon: "🎙️",
          });
          // User said "Hey Selly" -> brief 180ms handoff so browser releases wake recognizer cleanly before opening command capture
          setTimeout(() => {
            if (machineRef.current.getState() === "WAKE_WORD_DETECTED") {
              dispatchEvent("WAKE_WORD_CONFIRMED");
            }
          }, 180);
        }
      };

      recognition.onstart = () => {
        recognitionActiveRef.current = true;
        permissionRef.current = true;
        setPermissionGranted(true);
        setPermissionStatusLabel("granted");
        machineRef.current.updateConfig({ permissionGranted: true });
      };

      recognition.onspeechstart = () => {
        setAudioLevel(0.45);
      };

      recognition.onspeechend = () => {
        setAudioLevel(0);
      };

      recognition.onresult = (event: any) => {
        if (triggeredThisSession || machineRef.current.getState() !== "WAKE_WORD_STANDBY") {
          return;
        }

        // Check all recent results in the event in case "Hey Selly" was split across result segments
        let combinedTranscript = "";
        let latestIsFinal = false;
        for (let i = event.resultIndex || 0; i < event.results.length; i++) {
          const seg = (event.results[i]?.[0]?.transcript || "").trim();
          if (seg) combinedTranscript = (combinedTranscript + " " + seg).trim();
          if (event.results[i]?.isFinal) latestIsFinal = true;
        }
        if (!combinedTranscript) return;
        setLiveTranscript(combinedTranscript);

        const match = MascotVoiceEngine.evaluateWakeWord(combinedTranscript, {
          name: settings.name,
          wakePhrases: settings.wakePhrases,
          language: settings.language,
          wakeWordSensitivity: settings.wakeWordSensitivity ?? 0.6,
        });

        if (!match.matched) return;

        if (latestIsFinal) {
          activateFromWake(match.commandSnippet);
          return;
        }

        // Interim match: give user 650ms in case they are saying a command in the same breath
        // ("Hey Selly what are my sales?"), otherwise immediately chime & start ACTIVE_LISTENING!
        clearPendingWake();
        pendingWakeTimer = setTimeout(() => {
          activateFromWake(match.commandSnippet);
        }, match.commandSnippet && match.commandSnippet.length > 0 ? 850 : 350);
      };

      recognition.onerror = (err: any) => {
        clearPendingWake();
        recognitionActiveRef.current = false;
        setAudioLevel(0);
        const code = err?.error || "";
        if (code === "not-allowed" || code === "service-not-allowed") {
          // If browser blocked auto-start before first user gesture, wait for first click/key gesture instead of locking into PERMISSION_DENIED
          if (permissionRef.current !== false && permissionStatusLabel !== "denied") {
            const retryOnGesture = () => {
              window.removeEventListener("pointerdown", retryOnGesture);
              window.removeEventListener("keydown", retryOnGesture);
              if (wakeWordOptInRef.current && !isMutedRef.current) {
                machineRef.current.updateConfig({ permissionGranted: true });
                dispatchEvent("USER_ENABLE_WAKE_WORD");
              }
            };
            window.addEventListener("pointerdown", retryOnGesture, { once: true });
            window.addEventListener("keydown", retryOnGesture, { once: true });
            return;
          }
          permissionRef.current = false;
          setPermissionGranted(false);
          setPermissionStatusLabel("denied");
          dispatchEvent("PERMISSION_DENIED", { errorReason: "Microphone permission denied" });
        } else if (code === "audio-capture") {
          dispatchEvent("DEVICE_UNAVAILABLE", { errorReason: "No microphone hardware detected" });
        }
        // Ignore transient "no-speech" / "aborted" in standby; onend handles clean restart if still in standby
      };

      recognition.onend = () => {
        clearPendingWake();
        recognitionActiveRef.current = false;
        setAudioLevel(0);

        // Restart standby ONLY if still explicitly in WAKE_WORD_STANDBY, foreground visible, unmuted, and permitted
        if (
          !triggeredThisSession &&
          machineRef.current.getState() === "WAKE_WORD_STANDBY" &&
          wakeWordOptInRef.current &&
          !isMutedRef.current &&
          !isSpeakingRef.current &&
          permissionRef.current !== false &&
          (typeof document === "undefined" || !document.hidden)
        ) {
          setTimeout(() => {
            if (
              machineRef.current.getState() === "WAKE_WORD_STANDBY" &&
              wakeWordOptInRef.current &&
              !isMutedRef.current &&
              !recognitionActiveRef.current &&
              (typeof document === "undefined" || !document.hidden)
            ) {
              startLocalWakeWordStandbyRef.current();
            }
          }, 300);
        }
      };

      recognition.start();
    } catch {
      dispatchEvent("DEVICE_UNAVAILABLE", {
        errorReason: "Failed to start wake-word standby",
      });
    }
  }, [
    settings.voiceEnabled,
    settings.language,
    settings.name,
    settings.wakePhrases,
    settings.wakeWordSensitivity,
    platformCapabilities.supportsBackgroundWakeWord,
    stopSpeechRecognitionOnly,
    dispatchEvent,
    onWakeWordDetected,
    onTranscriptReady,
  ]);

  startLocalWakeWordStandbyRef.current = startLocalWakeWordStandby;

  /**
   * Full Active Speech Capture Starter (ACTIVE_LISTENING / CONTINUOUS_CONVERSATION):
   * Single-turn SpeechRecognition with speech-activity-gated inactivity timer.
   */
  const startActiveSpeechCapture = useCallback(() => {
    if (typeof window === "undefined") return;
    if (settings.voiceEnabled === false) return;
    if (typeof document !== "undefined" && document.hidden) {
      dispatchEvent("APP_BACKGROUNDED");
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      dispatchEvent("DEVICE_UNAVAILABLE", {
        errorReason: "Speech recognition unavailable in this browser",
      });
      return;
    }

    stopSpeechRecognitionOnly();

    try {
      const recognition = new SpeechRecognition();
      const langConfig =
        SUPPORTED_VOICE_LANGUAGES[settings.language] || SUPPORTED_VOICE_LANGUAGES["en-US"];
      recognition.lang = langConfig.speechRecognitionLang;
      recognition.interimResults = true;
      recognition.continuous = false; // Single utterance per turn for battery & clean mic release
      recognitionRef.current = recognition;

      recognition.onstart = () => {
        recognitionActiveRef.current = true;
        permissionRef.current = true;
        setPermissionGranted(true);
        setPermissionStatusLabel("granted");
        machineRef.current.updateConfig({ permissionGranted: true });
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

        const lastResult = event.results[event.results.length - 1];
        const transcript = (lastResult?.[0]?.transcript || "").trim();

        if (transcript.length > 0) {
          setLiveTranscript(transcript);
          const current = machineRef.current.getState();
          if (current === "ACTIVE_LISTENING" || current === "CONTINUOUS_CONVERSATION") {
            const res = machineRef.current.transition("SPEECH_ACTIVITY");
            if (res.nextTimeoutSec !== null) {
              scheduleInactivityTimeout(res.nextTimeoutSec);
            }
          }
        }

        if (!lastResult?.isFinal || !transcript) return;

        // If the user repeated "Hey Selly <command>" while already in ACTIVE_LISTENING, strip the wake prefix cleanly
        const wakeCheck = MascotVoiceEngine.evaluateWakeWord(transcript, {
          name: settings.name,
          wakePhrases: settings.wakePhrases,
          language: settings.language,
          wakeWordSensitivity: settings.wakeWordSensitivity ?? 0.6,
        });
        const finalCommand =
          wakeCheck.matched && wakeCheck.commandSnippet && wakeCheck.commandSnippet.length > 1
            ? wakeCheck.commandSnippet
            : wakeCheck.matched && (!wakeCheck.commandSnippet || wakeCheck.commandSnippet.length === 0)
              ? "" // user just said "Hey Selly" again while already listening; keep listening for their actual question
              : transcript;

        if (!finalCommand) return;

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
        dispatchEvent("TRANSCRIPT_FINALIZED", { isVoiceTurn: true });
        if (onTranscriptReady) onTranscriptReady(finalCommand, true);
      };

      recognition.onerror = (err: any) => {
        recognitionActiveRef.current = false;
        setAudioLevel(0);
        const code = err?.error || "unknown";
        if (code === "not-allowed" || code === "service-not-allowed") {
          permissionRef.current = false;
          setPermissionGranted(false);
          setPermissionStatusLabel("denied");
          dispatchEvent("PERMISSION_DENIED", { errorReason: "Microphone permission denied" });
        } else if (code === "audio-capture") {
          dispatchEvent("DEVICE_UNAVAILABLE", { errorReason: "No microphone hardware detected" });
        } else if (code === "network") {
          dispatchEvent("NETWORK_ERROR", { errorReason: "Speech recognition network error" });
        }
        // Note: on "no-speech" (browser 5s silence timeout), do NOT immediately kill the 45s active window!
        // Instead let onend restart capture while the 45s inactivity timer is still active.
      };

      recognition.onend = () => {
        recognitionActiveRef.current = false;
        setAudioLevel(0);
        // Keep active listening alive until the user finishes speaking or the 45s inactivity timer expires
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
          }, 220);
        }
      };

      recognition.start();
    } catch {
      dispatchEvent("DEVICE_UNAVAILABLE", {
        errorReason: "Failed to initialize speech recognition",
      });
    }
  }, [
    settings.voiceEnabled,
    settings.language,
    settings.interruptionEnabled,
    stopSpeechRecognitionOnly,
    dispatchEvent,
    scheduleInactivityTimeout,
    onTranscriptReady,
  ]);

  startActiveSpeechCaptureRef.current = startActiveSpeechCapture;

  // Cross-Platform Lifecycle Safety Listeners (Web, Android WebView, Desktop WebView2)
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
      window.removeEventListener("SalesmanProDesktopLifecycle", handleDesktopLifecycle);
      navigator?.mediaDevices?.removeEventListener?.("devicechange", handleDeviceChange);
      haltAudioOutput();
      releaseMicrophoneHardware();
    };
  }, [dispatchEvent, haltAudioOutput, releaseMicrophoneHardware, notifyNativeShellState]);

  // Stop Speaking (Barge-In or Manual)
  const stopSpeaking = useCallback(() => {
    haltAudioOutput();
    if (machineRef.current.getState() === "SPEAKING") {
      dispatchEvent("USER_STOP");
    }
  }, [haltAudioOutput, dispatchEvent]);

  const handleSpeechFinished = useCallback(
    (onEndCallback?: () => void) => {
      isSpeakingRef.current = false;
      dispatchEvent("SPEAKING_FINISHED");
      if (onEndCallback) onEndCallback();
    },
    [dispatchEvent],
  );

  // Sentence-chunked browser speechSynthesis fallback
  const speakWithBrowserFallback = useCallback(
    (text: string, onEndCallback?: () => void) => {
      if (isMutedRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) {
        isSpeakingRef.current = false;
        dispatchEvent("SPEAKING_FINISHED");
        if (onEndCallback) onEndCallback();
        return;
      }

      const chunks = MascotVoiceEngine.splitIntoSpeechChunks(text, 220);
      if (chunks.length === 0) {
        isSpeakingRef.current = false;
        dispatchEvent("SPEAKING_FINISHED");
        if (onEndCallback) onEndCallback();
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
        utterance.pitch = settings.voiceType === "friendly" ? 1.02 : 0.98;
        utterance.lang = langConfig.code;

        utterance.onstart = () => {
          if (isMutedRef.current) {
            window.speechSynthesis.cancel();
            return;
          }
          isSpeakingRef.current = true;
          dispatchEvent("SPEAKING_STARTED");
        };
        utterance.onend = () => {
          idx += 1;
          speakNextChunk();
        };
        utterance.onerror = () => {
          isSpeakingRef.current = false;
          dispatchEvent("SPEAKING_FINISHED");
          if (onEndCallback) onEndCallback();
        };
        window.speechSynthesis.speak(utterance);
      };

      speakNextChunk();
    },
    [settings, dispatchEvent, haltAudioOutput, handleSpeechFinished],
  );

  // Natural Neural TTS (OpenAI -> Gemini -> browser neural voices)
  const speak = useCallback(
    (text: string, onEndCallback?: () => void) => {
      if (
        !settings.voiceEnabled ||
        settings.autoSpeak === false ||
        isMutedRef.current ||
        isMuted ||
        typeof window === "undefined"
      ) {
        if (onEndCallback) onEndCallback();
        return;
      }

      haltAudioOutput();

      const cleanedText = MascotVoiceEngine.cleanTextForSpeech(text);
      if (!cleanedText) {
        if (onEndCallback) onEndCallback();
        return;
      }

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      isSpeakingRef.current = true;
      dispatchEvent("SPEAKING_STARTED");

      fetch("/api/ai/mascot/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          text: cleanedText,
          voiceType: settings.voiceType || "friendly",
          speed: settings.voiceSpeed || 1.0,
          language: settings.language || "en-KE",
        }),
      })
        .then(async (res) => {
          if (isMutedRef.current || controller.signal.aborted) return;
          if (!res.ok) throw new Error("Neural TTS unavailable");
          const blob = await res.blob();
          if (isMutedRef.current || controller.signal.aborted) return;
          const audioUrl = URL.createObjectURL(blob);
          const audio = new Audio(audioUrl);
          activeAudioRef.current = audio;
          audio.onended = () => {
            URL.revokeObjectURL(audioUrl);
            activeAudioRef.current = null;
            handleSpeechFinished(onEndCallback);
          };
          audio.onerror = () => {
            URL.revokeObjectURL(audioUrl);
            activeAudioRef.current = null;
            if (!isMutedRef.current) {
              speakWithBrowserFallback(cleanedText, onEndCallback);
            }
          };
          await audio.play();
        })
        .catch((err) => {
          if (err?.name === "AbortError" || isMutedRef.current) {
            isSpeakingRef.current = false;
            return;
          }
          speakWithBrowserFallback(cleanedText, onEndCallback);
        });
    },
    [
      settings,
      isMuted,
      haltAudioOutput,
      dispatchEvent,
      handleSpeechFinished,
      speakWithBrowserFallback,
    ],
  );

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
    dispatchEvent("USER_ENABLE_WAKE_WORD");
  }, [settings.voiceEnabled, dispatchEvent]);

  // Explicit Push-to-Talk / Active Command start
  const startListeningForCommand = useCallback(() => {
    if (settings.voiceEnabled === false) {
      toast.error("Voice assistant is disabled in Mascot Settings.");
      return;
    }
    dispatchEvent("USER_START_ACTIVE_SESSION");
  }, [settings.voiceEnabled, dispatchEvent]);

  // Stop active listening
  const stopListening = useCallback(() => {
    dispatchEvent("USER_STOP");
  }, [dispatchEvent]);

  // Immediate privacy kill-switch: disables mic & wake-word standby completely (OFF)
  const disableMicrophoneNow = useCallback(() => {
    userOverrodeModeRef.current = true;
    setVoiceModeState("NORMAL");
    wakeWordOptInRef.current = false;
    setLiveTranscript("");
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

  const notifyProcessingEnd = useCallback(() => {
    if (machineRef.current.getState() === "PROCESSING") {
      dispatchEvent("PROCESSING_COMPLETE");
    }
  }, [dispatchEvent]);

  // Explicit user-gesture microphone permission request
  const requestMicrophoneAccess = useCallback(async () => {
    if (typeof window === "undefined") return false;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error("Voice recognition is not supported in this browser. Try Chrome or Edge.");
      return false;
    }

    try {
      if (navigator?.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        // Immediately release raw MediaStream tracks after permission verification
        stream.getTracks().forEach((track) => track.stop());
      } else if (!window.isSecureContext) {
        toast.error("Microphone access requires HTTPS or localhost.");
        return false;
      }
      permissionRef.current = true;
      setPermissionGranted(true);
      setPermissionStatusLabel("granted");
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
      toast.error(msg);
      return false;
    }
  }, [dispatchEvent]);

  const micStatusBadge = useMemo(() => getMicStatusBadge(lifecycleState), [lifecycleState]);

  return {
    voiceState,
    lifecycleState,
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
    audioLevel,
    liveTranscript,
    speak,
    stopSpeaking,
    startListeningForWakeWord,
    startListeningForCommand,
    stopListening,
    disableMicrophoneNow,
    toggleWakeWord,
    togglePushToTalk,
    toggleMute,
    requestMicrophoneAccess,
    notifyProcessingStart,
    notifyProcessingEnd,
    getVoiceMetrics: () => machineRef.current.getMetrics(),
  };
}
