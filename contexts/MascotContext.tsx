"use client";

/**
 * contexts/MascotContext.tsx
 *
 * Persistent Application-Level State & Session Provider for SalesmanPro AI Mascot.
 * Preserves conversation threads, messages, draft input, panel open/minimized state,
 * active agent selection, and credit balances across:
 * - Minimizing / closing and reopening the chat panel
 * - Navigating across dashboard routes (including POS, Website Builder, Super Admin, Agent portal)
 * - Browser page reloads (F5) via write-through sessionStorage + DB reconciliation
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { usePathname } from "next/navigation";
import { useStoreContext } from "@/contexts/StoreContext";
import {
  MascotState,
  MascotContext as MascotContextData,
  MascotMessage,
  MascotActionCard,
  MascotSettings,
} from "@/lib/ai/mascot/types";
import { DEFAULT_MASCOT_SETTINGS } from "@/lib/ai/mascot/settingsService";
import { voiceDiagnostics } from "@/lib/ai/mascot/voiceDiagnostics";

export interface MascotConversationSummary {
  conversationId: string;
  title: string;
  agentKey: string;
  status: "ACTIVE" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string;
  messageCount: number;
  lastMessagePreview?: string;
}

export interface MascotSessionContextValue {
  companyId: string;
  conversationId: string | null;
  conversations: MascotConversationSummary[];
  messages: MascotMessage[];
  setMessages: React.Dispatch<React.SetStateAction<MascotMessage[]>>;
  isOpen: boolean;
  setIsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isMinimized: boolean;
  setIsMinimized: React.Dispatch<React.SetStateAction<boolean>>;
  inputText: string;
  setInputText: React.Dispatch<React.SetStateAction<string>>;
  panelTab: "CHAT" | "TASKS";
  setPanelTab: React.Dispatch<React.SetStateAction<"CHAT" | "TASKS">>;
  isExpandedFull: boolean;
  setIsExpandedFull: React.Dispatch<React.SetStateAction<boolean>>;
  selectedAgentKey: string;
  setSelectedAgentKey: React.Dispatch<React.SetStateAction<string>>;
  creditBalance: number;
  updateCreditBalance: (balance: number) => void;
  mascotState: MascotState;
  setMascotState: React.Dispatch<React.SetStateAction<MascotState>>;
  context: MascotContextData | null;
  settings: MascotSettings;
  suggestedActions: string[];
  loading: boolean;
  unreadCount: number;
  setUnreadCount: React.Dispatch<React.SetStateAction<number>>;
  activeTaskCount: number;
  sendMessage: (
    userText: string,
    isVoice?: boolean,
    onSpeakReply?: (reply: string) => void,
    onSpeakSegment?: (segment: string) => void,
  ) => Promise<void>;
  cancelActiveRequest: () => void;
  executeActionCard: (card: MascotActionCard) => Promise<void>;
  approveTicket: (approvalId: string, action: "APPROVE" | "REJECT") => Promise<void>;
  startNewConversation: (title?: string) => Promise<void>;
  switchConversation: (targetConversationId: string) => Promise<void>;
  archiveConversation: (targetConversationId?: string) => Promise<void>;
  refreshConversations: () => Promise<void>;
}

const MascotSessionContext = createContext<MascotSessionContextValue | null>(null);

interface MascotProviderProps {
  companyId?: string;
  children: React.ReactNode;
}

const getStorageKey = (companyId?: string) =>
  `salesmanpro_mascot_session_${companyId || "platform"}`;

export const MascotProvider: React.FC<MascotProviderProps> = ({
  companyId: propCompanyId,
  children,
}) => {
  const pathname = usePathname();
  let storeContext: any = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    storeContext = useStoreContext();
  } catch {
    storeContext = null;
  }

  const resolvedCompanyId =
    propCompanyId || storeContext?.storeFormData?.id || "";

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<MascotConversationSummary[]>([]);
  const [messages, setMessages] = useState<MascotMessage[]>([]);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(true);
  const [inputText, setInputText] = useState<string>("");
  const [panelTab, setPanelTab] = useState<"CHAT" | "TASKS">("CHAT");
  const [isExpandedFull, setIsExpandedFull] = useState<boolean>(false);
  const [selectedAgentKey, setSelectedAgentKey] = useState<string>("SALESMANPRO_MASCOT");
  const [creditBalance, setCreditBalance] = useState<number>(0);
  const [mascotState, setMascotState] = useState<MascotState>("idle");
  const [context, setContext] = useState<MascotContextData | null>(null);
  const [settings, setSettings] = useState<MascotSettings>(DEFAULT_MASCOT_SETTINGS);
  const [suggestedActions, setSuggestedActions] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [activeTaskCount, setActiveTaskCount] = useState<number>(0);

  const hydratedScopeRef = useRef<string>("");
  const conversationIdRef = useRef<string | null>(conversationId);
  const inFlightRequestsRef = useRef<number>(0);
  const lastSubmittedPromptRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const activeChatAbortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    conversationIdRef.current = conversationId;
  }, [conversationId]);
  const activeCompanyId = resolvedCompanyId || context?.companyId || "platform";

  const sanitizeAndDedupeMessages = useCallback((rawMessages: MascotMessage[]): MascotMessage[] => {
    if (!Array.isArray(rawMessages)) return [];
    const nonEmpty = rawMessages.filter(
      (m) => m && typeof m.text === "string" && (m.text.trim().length > 0 || !String(m.id || "").endsWith("_stream")),
    );
    const seenIds = new Set<string>();
    const result: MascotMessage[] = [];
    for (const msg of nonEmpty) {
      if (msg.id && seenIds.has(msg.id)) continue;
      if (msg.id) seenIds.add(msg.id);

      const prev = result[result.length - 1];
      if (
        prev &&
        prev.sender === msg.sender &&
        prev.text.trim() === msg.text.trim()
      ) {
        const prevTime = prev.createdAt ? new Date(prev.createdAt).getTime() : 0;
        const currTime = msg.createdAt ? new Date(msg.createdAt).getTime() : 0;
        if (!prevTime || !currTime || Math.abs(currTime - prevTime) < 20_000) {
          // Replace streaming placeholder or duplicate consecutive bubble with the authoritative message
          result[result.length - 1] = msg;
          continue;
        }
      }
      result.push(msg);
    }
    return result;
  }, []);

  const updateCreditBalance = useCallback((balance: number) => {
    setCreditBalance(balance);
    setContext((prev) => (prev ? { ...prev, aiCreditBalance: balance } : prev));
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("salesmanpro:credits:updated", {
          detail: { balance },
        }),
      );
    }
  }, []);

  // 1. Instant 0ms SessionStorage Hydration on Mount or Scope Change
  useEffect(() => {
    if (typeof window === "undefined") return;
    const scopeKey = getStorageKey(resolvedCompanyId || "platform");
    if (hydratedScopeRef.current === scopeKey) return;
    hydratedScopeRef.current = scopeKey;

    try {
      const raw = sessionStorage.getItem(scopeKey) || localStorage.getItem(scopeKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (inFlightRequestsRef.current === 0) {
          if (parsed.conversationId) {
            conversationIdRef.current = parsed.conversationId;
            setConversationId(parsed.conversationId);
          }
          if (Array.isArray(parsed.messages) && parsed.messages.length > 0) {
            setMessages((prev) =>
              prev.length > parsed.messages.length
                ? prev
                : sanitizeAndDedupeMessages(parsed.messages),
            );
          }
        }
        if (typeof parsed.isOpen === "boolean") setIsOpen(parsed.isOpen);
        if (typeof parsed.isMinimized === "boolean") setIsMinimized(parsed.isMinimized);
        if (typeof parsed.inputText === "string") setInputText(parsed.inputText);
        if (parsed.panelTab === "CHAT" || parsed.panelTab === "TASKS") {
          setPanelTab(parsed.panelTab);
        }
        if (typeof parsed.isExpandedFull === "boolean") {
          setIsExpandedFull(parsed.isExpandedFull);
        }
        if (typeof parsed.selectedAgentKey === "string") {
          setSelectedAgentKey(parsed.selectedAgentKey);
        }
        if (typeof parsed.creditBalance === "number") {
          setCreditBalance(parsed.creditBalance);
        }
      }
    } catch {
      // Ignore storage parse errors
    }
  }, [resolvedCompanyId, sanitizeAndDedupeMessages]);

  // 2. Write-through persistence to sessionStorage whenever session state changes
  useEffect(() => {
    if (typeof window === "undefined") return;
    const scopeKey = getStorageKey(activeCompanyId);
    const serialized = JSON.stringify({
      companyId: activeCompanyId,
      conversationId,
      messages,
      isOpen,
      isMinimized,
      inputText,
      panelTab,
      isExpandedFull,
      selectedAgentKey,
      creditBalance,
    });
    try {
      sessionStorage.setItem(scopeKey, serialized);
    } catch { }
    try {
      localStorage.setItem(scopeKey, serialized);
    } catch { }
  }, [
    activeCompanyId,
    conversationId,
    messages,
    isOpen,
    isMinimized,
    inputText,
    panelTab,
    isExpandedFull,
    selectedAgentKey,
    creditBalance,
  ]);

  // 3. Reconcile Context, Settings, and Persisted Conversation with Backend API
  const fetchContextAndHydrate = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (resolvedCompanyId) qs.set("companyId", resolvedCompanyId);
      if (pathname) qs.set("currentPath", pathname);
      if (conversationIdRef.current) qs.set("conversationId", conversationIdRef.current);
      if (selectedAgentKey) qs.set("agentKey", selectedAgentKey);

      const res = await fetch(`/api/ai/mascot/context?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.context) {
          setContext(data.context);
          setSuggestedActions(data.suggestedActions || []);
          if (typeof data.context.aiCreditBalance === "number") {
            updateCreditBalance(data.context.aiCreditBalance);
          }
          if (inFlightRequestsRef.current === 0 && data.activeConversation?.conversationId) {
            const incomingConvId = data.activeConversation.conversationId;
            if (!conversationIdRef.current || conversationIdRef.current === incomingConvId) {
              conversationIdRef.current = incomingConvId;
              setConversationId(incomingConvId);
              if (Array.isArray(data.activeConversation.messages)) {
                setMessages((prev) =>
                  data.activeConversation.messages.length >= prev.length
                    ? sanitizeAndDedupeMessages(data.activeConversation.messages)
                    : prev,
                );
              }
            }
          }
          if (Array.isArray(data.conversations)) {
            setConversations(data.conversations);
          }
        }
      }

      const sRes = await fetch(
        `/api/ai/mascot/settings?companyId=${resolvedCompanyId || ""}`,
      ).catch(() => null);
      if (sRes?.ok) {
        const sData = await sRes.json();
        if (sData.success && sData.settings) {
          setSettings(sData.settings);
        }
      }
    } catch (err) {
      console.warn("[MASCOT_CONTEXT_HYDRATION_WARNING]", err);
    }
  }, [resolvedCompanyId, pathname, selectedAgentKey, updateCreditBalance, sanitizeAndDedupeMessages]);

  useEffect(() => {
    fetchContextAndHydrate();
  }, [fetchContextAndHydrate]);

  // 4. Poll background task activity for badge indicator
  useEffect(() => {
    const cid = context?.companyId || resolvedCompanyId;
    if (!cid || cid === "platform") return;
    const checkActiveTasks = async () => {
      try {
        const res = await fetch(`/api/ai/mascot/tasks?companyId=${cid}&limit=10`);
        const data = await res.json();
        if (data.success && Array.isArray(data.tasks)) {
          const count = data.tasks.filter((t: any) =>
            ["RUNNING", "QUEUED", "AWAITING_APPROVAL", "WAITING_APPROVAL", "RETRYING"].includes(
              t.status,
            ),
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
  }, [context?.companyId, resolvedCompanyId]);

  const refreshConversations = useCallback(async (explicitConvId?: string, syncMessages = true) => {
    try {
      const cid = context?.companyId || resolvedCompanyId || "";
      const targetConvId = explicitConvId || conversationIdRef.current || conversationId || "";
      const res = await fetch(
        `/api/ai/mascot/conversations?companyId=${cid}&conversationId=${targetConvId}&agentKey=${selectedAgentKey}`,
      );
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          if (Array.isArray(data.conversations)) {
            setConversations(data.conversations);
          }
          if (
            syncMessages &&
            inFlightRequestsRef.current === 0 &&
            data.activeConversation?.conversationId
          ) {
            conversationIdRef.current = data.activeConversation.conversationId;
            setConversationId(data.activeConversation.conversationId);
            if (Array.isArray(data.activeConversation.messages)) {
              setMessages((prev) =>
                data.activeConversation.messages.length >= prev.length
                  ? sanitizeAndDedupeMessages(data.activeConversation.messages)
                  : prev,
              );
            }
          }
        }
      }
    } catch {
      // silent
    }
  }, [context?.companyId, resolvedCompanyId, conversationId, selectedAgentKey, sanitizeAndDedupeMessages]);

  const startNewConversation = useCallback(
    async (title?: string) => {
      try {
        const cid = context?.companyId || resolvedCompanyId || "";
        const res = await fetch("/api/ai/mascot/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "NEW",
            companyId: cid,
            agentKey: selectedAgentKey,
            title,
          }),
        });
        const data = await res.json();
        if (data.success && data.activeConversation) {
          setConversationId(data.activeConversation.conversationId);
          setMessages(data.activeConversation.messages || []);
          if (Array.isArray(data.conversations)) {
            setConversations(data.conversations);
          }
          setMascotState("idle");
        }
      } catch (err) {
        console.warn("[MASCOT_NEW_CONVERSATION_ERROR]", err);
      }
    },
    [context?.companyId, resolvedCompanyId, selectedAgentKey],
  );

  const switchConversation = useCallback(
    async (targetConversationId: string) => {
      try {
        const cid = context?.companyId || resolvedCompanyId || "";
        const res = await fetch("/api/ai/mascot/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SWITCH",
            conversationId: targetConversationId,
            companyId: cid,
            agentKey: selectedAgentKey,
          }),
        });
        const data = await res.json();
        if (data.success && data.activeConversation) {
          setConversationId(data.activeConversation.conversationId);
          setMessages(data.activeConversation.messages || []);
          if (Array.isArray(data.conversations)) {
            setConversations(data.conversations);
          }
          setMascotState("idle");
        }
      } catch (err) {
        console.warn("[MASCOT_SWITCH_CONVERSATION_ERROR]", err);
      }
    },
    [context?.companyId, resolvedCompanyId, selectedAgentKey],
  );

  const archiveConversation = useCallback(
    async (targetConversationId?: string) => {
      try {
        const cid = context?.companyId || resolvedCompanyId || "";
        const res = await fetch("/api/ai/mascot/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "CLEAR",
            conversationId: targetConversationId || conversationId,
            companyId: cid,
            agentKey: selectedAgentKey,
          }),
        });
        const data = await res.json();
        if (data.success && data.activeConversation) {
          setConversationId(data.activeConversation.conversationId);
          setMessages(data.activeConversation.messages || []);
          if (Array.isArray(data.conversations)) {
            setConversations(data.conversations);
          }
          setMascotState("idle");
        }
      } catch (err) {
        console.warn("[MASCOT_ARCHIVE_CONVERSATION_ERROR]", err);
      }
    },
    [context?.companyId, resolvedCompanyId, conversationId, selectedAgentKey],
  );

  const cancelActiveRequest = useCallback(() => {
    if (activeChatAbortRef.current) {
      try {
        activeChatAbortRef.current.abort();
      } catch {
        // ignore abort error
      }
      activeChatAbortRef.current = null;
    }
  }, []);

  // 5. Send Message Handler
  const sendMessage = useCallback(
    async (
      userText: string,
      isVoice = false,
      onSpeakReply?: (reply: string) => void,
      onSpeakSegment?: (segment: string) => void,
    ) => {
      const trimmed = userText.trim();
      if (!trimmed) return;

      // Guard against duplicate rapid submission of the same prompt while a request is already in-flight
      const nowMs = Date.now();
      if (
        inFlightRequestsRef.current > 0 &&
        lastSubmittedPromptRef.current.text.toLowerCase() === trimmed.toLowerCase() &&
        nowMs - lastSubmittedPromptRef.current.at < 4000
      ) {
        return;
      }
      lastSubmittedPromptRef.current = { text: trimmed, at: nowMs };

      // Abort any obsolete in-flight stream when a new user turn supersedes it
      cancelActiveRequest();
      const abortController = new AbortController();
      activeChatAbortRef.current = abortController;

      const correlationId = voiceDiagnostics.getActiveCorrelationId();
      voiceDiagnostics.markStage("timeToAiProcessingMs");

      const currentConvId = conversationIdRef.current || conversationId || undefined;
      const optimisticUserMsg: MascotMessage = {
        id: `msg_${nowMs}_u`,
        conversationId: currentConvId,
        sender: "user",
        role: "user",
        text: trimmed,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        createdAt: new Date().toISOString(),
      };

      inFlightRequestsRef.current += 1;
      setMessages((prev) => sanitizeAndDedupeMessages([...prev, optimisticUserMsg]));
      setLoading(true);
      setMascotState("thinking");

      let activeStreamMsgId: string | null = null;
      let streamedSpeechStarted = false;

      try {
        const cid = context?.companyId || resolvedCompanyId || undefined;
        const res = await fetch("/api/ai/mascot/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: abortController.signal,
          body: JSON.stringify({
            message: trimmed,
            companyId: cid,
            currentPath: pathname,
            isVoice,
            conversationId: currentConvId,
            correlationId,
            agentKey: selectedAgentKey,
            stream: true,
          }),
        });

        let data: any = null;
        const contentType = res.headers.get("content-type") || "";
        if (contentType.includes("text/event-stream") && res.body) {
          const streamMsgId = `msg_${Date.now()}_stream`;
          activeStreamMsgId = streamMsgId;
          const streamTimestamp = new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          });
          setMessages((prev) => [
            ...prev,
            {
              id: streamMsgId,
              conversationId: currentConvId,
              sender: "mascot",
              role: "mascot",
              text: "",
              timestamp: streamTimestamp,
              createdAt: new Date().toISOString(),
              state: "thinking",
            },
          ]);

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          let accumulated = "";

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const events = buffer.split("\n\n");
            buffer = events.pop() || "";

            for (const evt of events) {
              const line = evt.trim();
              if (!line.startsWith("data:")) continue;
              try {
                const parsed = JSON.parse(line.slice(5).trim());
                if (parsed.type === "ack") {
                  voiceDiagnostics.markStage("timeToAckMs");
                } else if (
                  parsed.type === "speech_segment" &&
                  typeof parsed.segment === "string" &&
                  parsed.segment.trim()
                ) {
                  if ((isVoice || settings.autoSpeak) && onSpeakSegment) {
                    streamedSpeechStarted = true;
                    onSpeakSegment(parsed.segment);
                  }
                } else if (parsed.type === "delta" && typeof parsed.delta === "string") {
                  if (!accumulated) {
                    voiceDiagnostics.markStage("timeToFirstTextMs");
                  }
                  accumulated += parsed.delta;
                  setMessages((prev) =>
                    prev.map((m) => (m.id === streamMsgId ? { ...m, text: accumulated } : m)),
                  );
                } else if (parsed.type === "done" && parsed.payload) {
                  voiceDiagnostics.markStage("totalGenerationMs");
                  data = parsed.payload;
                } else if (parsed.type === "error") {
                  throw new Error(parsed.error || "Failed to reach AI assistant.");
                }
              } catch (parseErr: any) {
                if (parseErr?.message && parseErr.message !== "Unexpected end of JSON input") {
                  // Ignore malformed partial frame
                }
              }
            }
          }
          if (!data) {
            data = { success: true, reply: accumulated };
          }
        } else {
          data = await res.json();
          voiceDiagnostics.markStage("timeToFirstTextMs");
          voiceDiagnostics.markStage("totalGenerationMs");
        }

        if (abortController.signal.aborted) return;

        const resolvedConvId = data.conversationId || currentConvId;
        if (resolvedConvId && resolvedConvId !== conversationIdRef.current) {
          conversationIdRef.current = resolvedConvId;
          setConversationId(resolvedConvId);
        }

        const mascotMsg: MascotMessage = data.mascotMessage || {
          id: `msg_${Date.now()}_m`,
          conversationId: resolvedConvId,
          sender: "mascot",
          role: "mascot",
          text: data.reply || "I've processed your request.",
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          createdAt: new Date().toISOString(),
          deepLinks: data.deepLinks,
          actionCard: data.actionCard,
          state: data.state || "idle",
          creditsConsumed: data.creditsConsumed,
        };

        if (Array.isArray(data.messages) && data.messages.length > 0) {
          setMessages(sanitizeAndDedupeMessages(data.messages));
        } else if (activeStreamMsgId) {
          setMessages((prev) =>
            sanitizeAndDedupeMessages(
              prev.map((m) => (m.id === activeStreamMsgId ? mascotMsg : m)),
            ),
          );
        } else {
          setMessages((prev) => sanitizeAndDedupeMessages([...prev, mascotMsg]));
        }

        setMascotState(data.state || "idle");

        if (typeof data.creditBalance === "number") {
          updateCreditBalance(data.creditBalance);
        }

        const replyToSpeak = data.spokenReply || data.reply;
        if (!streamedSpeechStarted && (isVoice || settings.autoSpeak) && replyToSpeak && onSpeakReply) {
          onSpeakReply(replyToSpeak);
        }

        // Refresh conversation list metadata ONLY without overwriting the active messages array
        refreshConversations(resolvedConvId, false);
      } catch (err: any) {
        if (err?.name === "AbortError" || abortController.signal.aborted) {
          // User interrupted or superseded this turn — remove empty streaming placeholder quietly
          if (activeStreamMsgId) {
            setMessages((prev) => prev.filter((m) => m.id !== activeStreamMsgId || m.text.trim().length > 0));
          }
          return;
        }
        setMascotState("error");
        const errorMsg: MascotMessage = {
          id: `msg_${Date.now()}_err`,
          sender: "mascot",
          role: "mascot",
          text: `Error: ${err.message || "Failed to reach AI assistant."}`,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          state: "error",
        };
        setMessages((prev) =>
          activeStreamMsgId
            ? prev.map((m) => (m.id === activeStreamMsgId ? errorMsg : m))
            : [...prev, errorMsg],
        );
      } finally {
        if (activeChatAbortRef.current === abortController) {
          activeChatAbortRef.current = null;
        }
        inFlightRequestsRef.current = Math.max(0, inFlightRequestsRef.current - 1);
        if (inFlightRequestsRef.current === 0) {
          setLoading(false);
        }
      }
    },
    [
      conversationId,
      context?.companyId,
      resolvedCompanyId,
      pathname,
      selectedAgentKey,
      settings.autoSpeak,
      updateCreditBalance,
      refreshConversations,
      sanitizeAndDedupeMessages,
      cancelActiveRequest,
    ],
  );

  // 6. Execute Action Card Handler
  const executeActionCard = useCallback(
    async (card: MascotActionCard) => {
      setLoading(true);
      setMascotState("processing");

      try {
        const cid = context?.companyId || resolvedCompanyId || undefined;
        const res = await fetch("/api/ai/mascot/actions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            capabilityId: card.capabilityId,
            payload: card.payload,
            companyId: cid,
            currentPath: pathname,
            conversationId: conversationId || undefined,
          }),
        });

        const data = await res.json();

        const confirmMsg: MascotMessage = {
          id: `msg_${Date.now()}_exec`,
          conversationId: conversationId || undefined,
          sender: "mascot",
          role: "mascot",
          text: data.reply || "Operation executed successfully.",
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          deepLinks: data.deepLinks,
          state: data.success ? "success" : "error",
        };

        setMessages((prev) =>
          prev
            .map((m) =>
              m.actionCard?.id === card.id
                ? {
                  ...m,
                  actionCard: {
                    ...m.actionCard,
                    status: (data.success ? "executed" : "failed") as MascotActionCard["status"],
                  },
                }
                : m,
            )
            .concat(confirmMsg),
        );
        setMascotState(data.success ? "success" : "error");

        if (typeof data.creditBalance === "number") {
          updateCreditBalance(data.creditBalance);
        }

        setTimeout(() => setMascotState("idle"), 4000);
      } catch {
        setMascotState("error");
      } finally {
        setLoading(false);
      }
    },
    [context?.companyId, resolvedCompanyId, pathname, conversationId, updateCreditBalance],
  );

  // 7. Approve or Reject Ticket Handler
  const approveTicket = useCallback(
    async (approvalId: string, action: "APPROVE" | "REJECT") => {
      setLoading(true);
      setMascotState("processing");

      try {
        const cid = context?.companyId || resolvedCompanyId || undefined;
        const res = await fetch("/api/ai/mascot/approve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            approvalId,
            action,
            companyId: cid,
            conversationId: conversationId || undefined,
          }),
        });

        const data = await res.json();

        const msg: MascotMessage = {
          id: `msg_${Date.now()}_app`,
          conversationId: conversationId || undefined,
          sender: "mascot",
          role: "mascot",
          text:
            data.reply ||
            (action === "APPROVE" ? "Approved and executed." : "Action cancelled."),
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          deepLinks: data.deepLinks,
          state: data.success ? "success" : "idle",
        };

        setMessages((prev) =>
          prev
            .map((m) =>
              m.actionCard?.approvalId === approvalId
                ? {
                  ...m,
                  actionCard: {
                    ...m.actionCard,
                    status: (action === "REJECT"
                      ? "rejected"
                      : data.success
                        ? "executed"
                        : "failed") as MascotActionCard["status"],
                  },
                }
                : m,
            )
            .concat(msg),
        );
        setMascotState(data.success ? "success" : "idle");

        if (typeof data.creditBalance === "number") {
          updateCreditBalance(data.creditBalance);
        }

        setTimeout(() => setMascotState("idle"), 4000);
      } catch {
        setMascotState("error");
      } finally {
        setLoading(false);
      }
    },
    [context?.companyId, resolvedCompanyId, conversationId, updateCreditBalance],
  );

  // 8. Listen for global "salesmanpro:mascot:send" custom events (e.g. from StoreMascotDashboardClient)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleExternalPrompt = (e: Event) => {
      const customEvt = e as CustomEvent<{ message?: string; agentKey?: string }>;
      const promptMsg = customEvt.detail?.message;
      if (customEvt.detail?.agentKey) {
        setSelectedAgentKey(customEvt.detail.agentKey);
      }
      if (promptMsg && typeof promptMsg === "string") {
        setIsOpen(true);
        setIsMinimized(false);
        setPanelTab("CHAT");
        setUnreadCount(0);
        sendMessage(promptMsg, false);
      }
    };

    window.addEventListener("salesmanpro:mascot:send", handleExternalPrompt);
    return () => {
      window.removeEventListener("salesmanpro:mascot:send", handleExternalPrompt);
    };
  }, [sendMessage]);

  return (
    <MascotSessionContext.Provider
      value={{
        companyId: activeCompanyId,
        conversationId,
        conversations,
        messages,
        setMessages,
        isOpen,
        setIsOpen,
        isMinimized,
        setIsMinimized,
        inputText,
        setInputText,
        panelTab,
        setPanelTab,
        isExpandedFull,
        setIsExpandedFull,
        selectedAgentKey,
        setSelectedAgentKey,
        creditBalance,
        updateCreditBalance,
        mascotState,
        setMascotState,
        context,
        settings,
        suggestedActions,
        loading,
        unreadCount,
        setUnreadCount,
        activeTaskCount,
        sendMessage,
        cancelActiveRequest,
        executeActionCard,
        approveTicket,
        startNewConversation,
        switchConversation,
        archiveConversation,
        refreshConversations,
      }}
    >
      {children}
    </MascotSessionContext.Provider>
  );
};

export function useOptionalMascotSession(): MascotSessionContextValue | null {
  return useContext(MascotSessionContext);
}

export function useMascotSession(): MascotSessionContextValue {
  const ctx = useContext(MascotSessionContext);
  if (!ctx) {
    throw new Error("useMascotSession must be used within a MascotProvider");
  }
  return ctx;
}
