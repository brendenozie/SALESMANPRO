"use client";

import React, { useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeftIcon,
  PaperAirplaneIcon,
  UserCircleIcon,
  ClockIcon,
  CheckCircleIcon,
  TagIcon,
  StarIcon,
} from "@heroicons/react/24/outline";
import { StarIcon as StarFilled } from "@heroicons/react/24/solid";
import MainLayout from "@/components/MainLayout";

export default function CustomerTicketPage() {
  const params = useParams();
  const ticketId = params?.id as string;

  const [ticket, setTicket] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [replyText, setReplyText] = useState("");
  const [senderName, setSenderName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [csatRating, setCsatRating] = useState<number>(5);
  const [csatFeedback, setCsatFeedback] = useState("");
  const [csatSubmitted, setCsatSubmitted] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchTicket = () => {
    if (!ticketId) return;
    fetch(`/api/support/tickets/${ticketId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.ticket) {
          setTicket(data.ticket);
          setSenderName(data.ticket.customerName || "");
          if (data.ticket.csatRating) {
            setCsatRating(data.ticket.csatRating);
            setCsatSubmitted(true);
          }
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchTicket();
  }, [ticketId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [ticket?.messages]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/support/tickets/${ticket.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderName: senderName || ticket.customerName,
          senderEmail: ticket.customerEmail,
          senderRole: "CUSTOMER",
          message: replyText.trim(),
        }),
      });

      const data = await res.json();
      if (data.success) {
        setReplyText("");
        fetchTicket();
      } else {
        alert(data.error || "Failed to submit reply");
      }
    } catch (e: any) {
      alert("Error: " + e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCsatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/support/tickets/${ticket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csatRating,
          csatFeedback,
        }),
      });
      if (res.ok) {
        setCsatSubmitted(true);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "NEW":
        return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400";
      case "OPEN":
        return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400";
      case "PENDING_CUSTOMER":
        return "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400";
      case "RESOLVED":
        return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400";
      case "CLOSED":
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400";
      default:
        return "bg-slate-100 text-slate-700";
    }
  };

  return (
    <MainLayout>
      <div className="min-h-screen bg-[#fafafa] dark:bg-slate-950 pt-28 pb-20 px-6">
        <div className="max-w-4xl mx-auto">
          {/* Breadcrumb / Back */}
          <div className="flex items-center gap-2 mb-8 text-sm font-medium text-slate-500">
            <Link
              href="/help-center"
              className="inline-flex items-center gap-1.5 hover:text-orange-600 transition-colors"
            >
              <ArrowLeftIcon className="w-4 h-4" />
              Help Center
            </Link>
            <span>/</span>
            <span className="text-orange-600 font-mono font-bold">
              {ticket?.ticketNumber || ticketId}
            </span>
          </div>

          {loading ? (
            <div className="p-16 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 animate-pulse">
              <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded-full w-1/3 mx-auto mb-4" />
              <div className="h-10 bg-slate-200 dark:bg-slate-800 rounded-full w-2/3 mx-auto" />
            </div>
          ) : !ticket ? (
            <div className="p-16 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
                Ticket Not Found
              </h2>
              <p className="text-slate-500 mb-6 text-sm">
                No active ticket corresponds to this reference.
              </p>
              <Link
                href="/help-center"
                className="px-6 py-3 bg-orange-600 text-white font-bold rounded-2xl hover:bg-orange-700 transition-colors inline-block text-sm"
              >
                Return to Help Center
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Ticket Header Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold px-3 py-1 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400">
                      {ticket.ticketNumber}
                    </span>
                    <span
                      className={`text-xs font-bold px-3 py-1 rounded-xl ${getStatusColor(
                        ticket.status
                      )}`}
                    >
                      {ticket.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <ClockIcon className="w-4 h-4" />
                    <span>Opened {new Date(ticket.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white mb-3">
                  {ticket.subject}
                </h1>

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span>Customer: <strong className="text-slate-800 dark:text-slate-200">{ticket.customerName}</strong></span>
                  <span>Email: <strong className="text-slate-800 dark:text-slate-200">{ticket.customerEmail}</strong></span>
                  <span>Priority: <strong className="text-slate-800 dark:text-slate-200">{ticket.priority}</strong></span>
                </div>
              </div>

              {/* CSAT Rating Card (Shown when ticket is resolved) */}
              {ticket.status === "RESOLVED" && (
                <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 rounded-3xl p-6">
                  {csatSubmitted ? (
                    <div className="flex items-center gap-3 text-emerald-700 dark:text-emerald-300">
                      <CheckCircleIcon className="w-6 h-6 text-emerald-500" />
                      <div>
                        <p className="font-bold text-sm">Thank you for rating our support!</p>
                        <p className="text-xs text-emerald-600 dark:text-emerald-400">
                          You rated this resolution {csatRating} / 5 stars.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleCsatSubmit} className="space-y-3">
                      <h4 className="font-bold text-emerald-900 dark:text-emerald-200 text-sm">
                        How would you rate the resolution of this issue?
                      </h4>
                      <div className="flex items-center gap-2">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            type="button"
                            key={star}
                            onClick={() => setCsatRating(star)}
                            className="p-1 text-amber-500 hover:scale-110 transition-transform"
                          >
                            {star <= csatRating ? (
                              <StarFilled className="w-6 h-6" />
                            ) : (
                              <StarIcon className="w-6 h-6" />
                            )}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={csatFeedback}
                        onChange={(e) => setCsatFeedback(e.target.value)}
                        placeholder="Optional comments for our team..."
                        className="w-full px-4 py-2 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs outline-none"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 bg-emerald-600 text-white font-bold rounded-xl text-xs hover:bg-emerald-700 transition-colors"
                      >
                        Submit Rating
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Message Thread */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 space-y-6">
                <h3 className="font-bold text-base text-slate-900 dark:text-white pb-4 border-b border-slate-100 dark:border-slate-800">
                  Conversation History
                </h3>

                <div className="space-y-4">
                  {ticket.messages
                    ?.filter((m: any) => !m.isInternal) // Hide internal staff notes from public customer view
                    .map((msg: any) => (
                      <div
                        key={msg.id}
                        className={`flex gap-3 ${
                          msg.senderRole === "CUSTOMER"
                            ? "justify-end"
                            : "justify-start"
                        }`}
                      >
                        {msg.senderRole !== "CUSTOMER" && (
                          <div className="w-8 h-8 rounded-full bg-orange-600 text-white flex items-center justify-center flex-shrink-0 text-xs font-bold mt-1">
                            SP
                          </div>
                        )}

                        <div
                          className={`max-w-[80%] rounded-2xl p-4 text-sm leading-relaxed ${
                            msg.senderRole === "CUSTOMER"
                              ? "bg-orange-600 text-white rounded-br-sm shadow-sm"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-sm"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4 mb-1 text-xs opacity-80">
                            <span className="font-bold">{msg.senderName}</span>
                            <span>{new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                          </div>
                          <div className="whitespace-pre-wrap">{msg.message}</div>
                        </div>

                        {msg.senderRole === "CUSTOMER" && (
                          <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center flex-shrink-0 text-xs font-bold mt-1">
                            <UserCircleIcon className="w-5 h-5" />
                          </div>
                        )}
                      </div>
                    ))}
                  <div ref={messagesEndRef} />
                </div>

                {/* Reply Form */}
                {ticket.status !== "CLOSED" ? (
                  <form
                    onSubmit={handleSendReply}
                    className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-3"
                  >
                    <textarea
                      rows={3}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Type your message or follow-up details..."
                      className="w-full p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={!replyText.trim() || isSubmitting}
                        className="px-6 py-2.5 bg-orange-600 text-white font-bold rounded-xl hover:bg-orange-700 transition-colors shadow-md disabled:opacity-50 text-xs flex items-center gap-2"
                      >
                        <PaperAirplaneIcon className="w-4 h-4" />
                        {isSubmitting ? "Sending..." : "Send Reply"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-center text-xs text-slate-500">
                    This ticket is closed. If you have new questions, please open a new ticket or start a live chat.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </MainLayout>
  );
}

