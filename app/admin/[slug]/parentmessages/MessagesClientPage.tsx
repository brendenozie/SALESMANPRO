"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MegaphoneIcon, PaperAirplaneIcon } from "@heroicons/react/24/outline";

interface Thread { studentId: string; childName: string; className: string; teachers: Array<{ name: string; role: string }> }
interface Notice { id: string; title: string; summary?: string | null; content?: string | null; publishedAt: string }
interface Message { id: string; senderName: string; senderRole: "PARENT" | "SCHOOL"; message: string; createdAt: string }

export default function MessagesClientPage({ threads, notices }: { threads: Thread[]; notices: Notice[] }) {
  const [activeId, setActiveId] = useState(threads[0]?.studentId || "");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = threads.find((t) => t.studentId === activeId);

  const load = useCallback(async (studentId: string, quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await fetch(`/api/school/parent-messages?studentId=${encodeURIComponent(studentId)}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.message);
      setMessages([...json.data].reverse());
      setError(null);
    } catch (err: any) {
      if (!quiet) setError(err?.message || "Messages could not be loaded.");
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeId) return;
    setMessages([]);
    load(activeId);
    // The teacher may answer while the page is open.
    const timer = setInterval(() => load(activeId, true), 30_000);
    return () => clearInterval(timer);
  }, [activeId, load]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !activeId || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/school/parent-messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: activeId, message: text }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message);
      setMessages((prev) => [...prev, json.data]);
      setDraft("");
    } catch (err: any) {
      setError(err?.message || "Your message was not sent. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">Messages</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Write to your child&apos;s teachers and read the school&apos;s notices.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col min-h-[28rem] max-h-[75vh] overflow-hidden">
          {threads.length === 0 ? (
            <p className="m-auto p-8 text-center text-sm text-slate-500 dark:text-slate-400">No children are linked to your account yet. Ask the school office to link them.</p>
          ) : (
            <>
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="Choose a child">
                  {threads.map((t) => (
                    <button
                      key={t.studentId}
                      type="button"
                      role="tab"
                      aria-selected={t.studentId === activeId}
                      onClick={() => setActiveId(t.studentId)}
                      className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition ${
                        t.studentId === activeId
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                      }`}
                    >
                      {t.childName}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {active?.teachers.length
                    ? `Goes to ${active.teachers.map((t) => `${t.name} (${t.role})`).join(", ")}`
                    : "No class teacher is assigned yet, so this goes to the school office."}
                </p>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50 dark:bg-slate-950/40" aria-live="polite">
                {loading ? (
                  <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">Loading messages…</p>
                ) : messages.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No messages about {active?.childName} yet.</p>
                ) : (
                  messages.map((m) => {
                    const mine = m.senderRole === "PARENT";
                    return (
                      <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                            mine
                              ? "bg-indigo-600 text-white rounded-br-none"
                              : "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-100 dark:border-slate-700 rounded-bl-none"
                          }`}
                        >
                          <p className="text-sm whitespace-pre-line break-words">{m.message}</p>
                          <p className={`text-[11px] mt-1 ${mine ? "text-indigo-100" : "text-slate-500 dark:text-slate-400"}`}>
                            {mine ? "You" : m.senderName} • {new Date(m.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={send} className="p-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                {error && <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}
                <div className="flex items-end gap-2">
                  <textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    rows={2}
                    maxLength={5000}
                    aria-label={`Message about ${active?.childName || "your child"}`}
                    placeholder="Write your message…"
                    className="flex-1 resize-none rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition disabled:opacity-50"
                  >
                    <PaperAirplaneIcon className="h-5 w-5" />
                    {sending ? "Sending…" : "Send"}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-5 h-fit">
          <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
            <MegaphoneIcon className="h-5 w-5 text-rose-500" /> School notices
          </h2>
          {notices.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">There are no notices right now.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {notices.map((n) => (
                <li key={n.id} className="py-3">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{n.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{new Date(n.publishedAt).toLocaleDateString("en-GB")}</p>
                  {(n.content || n.summary) && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">{n.content || n.summary}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
