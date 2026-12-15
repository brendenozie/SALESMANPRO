"use client";

/**
 * components/ai/mascot/MascotChatPanel.tsx
 *
 * Operational Copilot & Store Assistant Interface for SalesmanPro.
 * Flat surface hierarchy, crisp border separation, mobile-first adaptive sizing,
 * and full voice, document staging, task queue, and approval-gate workflows.
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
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
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
  ClockIcon,
  ChatBubbleLeftRightIcon,
  PaperClipIcon,
  PlusIcon,
  QueueListIcon,
  TrashIcon,
  AdjustmentsHorizontalIcon,
  StopIcon,
  DocumentTextIcon,
  ChartBarIcon,
  CubeIcon,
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
import {
  ExtractedDocumentData,
  DocumentActionDraft,
  DocumentActionType,
  StagedCatalogItem,
} from "@/lib/ai/mascot/documentTypes";
import {
  actionTypeToImportMode,
  manipulateStagedCatalog,
} from "@/lib/ai/mascot/stagedCatalogManipulator";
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

const DEFAULT_STARTER_CARDS = [
  {
    icon: ChartBarIcon,
    title: "Today's Sales Pulse",
    prompt: "Summarize today's sales, top-selling items, and revenue vs yesterday.",
  },
  {
    icon: CubeIcon,
    title: "Low Stock & Reorder Check",
    prompt: "Which products are running low on stock and need restocking soon?",
  },
  {
    icon: DocumentTextIcon,
    title: "Import Stock or Expense",
    prompt: "How can I upload an invoice, receipt, or CSV stock sheet to update my store?",
  },
];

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
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [inlineNotice, setInlineNotice] = useState<{
    tone: "error" | "info";
    text: string;
  } | null>(null);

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
  const [activeTaskCount] = useState<number>(0);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [reviewModalData, setReviewModalData] = useState<{
    extractedData: ExtractedDocumentData;
    actionDraft: DocumentActionDraft;
    previewUrl?: string;
  } | null>(null);
  const [stagedCatalogBanner, setStagedCatalogBanner] = useState<{
    extractedData: ExtractedDocumentData;
    actionDraft: DocumentActionDraft;
    previewUrl?: string;
    lastFeedback?: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  // Auto-resize composer textarea cleanly up to 112px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [inputText]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = "";
    const uploadInstruction = inputText.trim();
    setInlineNotice(null);
    setUploadingDoc(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      if (uploadInstruction) formData.append("instruction", uploadInstruction);
      if (context?.companyId) formData.append("companyId", context.companyId);
      if (context?.storeSlug) formData.append("storeSlug", context.storeSlug);
      if (context?.userRole) formData.append("userRole", context.userRole);

      const res = await fetch("/api/ai/mascot/documents", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!data.success) {
        setInlineNotice({
          tone: "error",
          text: data.error || "Unable to extract data from that file.",
        });
        return;
      }

      if (uploadInstruction) {
        setInputText("");
      }

      if (context && typeof data.creditUsage?.balanceRemaining === "number") {
        context.aiCreditBalance = data.creditUsage.balanceRemaining;
      }

      setStagedCatalogBanner(null);
      setReviewModalData({
        extractedData: data.extractedData,
        actionDraft: data.actionDraft,
        previewUrl: data.previewUrl,
      });
    } catch (err: any) {
      setInlineNotice({
        tone: "error",
        text: err?.message || "Document upload failed. Please try again.",
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  // Keyboard accessibility: Escape stops active speaking/listening or closes popovers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (voiceController?.voiceState === "speaking") {
          voiceController.stopSpeaking?.();
        } else if (
          voiceController?.voiceState === "capturing_speech" ||
          voiceController?.voiceState === "wake_word_detected"
        ) {
          voiceController.stopListening?.();
        } else if (showVoiceSettings) {
          setShowVoiceSettings(false);
        } else if (showThreadHistory) {
          setShowThreadHistory(false);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [voiceController, showVoiceSettings, showThreadHistory]);

  // Auto-scroll to bottom of conversation
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Initialize Speech Recognition fallback when external voiceController is absent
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
          if (transcript.trim()) {
            onSend(transcript, true);
          }
        };

        recognition.onerror = () => setIsListening(false);
        recognition.onend = () => setIsListening(false);

        recognitionRef.current = recognition;
      }
    }
  }, [onSend, setInputText, voiceController]);

  const activeVoiceState = voiceController?.voiceState || (isListening ? "capturing_speech" : state);
  const isCurrentlyListening =
    activeVoiceState === "capturing_speech" ||
    activeVoiceState === "wake_word_detected" ||
    activeVoiceState === "listening" ||
    isListening;
  const isWakeWordActive = activeVoiceState === "listening_wake_word";
  const isSpeakingNow = activeVoiceState === "speaking" || state === "speaking";

  const toggleVoiceInput = () => {
    setInlineNotice(null);
    if (voiceController) {
      voiceController.togglePushToTalk();
      return;
    }

    if (!recognitionRef.current) {
      setInlineNotice({
        tone: "info",
        text: "Voice recognition is unavailable in this browser. Try Chrome, Edge, or Safari.",
      });
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }
  };

  const submitMessage = useCallback(async () => {
    if (!inputText.trim() || loading) return;
    if (isSpeakingNow) {
      voiceController?.stopSpeaking?.();
    }
    const msg = inputText.trim();
    setInputText("");
    setInlineNotice(null);

    // Handle staged catalog commands directly when minimized to chat
    if (stagedCatalogBanner && !reviewModalData) {
      const lower = msg.toLowerCase();
      if (["review", "open", "confirm", "preview"].includes(lower)) {
        setReviewModalData({
          extractedData: stagedCatalogBanner.extractedData,
          actionDraft: stagedCatalogBanner.actionDraft,
          previewUrl: stagedCatalogBanner.previewUrl,
        });
        return;
      }

      const currentItems: StagedCatalogItem[] =
        stagedCatalogBanner.actionDraft.proposedRecord?.items || [];
      const manipulated = manipulateStagedCatalog({
        items: currentItems,
        actionType: stagedCatalogBanner.actionDraft.actionType,
        instruction: msg,
      });

      if (manipulated.changesSummary.length > 0) {
        setStagedCatalogBanner({
          ...stagedCatalogBanner,
          actionDraft: {
            ...stagedCatalogBanner.actionDraft,
            actionType: manipulated.actionType,
            proposedRecord: {
              ...stagedCatalogBanner.actionDraft.proposedRecord,
              mode: actionTypeToImportMode(manipulated.actionType),
              items: manipulated.items,
            },
          },
          lastFeedback: manipulated.changesSummary.join(" • "),
        });
        return;
      }

      if (
        /\b(rewrite|describe|description|seo|polish|categorize|auto-categorize|translate|title|improve|enhance)\b/i.test(
          msg
        )
      ) {
        try {
          setStagedCatalogBanner({
            ...stagedCatalogBanner,
            lastFeedback: "Updating staged catalog...",
          });
          const apiRes = await fetch("/api/ai/mascot/documents/manipulate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              items: currentItems,
              actionType: stagedCatalogBanner.actionDraft.actionType,
              instruction: msg,
              companyId: context?.companyId,
            }),
          });
          const data = await apiRes.json();
          if (data.success && Array.isArray(data.items)) {
            const nextActionType = (data.actionType ||
              stagedCatalogBanner.actionDraft.actionType) as DocumentActionType;
            setStagedCatalogBanner({
              ...stagedCatalogBanner,
              actionDraft: {
                ...stagedCatalogBanner.actionDraft,
                actionType: nextActionType,
                proposedRecord: {
                  ...stagedCatalogBanner.actionDraft.proposedRecord,
                  mode: actionTypeToImportMode(nextActionType),
                  items: data.items,
                },
              },
              lastFeedback: Array.isArray(data.changesSummary)
                ? data.changesSummary.join(" • ")
                : "Updated staged catalog items",
            });
            return;
          }
        } catch {
          // Fall through to normal chat if catalog manipulation API fails
        }
      }
    }

    await onSend(msg);
  }, [
    inputText,
    loading,
    isSpeakingNow,
    voiceController,
    setInputText,
    stagedCatalogBanner,
    reviewModalData,
    context?.companyId,
    onSend,
  ]);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitMessage();
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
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

  const isSuperAdmin = String(context?.userRole || "").toUpperCase() === "SUPER_ADMIN";
  const currentPathShort =
    context?.currentPath?.replace(/^\/admin\/[^\/]+/, "").replace(/^\//, "") || "overview";
  const assistantName = settings?.name || "Selly";
  const creditCount = mascotSession?.creditBalance ?? context?.aiCreditBalance ?? 0;
  const effectiveTaskCount = mascotSession?.activeTaskCount ?? activeTaskCount;
  const isMuted = Boolean(voiceController ? voiceController.isMuted : voiceMuted);

  // Status indicator color & label
  const statusMeta =
    state === "error" || state === "unavailable"
      ? { dot: "bg-rose-500", label: "Offline Fallback" }
      : state === "needs_approval"
        ? { dot: "bg-amber-500", label: "Awaiting Approval" }
        : state === "thinking" || state === "processing"
          ? { dot: "bg-sky-500 animate-pulse", label: "Working" }
          : { dot: "bg-emerald-500", label: "Ready" };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.98 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className={`flex flex-col w-full ${
        isExpandedFull
          ? "h-[92dvh] sm:w-[540px] sm:h-[84dvh]"
          : "h-[74dvh] sm:w-[420px] sm:h-[620px]"
      } max-h-[92dvh] bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden font-sans z-[9999] transition-[width,height] duration-200`}
    >
      {/* 1. CLEAN FLAT HEADER */}
      <header className="px-4 pt-2 pb-3 sm:pt-3 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 shrink-0">
        {/* Mobile Sheet Grabber */}
        <button
          type="button"
          onClick={() => setIsExpandedFull(!isExpandedFull)}
          aria-label={isExpandedFull ? "Collapse panel" : "Expand panel"}
          className="w-full flex justify-center py-1 mb-1 sm:hidden focus:outline-none"
        >
          <span className="w-9 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </button>

        <div className="flex items-center justify-between gap-2">
          {/* Identity & Active Store Scope */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative shrink-0">
              <MascotAvatar state={isCurrentlyListening ? "listening" : state} size="sm" />
              <span
                title={statusMeta.label}
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-slate-950 ${statusMeta.dot}`}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                  {assistantName}
                </h2>
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
                  Copilot
                </span>
                {voiceController?.micStatusBadge &&
                  (voiceController.micStatusBadge.micActive ||
                    isSpeakingNow ||
                    voiceController.lifecycleState === "WAITING_FOR_APPROVAL") && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      {voiceController.micStatusBadge.label}
                    </span>
                  )}
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[115px]">
                  {context?.companyName || "Active Store"}
                </span>
                <span aria-hidden="true">·</span>
                <span className="capitalize truncate">
                  {context?.userRole?.toLowerCase().replace("_", " ") || "staff"}
                </span>
                <span aria-hidden="true" className="hidden xs:inline">
                  ·
                </span>
                <span className="hidden xs:inline capitalize truncate max-w-[85px]">
                  {currentPathShort}
                </span>
              </div>
            </div>
          </div>

          {/* Window & Audio Actions */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Credit Pill */}
            <Link
              href={`/admin/${context?.storeSlug || "store"}/ai-settings`}
              title="View AI credit usage & top-up"
              className="hidden xs:inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-900 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 transition-colors"
            >
              <SparklesIcon className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
              <span>{creditCount.toLocaleString()}</span>
            </Link>

            {/* Voice Settings Popover Button */}
            {(voiceController?.setVolume || voiceController?.toggleWakeWord) && (
              <button
                type="button"
                onClick={() => setShowVoiceSettings((prev) => !prev)}
                title="Voice & Audio Preferences"
                aria-expanded={showVoiceSettings}
                aria-label="Voice Settings"
                className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                  showVoiceSettings || voiceController?.wakeWordOptIn
                    ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
                    : "border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <AdjustmentsHorizontalIcon className="w-4 h-4" />
              </button>
            )}

            {/* Mute / Unmute */}
            <button
              type="button"
              onClick={() => {
                if (voiceController?.toggleMute) {
                  voiceController.toggleMute();
                } else {
                  setVoiceMuted((prev) => !prev);
                }
              }}
              title={isMuted ? "Unmute spoken replies" : "Mute spoken replies"}
              aria-pressed={isMuted}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                isMuted
                  ? "bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                  : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {isMuted ? (
                <SpeakerXMarkIcon className="w-4 h-4" />
              ) : (
                <SpeakerWaveIcon className="w-4 h-4" />
              )}
            </button>

            {/* Expand / Compact Toggle (All Viewports) */}
            <button
              type="button"
              onClick={() => setIsExpandedFull(!isExpandedFull)}
              title={isExpandedFull ? "Compact size" : "Expand workspace"}
              className="p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-800 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              {isExpandedFull ? (
                <ArrowsPointingInIcon className="w-4 h-4" />
              ) : (
                <ArrowsPointingOutIcon className="w-4 h-4" />
              )}
            </button>

            {/* Minimize */}
            <button
              type="button"
              onClick={onMinimize}
              title="Minimize"
              className="p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-800 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <MinusIcon className="w-4 h-4" />
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={onClose}
              title="Close"
              className="p-2 text-slate-500 dark:text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 1b. SEGMENTED NAVIGATION & THREAD CONTROLS */}
        <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-900">
          {/* Segmented Control */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setPanelTab("CHAT");
                setShowThreadHistory(false);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                panelTab === "CHAT" && !showThreadHistory
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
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
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                panelTab === "TASKS"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <ClockIcon className="w-3.5 h-3.5" />
              <span>Tasks</span>
              {effectiveTaskCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-semibold bg-indigo-600 text-white">
                  {effectiveTaskCount}
                </span>
              )}
            </button>
          </div>

          {/* Thread History & New Chat */}
          <div className="flex items-center gap-1.5">
            <Link
              href={`/admin/${context?.storeSlug || "store"}/ai-settings`}
              className="xs:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800"
            >
              <SparklesIcon className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
              <span>{creditCount.toLocaleString()}</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                setShowThreadHistory((prev) => !prev);
                if (mascotSession) mascotSession.refreshConversations();
              }}
              title="Conversation history"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                showThreadHistory
                  ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              <QueueListIcon className="w-3.5 h-3.5" />
              <span>History</span>
              {mascotSession?.conversations && mascotSession.conversations.length > 0 && (
                <span className="text-[10px] opacity-75">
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
              title="Start new conversation"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors cursor-pointer"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. EXPANDABLE VOICE & AUDIO DRAWER */}
      <AnimatePresence>
        {showVoiceSettings && voiceController && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0"
          >
            <div className="px-4 py-3 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Voice Tone
                </span>
                <div className="inline-flex rounded-lg p-0.5 bg-slate-200/70 dark:bg-slate-800">
                  {(["friendly", "professional", "executive"] as const).map((profile) => (
                    <button
                      key={profile}
                      type="button"
                      onClick={() => voiceController.setVoiceProfile?.(profile)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize transition cursor-pointer ${
                        (voiceController.voiceProfile || "friendly") === profile
                          ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                      }`}
                    >
                      {profile}
                    </button>
                  ))}
                </div>
              </div>

              {voiceController.setVolume && (
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="selly-voice-volume"
                    className="font-medium text-slate-700 dark:text-slate-300 shrink-0"
                  >
                    Volume ({Math.round((voiceController.volume ?? 1) * 100)}%)
                  </label>
                  <input
                    id="selly-voice-volume"
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={Math.round((voiceController.volume ?? 1) * 100)}
                    onChange={(e) => voiceController.setVolume?.(Number(e.target.value) / 100)}
                    className="flex-1 accent-indigo-600 h-1.5 cursor-pointer"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                {voiceController.toggleWakeWord && (
                  <button
                    type="button"
                    onClick={() => voiceController.toggleWakeWord()}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                      voiceController.wakeWordOptIn
                        ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
                        : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    Wake Word: {voiceController.wakeWordOptIn ? "On" : "Off"}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => voiceController.replayLastResponse?.()}
                  disabled={!voiceController.hasLastSpokenReply}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 text-[11px] font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                >
                  Replay Last
                </button>

                <button
                  type="button"
                  onClick={() => voiceController.togglePauseVoice?.()}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                    voiceController.isVoicePaused
                      ? "bg-amber-600 text-white border-amber-600"
                      : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {voiceController.isVoicePaused ? "Resume" : "Pause"}
                </button>

                <button
                  type="button"
                  onClick={() => voiceController.toggleChimes?.()}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                >
                  Chimes: {voiceController.chimesEnabled !== false ? "On" : "Off"}
                </button>

                {isSuperAdmin && voiceController?.getVoiceDiagnosticsSnapshot && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowVoiceSettings(false);
                      setShowVoiceDiagnostics(true);
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 transition cursor-pointer"
                  >
                    Diagnostics
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3. CONVERSATION HISTORY DRAWER */}
      <AnimatePresence>
        {showThreadHistory && mascotSession && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0"
          >
            <div className="px-4 py-3 max-h-52 overflow-y-auto space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 pb-1">
                <span>Recent Threads</span>
                {mascotSession.conversationId && (
                  <button
                    type="button"
                    onClick={() =>
                      mascotSession.archiveConversation(mascotSession.conversationId!)
                    }
                    className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    <TrashIcon className="w-3 h-3" />
                    <span>Clear Active</span>
                  </button>
                )}
              </div>

              {mascotSession.conversations.length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center">
                  No previous conversations saved yet.
                </p>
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
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition cursor-pointer ${
                        isCurrent
                          ? "bg-indigo-600 text-white font-medium"
                          : "bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate font-medium">
                          {conv.title || "Store Session"}
                        </div>
                        {conv.lastMessagePreview && (
                          <div
                            className={`text-[11px] truncate mt-0.5 ${
                              isCurrent ? "text-indigo-100" : "text-slate-400"
                            }`}
                          >
                            {conv.lastMessagePreview}
                          </div>
                        )}
                      </div>
                      <span
                        className={`text-[10px] shrink-0 px-2 py-0.5 rounded-md font-medium ${
                          isCurrent
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {conv.messageCount || 0}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4. MAIN BODY: TASKS OR CONVERSATION */}
      {panelTab === "TASKS" ? (
        <div className="flex-1 overflow-hidden p-3 bg-slate-50 dark:bg-slate-950">
          <MascotTaskCenter
            companyId={context?.companyId || ""}
            storeSlug={context?.storeSlug}
            userRole={context?.userRole}
            compact
          />
        </div>
      ) : (
        <>
          {/* Contextual Route Suggestion Strip */}
          {suggestedActions && suggestedActions.length > 0 && messages.length > 0 && (
            <div className="px-4 py-2 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              {suggestedActions.map((action, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSend(action)}
                  className="text-[11px] font-medium whitespace-nowrap bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 transition-colors shrink-0 cursor-pointer"
                >
                  {action}
                </button>
              ))}
            </div>
          )}

          {/* Message Stream */}
          <div className="flex-1 px-4 py-4 overflow-y-auto space-y-4 text-sm bg-white dark:bg-slate-950">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col justify-between py-2">
                <div className="text-center max-w-[310px] mx-auto pt-3">
                  <div className="inline-flex p-2 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 mb-3">
                    <MascotAvatar state="idle" size="md" />
                  </div>
                  <h3 className="font-semibold text-slate-900 dark:text-white text-base">
                    {context?.companyName
                      ? `${context.companyName} Operations`
                      : "Store Operations Copilot"}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Query live inventory, review sales performance, stage bulk stock imports, or trigger store actions.
                  </p>
                </div>

                {/* Actionable Starter Cards */}
                <div className="space-y-2 mt-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                    Quick Start
                  </div>
                  {(suggestedActions.length > 0
                    ? suggestedActions.slice(0, 3).map((act, i) => ({
                        icon: DEFAULT_STARTER_CARDS[i % DEFAULT_STARTER_CARDS.length].icon,
                        title: act,
                        prompt: act,
                      }))
                    : DEFAULT_STARTER_CARDS
                  ).map((item, idx) => {
                    const IconComponent = item.icon;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onSend(item.prompt)}
                        className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-800 transition-colors flex items-start gap-3 group cursor-pointer"
                      >
                        <div className="p-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-indigo-600 dark:text-indigo-400 shrink-0">
                          <IconComponent className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                            {item.title}
                          </div>
                          {item.prompt !== item.title && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                              {item.prompt}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              messages.map((msg, msgIdx) => {
                const isUser = msg.sender === "user";
                const isStreamingMsg =
                  !isUser && loading && msgIdx === messages.length - 1 && msg.id.endsWith("_stream");
                const prevUserMsg = !isUser
                  ? [...messages.slice(0, msgIdx)].reverse().find((m) => m.sender === "user")
                  : undefined;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`px-3.5 py-2.5 rounded-2xl max-w-[90%] sm:max-w-[86%] leading-relaxed ${
                        isUser
                          ? "bg-indigo-600 text-white rounded-br-sm"
                          : "bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-bl-sm border border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <MascotRichMessage
                        text={msg.text}
                        isUser={isUser}
                        isStreaming={isStreamingMsg}
                        data={msg.data}
                        isMuted={isMuted}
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

                      {/* Deep Links */}
                      {msg.deepLinks && msg.deepLinks.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
                          {msg.deepLinks.map((link, lIdx) => (
                            <Link
                              key={lIdx}
                              href={link.href}
                              className="inline-flex items-center gap-1 text-xs font-medium bg-white dark:bg-slate-950 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 transition-colors"
                            >
                              <span>{link.label}</span>
                              <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5" />
                            </Link>
                          ))}
                        </div>
                      )}

                      {/* Action Approval Card */}
                      {msg.actionCard && (
                        <div className="mt-3 p-3 bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-xs text-slate-900 dark:text-white">
                              {msg.actionCard.title}
                            </span>
                            {msg.actionCard.status === "executed" ||
                            msg.actionCard.status === "approved" ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 shrink-0">
                                <CheckCircleIcon className="w-3 h-3" />
                                <span>Completed</span>
                              </span>
                            ) : msg.actionCard.status === "rejected" ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 shrink-0">
                                <XMarkIcon className="w-3 h-3" />
                                <span>Cancelled</span>
                              </span>
                            ) : msg.actionCard.status === "missing_dependency" ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800 shrink-0">
                                <ExclamationTriangleIcon className="w-3 h-3" />
                                <span>Setup Required</span>
                              </span>
                            ) : msg.actionCard.requiresApproval ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800 shrink-0">
                                <ExclamationTriangleIcon className="w-3 h-3" />
                                <span>Approval Needed</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-800 shrink-0">
                                <CheckCircleIcon className="w-3 h-3" />
                                <span>Ready</span>
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {msg.actionCard.description}
                          </p>

                          {msg.actionCard.status === "executed" ||
                          msg.actionCard.status === "approved" ||
                          msg.actionCard.status === "rejected" ? null : msg.actionCard.status ===
                            "missing_dependency" && msg.actionCard.actionUrl ? (
                            <Link
                              href={msg.actionCard.actionUrl}
                              className="w-full py-2 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
                            >
                              <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5" />
                              <span>
                                {msg.actionCard.actionUrlLabel ||
                                  `Connect ${msg.actionCard.missingDependencyName || "Integration"}`}
                              </span>
                            </Link>
                          ) : (
                            <div className="flex items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                disabled={actionInProgress === msg.actionCard.id}
                                onClick={() => handleCardConfirm(msg.actionCard!)}
                                className="flex-1 py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                              >
                                {actionInProgress === msg.actionCard.id ? (
                                  <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircleIcon className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {msg.actionCard.primaryActionLabel || "Confirm & Run"}
                                </span>
                              </button>

                              {msg.actionCard.requiresApproval && (
                                <button
                                  type="button"
                                  disabled={actionInProgress === msg.actionCard.id}
                                  onClick={() => handleCardReject(msg.actionCard!)}
                                  className="py-2 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-semibold text-xs transition-colors disabled:opacity-50 cursor-pointer"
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

            {/* Loading Indicator */}
            {loading && (
              <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400 text-xs py-1">
                <MascotAvatar state="thinking" size="sm" />
                <span className="font-medium">Checking store data...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* 5. COMPOSER, VOICE BAR & STAGED BANNERS */}
          <form
            onSubmit={handleFormSubmit}
            className="p-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            {/* Inline Feedback Notice */}
            {inlineNotice && (
              <div
                className={`mb-2 px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                  inlineNotice.tone === "error"
                    ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
                    : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                }`}
              >
                <span className="truncate">{inlineNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setInlineNotice(null)}
                  className="text-xs font-semibold opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Contextual Voice Strip */}
            <div aria-live="polite" aria-atomic="true">
              {isSpeakingNow ? (
                <div className="mb-2 px-3 py-2 bg-indigo-50 dark:bg-indigo-950/50 rounded-xl border border-indigo-200 dark:border-indigo-800 flex items-center justify-between text-xs text-indigo-800 dark:text-indigo-200">
                  <span className="flex items-center gap-2 min-w-0">
                    <SpeakerWaveIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 animate-pulse shrink-0" />
                    <span className="font-medium truncate">{assistantName} is speaking</span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => voiceController?.stopSpeaking?.()}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                    >
                      <StopIcon className="w-3 h-3" />
                      <span>Stop</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        voiceController?.interruptAndListen
                          ? voiceController.interruptAndListen()
                          : voiceController?.stopSpeaking?.()
                      }
                      className="text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1 rounded-lg transition cursor-pointer"
                    >
                      Reply
                    </button>
                  </div>
                </div>
              ) : isCurrentlyListening ? (
                voiceController && voiceController.isHardwareListening === false ? (
                  <div className="mb-2 px-3 py-2 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
                    <span className="flex items-center gap-2 truncate">
                      <ArrowPathIcon className="w-3.5 h-3.5 text-amber-600 animate-spin shrink-0" />
                      <span className="font-medium truncate">Initializing microphone...</span>
                    </span>
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      className="text-[11px] font-semibold underline shrink-0 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="mb-2 px-3 py-2 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex items-end gap-0.5 h-4 shrink-0" aria-hidden="true">
                        {[0.35, 0.7, 1.0, 0.75, 0.4].map((weight, idx) => {
                          const level = Math.max(
                            0.18,
                            Math.min(1, (voiceController?.audioLevel ?? 0) * 1.4)
                          );
                          const pct = Math.round(Math.max(24, Math.min(100, level * weight * 100)));
                          return (
                            <span
                              key={idx}
                              style={{ height: `${pct}%` }}
                              className="w-1 rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-100"
                            />
                          );
                        })}
                      </div>
                      <span className="font-medium text-xs truncate">
                        {voiceController?.liveTranscript
                          ? `"${voiceController.liveTranscript}"`
                          : voiceController?.lifecycleState === "CONTINUOUS_CONVERSATION"
                            ? "Listening for follow-up..."
                            : "Listening — speak now"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0 transition cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                )
              ) : voiceController?.permissionGranted === false ? (
                <div className="mb-2 px-3 py-2 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
                  <span className="truncate">Enable microphone access to use voice commands</span>
                  <button
                    type="button"
                    onClick={() => voiceController?.requestMicrophoneAccess?.()}
                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-semibold transition cursor-pointer shrink-0"
                  >
                    Allow Mic
                  </button>
                </div>
              ) : voiceController?.lastVoiceError ? (
                <div className="mb-2 px-3 py-2 bg-rose-50 dark:bg-rose-950/50 rounded-xl border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-800 dark:text-rose-200">
                  <span className="truncate">{voiceController.lastVoiceError}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => voiceController.startListeningForCommand?.()}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px] transition cursor-pointer"
                    >
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={() => voiceController.clearVoiceError?.()}
                      className="px-1.5 py-1 rounded-lg text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50 font-semibold text-[11px] transition cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Staged Catalog Banner */}
            {stagedCatalogBanner && !reviewModalData && (
              <div className="mb-2 px-3 py-2 bg-indigo-50 dark:bg-indigo-950/50 rounded-xl border border-indigo-200 dark:border-indigo-800 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-indigo-900 dark:text-indigo-200 truncate">
                    {
                      (stagedCatalogBanner.actionDraft.proposedRecord?.items || []).filter(
                        (i: any) => i.include !== false
                      ).length
                    }{" "}
                    item(s) staged for{" "}
                    {stagedCatalogBanner.actionDraft.actionType === "IMPORT_INVENTORY_AND_PUBLISH"
                      ? "Inventory + Ghuba"
                      : stagedCatalogBanner.actionDraft.actionType === "IMPORT_MARKETPLACE"
                        ? "Ghuba Marketplace"
                        : "Inventory"}
                  </div>
                  <div className="text-[11px] text-indigo-700 dark:text-indigo-300 truncate mt-0.5">
                    {stagedCatalogBanner.lastFeedback ||
                      'Type e.g. "increase prices by 10%" or open Review'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setReviewModalData({
                        extractedData: stagedCatalogBanner.extractedData,
                        actionDraft: stagedCatalogBanner.actionDraft,
                        previewUrl: stagedCatalogBanner.previewUrl,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-[11px] transition cursor-pointer"
                  >
                    Review
                  </button>
                  <button
                    type="button"
                    onClick={() => setStagedCatalogBanner(null)}
                    className="p-1 rounded-lg text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition cursor-pointer"
                    title="Dismiss staged items"
                  >
                    <XMarkIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Unified Input Box */}
            <div className="flex items-end gap-1.5 bg-white dark:bg-slate-950 p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 focus-within:border-indigo-500 dark:focus-within:border-indigo-500 transition-colors">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xlsx"
                className="hidden"
              />

              {/* File Upload */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingDoc}
                title="Attach product photo, invoice, receipt, or CSV/Excel stock sheet"
                className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-800 dark:hover:text-slate-200 transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
              >
                {uploadingDoc ? (
                  <ArrowPathIcon className="w-4 h-4 animate-spin text-indigo-600" />
                ) : (
                  <PaperClipIcon className="w-4 h-4" />
                )}
              </button>

              {/* Voice Input Toggle */}
              <button
                type="button"
                onClick={toggleVoiceInput}
                title={isCurrentlyListening ? "Stop voice capture" : "Speak command"}
                className={`p-2 rounded-lg transition-colors shrink-0 cursor-pointer ${
                  isCurrentlyListening
                    ? "bg-emerald-600 text-white"
                    : isWakeWordActive
                      ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300"
                      : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <MicrophoneIcon className="w-4 h-4" />
              </button>

              {/* Auto-growing Textarea */}
              <textarea
                ref={textareaRef}
                rows={1}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder={
                  isCurrentlyListening
                    ? "Listening..."
                    : "Ask about stock, orders, pricing, or drop a file..."
                }
                className="flex-1 bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 text-xs sm:text-sm py-1.5 px-1 resize-none max-h-28 focus:outline-none leading-snug"
              />

              {/* Send Action */}
              <button
                type="submit"
                disabled={!inputText.trim() || loading}
                aria-label="Send message"
                className="p-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0 cursor-pointer"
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
          onMinimizeToChat={(
            updatedActionType: DocumentActionType,
            updatedItems: StagedCatalogItem[]
          ) => {
            setStagedCatalogBanner({
              extractedData: reviewModalData.extractedData,
              actionDraft: {
                ...reviewModalData.actionDraft,
                actionType: updatedActionType,
                proposedRecord: {
                  ...reviewModalData.actionDraft.proposedRecord,
                  mode: actionTypeToImportMode(updatedActionType),
                  items: updatedItems,
                },
              },
              previewUrl: reviewModalData.previewUrl,
            });
            setReviewModalData(null);
          }}
          onSuccess={(result) => {
            setStagedCatalogBanner(null);
            if (
              result?.recordType === "IMPORT_INVENTORY" ||
              result?.recordType === "IMPORT_MARKETPLACE" ||
              result?.recordType === "IMPORT_INVENTORY_AND_PUBLISH"
            ) {
              onSend(
                result.summary || "I have confirmed and imported the staged catalog items."
              );
            } else {
              onSend(
                `I have approved and booked expense record ${
                  result?.record?.expenseId || "Voucher"
                } for KES ${result?.record?.amount?.toLocaleString() || ""}.`
              );
            }
          }}
        />
      )}

      {/* Super Admin Only: Developer Voice Lifecycle Diagnostics Modal */}
      {isSuperAdmin && showVoiceDiagnostics && voiceController?.getVoiceDiagnosticsSnapshot && (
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