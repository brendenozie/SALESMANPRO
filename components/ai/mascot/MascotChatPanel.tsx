"use client";

/**
 * components/ai/mascot/MascotChatPanel.tsx
 *
 * Full conversational interface for the SalesmanPro AI Mascot.
 * Features:
 * - Real-time store context panel (Store, Category, Role, AI Credits)
 * - Dynamic suggested prompt chips for the current dashboard route
 * - Interactive action cards with [Confirm] / [Cancel] approval gates
 * - Deep link buttons back to canonical SalesmanPro pages
 * - Integrated Web Speech API for hands-free voice commands & speech synthesis
 * - Transactional credit deduction reporting
 */

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import {
  XMarkIcon,
  MinusIcon,
  ArrowsPointingOutIcon,
  ArrowsPointingInIcon,
  MicrophoneIcon,
  PaperAirplaneIcon,
  SparklesIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  CreditCardIcon,
  ShieldCheckIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
  ClockIcon,
  ChatBubbleLeftRightIcon,
  PaperClipIcon,
  PlusIcon,
  QueueListIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { MascotAvatar } from "./MascotAvatar";
import { MascotTaskCenter } from "./MascotTaskCenter";
import { DocumentReviewModal } from "./DocumentReviewModal";
import { MascotRichMessage } from "./MascotRichMessage";
import { VoiceDiagnosticsModal } from "./VoiceDiagnosticsModal";
import {
  MascotState,
  MascotContext,
  MascotMessage,
  MascotActionCard,
  MascotSettings,
} from "@/lib/ai/mascot/types";
import { ExtractedDocumentData, DocumentActionDraft } from "@/lib/ai/mascot/documentTypes";
import { useOptionalMascotSession } from "@/contexts/MascotContext";

interface MascotChatPanelProps {
  context: MascotContext | null;
  state: MascotState;
  suggestedActions: string[];
  onClose: () => void;
  onMinimize: () => void;
  onSend: (message: string, isVoice?: boolean) => Promise<void>;
  onExecuteAction: (card: MascotActionCard) => Promise<void>;
  onApproveTicket?: (approvalId: string, action: "APPROVE" | "REJECT") => Promise<void>;
  messages: MascotMessage[];
  loading: boolean;
  settings?: MascotSettings;
  voiceController?: any;
}

export const MascotChatPanel: React.FC<MascotChatPanelProps> = ({
  context,
  state,
  suggestedActions = [],
  onClose,
  onMinimize,
  onSend,
  onExecuteAction,
  onApproveTicket,
  messages = [],
  loading = false,
  settings,
  voiceController,
}) => {
  const mascotSession = useOptionalMascotSession();
  const [localInputText, setLocalInputText] = useState("");
  const [localExpandedFull, setLocalExpandedFull] = useState(false);
  const [localPanelTab, setLocalPanelTab] = useState<"CHAT" | "TASKS">("CHAT");
  const [showThreadHistory, setShowThreadHistory] = useState(false);
  const [showVoiceDiagnostics, setShowVoiceDiagnostics] = useState(false);

  const inputText = mascotSession ? mascotSession.inputText : localInputText;
  const setInputText = mascotSession ? mascotSession.setInputText : setLocalInputText;
  const isExpandedFull = mascotSession ? mascotSession.isExpandedFull : localExpandedFull;
  const setIsExpandedFull = mascotSession
    ? mascotSession.setIsExpandedFull
    : setLocalExpandedFull;
  const panelTab = mascotSession ? mascotSession.panelTab : localPanelTab;
  const setPanelTab = mascotSession ? mascotSession.setPanelTab : setLocalPanelTab;

  const [isListening, setIsListening] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [activeTaskCount, setActiveTaskCount] = useState<number>(0);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [reviewModalData, setReviewModalData] = useState<{
    extractedData: ExtractedDocumentData;
    actionDraft: DocumentActionDraft;
    previewUrl?: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input
    e.target.value = "";

    setUploadingDoc(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (context?.companyId) {
        formData.append("companyId", context.companyId);
      }
      if (context?.storeSlug) {
        formData.append("storeSlug", context.storeSlug);
      }
      if (context?.userRole) {
        formData.append("userRole", context.userRole);
      }

      const res = await fetch("/api/ai/mascot/documents", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!data.success) {
        alert(data.error || "Failed to process document");
        return;
      }

      if (context && typeof data.creditUsage?.balanceRemaining === "number") {
        context.aiCreditBalance = data.creditUsage.balanceRemaining;
      }

      setReviewModalData({
        extractedData: data.extractedData,
        actionDraft: data.actionDraft,
        previewUrl: data.previewUrl,
      });
    } catch (err: any) {
      alert(err?.message || "Failed to upload document");
    } finally {
      setUploadingDoc(false);
    }
  };

  // Active task count comes centrally from MascotContext (avoids duplicate polling)
  const effectiveActiveTaskCount = mascotSession?.activeTaskCount ?? activeTaskCount;

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  // Auto-scroll to bottom of conversation
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Initialize Speech Recognition only when no external voiceController is provided
  useEffect(() => {
    if (voiceController) return;
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = "en-US";

        recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          setInputText(transcript);
          setIsListening(false);
          // Automatically submit voice transcript
          if (transcript.trim()) {
            onSend(transcript, true);
          }
        };

        recognition.onerror = () => {
          setIsListening(false);
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
      }
    }
  }, [onSend]);

  const activeVoiceState = voiceController?.voiceState || (isListening ? "capturing_speech" : state);
  const isCurrentlyListening =
    activeVoiceState === "capturing_speech" ||
    activeVoiceState === "wake_word_detected" ||
    activeVoiceState === "listening" ||
    isListening;
  const isWakeWordActive = activeVoiceState === "listening_wake_word";
  const isSpeakingNow = activeVoiceState === "speaking" || state === "speaking";

  const toggleVoiceInput = () => {
    if (voiceController) {
      voiceController.togglePushToTalk();
      return;
    }

    if (!recognitionRef.current) {
      alert("Speech recognition is not supported in this browser. Please use Chrome, Edge, or Safari.");
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch (err) {
        console.error("Voice start error", err);
      }
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || loading) return;
    const msg = inputText.trim();
    setInputText("");
    await onSend(msg);
  };

  const handleCardConfirm = async (card: MascotActionCard) => {
    setActionInProgress(card.id);
    try {
      if (card.approvalId && onApproveTicket) {
        await onApproveTicket(card.approvalId, "APPROVE");
      } else {
        await onExecuteAction(card);
      }
    } finally {
      setActionInProgress(null);
    }
  };

  const handleCardReject = async (card: MascotActionCard) => {
    if (card.approvalId && onApproveTicket) {
      setActionInProgress(card.id);
      try {
        await onApproveTicket(card.approvalId, "REJECT");
      } finally {
        setActionInProgress(null);
      }
    }
  };

  const currentPathShort = context?.currentPath?.replace(/^\/admin\/[^\/]+/, "") || "Dashboard";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: 20 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className={`flex flex-col w-full sm:w-[440px] ${isExpandedFull ? "h-[84vh]" : "h-[50vh] sm:h-[590px]"
        } max-h-[85vh] bg-white dark:bg-[#0B1120] text-slate-800 dark:text-slate-100 rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden font-sans z-[9999] transition-all duration-300`}
    >
      {/* 1. HEADER WITH CONTEXT TRANSPARENCY */}
      <div className="px-3.5 sm:px-4 py-2 sm:py-3 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex flex-col border-b border-slate-700/60 shrink-0">
        {/* Mobile touch pill handle */}
        <div
          onClick={() => setIsExpandedFull(!isExpandedFull)}
          className="w-10 h-1 bg-slate-500/40 hover:bg-slate-400 rounded-full mx-auto mb-1.5 cursor-pointer sm:hidden transition-colors"
          title={isExpandedFull ? "Tap for compact view" : "Tap for full view"}
        />

        <div className="flex items-center justify-between w-full">
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <MascotAvatar state={isListening ? "listening" : state} size="sm" />
            <div className="flex flex-col">
              <div className="flex items-center space-x-1.5">
                <span className="font-bold text-xs sm:text-sm tracking-tight text-white">{settings?.name || "Selly"} Assistant</span>
                <span className="text-[9px] sm:text-[10px] bg-indigo-500/30 text-indigo-300 font-semibold px-1.5 py-0.2 rounded-full border border-indigo-500/40">
                  AI
                </span>
                {/* Phase 14: Clear Microphone Lifecycle Status Indicator */}
                {voiceController?.micStatusBadge && (
                  <span
                    title={voiceController.micStatusBadge.description}
                    className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${voiceController.micStatusBadge.tone === "emerald"
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                      : voiceController.micStatusBadge.tone === "purple"
                        ? "bg-purple-500/20 text-purple-300 border-purple-500/40"
                        : voiceController.micStatusBadge.tone === "sky"
                          ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
                          : voiceController.micStatusBadge.tone === "amber"
                            ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                            : voiceController.micStatusBadge.tone === "rose"
                              ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                              : "bg-slate-700/60 text-slate-300 border-slate-600/60"
                      }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${voiceController.micStatusBadge.micActive
                        ? "bg-emerald-400 animate-pulse"
                        : voiceController.micStatusBadge.tone === "rose"
                          ? "bg-rose-400"
                          : "bg-slate-400"
                        }`}
                    />
                    {voiceController.micStatusBadge.label}
                  </span>
                )}
              </div>
              <div className="flex items-center space-x-1 text-[10px] sm:text-[11px] text-slate-300">
                <span className="truncate max-w-[100px] sm:max-w-[120px] font-medium">{context?.companyName || "Store"}</span>
                <span>•</span>
                <span className="text-slate-400 capitalize">{context?.userRole?.toLowerCase() || "staff"}</span>
              </div>
            </div>
          </div>

          {/* Header Controls */}
          <div className="flex items-center space-x-0.5 sm:space-x-1">
            {/* Mobile Expand / Compact View Toggle */}
            <button
              onClick={() => setIsExpandedFull(!isExpandedFull)}
              title={isExpandedFull ? "Switch to Compact View" : "Expand to Full View"}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors sm:hidden"
            >
              {isExpandedFull ? (
                <ArrowsPointingInIcon className="w-4 h-4 text-sky-400" />
              ) : (
                <ArrowsPointingOutIcon className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {/* Voice Mute Toggle (single source of truth via voiceController.isMuted) */}
            <button
              type="button"
              onClick={() => {
                if (voiceController?.toggleMute) {
                  voiceController.toggleMute();
                } else {
                  setVoiceMuted((prev) => !prev);
                }
              }}
              title={(voiceController ? voiceController.isMuted : voiceMuted) ? "Unmute Voice Responses" : "Mute Voice Responses"}
              aria-pressed={Boolean(voiceController ? voiceController.isMuted : voiceMuted)}
              className={`p-1.5 rounded-lg transition-colors ${(voiceController ? voiceController.isMuted : voiceMuted)
                ? "bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                : "text-slate-400 hover:text-white hover:bg-white/10"
                }`}
            >
              {(voiceController ? voiceController.isMuted : voiceMuted) ? (
                <SpeakerXMarkIcon className="w-4 h-4 text-rose-400" />
              ) : (
                <SpeakerWaveIcon className="w-4 h-4 text-sky-400" />
              )}
            </button>

            {/* Minimize */}
            <button
              onClick={onMinimize}
              title="Minimize"
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            >
              <MinusIcon className="w-4 h-4" />
            </button>

            {/* Close */}
            <button
              onClick={onClose}
              title="Close Assistant"
              className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg hover:bg-white/10 transition-colors"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 2. CONTEXT & AI CREDITS PILL BAR */}
      <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between text-xs shrink-0">
        <div className="flex items-center space-x-1.5 text-slate-600 dark:text-slate-400 truncate">
          {state === "error" || state === "unavailable" ? (
            <span className="inline-block w-2 h-2 rounded-full bg-rose-500" title="Deterministic Fallback Mode" />
          ) : state === "needs_approval" ? (
            <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-ping" title="Awaiting Approval" />
          ) : state === "thinking" || state === "processing" ? (
            <span className="inline-block w-2 h-2 rounded-full bg-cyan-500 animate-pulse" title="Processing Request" />
          ) : state === "success" ? (
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" title="Operation Completed" />
          ) : (
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" title="System Ready" />
          )}
          <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
            {context?.storeCategory || "Store"}
          </span>
          <span className="text-slate-400">•</span>
          <span className="text-slate-500 truncate max-w-[140px]">
            {currentPathShort || "Dashboard"}
          </span>
        </div>

        {/* AI Credit Balance */}
        <Link
          href={`/admin/${context?.storeSlug || "store"}/ai-settings`}
          title="Manage AI Credits"
          className="flex items-center space-x-1 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full font-bold text-[11px] border border-indigo-200/70 dark:border-indigo-800 transition-colors"
        >
          <SparklesIcon className="w-3 h-3 text-indigo-500" />
          <span>
            {(mascotSession?.creditBalance ?? context?.aiCreditBalance ?? 0).toLocaleString()} Credits
          </span>
        </Link>
      </div>

      {/* 2b. PANEL NAVIGATION TABS & CONVERSATION THREAD CONTROLS */}
      <div className="flex items-center justify-between px-3 pt-1.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/70 dark:border-slate-800/80 text-xs font-semibold shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setPanelTab("CHAT");
              setShowThreadHistory(false);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-t-lg transition border-b-2 ${panelTab === "CHAT" && !showThreadHistory
              ? "border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900 shadow-sm"
              : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
          >
            <ChatBubbleLeftRightIcon className="w-3.5 h-3.5" />
            <span>Chat</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPanelTab("TASKS");
              setShowThreadHistory(false);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-t-lg transition border-b-2 ${panelTab === "TASKS"
              ? "border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900 shadow-sm"
              : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
          >
            <ClockIcon className="w-3.5 h-3.5" />
            <span>Tasks</span>
            {(mascotSession?.activeTaskCount || activeTaskCount) > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-indigo-600 text-white font-bold animate-pulse">
                {mascotSession?.activeTaskCount || activeTaskCount}
              </span>
            )}
          </button>
        </div>

        {/* Persistent Thread Controls: + New Chat & Thread Switcher */}
        <div className="flex items-center gap-1 pb-1">
          <button
            type="button"
            onClick={() => {
              setShowThreadHistory((prev) => !prev);
              if (mascotSession) mascotSession.refreshConversations();
            }}
            title="Switch or view past conversations"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition ${showThreadHistory
              ? "bg-indigo-600 text-white"
              : "bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700"
              }`}
          >
            <QueueListIcon className="w-3.5 h-3.5" />
            <span>Threads</span>
            {mascotSession?.conversations && mascotSession.conversations.length > 0 && (
              <span className="text-[10px] opacity-80">
                ({mascotSession.conversations.length})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={async () => {
              setShowThreadHistory(false);
              setPanelTab("CHAT");
              if (mascotSession) {
                await mascotSession.startNewConversation();
              }
            }}
            title="Start a brand-new conversation"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200/60 dark:border-indigo-800/60 transition"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>
      </div>

      {/* 2c. CONVERSATION THREAD HISTORY DRAWER */}
      {showThreadHistory && mascotSession && (
        <div className="bg-slate-100/90 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 px-3 py-2.5 max-h-48 overflow-y-auto space-y-1.5 shrink-0">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 px-1">
            <span>Saved Conversations</span>
            {mascotSession.conversationId && (
              <button
                type="button"
                onClick={() => mascotSession.archiveConversation(mascotSession.conversationId!)}
                className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline"
              >
                <TrashIcon className="w-3 h-3" />
                <span>Clear Current</span>
              </button>
            )}
          </div>
          {mascotSession.conversations.length === 0 ? (
            <p className="text-xs text-slate-500 py-2 px-1">No saved conversations yet.</p>
          ) : (
            mascotSession.conversations.map((conv) => {
              const isCurrent = conv.conversationId === mascotSession.conversationId;
              return (
                <button
                  key={conv.conversationId}
                  type="button"
                  onClick={async () => {
                    await mascotSession.switchConversation(conv.conversationId);
                    setShowThreadHistory(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between transition ${isCurrent
                    ? "bg-indigo-600 text-white font-bold shadow-xs"
                    : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-slate-700 border border-slate-200/70 dark:border-slate-700"
                    }`}
                >
                  <div className="truncate pr-2">
                    <div className="truncate">{conv.title || "Conversation"}</div>
                    {conv.lastMessagePreview && (
                      <div
                        className={`text-[10px] truncate ${isCurrent ? "text-indigo-100" : "text-slate-400"
                          }`}
                      >
                        {conv.lastMessagePreview}
                      </div>
                    )}
                  </div>
                  <span
                    className={`text-[10px] shrink-0 px-1.5 py-0.5 rounded-full ${isCurrent
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300"
                      }`}
                  >
                    {conv.messageCount || 0} msgs
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}

      {panelTab === "TASKS" ? (
        <div className="flex-1 overflow-hidden p-2 bg-slate-50/50 dark:bg-slate-950/30">
          <MascotTaskCenter
            companyId={context?.companyId || ""}
            storeSlug={context?.storeSlug}
            userRole={context?.userRole}
            compact
          />
        </div>
      ) : (
        <>

          {/* 3. SUGGESTED ACTION PILLS */}
          {suggestedActions && suggestedActions.length > 0 && (
            <div className="px-3 py-2 bg-slate-100/50 dark:bg-slate-900/40 border-b border-slate-200/40 dark:border-slate-800/40 flex items-center space-x-1.5 overflow-x-auto no-scrollbar shrink-0">
              {suggestedActions.map((action, idx) => (
                <button
                  key={idx}
                  onClick={() => onSend(action)}
                  className="text-[11px] font-medium whitespace-nowrap bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 shadow-sm transition-all shrink-0"
                >
                  {action}
                </button>
              ))}
            </div>
          )}

          {/* 4. CONVERSATION MESSAGES STREAM */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3.5 text-sm">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500 dark:text-slate-400">
                <MascotAvatar state="idle" size="lg" />
                <h3 className="mt-4 font-bold text-slate-800 dark:text-slate-100 text-base">
                  Hello! I'm your SalesmanPro Assistant.
                </h3>
                <p className="mt-1 text-xs text-slate-500 max-w-[280px]">
                  I understand your store, products, orders, inventory, and role permissions. How can I help you operate today?
                </p>
              </div>
            ) : (
              messages.map((msg, msgIdx) => {
                const isUser = msg.sender === "user";
                const isStreamingMsg =
                  !isUser && loading && msgIdx === messages.length - 1 && msg.id.endsWith("_stream");
                const prevUserMsg = !isUser
                  ? [...messages.slice(0, msgIdx)].reverse().find((m) => m.sender === "user")
                  : undefined;
                const isVoiceMuted = Boolean(voiceController ? voiceController.isMuted : voiceMuted);

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`px-3.5 py-2.5 rounded-2xl max-w-[90%] sm:max-w-[86%] leading-relaxed ${isUser
                        ? "bg-gradient-to-r from-sky-600 to-indigo-600 text-white rounded-tr-none shadow-md shadow-indigo-500/10"
                        : "bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-slate-100 rounded-tl-none border border-slate-200/60 dark:border-slate-700/60 shadow-sm"
                        }`}
                    >
                      {/* Rich Markdown & Structured Business Response Renderer */}
                      <MascotRichMessage
                        text={msg.text}
                        isUser={isUser}
                        isStreaming={isStreamingMsg}
                        data={msg.data}
                        isMuted={isVoiceMuted}
                        onSpeak={
                          !isUser && voiceController?.speak
                            ? (spoken) => voiceController.speak(spoken)
                            : undefined
                        }
                        onRetry={
                          !isUser && prevUserMsg?.text && !loading
                            ? () => onSend(prevUserMsg.text)
                            : undefined
                        }
                      />

                      {/* Deep Link Navigation Buttons */}
                      {msg.deepLinks && msg.deepLinks.length > 0 && (
                        <div className="mt-3 pt-2 border-t border-slate-200/50 dark:border-slate-700/50 flex flex-wrap gap-1.5">
                          {msg.deepLinks.map((link, lIdx) => (
                            <Link
                              key={lIdx}
                              href={link.href}
                              className="inline-flex items-center space-x-1 text-xs font-semibold bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 hover:text-sky-700 px-2.5 py-1 rounded-lg border border-sky-200 dark:border-sky-800 shadow-sm transition-colors"
                            >
                              <span>{link.label}</span>
                              <ArrowTopRightOnSquareIcon className="w-3 h-3" />
                            </Link>
                          ))}
                        </div>
                      )}

                      {/* Interactive Action Card with Approval Controls & Dependency Resolution */}
                      {msg.actionCard && (
                        <div className="mt-3 p-3 bg-white dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-xs text-slate-900 dark:text-white">
                              {msg.actionCard.title}
                            </span>
                            {msg.actionCard.status === "executed" ||
                              msg.actionCard.status === "approved" ? (
                              <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                                <CheckCircleIcon className="w-3 h-3" />
                                <span>Executed</span>
                              </span>
                            ) : msg.actionCard.status === "rejected" ? (
                              <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700">
                                <XMarkIcon className="w-3 h-3" />
                                <span>Cancelled</span>
                              </span>
                            ) : msg.actionCard.status === "missing_dependency" ? (
                              <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                                <ExclamationTriangleIcon className="w-3 h-3 text-amber-500" />
                                <span>Integration Needed</span>
                              </span>
                            ) : msg.actionCard.requiresApproval ? (
                              <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                                <ExclamationTriangleIcon className="w-3 h-3" />
                                <span>Approval Required</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                                <CheckCircleIcon className="w-3 h-3" />
                                <span>Ready to Execute</span>
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {msg.actionCard.description}
                          </p>

                          {/* Action Confirmation Buttons or Dependency Setup Link */}
                          {msg.actionCard.status === "executed" ||
                            msg.actionCard.status === "approved" ||
                            msg.actionCard.status === "rejected" ? null : msg.actionCard.status ===
                              "missing_dependency" && msg.actionCard.actionUrl ? (
                            <div className="pt-1">
                              <Link
                                href={msg.actionCard.actionUrl}
                                className="w-full py-1.5 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-xs shadow-sm transition-all flex items-center justify-center space-x-1.5"
                              >
                                <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5" />
                                <span>{msg.actionCard.actionUrlLabel || `Connect ${msg.actionCard.missingDependencyName || "Integration"}`}</span>
                              </Link>
                            </div>
                          ) : (
                            <div className="flex items-center space-x-2 pt-1">
                              <button
                                disabled={actionInProgress === msg.actionCard.id}
                                onClick={() => handleCardConfirm(msg.actionCard!)}
                                className="flex-1 py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs shadow-sm transition-all flex items-center justify-center space-x-1 disabled:opacity-50"
                              >
                                {actionInProgress === msg.actionCard.id ? (
                                  <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircleIcon className="w-3.5 h-3.5" />
                                )}
                                <span>{msg.actionCard.primaryActionLabel || "Confirm & Execute"}</span>
                              </button>

                              {msg.actionCard.requiresApproval && (
                                <button
                                  disabled={actionInProgress === msg.actionCard.id}
                                  onClick={() => handleCardReject(msg.actionCard!)}
                                  className="py-1.5 px-3 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-bold text-xs transition-colors disabled:opacity-50"
                                >
                                  {msg.actionCard.cancelActionLabel || "Cancel"}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <span className="text-[10px] text-slate-400 mt-1 px-1">
                      {msg.timestamp}
                    </span>
                  </div>
                );
              })
            )}

            {/* Live Loading Indicator */}
            {loading && (
              <div className="flex items-center space-x-2 text-slate-500 dark:text-slate-400 text-xs italic">
                <MascotAvatar state="thinking" size="sm" />
                <span>Consulting store records...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* 5. INPUT & VOICE CONTROLS */}
          <form
            onSubmit={handleFormSubmit}
            className="p-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 shrink-0"
          >
            {/* Speaking / Barge-In Interruption Banner */}
            {isSpeakingNow && (
              <div className="mb-2 p-2 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl border border-indigo-200 dark:border-indigo-800 flex items-center justify-between text-xs text-indigo-700 dark:text-indigo-300">
                <span className="flex items-center space-x-1.5">
                  <SpeakerWaveIcon className="w-4 h-4 text-indigo-500 animate-bounce" />
                  <span>Speaking response...</span>
                </span>
                <button
                  type="button"
                  onClick={() => voiceController?.stopSpeaking()}
                  className="text-[11px] font-bold bg-indigo-200/60 dark:bg-indigo-900/60 hover:bg-indigo-300 text-indigo-900 dark:text-indigo-100 px-2 py-0.5 rounded-lg transition"
                >
                  Interrupt
                </button>
              </div>
            )}

            {/* Capturing Speech Banner */}
            {isCurrentlyListening && (
              <div className="mb-2 p-2 bg-pink-50 dark:bg-pink-950/40 rounded-xl border border-pink-200 dark:border-pink-800 flex items-center justify-between gap-2 text-xs text-pink-700 dark:text-pink-300 animate-pulse">
                <span className="flex items-center space-x-1.5 truncate">
                  <span className="w-2 h-2 rounded-full bg-pink-500 animate-ping shrink-0" />
                  <span className="truncate">
                    {voiceController?.liveTranscript
                      ? `Hearing: "${voiceController.liveTranscript}"`
                      : `Listening to your command... Speak clearly`}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  className="text-[11px] font-bold text-pink-800 dark:text-pink-200 underline shrink-0"
                >
                  Done
                </button>
              </div>
            )}

            {/* Wake-Word Standby Indicator (Local VAD Standby — Zero Cloud Streaming) */}
            {!isCurrentlyListening && !isSpeakingNow && isWakeWordActive && (
              <div className="mb-2 px-2.5 py-1.5 bg-purple-50/70 dark:bg-purple-950/30 rounded-lg border border-purple-200/50 dark:border-purple-800/50 flex items-center justify-between gap-2 text-[11px] text-purple-700 dark:text-purple-300">
                <span className="flex items-center gap-1.5 truncate">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse shrink-0" />
                  <span className="truncate">
                    Wake-word standby (local): say <strong>&quot;{settings?.wakePhrases?.[0] || "Hey Selly"}&quot;</strong>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => voiceController?.disableMicrophoneNow?.()}
                  className="shrink-0 px-2 py-0.5 rounded bg-purple-200/70 dark:bg-purple-900/60 hover:bg-purple-300 dark:hover:bg-purple-800 text-[10px] font-bold text-purple-900 dark:text-purple-100 transition cursor-pointer"
                >
                  Mic Off
                </button>
              </div>
            )}

            {/* Phase 15 (Phase 7): Clear Speech Recognition Failure & Recovery Banner */}
            {voiceController?.lastVoiceError && !isCurrentlyListening && (
              <div className="mb-2 px-2.5 py-2 bg-rose-50 dark:bg-rose-950/50 rounded-xl border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-[11px] text-rose-800 dark:text-rose-200">
                <span className="truncate">{voiceController.lastVoiceError}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => voiceController.startListeningForCommand?.()}
                    className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] transition cursor-pointer"
                  >
                    Retry Voice
                  </button>
                  <button
                    type="button"
                    onClick={() => voiceController.clearVoiceError?.()}
                    className="px-1.5 py-0.5 rounded bg-rose-200/60 dark:bg-rose-900/60 text-rose-900 dark:text-rose-100 font-semibold text-[10px] transition cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* Quick Voice Mode & Instant Mic-Off Controls Bar */}
            {voiceController && (
              <div className="mb-2 flex items-center justify-between gap-1.5 text-[10px]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => voiceController.toggleWakeWord?.()}
                    title="Toggle Hey Selly local wake-word standby"
                    className={`px-2 py-0.5 rounded-md font-semibold border transition cursor-pointer ${voiceController.wakeWordOptIn
                      ? "bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200 border-purple-300 dark:border-purple-700"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
                      }`}
                  >
                    {voiceController.wakeWordOptIn ? "Hey Selly: On" : "Hey Selly: Off"}
                  </button>
                  {voiceController.isMicActive && (
                    <button
                      type="button"
                      onClick={() => voiceController.disableMicrophoneNow?.()}
                      title="Immediately release microphone hardware"
                      className="px-2 py-0.5 rounded-md font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700 hover:bg-rose-200 transition cursor-pointer"
                    >
                      Mic Off
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowVoiceDiagnostics(true)}
                    title="Open Voice Lifecycle Diagnostics"
                    className="px-2 py-0.5 rounded-md font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                  >
                    Diagnostics
                  </button>
                </div>
                <span className="text-slate-400 dark:text-slate-500 truncate">
                  {voiceController.micStatusBadge?.label || "Microphone off"}
                </span>
              </div>
            )}

            {/* Microphone Permission Needed Banner */}
            {!isCurrentlyListening && !isSpeakingNow && voiceController?.permissionGranted === false && (
              <div className="mb-2 px-2.5 py-1.5 bg-amber-50 dark:bg-amber-950/40 rounded-lg border border-amber-200 dark:border-amber-800 flex items-center justify-between text-[11px] text-amber-800 dark:text-amber-200">
                <span className="flex items-center gap-1.5">
                  <span>⚠️ Mic permission needed for &quot;Hey Selly&quot;</span>
                </span>
                <button
                  type="button"
                  onClick={() => voiceController?.requestMicrophoneAccess?.()}
                  className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-[10px] font-semibold transition cursor-pointer"
                >
                  Enable Mic
                </button>
              </div>
            )}

            <div className="flex items-center space-x-2">
              {/* File Upload / Camera Trigger */}
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingDoc}
                title="Upload receipt or document"
                className="p-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 transition-all disabled:opacity-50"
              >
                {uploadingDoc ? (
                  <ArrowPathIcon className="w-4 h-4 animate-spin text-indigo-500" />
                ) : (
                  <PaperClipIcon className="w-4 h-4" />
                )}
              </button>

              {/* Voice Microphone Toggle */}
              <button
                type="button"
                onClick={toggleVoiceInput}
                title={isCurrentlyListening ? "Stop Listening" : "Tap to Speak (Push-to-Talk)"}
                className={`p-2 rounded-xl transition-all ${isCurrentlyListening
                  ? "bg-pink-600 text-white animate-pulse shadow-md shadow-pink-500/30"
                  : isWakeWordActive
                    ? "bg-purple-600/20 text-purple-600 dark:text-purple-300 border border-purple-500/40"
                    : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700"
                  }`}
              >
                <MicrophoneIcon className="w-4 h-4" />
              </button>

              {/* Text Input */}
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Ask about inventory, orders, pricing, sales..."
                className="flex-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />

              {/* Send Button */}
              <button
                type="submit"
                disabled={!inputText.trim() || loading}
                className="p-2.5 bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 text-white rounded-xl shadow-md transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <PaperAirplaneIcon className="w-4 h-4" />
              </button>
            </div>
          </form>
        </>
      )}

      {/* Side-by-Side Document Review & Approval Modal */}
      {reviewModalData && (
        <DocumentReviewModal
          isOpen={!!reviewModalData}
          onClose={() => setReviewModalData(null)}
          extracted={reviewModalData.extractedData}
          suggestedAction={reviewModalData.actionDraft}
          previewUrl={reviewModalData.previewUrl}
          companyId={context?.companyId || ""}
          storeSlug={context?.storeSlug}
          onSuccess={(result) => {
            onSend(`I have approved and booked expense record ${result?.record?.expenseId || "Voucher"} for KES ${result?.record?.amount?.toLocaleString() || ""}.`);
          }}
        />
      )}

      {/* Phase 15 (Phase 11): Developer Voice Lifecycle Diagnostics Modal */}
      {showVoiceDiagnostics && voiceController?.getVoiceDiagnosticsSnapshot && (
        <VoiceDiagnosticsModal
          isOpen={showVoiceDiagnostics}
          onClose={() => setShowVoiceDiagnostics(false)}
          snapshot={voiceController.getVoiceDiagnosticsSnapshot()}
          onTestWakeWord={() => {
            setShowVoiceDiagnostics(false);
            voiceController.startListeningForCommand?.();
          }}
          onForceReleaseMic={() => {
            voiceController.disableMicrophoneNow?.();
          }}
        />
      )}
    </motion.div>
  );
};
