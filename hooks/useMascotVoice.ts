"use client";

/**
 * hooks/useMascotVoice.ts
 *
 * Full-featured Voice Controller for SalesmanPro AI Mascot.
 * Handles:
 * - Dynamic wake-word detection (e.g. "Hey Selly", "Hi Selly", "Okay Selly", or custom name).
 * - Hands-free continuous multi-turn dialogue with auto-followup timeout.
 * - Push-to-Talk alternative for noisy environments or manual operation.
 * - Instant Barge-In interruption (cancels speech synthesis when user speaks or clicks).
 * - Multilingual speech recognition & synthesis (English and Kiswahili).
 * - 10-State voice state machine with microphone permission recovery.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import toast from "react-hot-toast";
import { MascotSettings } from "@/lib/ai/mascot/types";
import {
  VoiceState,
  MascotVoiceEngine,
  SUPPORTED_VOICE_LANGUAGES,
} from "@/lib/ai/mascot/voiceService";

export interface UseMascotVoiceOptions {
  settings: MascotSettings;
  onWakeWordDetected?: () => void;
  onTranscriptReady?: (transcript: string, isVoice: boolean) => void;
  onStateChange?: (state: VoiceState) => void;
}

export function useMascotVoice({
  settings,
  onWakeWordDetected,
  onTranscriptReady,
  onStateChange,
}: UseMascotVoiceOptions) {
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [isSupported, setIsSupported] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        return localStorage.getItem("salesmanpro_mascot_muted") === "true";
      } catch {
        return false;
      }
    }
    return false;
  });
  const [isContinuousListening, setIsContinuousListening] = useState(settings.continuousListening ?? true);
  const [audioLevel, setAudioLevel] = useState(0);

  const isMutedRef = useRef<boolean>(isMuted);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const recognitionRef = useRef<any>(null);
  const isSpeakingRef = useRef(false);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const lastDispatchedRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const followUpTimerRef = useRef<NodeJS.Timeout | null>(null);
  const activeSessionRef = useRef(false); // True while user is actively conversing hands-free
  const permissionRef = useRef<boolean | null>(null);

  const updateState = useCallback(
    (newState: VoiceState) => {
      setVoiceState(newState);
      if (onStateChange) onStateChange(newState);
    },
    [onStateChange]
  );

  // Check Web Speech API support
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      setIsSupported(Boolean(SpeechRecognition));
    }
  }, []);

  // Barge-In Interruption: Instantly stops neural audio AND browser speech synthesis
  const stopSpeaking = useCallback(() => {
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
      window.speechSynthesis.cancel();
    }
    isSpeakingRef.current = false;
    updateState("idle");
  }, [updateState]);

  const handleSpeechFinished = useCallback(
    (onEndCallback?: () => void) => {
      isSpeakingRef.current = false;
      updateState("idle");

      // Hands-Free Follow-Up Window: Auto-listen for follow-up without requiring wake word
      if (settings.autoListenFollowUp && !isMuted) {
        activeSessionRef.current = true;
        startListeningForCommand();

        if (followUpTimerRef.current) clearTimeout(followUpTimerRef.current);
        followUpTimerRef.current = setTimeout(() => {
          activeSessionRef.current = false;
          if (isContinuousListening && settings.wakeWordEnabled) {
            startListeningForWakeWord();
          } else {
            stopListening();
          }
        }, (settings.followUpTimeoutSec || 8) * 1000);
      } else if (isContinuousListening && settings.wakeWordEnabled) {
        startListeningForWakeWord();
      }

      if (onEndCallback) onEndCallback();
    },
    [settings.autoListenFollowUp, settings.followUpTimeoutSec, settings.wakeWordEnabled, isMuted, isContinuousListening, updateState]
  );

  // Sentence-chunked browser speechSynthesis fallback with best neural voice selection
  const speakWithBrowserFallback = useCallback(
    (text: string, onEndCallback?: () => void) => {
      if (isMutedRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) {
        if (onEndCallback) onEndCallback();
        return;
      }

      const chunks = MascotVoiceEngine.splitIntoSpeechChunks(text, 220);
      if (chunks.length === 0) {
        if (onEndCallback) onEndCallback();
        return;
      }

      const langConfig = SUPPORTED_VOICE_LANGUAGES[settings.language] || SUPPORTED_VOICE_LANGUAGES["en-US"];
      const voices = window.speechSynthesis.getVoices?.() || [];
      const bestVoice = MascotVoiceEngine.selectBestBrowserVoice(
        voices,
        langConfig.code,
        settings.voiceType || "friendly",
      );

      let idx = 0;
      const speakNextChunk = () => {
        if (isMutedRef.current) {
          isSpeakingRef.current = false;
          updateState("idle");
          return;
        }
        if (idx >= chunks.length) {
          handleSpeechFinished(onEndCallback);
          return;
        }
        const utterance = new SpeechSynthesisUtterance(chunks[idx]);
        if (bestVoice) {
          utterance.voice = bestVoice;
        }
        utterance.rate = settings.voiceSpeed || 1.0;
        utterance.pitch = settings.voiceType === "friendly" ? 1.02 : 0.98;
        utterance.lang = langConfig.code;

        utterance.onstart = () => {
          if (isMutedRef.current) {
            window.speechSynthesis.cancel();
            return;
          }
          isSpeakingRef.current = true;
          updateState("speaking");
        };
        utterance.onend = () => {
          idx += 1;
          speakNextChunk();
        };
        utterance.onerror = () => {
          isSpeakingRef.current = false;
          updateState("idle");
          if (onEndCallback) onEndCallback();
        };
        window.speechSynthesis.speak(utterance);
      };

      speakNextChunk();
    },
    [settings, handleSpeechFinished, updateState]
  );

  // Natural Neural TTS (OpenAI gpt-4o-mini-tts / tts-1 -> Gemini TTS) with instant sentence-chunked browser fallback
  const speak = useCallback(
    (text: string, onEndCallback?: () => void) => {
      if (!settings.voiceEnabled || isMutedRef.current || isMuted || typeof window === "undefined") {
        if (onEndCallback) onEndCallback();
        return;
      }

      stopSpeaking();

      const cleanedText = MascotVoiceEngine.cleanTextForSpeech(text);
      if (!cleanedText) {
        if (onEndCallback) onEndCallback();
        return;
      }

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      isSpeakingRef.current = true;
      updateState("speaking");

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
            updateState("idle");
            return;
          }
          speakWithBrowserFallback(cleanedText, onEndCallback);
        });
    },
    [settings, isMuted, stopSpeaking, updateState, handleSpeechFinished, speakWithBrowserFallback]
  );

  // Initialize Speech Recognition instance
  const getRecognition = useCallback(() => {
    if (typeof window === "undefined") return null;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return null;

    if (!recognitionRef.current) {
      const recognition = new SpeechRecognition();
      const langConfig = SUPPORTED_VOICE_LANGUAGES[settings.language] || SUPPORTED_VOICE_LANGUAGES["en-US"];
      recognition.lang = langConfig.speechRecognitionLang;
      recognition.interimResults = true;
      recognition.continuous = true;
      recognitionRef.current = recognition;
    }

    return recognitionRef.current;
  }, [settings.language]);

  // Starts continuous listening for wake word
  const startListeningForWakeWord = useCallback(() => {
    if (isMuted || !settings.wakeWordEnabled || isSpeakingRef.current) return;

    const recognition = getRecognition();
    if (!recognition) return;

    try {
      recognition.onstart = () => {
        permissionRef.current = true;
        setPermissionGranted(true);
        updateState("listening_wake_word");
      };

      recognition.onresult = (event: any) => {
        // If user interrupts while speaking, barge in immediately
        if (isSpeakingRef.current) {
          stopSpeaking();
        }

        const lastResult = event.results[event.results.length - 1];
        const transcript = lastResult[0].transcript;

        // P0 Fix: Only dispatch commands on finalized speech results (prevents 4-6 duplicate requests per sentence)
        if (lastResult.isFinal) {
          const match = MascotVoiceEngine.evaluateWakeWord(transcript, settings);
          if (match.matched) {
            updateState("wake_word_detected");
            MascotVoiceEngine.playWakeChime();
            if (onWakeWordDetected) onWakeWordDetected();

            // If user said "Hey Selly show me orders", immediately process the command (with 2s dedupe)
            if (match.commandSnippet && match.commandSnippet.length > 2) {
              const now = Date.now();
              const normalizedSnippet = match.commandSnippet.trim().toLowerCase();
              if (
                lastDispatchedRef.current.text === normalizedSnippet &&
                now - lastDispatchedRef.current.at < 2000
              ) {
                return;
              }
              lastDispatchedRef.current = { text: normalizedSnippet, at: now };
              updateState("understanding");
              if (onTranscriptReady) onTranscriptReady(match.commandSnippet, true);
            } else {
              // Otherwise, switch to capturing the follow-up command
              startListeningForCommand();
            }
          }
        }
      };

      recognition.onerror = (err: any) => {
        if (err.error === "not-allowed" || err.error === "service-not-allowed") {
          permissionRef.current = false;
          setPermissionGranted(false);
          updateState("error");
        }
      };

      recognition.onend = () => {
        // Re-start wake word listening loop if still enabled and idle (unless permission was denied)
        if (
          isContinuousListening &&
          settings.wakeWordEnabled &&
          !isSpeakingRef.current &&
          !isMuted &&
          permissionRef.current !== false
        ) {
          try {
            recognition.start();
          } catch {
            // Already started or busy
          }
        }
      };

      recognition.start();
    } catch {
      // recognition already running
    }
  }, [
    isMuted,
    settings,
    getRecognition,
    updateState,
    onWakeWordDetected,
    onTranscriptReady,
    isContinuousListening,
    stopSpeaking,
  ]);

  // Starts listening for active command (Push-to-Talk or after wake word)
  const startListeningForCommand = useCallback(() => {
    stopSpeaking();
    const recognition = getRecognition();
    if (!recognition) return;

    updateState("capturing_speech");

    try {
      recognition.onresult = (event: any) => {
        const lastResult = event.results[event.results.length - 1];
        if (lastResult.isFinal) {
          const transcript = lastResult[0].transcript.trim();
          if (transcript) {
            updateState("transcribing");
            if (onTranscriptReady) {
              onTranscriptReady(transcript, true);
            }
          }
        }
      };

      recognition.onerror = () => {
        updateState("idle");
      };

      try {
        recognition.start();
      } catch {
        // Already active
      }
    } catch {
      updateState("idle");
    }
  }, [stopSpeaking, getRecognition, updateState, onTranscriptReady]);

  // Stops all speech recognition listening
  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // silent
      }
    }
    if (followUpTimerRef.current) clearTimeout(followUpTimerRef.current);
    updateState("idle");
  }, [updateState]);

  // Toggle Push-To-Talk
  const togglePushToTalk = useCallback(() => {
    if (voiceState === "capturing_speech" || voiceState === "listening_wake_word") {
      stopListening();
    } else {
      startListeningForCommand();
    }
  }, [voiceState, stopListening, startListeningForCommand]);

  // Toggle Mute (synchronous ref + localStorage + immediate audio/STT halt)
  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      try {
        localStorage.setItem("salesmanpro_mascot_muted", String(next));
      } catch { }
      if (next) {
        stopSpeaking();
        stopListening();
      } else if (settings.wakeWordEnabled && isContinuousListening) {
        startListeningForWakeWord();
      }
      return next;
    });
  }, [stopSpeaking, stopListening, settings.wakeWordEnabled, isContinuousListening, startListeningForWakeWord]);

  // Explicitly prompt for mic permission via user gesture to unlock continuous wake-word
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
        stream.getTracks().forEach((track) => track.stop());
      } else if (!window.isSecureContext) {
        toast.error("Microphone access requires HTTPS or localhost.");
        return false;
      }
      permissionRef.current = true;
      setPermissionGranted(true);
      if (settings.wakeWordEnabled && !isMuted) {
        startListeningForWakeWord();
      } else if (!isMuted) {
        startListeningForCommand();
      }
      toast.success("Microphone enabled for voice commands.");
      return true;
    } catch (err: any) {
      permissionRef.current = false;
      setPermissionGranted(false);
      const isAndroidApp =
        typeof navigator !== "undefined" && /SalesmanProAndroid/i.test(navigator.userAgent);
      const isDesktopApp =
        typeof window !== "undefined" && Boolean((window as any).chrome?.webview);
      const blockedHint = isAndroidApp
        ? "Microphone permission was blocked. Tap the Mic settings button or allow Microphone in Android App Settings."
        : isDesktopApp
          ? "Microphone permission was blocked. Enable Mic in the Desktop titlebar or Windows Privacy > Microphone settings."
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
  }, [settings.wakeWordEnabled, isMuted, startListeningForWakeWord, startListeningForCommand]);

  return {
    voiceState,
    isSupported,
    permissionGranted,
    isMuted,
    audioLevel,
    speak,
    stopSpeaking,
    startListeningForWakeWord,
    startListeningForCommand,
    stopListening,
    togglePushToTalk,
    toggleMute,
    requestMicrophoneAccess,
  };
}

