"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  InboxIcon,
  PaperAirplaneIcon,
  DocumentTextIcon,
  ClockIcon,
  StarIcon,
  ArchiveBoxIcon,
  TrashIcon,
  ExclamationTriangleIcon,
  MagnifyingGlassIcon,
  ArrowPathIcon,
  PaperClipIcon,
  Cog6ToothIcon,
  PencilSquareIcon,
  ChatBubbleLeftRightIcon,
  CheckIcon,
  XMarkIcon,
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
} from "@heroicons/react/24/outline";
import { StarIcon as StarSolidIcon } from "@heroicons/react/24/solid";
import toast, { Toaster } from "react-hot-toast";

interface Props {
  slug: string;
  companyId: string;
  companyName: string;
}

const FOLDERS = [
  { id: "INBOX", label: "Inbox", icon: InboxIcon },
  { id: "SENT", label: "Sent", icon: PaperAirplaneIcon },
  { id: "DRAFTS", label: "Drafts", icon: DocumentTextIcon },
  { id: "SCHEDULED", label: "Scheduled", icon: ClockIcon },
  { id: "STARRED", label: "Starred", icon: StarIcon },
  { id: "ARCHIVE", label: "Archive", icon: ArchiveBoxIcon },
  { id: "SPAM", label: "Spam", icon: ExclamationTriangleIcon },
  { id: "TRASH", label: "Trash", icon: TrashIcon },
] as const;

export default function UnifiedEmailInboxClient({ slug, companyId, companyName }: Props) {
  const [folder, setFolder] = useState<string>("INBOX");
  const [search, setSearch] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");

  const [accounts, setAccounts] = useState<any[]>([]);
  const [signatures, setSignatures] = useState<any[]>([]);
  const [threads, setThreads] = useState<any[]>([]);
  const [folderCounts, setFolderCounts] = useState<Record<string, number>>({});
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [activeThread, setActiveThread] = useState<any | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [noteInput, setNoteInput] = useState("");
  const [syncing, setSyncing] = useState(false);

  // Composer State
  const [composerOpen, setComposerOpen] = useState(false);
  const [composeTo, setComposeTo] = useState("");
  const [composeCc, setComposeCc] = useState("");
  const [composeBcc, setComposeBcc] = useState("");
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composeAccountId, setComposeAccountId] = useState("");
  const [composeSignatureId, setComposeSignatureId] = useState("");
  const [composeThreadId, setComposeThreadId] = useState<string | null>(null);
  const [composeInReplyTo, setComposeInReplyTo] = useState<string | null>(null);
  const [composeScheduleAt, setComposeScheduleAt] = useState("");
  const [composeAttachments, setComposeAttachments] = useState<
    Array<{ filename: string; mimeType: string; contentBase64: string; size: number }>
  >([]);
  const [sending, setSending] = useState(false);

  const fetchThreads = useCallback(async () => {
    setLoadingThreads(true);
    try {
      const qs = new URLSearchParams({
        folder,
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(unreadOnly ? { unread: "true" } : {}),
        ...(selectedAccountId ? { accountId: selectedAccountId } : {}),
      });
      const res = await fetch(`/api/admin/email/threads?${qs.toString()}`);
      const json = await res.json();
      if (json.success && json.data) {
        setThreads(json.data.threads || []);
        setFolderCounts(json.data.folderCounts || {});
      }
    } catch {
      toast.error("Failed to load inbox threads");
    } finally {
      setLoadingThreads(false);
    }
  }, [folder, search, unreadOnly, selectedAccountId]);

  useEffect(() => {
    fetchThreads();
  }, [fetchThreads]);

  useEffect(() => {
    Promise.all([
      fetch(`/api/admin/email/accounts?companyId=${encodeURIComponent(companyId)}`).then((r) => r.json()),
      fetch(`/api/admin/email/signatures?companyId=${encodeURIComponent(companyId)}`).then((r) => r.json()),
    ])
      .then(([accJson, sigJson]) => {
        if (accJson.success) {
          const accs = accJson.data?.accounts || [];
          setAccounts(accs);
          if (accs.length > 0) setComposeAccountId(accs[0].id);
        }
        if (sigJson.success) setSignatures(sigJson.data?.signatures || []);
      })
      .catch(() => {});
  }, [companyId]);

  const openThread = async (threadId: string) => {
    setLoadingThread(true);
    try {
      const res = await fetch(`/api/admin/email/threads/${threadId}`);
      const json = await res.json();
      if (json.success) {
        setActiveThread(json.data);
        setThreads((prev) => prev.map((t) => (t.id === threadId ? { ...t, isUnread: false, unreadCount: 0 } : t)));
      }
    } catch {
      toast.error("Failed to open conversation");
    } finally {
      setLoadingThread(false);
    }
  };

  const handleSyncAll = async () => {
    if (accounts.length === 0) {
      toast("Connect a mailbox in Email Settings first to sync incoming emails.");
      return;
    }
    setSyncing(true);
    const tid = toast.loading("Syncing connected mailboxes...");
    try {
      for (const acc of accounts) {
        await fetch(`/api/admin/email/accounts/${acc.id}/sync`, { method: "POST" });
      }
      toast.success("Mailboxes synchronized!", { id: tid });
      await fetchThreads();
    } catch {
      toast.error("Sync encountered an error", { id: tid });
    } finally {
      setSyncing(false);
    }
  };

  const handleBulkAction = async (action: "MARK_READ" | "ARCHIVE" | "TRASH") => {
    if (selectedIds.length === 0) return;
    try {
      const res = await fetch("/api/admin/email/messages/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadIds: selectedIds, action }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(json.message);
        setSelectedIds([]);
        await fetchThreads();
      }
    } catch {
      toast.error("Bulk action failed");
    }
  };

  const toggleStar = async (thread: any, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !thread.isStarred;
    setThreads((prev) => prev.map((t) => (t.id === thread.id ? { ...t, isStarred: next } : t)));
    await fetch(`/api/admin/email/threads/${thread.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isStarred: next }),
    });
  };

  const moveThread = async (threadId: string, targetFolder: string) => {
    const res = await fetch(`/api/admin/email/threads/${threadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folder: targetFolder }),
    });
    if (res.ok) {
      toast.success(`Moved to ${targetFolder}`);
      setActiveThread(null);
      await fetchThreads();
    }
  };

  const addInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !noteInput.trim()) return;
    const res = await fetch(`/api/admin/email/threads/${activeThread.id}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: noteInput.trim() }),
    });
    const json = await res.json();
    if (json.success) {
      setNoteInput("");
      setActiveThread((prev: any) => ({
        ...prev,
        notes: [...(prev?.notes || []), json.data],
      }));
      toast.success("Internal note added");
    }
  };

  const openReplyComposer = (mode: "REPLY" | "REPLY_ALL" | "FORWARD") => {
    if (!activeThread) return;
    const lastMsg = activeThread.messages?.[activeThread.messages.length - 1];
    if (!lastMsg) return;

    setComposeThreadId(mode === "FORWARD" ? null : activeThread.id);
    setComposeInReplyTo(mode === "FORWARD" ? null : lastMsg.rfcMessageId || null);

    if (mode === "FORWARD") {
      setComposeTo("");
      setComposeCc("");
      setComposeSubject(
        activeThread.subject.startsWith("Fwd:") ? activeThread.subject : `Fwd: ${activeThread.subject}`
      );
      setComposeBody(`\n\n---------- Forwarded message ----------\nFrom: ${lastMsg.fromEmail}\n\n${lastMsg.textBody || lastMsg.snippet || ""}`);
    } else {
      const replyTarget = lastMsg.replyTo || lastMsg.fromEmail;
      setComposeTo(replyTarget);
      setComposeCc(mode === "REPLY_ALL" ? (lastMsg.cc || []).join(", ") : "");
      setComposeSubject(
        activeThread.subject.toLowerCase().startsWith("re:") ? activeThread.subject : `Re: ${activeThread.subject}`
      );
      setComposeBody("");
    }
    setComposerOpen(true);
  };

  const handleAttachmentPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`${file.name} exceeds 10MB limit`);
        continue;
      }
      const b64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || "").split(",")[1] || "");
        reader.readAsDataURL(file);
      });
      setComposeAttachments((prev) => [
        ...prev,
        { filename: file.name, mimeType: file.type || "application/octet-stream", contentBase64: b64, size: file.size },
      ]);
    }
  };

  const submitCompose = async (mode: "SEND" | "DRAFT" | "SCHEDULE") => {
    const toList = composeTo
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.includes("@"));
    if (toList.length === 0) {
      toast.error("Please enter at least one valid recipient email");
      return;
    }
    if (!composeBody.trim()) {
      toast.error("Please enter a message body");
      return;
    }
    if (mode === "SCHEDULE" && !composeScheduleAt) {
      toast.error("Select a date/time to schedule sending");
      return;
    }

    setSending(true);
    const tid = toast.loading(
      mode === "DRAFT" ? "Saving draft..." : mode === "SCHEDULE" ? "Scheduling email..." : "Sending email..."
    );
    try {
      const ccList = composeCc
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter((s) => s.includes("@"));
      const bccList = composeBcc
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter((s) => s.includes("@"));

      const htmlBody = `<div style="font-family:sans-serif;line-height:1.6;">${composeBody
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br/>")}</div>`;

      const res = await fetch("/api/admin/email/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: composeAccountId || null,
          threadId: composeThreadId,
          inReplyTo: composeInReplyTo,
          to: toList,
          cc: ccList,
          bcc: bccList,
          subject: composeSubject || "(No Subject)",
          htmlBody,
          textBody: composeBody,
          signatureId: composeSignatureId || null,
          attachments: composeAttachments.map(({ filename, mimeType, contentBase64 }) => ({
            filename,
            mimeType,
            contentBase64,
          })),
          mode,
          scheduledFor: mode === "SCHEDULE" ? new Date(composeScheduleAt).toISOString() : null,
          idempotencyKey: `inbox_${companyId}_${Date.now()}_${toList[0]}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to process email");

      toast.success(json.message || "Done!", { id: tid });
      setComposerOpen(false);
      setComposeTo("");
      setComposeCc("");
      setComposeBcc("");
      setComposeSubject("");
      setComposeBody("");
      setComposeAttachments([]);
      setComposeThreadId(null);
      setComposeInReplyTo(null);
      await fetchThreads();
      if (activeThread && composeThreadId === activeThread.id) {
        await openThread(activeThread.id);
      }
    } catch (err: any) {
      toast.error(err.message || "Send failed", { id: tid });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#07090E] text-slate-900 dark:text-slate-100 flex flex-col">
      <Toaster position="top-right" />

      {/* Top Bar */}
      <header className="px-4 lg:px-6 py-3.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400">
            <InboxIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-base leading-tight">{companyName} Mail</h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Unified Multi-Account Business Inbox
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSyncAll}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowPathIcon className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">{syncing ? "Syncing..." : "Sync Mailboxes"}</span>
          </button>
          <a
            href={`/admin/${slug}/email-settings`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Cog6ToothIcon className="w-4 h-4" />
            <span className="hidden sm:inline">Settings &amp; Domains</span>
          </a>
          <button
            type="button"
            onClick={() => {
              setComposeThreadId(null);
              setComposeInReplyTo(null);
              setComposerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-xl bg-orange-600 hover:bg-orange-700 text-white shadow-sm"
          >
            <PencilSquareIcon className="w-4 h-4" />
            Compose
          </button>
        </div>
      </header>

      {/* 3-Pane Responsive Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Pane 1: Folders & Connected Accounts */}
        <aside className="lg:col-span-2 bg-white dark:bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 p-3 space-y-4">
          <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
            {FOLDERS.map((f) => {
              const Icon = f.icon;
              const count = f.id === "INBOX" ? folderCounts.UNREAD_INBOX : folderCounts[f.id];
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setFolder(f.id);
                    setActiveThread(null);
                  }}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all ${
                    folder === f.id
                      ? "bg-orange-500/10 text-orange-600 dark:text-orange-400"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="w-4 h-4" />
                    {f.label}
                  </span>
                  {count > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {accounts.length > 0 && (
            <div className="hidden lg:block pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[10px] font-bold uppercase text-slate-400 px-2 mb-2">Mailboxes</div>
              <button
                type="button"
                onClick={() => setSelectedAccountId("")}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs truncate ${
                  !selectedAccountId ? "font-bold text-orange-600" : "text-slate-500"
                }`}
              >
                All Mailboxes ({accounts.length})
              </button>
              {accounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setSelectedAccountId(acc.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs truncate ${
                    selectedAccountId === acc.id ? "font-bold text-orange-600" : "text-slate-500"
                  }`}
                >
                  {acc.email}
                </button>
              ))}
            </div>
          )}
        </aside>

        {/* Pane 2: Thread List */}
        <section className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 flex flex-col">
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
            <div className="relative">
              <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search subject, sender, or contact..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-1.5 text-slate-500 cursor-pointer">
                <input
                  type="checkbox"
                  checked={unreadOnly}
                  onChange={(e) => setUnreadOnly(e.target.checked)}
                  className="rounded text-orange-600"
                />
                Unread only
              </label>
              {selectedIds.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleBulkAction("MARK_READ")}
                    className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:text-orange-600"
                  >
                    Read
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkAction("ARCHIVE")}
                    className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:text-orange-600"
                  >
                    Archive
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkAction("TRASH")}
                    className="px-2 py-1 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-600"
                  >
                    Trash
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {loadingThreads ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading conversations...</div>
            ) : threads.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-500">No messages in {folder}</p>
                <p className="text-xs text-slate-400">
                  Compose a new email or connect your existing business mailbox in Email Settings.
                </p>
              </div>
            ) : (
              threads.map((t) => {
                const isSelected = activeThread?.id === t.id;
                const checked = selectedIds.includes(t.id);
                return (
                  <div
                    key={t.id}
                    onClick={() => openThread(t.id)}
                    className={`p-3.5 cursor-pointer transition-all hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                      isSelected ? "bg-orange-50/60 dark:bg-orange-950/20 border-l-2 border-orange-500" : ""
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            checked ? prev.filter((x) => x !== t.id) : [...prev, t.id]
                          )
                        }
                        className="mt-1 rounded text-orange-600"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs truncate ${
                              t.isUnread ? "font-extrabold text-slate-900 dark:text-white" : "font-medium text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            {t.linkedContactName || t.participants?.[0] || "Unknown"}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {t.hasAttachments && <PaperClipIcon className="w-3.5 h-3.5 text-slate-400" />}
                            <button type="button" onClick={(e) => toggleStar(t, e)}>
                              {t.isStarred ? (
                                <StarSolidIcon className="w-4 h-4 text-amber-400" />
                              ) : (
                                <StarIcon className="w-4 h-4 text-slate-300 hover:text-amber-400" />
                              )}
                            </button>
                          </div>
                        </div>
                        <div className={`text-xs truncate mt-0.5 ${t.isUnread ? "font-bold" : ""}`}>
                          {t.subject}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">{t.snippet}</div>
                        <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-400">
                          <span>
                            {t.messageCount} msg{t.messageCount === 1 ? "" : "s"}
                            {t.linkedContactId && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold">
                                CRM
                              </span>
                            )}
                          </span>
                          <span>{new Date(t.lastMessageAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Pane 3: Conversation & Internal Notes */}
        <main className="lg:col-span-6 bg-slate-50 dark:bg-[#07090E] flex flex-col">
          {loadingThread ? (
            <div className="p-10 text-center text-xs text-slate-400">Loading thread...</div>
          ) : !activeThread ? (
            <div className="flex-1 flex items-center justify-center p-10 text-center">
              <div className="space-y-2">
                <InboxIcon className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
                <p className="text-sm font-semibold text-slate-500">Select a conversation to read</p>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col overflow-y-auto p-5 space-y-4">
              {/* Thread Header & Actions */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-base text-slate-900 dark:text-white">{activeThread.subject}</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Participants: {(activeThread.participants || []).join(", ")}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => openReplyComposer("REPLY")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-xl bg-orange-600 text-white"
                  >
                    <ArrowUturnLeftIcon className="w-3.5 h-3.5" />
                    Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => openReplyComposer("REPLY_ALL")}
                    className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700"
                  >
                    Reply All
                  </button>
                  <button
                    type="button"
                    onClick={() => openReplyComposer("FORWARD")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700"
                  >
                    <ArrowUturnRightIcon className="w-3.5 h-3.5" />
                    Forward
                  </button>
                  <button
                    type="button"
                    onClick={() => moveThread(activeThread.id, "ARCHIVE")}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-orange-600"
                    title="Archive"
                  >
                    <ArchiveBoxIcon className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveThread(activeThread.id, "TRASH")}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-500"
                    title="Move to Trash"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div className="space-y-3">
                {(activeThread.messages || []).map((msg: any) => (
                  <div
                    key={msg.id}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-slate-800 pb-2">
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {msg.fromName || msg.fromEmail}
                        </span>{" "}
                        <span className="text-slate-400">&lt;{msg.fromEmail}&gt;</span>
                        <div className="text-[11px] text-slate-400">
                          To: {(msg.to || []).join(", ")}
                          {msg.cc?.length > 0 ? ` · CC: ${msg.cc.join(", ")}` : ""}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {new Date(msg.sentAt || msg.receivedAt || msg.createdAt).toLocaleString()}
                      </span>
                    </div>

                    {msg.htmlBody ? (
                      <iframe
                        sandbox=""
                        title={`Email ${msg.id}`}
                        srcDoc={`<!doctype html><html><body style="font-family:sans-serif;font-size:14px;color:#1e293b;margin:0;">${msg.htmlBody}</body></html>`}
                        className="w-full min-h-[160px] bg-white rounded-xl border border-slate-100 p-2"
                      />
                    ) : (
                      <pre className="text-xs whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-300">
                        {msg.textBody || msg.snippet}
                      </pre>
                    )}

                    {msg.attachments?.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        {msg.attachments.map((att: any) => (
                          <span
                            key={att.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                          >
                            <PaperClipIcon className="w-3.5 h-3.5 text-orange-500" />
                            {att.filename} ({Math.max(1, Math.round((att.sizeBytes || 0) / 1024))} KB)
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Internal Team Notes */}
              <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                  <ChatBubbleLeftRightIcon className="w-4 h-4" />
                  Internal Team Notes (Never sent to customer)
                </div>
                {(activeThread.notes || []).map((n: any) => (
                  <div key={n.id} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 text-xs">
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span className="font-bold text-slate-700 dark:text-slate-200">{n.authorName}</span>
                      <span>{new Date(n.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">{n.body}</p>
                  </div>
                ))}
                <form onSubmit={addInternalNote} className="flex gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Add an internal team note..."
                    className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-amber-200 dark:border-amber-900/50 bg-white dark:bg-slate-900"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-bold rounded-xl bg-amber-600 text-white"
                  >
                    Add Note
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Rich Composer Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-sm">Compose Email</h3>
              <button type="button" onClick={() => setComposerOpen(false)} className="text-slate-400 hover:text-slate-600">
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto">
              {accounts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={composeAccountId}
                    onChange={(e) => setComposeAccountId(e.target.value)}
                    className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">Default Store Gateway</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        From: {acc.displayName} &lt;{acc.email}&gt;
                      </option>
                    ))}
                  </select>
                  <select
                    value={composeSignatureId}
                    onChange={(e) => setComposeSignatureId(e.target.value)}
                    className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">No Signature</option>
                    {signatures.map((s) => (
                      <option key={s.id} value={s.id}>
                        Signature: {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <input
                type="text"
                value={composeTo}
                onChange={(e) => setComposeTo(e.target.value)}
                placeholder="To: customer@domain.com (comma separated)"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={composeCc}
                  onChange={(e) => setComposeCc(e.target.value)}
                  placeholder="CC (optional)"
                  className="px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="text"
                  value={composeBcc}
                  onChange={(e) => setComposeBcc(e.target.value)}
                  placeholder="BCC (optional)"
                  className="px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <input
                type="text"
                value={composeSubject}
                onChange={(e) => setComposeSubject(e.target.value)}
                placeholder="Subject"
                className="w-full px-3.5 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <textarea
                rows={8}
                value={composeBody}
                onChange={(e) => setComposeBody(e.target.value)}
                placeholder="Write your message..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />

              {/* Attachments & Schedule */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                  <PaperClipIcon className="w-4 h-4" />
                  Attach File
                  <input type="file" multiple className="hidden" onChange={handleAttachmentPick} />
                </label>

                <input
                  type="datetime-local"
                  value={composeScheduleAt}
                  onChange={(e) => setComposeScheduleAt(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              {composeAttachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {composeAttachments.map((att, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg bg-slate-100 dark:bg-slate-800">
                      {att.filename}
                      <button
                        type="button"
                        onClick={() => setComposeAttachments((p) => p.filter((_, i) => i !== idx))}
                        className="text-rose-500"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={sending}
                onClick={() => submitCompose("DRAFT")}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700"
              >
                Save Draft
              </button>
              <div className="flex items-center gap-2">
                {composeScheduleAt && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => submitCompose("SCHEDULE")}
                    className="inline-flex items-center gap-1 px-4 py-2 text-xs font-bold rounded-xl bg-slate-900 dark:bg-slate-700 text-white"
                  >
                    <ClockIcon className="w-4 h-4" />
                    Schedule
                  </button>
                )}
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => submitCompose("SEND")}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-orange-600 hover:bg-orange-700 text-white disabled:opacity-50"
                >
                  <CheckIcon className="w-4 h-4" />
                  {sending ? "Sending..." : "Send Email"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
