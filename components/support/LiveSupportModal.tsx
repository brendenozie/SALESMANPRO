"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  XMarkIcon,
  PaperAirplaneIcon,
  SparklesIcon,
  TicketIcon,
  UserCircleIcon,
  CheckCircleIcon,
  ClockIcon,
  ArrowTopRightOnSquareIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { PaperClipIcon } from "@heroicons/react/24/outline";
import { uploadMediaFileWithProgress } from "@/lib/media/uploadClient";

interface Message {
  id: string;
  sender: "user" | "bot" | "agent";
  text: string;
  timestamp: string;
  suggestedArticles?: Array<{ title: string; slug: string }>;
}

interface LiveSupportModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTopic?: string;
}

export default function LiveSupportModal({
  isOpen,
  onClose,
  initialTopic,
}: LiveSupportModalProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      sender: "bot",
      text: "👋 Hi there! I'm your SalesmanPro AI Support Copilot. Ask me anything about store configuration, billing, APIs, or hardware — or click below to escalate to a human agent.",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [input, setInput] = useState(initialTopic || "");
  const [isLoading, setIsLoading] = useState(false);
  const [mode, setMode] = useState<"chat" | "ticket">("chat");

  // Ticket creation form state
  const { data: session } = useSession();
  const [ticketSubject, setTicketSubject] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [ticketPriority, setTicketPriority] = useState<"LOW" | "MEDIUM" | "HIGH" | "URGENT">("MEDIUM");
  const [environment, setEnvironment] = useState<"SALESMANPRO_PLATFORM" | "GHUBA_MARKETPLACE" | "SCHOOL_INSTITUTION">("SALESMANPRO_PLATFORM");
  const [productModule, setProductModule] = useState("pos");
  const [attachments, setAttachments] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [ticketSuccess, setTicketSuccess] = useState<{ ticketNumber: string; id: string } | null>(null);
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const u = session?.user as any;
    if (u?.name && !customerName) setCustomerName(u.name);
    if (u?.email && !customerEmail) setCustomerEmail(u.email);
  }, [session]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, mode]);

  if (!isOpen) return null;

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userText = input.trim();
    const userMsg: Message = {
      id: String(Date.now()),
      sender: "user",
      text: userText,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/support/ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: userText,
          history: messages.map((m) => ({
            role: m.sender === "user" ? "user" : "assistant",
            content: m.text,
          })),
        }),
      });

      const data = await res.json();
      if (data.success) {
        const botMsg: Message = {
          id: String(Date.now() + 1),
          sender: "bot",
          text: data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          suggestedArticles: data.suggestedArticles,
        };
        setMessages((prev) => [...prev, botMsg]);
      } else {
        throw new Error(data.error);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: String(Date.now() + 1),
          sender: "bot",
          text: "I encountered an issue connecting to our knowledge service. Would you like to create a support ticket for our engineers?",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    setTicketError(null);
    try {
      const url = await uploadMediaFileWithProgress(file, { type: "document" });
      setAttachments((prev) => [...prev, url]);
    } catch (err: any) {
      setTicketError(err?.message || "Failed to upload attachment.");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleCreateTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject || !customerName || !customerEmail || isSubmittingTicket) return;

    setIsSubmittingTicket(true);
    setTicketError(null);
    try {
      const res = await fetch("/api/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: ticketSubject,
          message:
            messages.length > 1
              ? `Chat History:\n` +
              messages.map((m) => `[${m.sender.toUpperCase()}]: ${m.text}`).join("\n") +
              `\n\nLatest Request:\n${ticketSubject}`
              : ticketSubject,
          customerName,
          customerEmail,
          priority: ticketPriority,
          environment,
          productModule,
          attachments,
          channel: "LIVE_CHAT",
        }),
      });

      const data = await res.json();
      if (data.success && data.ticket) {
        setTicketSuccess({
          ticketNumber: data.ticket.ticketNumber,
          id: data.ticket.id,
        });
        setAttachments([]);
      } else {
        setTicketError(data.error || "Failed to create ticket");
      }
    } catch (err: any) {
      setTicketError("Network error: " + err.message);
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col h-[650px] max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-600 flex items-center justify-center text-white shadow-md shadow-orange-900/40">
              <SparklesIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base">SalesmanPro Support Desk</h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live 24/7
                </span>
              </div>
              <p className="text-xs text-slate-400">Average response time: &lt; 2 minutes</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setMode(mode === "chat" ? "ticket" : "chat")}
              className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-200 transition-colors flex items-center gap-1.5"
            >
              <TicketIcon className="w-3.5 h-3.5 text-orange-400" />
              {mode === "chat" ? "Create Ticket" : "Back to Chat"}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
            >
              <XMarkIcon className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        {mode === "chat" ? (
          <div className="flex-1 flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex gap-3 ${m.sender === "user" ? "justify-end" : "justify-start"
                    }`}
                >
                  {m.sender !== "user" && (
                    <div className="w-8 h-8 rounded-full bg-orange-600 text-white flex items-center justify-center flex-shrink-0 text-xs font-bold mt-1 shadow-sm">
                      AI
                    </div>
                  )}

                  <div
                    className={`max-w-[80%] rounded-2xl p-4 text-sm leading-relaxed ${m.sender === "user"
                        ? "bg-orange-600 text-white rounded-br-sm shadow-md"
                        : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-sm shadow-sm"
                      }`}
                  >
                    <div className="whitespace-pre-wrap">{m.text}</div>

                    {/* Suggested Knowledge Articles */}
                    {m.suggestedArticles && m.suggestedArticles.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Recommended Guides:
                        </p>
                        {m.suggestedArticles.map((art) => (
                          <Link
                            key={art.slug}
                            href={`/help-center/${art.slug}`}
                            target="_blank"
                            className="flex items-center justify-between text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline p-1.5 rounded-lg bg-orange-50 dark:bg-orange-950/40"
                          >
                            <span>{art.title}</span>
                            <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5 ml-1 flex-shrink-0" />
                          </Link>
                        ))}
                      </div>
                    )}

                    <span
                      className={`text-[10px] block mt-1.5 ${m.sender === "user" ? "text-orange-200 text-right" : "text-slate-400"
                        }`}
                    >
                      {m.timestamp}
                    </span>
                  </div>

                  {m.sender === "user" && (
                    <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center flex-shrink-0 text-xs font-bold mt-1">
                      <UserCircleIcon className="w-5 h-5" />
                    </div>
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="flex gap-3 items-center text-slate-400 text-xs">
                  <div className="w-8 h-8 rounded-full bg-orange-600 text-white flex items-center justify-center flex-shrink-0 text-xs font-bold animate-pulse">
                    AI
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-2.5 rounded-2xl rounded-bl-sm flex items-center gap-1.5 shadow-sm">
                    <span className="w-2 h-2 rounded-full bg-orange-500 animate-bounce" />
                    <span className="w-2 h-2 rounded-full bg-orange-500 animate-bounce [animation-delay:0.2s]" />
                    <span className="w-2 h-2 rounded-full bg-orange-500 animate-bounce [animation-delay:0.4s]" />
                    <span className="ml-2 font-medium">Formulating solution...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Bottom Input Form */}
            <form
              onSubmit={handleSendMessage}
              className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask our AI or describe your issue..."
                className="flex-1 px-4 py-3 bg-slate-100 dark:bg-slate-800 rounded-2xl border-none outline-none text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-orange-500"
                disabled={isLoading}
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="p-3 bg-orange-600 text-white rounded-2xl font-bold hover:bg-orange-700 disabled:opacity-50 transition-colors shadow-md shadow-orange-900/20"
              >
                <PaperAirplaneIcon className="w-5 h-5" />
              </button>
            </form>
          </div>
        ) : (
          /* Ticket Submission View */
          <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-slate-950">
            {ticketSuccess ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
                <div className="w-16 h-16 rounded-3xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center">
                  <CheckCircleIcon className="w-8 h-8" />
                </div>
                <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                  Ticket Opened Successfully!
                </h3>
                <p className="text-sm text-slate-500 max-w-md">
                  Your ticket number is{" "}
                  <span className="font-mono font-bold text-orange-600">
                    {ticketSuccess.ticketNumber}
                  </span>
                  . A confirmation email has been dispatched with tracking details.
                </p>
                <div className="pt-4 flex flex-wrap gap-3 justify-center">
                  <Link
                    href={`/help-center/tickets/${ticketSuccess.id}`}
                    className="px-6 py-3 bg-orange-600 text-white font-bold rounded-2xl hover:bg-orange-700 transition-colors shadow-lg shadow-orange-900/20 text-sm"
                  >
                    View Ticket Thread
                  </Link>
                  <button
                    onClick={() => {
                      setTicketSuccess(null);
                      setMode("chat");
                    }}
                    className="px-6 py-3 bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-white font-bold rounded-2xl hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors text-sm"
                  >
                    Return to Chat
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateTicketSubmit} className="max-w-xl mx-auto space-y-4">
                <div className="mb-2">
                  <h4 className="text-lg font-bold text-slate-900 dark:text-white">
                    Submit a Priority Support Ticket
                  </h4>
                  <p className="text-xs text-slate-500">
                    Our technical engineers will review your request and reply via email and dashboard.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. John Kamau"
                    className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="john@example.com"
                    className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Priority Level
                    </label>
                    <select
                      value={ticketPriority}
                      onChange={(e: any) => setTicketPriority(e.target.value)}
                      className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="LOW">Low (General Inquiry)</option>
                      <option value="MEDIUM">Medium (Normal)</option>
                      <option value="HIGH">High (Impacts Store)</option>
                      <option value="URGENT">Urgent (Down / Revenue Stop)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Expected Response
                    </label>
                    <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <ClockIcon className="w-4 h-4 text-orange-500" />
                      {ticketPriority === "URGENT"
                        ? "< 1 hour"
                        : ticketPriority === "HIGH"
                          ? "< 4 hours"
                          : "< 24 hours"}
                    </div>
                  </div>
                </div>

                {ticketError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold">
                    {ticketError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Environment
                    </label>
                    <select
                      value={environment}
                      onChange={(e: any) => setEnvironment(e.target.value)}
                      className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="SALESMANPRO_PLATFORM">SalesmanPro Platform</option>
                      <option value="GHUBA_MARKETPLACE">Ghuba Marketplace</option>
                      <option value="SCHOOL_INSTITUTION">School & Institution</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Affected Module / App
                    </label>
                    <select
                      value={productModule}
                      onChange={(e) => setProductModule(e.target.value)}
                      className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="pos">POS & Checkout</option>
                      <option value="website-builder">Website Builder</option>
                      <option value="payments-mpesa">Payments & M-Pesa</option>
                      <option value="inventory">Inventory & Stock</option>
                      <option value="orders-fulfillment">Orders & Delivery</option>
                      <option value="android-app">Android App</option>
                      <option value="desktop-app">Desktop App</option>
                      <option value="printing-hardware">Printers & Hardware</option>
                      <option value="billing-account">Account & Billing</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Problem Summary / Subject *
                  </label>
                  <input
                    type="text"
                    required
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="e.g. M-Pesa STK Push timeout during checkout"
                    className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Attach Screenshot / Document (Optional)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer hover:border-orange-500">
                      <PaperClipIcon className="w-4 h-4 text-orange-500" />
                      {isUploading ? "Uploading..." : "Attach File"}
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleFileAttach}
                        disabled={isUploading}
                        className="hidden"
                      />
                    </label>
                    {attachments.map((url, idx) => (
                      <span
                        key={idx}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-medium"
                      >
                        File #{idx + 1} attached
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={isSubmittingTicket}
                    className="w-full py-3.5 bg-orange-600 text-white font-bold rounded-2xl hover:bg-orange-700 transition-colors shadow-lg shadow-orange-900/20 disabled:opacity-50 text-sm"
                  >
                    {isSubmittingTicket ? "Submitting..." : "Submit Support Ticket"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
