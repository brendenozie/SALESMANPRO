"use client";

/**
 * components/ai/mascot/SalesmanProMascot.tsx
 *
 * Floating, animated, role-aware AI Business Assistant for SalesmanPro.
 * Embeds seamlessly across the SalesmanPro dashboard without obstructing controls.
 * Features drag-and-drop repositioning, persistent multi-turn conversation memory,
 * voice speech, and safe human-in-the-loop execution.
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MicrophoneIcon } from "@heroicons/react/24/solid";
import { MascotAvatar } from "./MascotAvatar";
import { MascotChatPanel } from "./MascotChatPanel";
import { useMascotVoice } from "@/hooks/useMascotVoice";
import {
  MascotProvider,
  useMascotSession,
  useOptionalMascotSession,
} from "@/contexts/MascotContext";

export interface SalesmanProMascotProps {
  companyId?: string;
}

const SalesmanProMascotInner: React.FC = () => {
  const {
    isOpen,
    setIsOpen,
    setIsMinimized,
    conversationId,
    mascotState,
    setMascotState,
    settings,
    context,
    suggestedActions,
    messages,
    loading,
    unreadCount,
    setUnreadCount,
    activeTaskCount,
    sendMessage,
    cancelActiveRequest,
    executeActionCard,
    approveTicket,
  } = useMascotSession();

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 640);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Position coordinates persisted in localStorage
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const positionLoaded = useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const savedPos = localStorage.getItem("salesmanpro_mascot_pos");
        if (savedPos) {
          setPosition(JSON.parse(savedPos));
        }
      } catch {
        // Fallback default
      }
      positionLoaded.current = true;
    }
  }, []);

  const savePosition = (x: number, y: number) => {
    setPosition({ x, y });
    try {
      localStorage.setItem("salesmanpro_mascot_pos", JSON.stringify({ x, y }));
    } catch {
      // Ignore localStorage errors
    }
  };

  const voiceRef = useRef<any>(null);

  const handleWakeWordDetected = useCallback(() => {
    setIsOpen(true);
    setIsMinimized(false);
    setMascotState("wake_word_detected");
  }, [setIsOpen, setIsMinimized, setMascotState]);

  const handleTranscriptReady = useCallback(
    (transcript: string, isVoice: boolean) => {
      voiceRef.current?.notifyProcessingStart?.(isVoice);
      let replyDispatched = false;
      const canSpeak = () =>
        Boolean(
          voiceRef.current &&
          !voiceRef.current.isMuted &&
          settings.autoSpeak !== false,
        );
      sendMessage(transcript, isVoice, (reply) => {
          replyDispatched = true;
          if (canSpeak() && voiceRef.current.speak) {
            voiceRef.current.speak(reply);
          } else {
            voiceRef.current?.notifyProcessingEnd?.();
          }
        },
        (segment) => {
          replyDispatched = true;
          if (canSpeak() && voiceRef.current.enqueueSpeechSegment) {
            voiceRef.current.enqueueSpeechSegment(segment);
          }
        },
      ).finally(() => {
        // Guarantee voice state machine never gets stuck in PROCESSING if request errors or returns no reply
        if (!replyDispatched) {
          voiceRef.current?.notifyProcessingEnd?.();
        }
      });
    },
    [sendMessage, settings.autoSpeak],
  );

  const handleVoiceInterrupt = useCallback(() => {
    cancelActiveRequest();
  }, [cancelActiveRequest]);

  const handleVoiceStateChange = useCallback(
    (vs: string) => {
      if (vs === "speaking") setMascotState("speaking");
      else if (vs === "capturing_speech") setMascotState("capturing_speech");
      else if (vs === "listening_wake_word") setMascotState("listening_wake_word");
      else if (vs === "wake_word_detected") setMascotState("wake_word_detected");
      else if (vs === "transcribing" || vs === "understanding" || vs === "executing") setMascotState("thinking");
      else if (vs === "waiting_approval") setMascotState("needs_approval");
      else if (vs === "idle") setMascotState("idle");
    },
    [setMascotState],
  );

  // Initialize Single Authoritative Voice Controller
  const voice = useMascotVoice({
    settings,
    conversationId,
    onWakeWordDetected: handleWakeWordDetected,
    onTranscriptReady: handleTranscriptReady,
    onInterrupt: handleVoiceInterrupt,
    onStateChange: handleVoiceStateChange,
  });
  voiceRef.current = voice;

  // Sync approval / action states into the single voice state machine
  useEffect(() => {
    if (mascotState === "needs_approval") {
      voiceRef.current?.notifyWaitingApproval?.();
    } else if (mascotState === "processing") {
      voiceRef.current?.notifyExecutingAction?.();
    }
  }, [mascotState]);

  const handleSend = useCallback(
    async (userText: string, isVoice = false) => {
      if (isVoice) voiceRef.current?.notifyProcessingStart?.(true);
      let replyDispatched = false;
      try {
        await sendMessage(userText, isVoice, (reply) => {
          replyDispatched = true;
          if (isVoice && voiceRef.current && !voiceRef.current.isMuted && voiceRef.current.speak && settings.autoSpeak !== false) {
            voiceRef.current.speak(reply);
          } else if (isVoice) {
            voiceRef.current?.notifyProcessingEnd?.();
          }
        });
      } finally {
        if (isVoice && !replyDispatched) {
          voiceRef.current?.notifyProcessingEnd?.();
        }
      }
    },
    [sendMessage, settings.autoSpeak],
  );

  // If mascot is disabled by store settings, do not render
  if (context && context.mascotEnabled === false) {
    return null;
  }

  return (
    <>
      {/* Mobile tap-outside backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-xs z-[99998] sm:hidden pointer-events-auto"
          onClick={() => {
            setIsOpen(false);
            setIsMinimized(true);
          }}
          aria-hidden="true"
        />
      )}

      <div
        className={`fixed z-[99999] pointer-events-none transition-all duration-300 ${isOpen
          ? "inset-x-2.5 bottom-2 sm:inset-auto sm:bottom-6 sm:right-6"
          : "bottom-4 right-4 sm:bottom-6 sm:right-6"
          }`}
      >
        <AnimatePresence>
          {isOpen ? (
            // Expanded Conversational Chat Panel
            <motion.div
              drag={!isMobile}
              dragMomentum={false}
              onDragEnd={(_: any, info: any) => {
                if (!isMobile) savePosition(info.point.x, info.point.y);
              }}
              className="pointer-events-auto shadow-2xl rounded-3xl w-full sm:w-auto"
            >
              <MascotChatPanel
                context={context}
                state={mascotState}
                suggestedActions={suggestedActions}
                onClose={() => setIsOpen(false)}
                onMinimize={() => {
                  setIsOpen(false);
                  setIsMinimized(true);
                }}
                onSend={handleSend}
                onExecuteAction={executeActionCard}
                onApproveTicket={approveTicket}
                messages={messages}
                loading={loading}
                settings={settings}
                voiceController={voice}
              />
            </motion.div>
          ) : (
            // Minimized Floating Character Orb
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.94 }}
              drag
              dragMomentum={false}
              onDragEnd={(_: any, info: any) => savePosition(info.point.x, info.point.y)}
              onClick={() => {
                setIsOpen(true);
                setIsMinimized(false);
                setUnreadCount(0);
              }}
              className="pointer-events-auto relative group flex items-center justify-center p-1 bg-slate-900/90 hover:bg-slate-900 backdrop-blur-md rounded-3xl border border-slate-700/80 shadow-2xl cursor-pointer transition-shadow hover:shadow-indigo-500/20"
            >
              <MascotAvatar state={mascotState} size="md" />

              {/* Integrated Mic Quick-Toggle Badge merged into the Mascot Orb */}
              {settings.voiceEnabled !== false && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (voice.permissionGranted === false) {
                      voice.requestMicrophoneAccess?.();
                    } else if (voice.isMicActive) {
                      voice.disableMicrophoneNow?.();
                    } else {
                      setIsOpen(true);
                      setIsMinimized(false);
                      setUnreadCount(0);
                      voice.togglePushToTalk?.();
                    }
                  }}
                  title={
                    voice.isMicActive
                      ? "Mic active — tap to turn microphone off"
                      : voice.permissionGranted === false
                        ? "Tap to enable microphone permission"
                        : "Tap to speak to Selly"
                  }
                  aria-label={voice.isMicActive ? "Turn microphone off" : "Tap to speak"}
                  className={`absolute -bottom-1 -left-1 w-6 h-6 rounded-full flex items-center justify-center border-2 border-slate-900 shadow-md transition-all cursor-pointer ${voice.lifecycleState === "ACTIVE_LISTENING" ||
                      voice.lifecycleState === "WAKE_WORD_DETECTED" ||
                      voice.lifecycleState === "CONTINUOUS_CONVERSATION"
                      ? "bg-emerald-500 text-white animate-pulse"
                      : voice.lifecycleState === "WAKE_WORD_STANDBY"
                        ? "bg-purple-600 text-white"
                        : voice.permissionGranted === false
                          ? "bg-rose-600 text-white"
                          : "bg-slate-700/90 text-slate-300 hover:bg-indigo-600 hover:text-white opacity-80 group-hover:opacity-100"
                    }`}
                >
                  <MicrophoneIcon className="w-3 h-3" />
                </button>
              )}

              {/* Unread Alert Badge */}
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-rose-500 text-white font-bold text-[10px] rounded-full flex items-center justify-center border-2 border-slate-900 shadow">
                  {unreadCount}
                </span>
              )}

              {/* Active Background Tasks Badge */}
              {activeTaskCount > 0 && unreadCount === 0 && (
                <span
                  title={`${activeTaskCount} background task${activeTaskCount > 1 ? "s" : ""
                    } running`}
                  className="absolute -top-1 -right-1 px-1.5 py-0.5 bg-indigo-600 text-white font-bold text-[9px] rounded-full flex items-center gap-1 border-2 border-slate-900 shadow animate-pulse"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  {activeTaskCount}
                </span>
              )}

              {/* Hover Tooltip — honest mic/wake-word cue */}
              <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-xl shadow-lg border border-slate-800 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap">
                {voice.lifecycleState === "WAKE_WORD_STANDBY"
                  ? `${settings.name || "Selly"} • Wake-word standby ("${settings.wakePhrases?.[0] || "Hey Selly"}")`
                  : `${settings.name || "Selly"} • ${voice.micStatusBadge?.label || "Microphone off"}`}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};

export const SalesmanProMascot: React.FC<SalesmanProMascotProps> = ({
  companyId,
}) => {
  const existingSession = useOptionalMascotSession();

  if (existingSession) {
    return <SalesmanProMascotInner />;
  }

  return (
    <MascotProvider companyId={companyId}>
      <SalesmanProMascotInner />
    </MascotProvider>
  );
};
