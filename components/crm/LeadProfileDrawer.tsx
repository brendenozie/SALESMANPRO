"use client";

import React, { useState, useEffect } from "react";
import {
  XMarkIcon,
  EnvelopeIcon,
  ChatBubbleLeftRightIcon,
  DevicePhoneMobileIcon,
  SparklesIcon,
  CheckCircleIcon,
  ClockIcon,
  PlusIcon,
  ArrowRightCircleIcon,
  PhoneIcon,
  DocumentTextIcon,
  ShieldExclamationIcon,
} from "@heroicons/react/24/outline";
import { PIPELINE_STAGES, CrmScope } from "@/lib/crm/constants";
import { SITE_TYPES } from "@/constant/SITE_TYPES";

interface LeadProfileDrawerProps {
  leadId: string | null;
  companyId: string;
  crmScope: CrmScope;
  onClose: () => void;
  onUpdated: () => void;
}

export default function LeadProfileDrawer({
  leadId,
  companyId,
  crmScope,
  onClose,
  onUpdated,
}: LeadProfileDrawerProps) {
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"overview" | "communicate" | "tasks" | "ai">("overview");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Communication state
  const [channel, setChannel] = useState<"EMAIL" | "WHATSAPP" | "SMS">("EMAIL");
  const [subject, setSubject] = useState("");
  const [messageBody, setMessageBody] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  // Note / Call state
  const [noteText, setNoteText] = useState("");
  const [noteType, setNoteType] = useState<"NOTE_ADDED" | "CALL_LOGGED" | "EMAIL_REPLIED">("NOTE_ADDED");

  // Task state
  const [taskTitle, setTaskTitle] = useState("");
  const [taskType, setTaskType] = useState("FOLLOW_UP");
  const [taskDue, setTaskDue] = useState("");

  // AI Assistant state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<any>(null);
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);

  // Conversion modal state
  const [showConvert, setShowConvert] = useState(false);
  const [destinations, setDestinations] = useState<any[]>([]);
  const [convertDest, setConvertDest] = useState("");
  const [convertBizName, setConvertBizName] = useState("");
  const [convertVertical, setConvertVertical] = useState("E-commerce");
  const [convertEmail, setConvertEmail] = useState("");
  const [convertName, setConvertName] = useState("");
  const [convertNotes, setConvertNotes] = useState("");
  const [converting, setConverting] = useState(false);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const fetchProfile = async () => {
    if (!leadId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/leads/${leadId}?companyId=${companyId}&scope=${crmScope}`
      );
      const json = await res.json();
      if (json.success && json.data) {
        setProfile(json.data);
        setConvertEmail(json.data.email || "");
        setConvertName(json.data.contactName || json.data.name || "");
        setConvertBizName(json.data.businessName || json.data.name || "");
        setConvertVertical(json.data.businessType || "E-commerce");
      }
    } catch (e) {
      console.error("Failed to load lead profile:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (leadId) {
      setActiveTab("overview");
      setAiAnalysis(null);
      setAiAnswer(null);
      fetchProfile();
    }
  }, [leadId, crmScope]);

  const openConvertModal = async () => {
    setShowConvert(true);
    try {
      const res = await fetch(
        `/api/admin/leads/convert?companyId=${companyId}&scope=${crmScope}`
      );
      const json = await res.json();
      if (json.success && Array.isArray(json.data?.destinations)) {
        setDestinations(json.data.destinations);
        setConvertDest(json.data.destinations[0]?.key || "");
      }
    } catch {}
  };

  const handleStageChange = async (newStage: string) => {
    if (!profile) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/leads/${profile.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: newStage }),
      });
      const json = await res.json();
      if (json.success) {
        showNotice(`Stage updated to ${newStage.replace(/_/g, " ")}`);
        await fetchProfile();
        onUpdated();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSendMessage = async () => {
    if (!profile || !messageBody.trim()) return;
    const recipient = channel === "EMAIL" ? profile.email : profile.phone;
    if (!recipient) {
      showNotice(`No ${channel === "EMAIL" ? "email" : "phone"} available for this lead.`);
      return;
    }
    setSendingMsg(true);
    try {
      const res = await fetch(`/api/admin/outreach/send-direct`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: crmScope,
          leadId: profile.id,
          recipient,
          recipientName: profile.contactName || profile.name || profile.businessName || "Prospect",
          channel,
          contentSubject: channel === "EMAIL" ? subject || "Following up from SalesmanPro" : undefined,
          contentBody: messageBody,
        }),
      });
      const json = await res.json();
      if (json.success) {
        showNotice(`${channel} message dispatched.`);
        setMessageBody("");
        setSubject("");
        await fetchProfile();
        onUpdated();
      } else {
        showNotice(json.message || "Failed to send message.");
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleLogActivity = async () => {
    if (!profile || !noteText.trim()) return;
    setSaving(true);
    try {
      const titleMap = {
        NOTE_ADDED: "Internal Note",
        CALL_LOGGED: "Phone Call Logged",
        EMAIL_REPLIED: "Lead Reply Recorded",
      };
      const res = await fetch(`/api/admin/leads/${profile.id}/activities`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: noteType,
          title: titleMap[noteType],
          description: noteText,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setNoteText("");
        showNotice(json.message || "Activity logged.");
        await fetchProfile();
        onUpdated();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTask = async () => {
    if (!profile || !taskTitle.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/leads/${profile.id}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: taskTitle,
          type: taskType,
          dueAt: taskDue || undefined,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setTaskTitle("");
        setTaskDue("");
        showNotice("Follow-up task created.");
        await fetchProfile();
        onUpdated();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteTask = async (taskId: string) => {
    if (!profile) return;
    await fetch(`/api/admin/leads/${profile.id}/tasks`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId, status: "COMPLETED" }),
    });
    await fetchProfile();
    onUpdated();
  };

  const handleRunAi = async (action: "analyze" | "draft_email" | "ask") => {
    if (!profile) return;
    setAiLoading(true);
    try {
      const res = await fetch(`/api/admin/leads/${profile.id}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          scope: crmScope,
          question: action === "ask" ? aiQuestion : undefined,
        }),
      });
      const json = await res.json();
      if (json.success) {
        if (action === "analyze") {
          setAiAnalysis(json.data);
          await fetchProfile();
        } else if (action === "draft_email") {
          setChannel("EMAIL");
          setSubject(json.data?.draft?.subject || "");
          setMessageBody(json.data?.draft?.body || "");
          setActiveTab("communicate");
          showNotice("AI personalized email drafted — review before sending.");
        } else if (action === "ask") {
          setAiAnswer(json.data?.answer || "");
        }
      } else {
        showNotice(json.message || "AI request failed.");
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleConvert = async () => {
    if (!profile) return;
    setConverting(true);
    try {
      const res = await fetch(`/api/admin/leads/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: profile.id,
          scope: crmScope,
          destination: convertDest,
          email: convertEmail,
          name: convertName,
          businessName: convertBizName,
          businessVertical: convertVertical,
          notes: convertNotes,
        }),
      });
      const json = await res.json();
      if (json.success) {
        showNotice("Lead converted and linked successfully!");
        setShowConvert(false);
        await fetchProfile();
        onUpdated();
      } else {
        showNotice(json.message || "Conversion failed.");
      }
    } finally {
      setConverting(false);
    }
  };

  if (!leadId) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div className="relative flex h-full w-full max-w-2xl flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-lg font-semibold text-slate-900 dark:text-white">
                {profile?.businessName || profile?.name || "Lead Profile"}
              </h2>
              {profile?.computedScore && (
                <span className="inline-flex items-center rounded-full bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  Score {profile.computedScore.score}/100 ({profile.computedScore.tier})
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {profile?.email || "No email"} • {profile?.phone || "No phone"} •{" "}
              <span className="uppercase">{crmScope} CRM</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {profile && !profile.convertedAt && (
              <button
                onClick={openConvertModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition"
              >
                <ArrowRightCircleIcon className="h-4 w-4" />
                Convert Lead
              </button>
            )}
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>
        </div>

        {toast && (
          <div className="bg-indigo-600 px-6 py-2 text-xs font-medium text-white">
            {toast}
          </div>
        )}

        {/* Sub-Navigation */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-6 gap-6 text-sm">
          {(
            [
              ["overview", "Overview & Timeline"],
              ["communicate", "Communicate"],
              ["tasks", `Tasks (${profile?.tasks?.filter((t: any) => t.status === "OPEN").length || 0})`],
              ["ai", "AI Assistant"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`py-3 font-medium border-b-2 transition ${
                activeTab === key
                  ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading || !profile ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading lead profile...</div>
          ) : activeTab === "overview" ? (
            <>
              {/* Stage & Status Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/70 dark:bg-slate-800/40">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Pipeline Stage
                  </label>
                  <select
                    value={profile.stage}
                    disabled={saving}
                    onChange={(e) => handleStageChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {PIPELINE_STAGES.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Consent & Contactability
                  </label>
                  <div className="flex items-center gap-2 pt-1.5 text-xs">
                    <span
                      className={`rounded-full px-2.5 py-1 font-medium ${
                        profile.doNotContact || profile.consentStatus === "UNSUBSCRIBED"
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                          : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                      }`}
                    >
                      {profile.doNotContact ? "DO NOT CONTACT" : profile.consentStatus}
                    </span>
                    {!profile.computedScore?.emailValid && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-1 font-medium">
                        <ShieldExclamationIcon className="h-3.5 w-3.5" />
                        Invalid/Missing Email
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Conversion Link Badge if Converted */}
              {profile.convertedAt && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-4 text-sm">
                  <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
                    <CheckCircleIcon className="h-5 w-5" />
                    Converted ({profile.conversionDestination?.replace(/_/g, " ")})
                  </div>
                  <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                    Converted on {new Date(profile.convertedAt).toLocaleDateString()} • Onboarding:{" "}
                    {profile.onboardingStatus || "IN_PROGRESS"}
                    {profile.convertedStoreSlug ? ` • Workspace: /admin/${profile.convertedStoreSlug}` : ""}
                  </p>
                </div>
              )}

              {/* Explainable Score Breakdown */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Explainable Lead Score Breakdown ({profile.computedScore?.score}/100)
                </h3>
                <div className="space-y-2">
                  {(profile.computedScore?.factors || []).map((f: any) => (
                    <div key={f.key} className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {f.label}
                        </span>
                        <span className="ml-2 text-slate-500 dark:text-slate-400">{f.reason}</span>
                      </div>
                      <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                        +{f.points}/{f.maxPoints}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick Activity Logger */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Log Activity
                  </h3>
                  <div className="flex gap-1.5">
                    {(
                      [
                        ["NOTE_ADDED", "Note", DocumentTextIcon],
                        ["CALL_LOGGED", "Call", PhoneIcon],
                        ["EMAIL_REPLIED", "Reply Received", EnvelopeIcon],
                      ] as const
                    ).map(([k, lbl, Icon]) => (
                      <button
                        key={k}
                        onClick={() => setNoteType(k)}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                          noteType === k
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder={
                    noteType === "EMAIL_REPLIED"
                      ? "Paste reply summary (pauses automated sequences automatically)..."
                      : "Add internal note or call outcome..."
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 text-sm text-slate-900 dark:text-white"
                />
                <button
                  onClick={handleLogActivity}
                  disabled={saving || !noteText.trim()}
                  className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  Save Activity
                </button>
              </div>

              {/* Chronological Timeline */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Activity Timeline ({profile.activities?.length || 0})
                </h3>
                {profile.activities?.length === 0 ? (
                  <p className="text-xs text-slate-500">No activities recorded yet.</p>
                ) : (
                  <div className="space-y-3 border-l-2 border-slate-200 dark:border-slate-800 pl-4">
                    {profile.activities.map((a: any) => (
                      <div key={a.id} className="text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {a.title}
                          </span>
                          <span className="text-slate-400">
                            {new Date(a.createdAt).toLocaleString()}
                          </span>
                        </div>
                        {a.description && (
                          <p className="mt-0.5 text-slate-600 dark:text-slate-400 whitespace-pre-line">
                            {a.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : activeTab === "communicate" ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex gap-2">
                  {(
                    [
                      ["EMAIL", "Email", EnvelopeIcon, Boolean(profile.email)],
                      ["WHATSAPP", "WhatsApp", ChatBubbleLeftRightIcon, Boolean(profile.phone)],
                      ["SMS", "SMS", DevicePhoneMobileIcon, Boolean(profile.phone)],
                    ] as const
                  ).map(([ch, lbl, Icon, avail]) => (
                    <button
                      key={ch}
                      onClick={() => setChannel(ch)}
                      disabled={!avail}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold border transition ${
                        channel === ch
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 disabled:opacity-40"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {lbl}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => handleRunAi("draft_email")}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
                >
                  <SparklesIcon className="h-4 w-4" />
                  {aiLoading ? "Drafting..." : "AI Draft Email"}
                </button>
              </div>

              {channel === "EMAIL" && (
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Email subject line..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              )}
              <textarea
                rows={8}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder={`Write your ${channel.toLowerCase()} message...`}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white"
              />
              <button
                onClick={handleSendMessage}
                disabled={sendingMsg || !messageBody.trim() || profile.doNotContact}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {sendingMsg ? "Sending..." : `Send ${channel}`}
              </button>

              {/* Past Messages */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h4 className="text-xs font-semibold uppercase text-slate-500">
                  Communication History ({profile.outreachLogs?.length || 0})
                </h4>
                {(profile.outreachLogs || []).map((log: any) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs"
                  >
                    <div className="flex justify-between font-medium">
                      <span>
                        {log.channel} • {log.status} ({log.provider})
                      </span>
                      <span className="text-slate-400">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    {log.contentSubject && (
                      <div className="mt-1 font-semibold text-slate-800 dark:text-slate-200">
                        {log.contentSubject}
                      </div>
                    )}
                    <p className="mt-1 text-slate-600 dark:text-slate-400 line-clamp-3">
                      {log.contentBody}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : activeTab === "tasks" ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <h4 className="text-xs font-semibold uppercase text-slate-500">
                  Schedule Follow-Up Task
                </h4>
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g., Call to walk through storefront & M-Pesa setup"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={taskType}
                    onChange={(e) => setTaskType(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="FOLLOW_UP">Follow-Up</option>
                    <option value="CALL">Call</option>
                    <option value="DEMO">Demo</option>
                    <option value="MEETING">Meeting</option>
                    <option value="EMAIL_FOLLOW_UP">Email Follow-Up</option>
                    <option value="ONBOARDING">Onboarding</option>
                  </select>
                  <input
                    type="date"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  onClick={handleCreateTask}
                  disabled={saving || !taskTitle.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <PlusIcon className="h-4 w-4" />
                  Add Task
                </button>
              </div>

              <div className="space-y-2">
                {(profile.tasks || []).map((t: any) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-sm"
                  >
                    <div>
                      <div className={t.status === "COMPLETED" ? "line-through text-slate-400" : "font-medium"}>
                        {t.title}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                        <span>{t.type}</span>
                        {t.dueAt && (
                          <span className="inline-flex items-center gap-1">
                            <ClockIcon className="h-3.5 w-3.5" />
                            Due {new Date(t.dueAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                    {t.status !== "COMPLETED" && (
                      <button
                        onClick={() => handleCompleteTask(t.id)}
                        className="rounded-lg border border-emerald-300 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                      >
                        Mark Done
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => handleRunAi("analyze")}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <SparklesIcon className="h-4 w-4" />
                  {aiLoading ? "Analyzing..." : "Run Lead Intelligence"}
                </button>
                <button
                  onClick={() => handleRunAi("draft_email")}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                >
                  Draft Personalized Email
                </button>
              </div>

              {(aiAnalysis || profile.aiSummary) && (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/30 p-4 space-y-2 text-xs">
                  <div className="font-semibold text-indigo-900 dark:text-indigo-200">
                    Lead Intelligence Summary
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">
                    {aiAnalysis?.summary || profile.aiSummary}
                  </p>
                  {(aiAnalysis?.nextBestAction || profile.aiNextAction) && (
                    <div className="pt-1 font-medium text-emerald-700 dark:text-emerald-400">
                      Recommended Next Action: {aiAnalysis?.nextBestAction || profile.aiNextAction}
                    </div>
                  )}
                  {(aiAnalysis?.recommendedFeatures || profile.aiRecommendedFeatures || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(aiAnalysis?.recommendedFeatures || profile.aiRecommendedFeatures).map(
                        (f: string) => (
                          <span
                            key={f}
                            className="rounded-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 px-2.5 py-0.5 text-[11px]"
                          >
                            {f}
                          </span>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <h4 className="text-xs font-semibold uppercase text-slate-500">
                  Ask AI Lead Assistant
                </h4>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiQuestion}
                    onChange={(e) => setAiQuestion(e.target.value)}
                    placeholder="e.g., What SalesmanPro features fit this lead best?"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <button
                    onClick={() => handleRunAi("ask")}
                    disabled={aiLoading || !aiQuestion.trim()}
                    className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Ask
                  </button>
                </div>
                {aiAnswer && (
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-3 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line">
                    {aiAnswer}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Transactional Conversion Modal */}
        {showConvert && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/60 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {crmScope === "PLATFORM"
                    ? "Convert SalesmanPro Platform Lead"
                    : "Convert Store Lead"}
                </h3>
                <button onClick={() => setShowConvert(false)}>
                  <XMarkIcon className="h-5 w-5 text-slate-500" />
                </button>
              </div>
              <p className="text-xs text-slate-500">
                Transactional conversion preserves all lead history, pauses automated outreach, and
                links the resulting account/entity without creating duplicates.
              </p>

              <div className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Conversion Destination
                  </label>
                  <select
                    value={convertDest}
                    onChange={(e) => setConvertDest(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    {destinations.map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Contact Name
                    </label>
                    <input
                      value={convertName}
                      onChange={(e) => setConvertName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Email Address
                    </label>
                    <input
                      value={convertEmail}
                      onChange={(e) => setConvertEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {crmScope === "PLATFORM" && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 mb-1">
                        Business / Store Name
                      </label>
                      <input
                        value={convertBizName}
                        onChange={(e) => setConvertBizName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 mb-1">
                        Business Vertical
                      </label>
                      <select
                        value={convertVertical}
                        onChange={(e) => setConvertVertical(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                      >
                        {SITE_TYPES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Conversion Notes
                  </label>
                  <textarea
                    rows={2}
                    value={convertNotes}
                    onChange={(e) => setConvertNotes(e.target.value)}
                    placeholder="Optional onboarding or handoff notes..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setShowConvert(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConvert}
                  disabled={converting || !convertEmail.includes("@")}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {converting ? "Converting..." : "Confirm Transactional Conversion"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
