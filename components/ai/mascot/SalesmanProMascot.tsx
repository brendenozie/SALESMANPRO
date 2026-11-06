"use client";

/**
 * components/ai/mascot/SalesmanProMascot.tsx
 *
 * Floating, animated, role-aware AI Business Assistant for SalesmanPro.
 * Embeds seamlessly across the SalesmanPro dashboard without obstructing controls.
 * Features drag-and-drop repositioning, state persistence, voice speech, and safe execution.
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { usePathname } from "next/navigation";
import { useStoreContext } from "@/contexts/StoreContext";
import { MascotAvatar } from "./MascotAvatar";
import { MascotChatPanel } from "./MascotChatPanel";
import {
  MascotState,
  MascotContext,
  MascotMessage,
  MascotActionCard,
  MascotSettings,
} from "@/lib/ai/mascot/types";
import { DEFAULT_MASCOT_SETTINGS } from "@/lib/ai/mascot/settingsService";
import { useMascotVoice } from "@/hooks/useMascotVoice";
import { MascotVoiceEngine } from "@/lib/ai/mascot/voiceService";

export const SalesmanProMascot: React.FC = () => {
  const pathname = usePathname();
  const storeContext = useStoreContext();

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(true);
  const [mascotState, setMascotState] = useState<MascotState>("idle");
  const [settings, setSettings] = useState<MascotSettings>(DEFAULT_MASCOT_SETTINGS);
  const [context, setContext] = useState<MascotContext | null>(null);
  const [suggestedActions, setSuggestedActions] = useState<string[]>([]);
  const [messages, setMessages] = useState<MascotMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeTaskCount, setActiveTaskCount] = useState(0);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 640);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Poll for background task activity across dashboard
  useEffect(() => {
    if (!context?.companyId) return;
    const checkActiveTasks = async () => {
      try {
        const res = await fetch(`/api/ai/mascot/tasks?companyId=${context.companyId}&limit=10`);
        const data = await res.json();
        if (data.success && Array.isArray(data.tasks)) {
          const count = data.tasks.filter((t: any) =>
            ["RUNNING", "QUEUED", "AWAITING_APPROVAL", "RETRYING"].includes(t.status)
          ).length;
          setActiveTaskCount(count);
        }
      } catch {
        // silent
      }
    };
    checkActiveTasks();
    const interval = setInterval(checkActiveTasks, 6000);
    return () => clearInterval(interval);
  }, [context?.companyId]);

  // Position coordinates persisted in localStorage
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const positionLoaded = useRef(false);

  // Load persisted position on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const savedPos = localStorage.getItem("salesmanpro_mascot_pos");
        if (savedPos) {
          setPosition(JSON.parse(savedPos));
        }
      } catch (err) {
        // Fallback default
      }
      positionLoaded.current = true;
    }
  }, []);

  const savePosition = (x: number, y: number) => {
    setPosition({ x, y });
    try {
      localStorage.setItem("salesmanpro_mascot_pos", JSON.stringify({ x, y }));
    } catch (err) {
      // Ignore localStorage errors
    }
  };

  // Fetch real-time mascot context & authorized capabilities & settings
  const fetchContext = useCallback(async () => {
    try {
      const companyId = storeContext?.storeFormData?.id || undefined;
      const res = await fetch(
        `/api/ai/mascot/context?companyId=${companyId || ""}&currentPath=${encodeURIComponent(
          pathname || "",
        )}`,
      );
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setContext(data.context);
          setSuggestedActions(data.suggestedActions || []);
        }
      }

      // Fetch dynamic mascot settings (name, wake word, language)
      const sRes = await fetch(`/api/ai/mascot/settings?companyId=${companyId || ""}`).catch(() => null);
      if (sRes?.ok) {
        const sData = await sRes.json();
        if (sData.success && sData.settings) {
          setSettings(sData.settings);
        }
      }
    } catch (err) {
      console.warn("[MASCOT_CONTEXT_FETCH_WARNING]", err);
    }
  }, [storeContext?.storeFormData?.id, pathname]);

  // Re-fetch context when pathname or store changes
  useEffect(() => {
    fetchContext();
  }, [fetchContext]);

  // Handle sending a chat message or voice query
  const handleSendMessage = useCallback(async (userText: string, isVoice = false) => {
    const userMsg: MascotMessage = {
      id: `msg_${Date.now()}_u`,
      sender: "user",
      text: userText,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    setMascotState("thinking");

    try {
      const res = await fetch("/api/ai/mascot/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userText,
          companyId: context?.companyId,
          currentPath: pathname,
          isVoice,
        }),
      });

      const data = await res.json();

      const mascotMsg: MascotMessage = {
        id: `msg_${Date.now()}_m`,
        sender: "mascot",
        text: data.reply || "I've processed your request.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        deepLinks: data.deepLinks,
        actionCard: data.actionCard,
        state: data.state || "idle",
      };

      setMessages((prev) => [...prev, mascotMsg]);
      setMascotState(data.state || "idle");

      // Update local credit balance
      if (typeof data.creditBalance === "number" && context) {
        setContext({ ...context, aiCreditBalance: data.creditBalance });
      }

      // If voice enabled or query originated via voice, speak reply audibly
      if ((isVoice || settings.autoSpeak) && data.reply && voice.speak) {
        voice.speak(data.reply);
      }
    } catch (err: any) {
      setMascotState("error");
      const errorMsg: MascotMessage = {
        id: `msg_${Date.now()}_err`,
        sender: "mascot",
        text: `Error: ${err.message || "Failed to reach AI assistant."}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  }, [context, pathname, settings.autoSpeak]);

  // Initialize Voice Controller with wake-word and hands-free loop
  const voice = useMascotVoice({
    settings,
    onWakeWordDetected: () => {
      setIsOpen(true);
      setIsMinimized(false);
      setMascotState("wake_word_detected");
    },
    onTranscriptReady: (transcript, isVoice) => {
      handleSendMessage(transcript, isVoice);
    },
    onStateChange: (vs) => {
      if (vs === "speaking") setMascotState("speaking");
      else if (vs === "capturing_speech") setMascotState("capturing_speech");
      else if (vs === "listening_wake_word") setMascotState("listening_wake_word");
      else if (vs === "wake_word_detected") setMascotState("wake_word_detected");
      else if (vs === "transcribing" || vs === "understanding") setMascotState("thinking");
      else if (vs === "idle") setMascotState("idle");
    },
  });

  // Start continuous wake-word listening loop on mount
  useEffect(() => {
    if (settings.enabled && settings.wakeWordEnabled && !voice.isMuted) {
      voice.startListeningForWakeWord();
    }
  }, [settings.enabled, settings.wakeWordEnabled, voice.isMuted]);

  // Handle direct execution of confirmed action card
  const handleExecuteAction = async (card: MascotActionCard) => {
    setLoading(true);
    setMascotState("processing");

    try {
      const res = await fetch("/api/ai/mascot/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          capabilityId: card.capabilityId,
          payload: card.payload,
          companyId: context?.companyId,
          currentPath: pathname,
        }),
      });

      const data = await res.json();

      const confirmMsg: MascotMessage = {
        id: `msg_${Date.now()}_exec`,
        sender: "mascot",
        text: data.reply || "Operation executed successfully.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        deepLinks: data.deepLinks,
        state: data.success ? "success" : "error",
      };

      setMessages((prev) => [...prev, confirmMsg]);
      setMascotState(data.success ? "success" : "error");

      // Reset to idle after 4 seconds
      setTimeout(() => setMascotState("idle"), 4000);
    } catch (err: any) {
      setMascotState("error");
    } finally {
      setLoading(false);
    }
  };

  // Handle approving or rejecting an approval ticket
  const handleApproveTicket = async (approvalId: string, action: "APPROVE" | "REJECT") => {
    setLoading(true);
    setMascotState("processing");

    try {
      const res = await fetch("/api/ai/mascot/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approvalId,
          action,
          companyId: context?.companyId,
        }),
      });

      const data = await res.json();

      const msg: MascotMessage = {
        id: `msg_${Date.now()}_app`,
        sender: "mascot",
        text: data.reply || (action === "APPROVE" ? "Approved and executed." : "Action cancelled."),
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        deepLinks: data.deepLinks,
        state: data.success ? "success" : "idle",
      };

      setMessages((prev) => [...prev, msg]);
      setMascotState(data.success ? "success" : "idle");
      setTimeout(() => setMascotState("idle"), 4000);
    } catch (err: any) {
      setMascotState("error");
    } finally {
      setLoading(false);
    }
  };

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
        className={`fixed z-[99999] pointer-events-none transition-all duration-300 ${
          isOpen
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
                onSend={handleSendMessage}
                onExecuteAction={handleExecuteAction}
                onApproveTicket={handleApproveTicket}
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

            {/* Unread Alert Badge */}
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-rose-500 text-white font-bold text-[10px] rounded-full flex items-center justify-center border-2 border-slate-900 shadow">
                {unreadCount}
              </span>
            )}

            {/* Active Background Tasks Badge */}
            {activeTaskCount > 0 && unreadCount === 0 && (
              <span
                title={`${activeTaskCount} background task${activeTaskCount > 1 ? 's' : ''} running`}
                className="absolute -top-1 -right-1 px-1.5 py-0.5 bg-indigo-600 text-white font-bold text-[9px] rounded-full flex items-center gap-1 border-2 border-slate-900 shadow animate-pulse"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                {activeTaskCount}
              </span>
            )}

            {/* Hover Tooltip with Wake-Word Cue */}
            <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-2.5 py-1 bg-slate-900 text-white text-xs font-semibold rounded-xl shadow-lg border border-slate-800 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap">
              {settings.name || "Selly"} • Say "{settings.wakePhrases?.[0] || 'Hey Selly'}"
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </>
  );
};
