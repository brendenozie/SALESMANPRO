"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  ChatBubbleLeftRightIcon,
  ClockIcon,
  CheckCircleIcon,
  MagnifyingGlassIcon,
  PaperAirplaneIcon,
  LockClosedIcon,
  ArrowPathIcon,
  SparklesIcon,
  ShieldExclamationIcon,
  PaperClipIcon,
  UserPlusIcon,
} from "@heroicons/react/24/outline";

interface Ticket {
  id: string;
  ticketNumber: string;
  subject: string;
  status: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  severity?: string;
  environment?: string;
  productModule?: string;
  resourceType?: string;
  resourceId?: string;
  channel: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  storeId?: string;
  companyId?: string;
  assignedToId?: string;
  assignedToName?: string;
  firstResponseDueAt?: string;
  resolutionDueAt?: string;
  slaPausedAt?: string;
  slaBreachedAt?: string;
  createdAt: string;
  updatedAt: string;
  messages: any[];
  auditLogs?: any[];
}

export default function SuperAdminSupportPage() {
  const { data: session } = useSession();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [environmentFilter, setEnvironmentFilter] = useState<string>("ALL");
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [showAuditLogs, setShowAuditLogs] = useState(false);
  const [aiAssist, setAiAssist] = useState<any>(null);
  const [loadingAssist, setLoadingAssist] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState({ total: 0, open: 0, urgent: 0, resolved: 0 });
  const [actionError, setActionError] = useState<string | null>(null);

  // Reply composer state
  const [replyText, setReplyText] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchTickets = async (targetPage = page) => {
    setLoading(true);
    setActionError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.append("status", statusFilter);
      if (priorityFilter !== "ALL") params.append("priority", priorityFilter);
      if (environmentFilter !== "ALL") params.append("environment", environmentFilter);
      if (unassignedOnly) params.append("assignedToId", "UNASSIGNED");
      if (searchQuery.trim()) params.append("search", searchQuery.trim());
      params.append("page", String(targetPage));

      const res = await fetch(`/api/support/tickets?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setTickets(data.tickets || []);
        setTotalPages(data.totalPages || 1);
        if (data.stats) setStats(data.stats);
        if (selectedTicket) {
          const fresh = data.tickets.find((t: Ticket) => t.id === selectedTicket.id);
          if (fresh) setSelectedTicket(fresh);
        } else if (data.tickets.length > 0) {
          setSelectedTicket(data.tickets[0]);
        }
      } else {
        setActionError(data.error || "Failed to load tickets");
      }
    } catch (err: any) {
      console.error(err);
      setActionError(err?.message || "Failed to load tickets");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPage(1);
    fetchTickets(1);
  }, [statusFilter, priorityFilter, environmentFilter, unassignedOnly]);

  const loadTicketDetail = async (ticketId: string) => {
    setAiAssist(null);
    try {
      const res = await fetch(`/api/support/tickets/${ticketId}`);
      const data = await res.json();
      if (data.success && data.ticket) {
        setSelectedTicket(data.ticket);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedTicket?.messages]);

  const handleRunAiAssist = async () => {
    if (!selectedTicket || loadingAssist) return;
    setLoadingAssist(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/support/tickets/${selectedTicket.id}/assist`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success && data.assist) {
        setAiAssist(data.assist);
      } else {
        setActionError(data.error || "AI Assist failed");
      }
    } catch (e: any) {
      setActionError(e?.message || "AI Assist failed");
    } finally {
      setLoadingAssist(false);
    }
  };

  const handleAssignToMe = async () => {
    const u = session?.user as any;
    if (!selectedTicket || !u?.id) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/support/tickets/${selectedTicket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignedToId: u.id,
          assignedToName: u.name || u.email || "Support Agent",
        }),
      });
      const data = await res.json();
      if (data.success) {
        loadTicketDetail(selectedTicket.id);
        fetchTickets(page);
      } else {
        setActionError(data.error || "Failed to assign ticket");
      }
    } catch (e: any) {
      setActionError(e?.message || "Failed to assign ticket");
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!selectedTicket) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/support/tickets/${selectedTicket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        loadTicketDetail(selectedTicket.id);
        fetchTickets(page);
      } else {
        setActionError(data.error || "Failed to update status");
      }
    } catch (e: any) {
      console.error(e);
      setActionError(e?.message || "Failed to update status");
    }
  };

  const handlePriorityChange = async (newPriority: string) => {
    if (!selectedTicket) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/support/tickets/${selectedTicket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priority: newPriority }),
      });
      const data = await res.json();
      if (data.success) {
        loadTicketDetail(selectedTicket.id);
        fetchTickets(page);
      } else {
        setActionError(data.error || "Failed to update priority");
      }
    } catch (e: any) {
      console.error(e);
      setActionError(e?.message || "Failed to update priority");
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !selectedTicket || isSending) return;

    setIsSending(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/support/tickets/${selectedTicket.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isInternal: isInternalNote,
          message: replyText.trim(),
        }),
      });

      const data = await res.json();
      if (data.success) {
        setReplyText("");
        setIsInternalNote(false);
        loadTicketDetail(selectedTicket.id);
        fetchTickets(page);
      } else {
        setActionError(data.error || "Failed to send reply");
      }
    } catch (err: any) {
      setActionError("Failed to send reply: " + err.message);
    } finally {
      setIsSending(false);
    }
  };

  // Server-aggregated KPIs (with fallback to current list if stats not loaded yet)
  const totalCount = stats.total || tickets.length;
  const urgentCount = stats.urgent;
  const openCount = stats.open;
  const resolvedCount = stats.resolved;

  const getPriorityBadge = (p: string) => {
    switch (p) {
      case "URGENT":
        return "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border-rose-200";
      case "HIGH":
        return "bg-orange-100 text-orange-700 dark:bg-orange-950/40 dark:text-orange-400 border-orange-200";
      case "MEDIUM":
        return "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border-amber-200";
      default:
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200";
    }
  };

  const getStatusBadge = (s: string) => {
    switch (s) {
      case "NEW":
        return "bg-blue-500/10 text-blue-500 border-blue-500/20";
      case "OPEN":
        return "bg-amber-500/10 text-amber-500 border-amber-500/20";
      case "PENDING_CUSTOMER":
        return "bg-purple-500/10 text-purple-500 border-purple-500/20";
      case "RESOLVED":
        return "bg-emerald-500/10 text-emerald-500 border-emerald-500/20";
      case "CLOSED":
        return "bg-slate-500/10 text-slate-500 border-slate-500/20";
      default:
        return "bg-slate-500/10 text-slate-500 border-slate-500/20";
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & KPIs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 text-xs font-bold mb-2">
            <ChatBubbleLeftRightIcon className="w-3.5 h-3.5" />
            Support & Resolution Desk
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white">
            SaaS Customer Support Operations
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage multi-tenant tickets, live customer inquiries, SLA escalations, and AI deflection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/super-admin/support/analytics"
            className="px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl hover:border-orange-500 transition-colors"
          >
            Analytics & SLA
          </Link>
          <Link
            href="/super-admin/support/kb"
            className="px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl hover:border-orange-500 transition-colors"
          >
            Knowledge Base CMS
          </Link>
          <button
            onClick={() => fetchTickets(page)}
            className="px-4 py-2 bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center gap-2 hover:bg-orange-600 transition-colors w-fit"
          >
            <ArrowPathIcon className="w-3.5 h-3.5" />
            Refresh Queue
          </button>
        </div>
      </div>

      {actionError && (
        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-between">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
            Total Tickets
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{totalCount}</div>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-bold text-amber-600 uppercase tracking-wider mb-1">
            Active / Open
          </div>
          <div className="text-2xl font-black text-amber-600">{openCount}</div>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-bold text-rose-600 uppercase tracking-wider mb-1">
            Urgent SLA
          </div>
          <div className="text-2xl font-black text-rose-600">{urgentCount}</div>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">
            Resolved
          </div>
          <div className="text-2xl font-black text-emerald-600">{resolvedCount}</div>
        </div>
      </div>

      {/* Workspace Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[720px]">
        {/* Left Ticket Queue (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl flex flex-col overflow-hidden shadow-sm">
          {/* Search & Filters */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
            <div className="relative">
              <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchTickets(1)}
                placeholder="Search ticket #, subject, customer..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl text-xs outline-none text-slate-900 dark:text-white focus:ring-1 focus:ring-orange-500"
              />
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={environmentFilter}
                onChange={(e) => setEnvironmentFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 outline-none"
              >
                <option value="ALL">Env: All</option>
                <option value="SALESMANPRO_PLATFORM">SalesmanPro</option>
                <option value="GHUBA_MARKETPLACE">Ghuba</option>
                <option value="SCHOOL_INSTITUTION">School</option>
                <option value="INTERNAL_OPS">Internal Ops</option>
              </select>

              <button
                type="button"
                onClick={() => setUnassignedOnly((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                  unassignedOnly
                    ? "bg-orange-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                Unassigned Only
              </button>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 text-[11px] font-bold">
              {["ALL", "NEW", "OPEN", "ASSIGNED", "IN_PROGRESS", "PENDING_CUSTOMER", "ESCALATED", "RESOLVED", "REOPENED"].map((status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors ${
                    statusFilter === status
                      ? "bg-orange-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                  }`}
                >
                  {status.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          {/* Ticket List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading tickets...</div>
            ) : tickets.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No tickets matching criteria.
              </div>
            ) : (
              tickets.map((t) => (
                <div
                  key={t.id}
                  onClick={() => loadTicketDetail(t.id)}
                  className={`p-4 cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                    selectedTicket?.id === t.id
                      ? "bg-orange-50/60 dark:bg-orange-950/20 border-l-4 border-orange-600"
                      : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-[11px] font-bold text-orange-600">
                      {t.ticketNumber}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getPriorityBadge(
                        t.priority
                      )}`}
                    >
                      {t.priority}
                    </span>
                  </div>

                  <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1 mb-1">
                    {t.subject}
                  </h4>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="truncate max-w-[150px]">{t.customerName}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getStatusBadge(t.status)}`}>
                      {t.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Pagination Footer */}
          {totalPages > 1 && (
            <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <button
                disabled={page <= 1}
                onClick={() => {
                  const prev = Math.max(1, page - 1);
                  setPage(prev);
                  fetchTickets(prev);
                }}
                className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold disabled:opacity-40"
              >
                Prev
              </button>
              <span className="text-slate-500 font-medium">
                Page {page} of {totalPages}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => {
                  const next = Math.min(totalPages, page + 1);
                  setPage(next);
                  fetchTickets(next);
                }}
                className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>

        {/* Right Detail Pane (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl flex flex-col overflow-hidden shadow-sm">
          {selectedTicket ? (
            <>
              {/* Ticket Action Header */}
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-800/40">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-xs font-black text-orange-600">
                      {selectedTicket.ticketNumber}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getPriorityBadge(
                        selectedTicket.priority
                      )}`}
                    >
                      {selectedTicket.priority}
                    </span>
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    {selectedTicket.subject}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAssignToMe}
                    className="text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white hover:bg-orange-600 transition-colors flex items-center gap-1.5"
                  >
                    <UserPlusIcon className="w-3.5 h-3.5" />
                    {selectedTicket.assignedToName ? `Assigned: ${selectedTicket.assignedToName}` : "Assign to Me"}
                  </button>

                  <select
                    value={selectedTicket.status}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="text-xs font-bold px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 outline-none"
                  >
                    <option value="NEW">Status: New</option>
                    <option value="OPEN">Status: Open</option>
                    <option value="ASSIGNED">Status: Assigned</option>
                    <option value="IN_PROGRESS">Status: In Progress</option>
                    <option value="PENDING_CUSTOMER">Status: Pending Customer</option>
                    <option value="AWAITING_THIRD_PARTY">Status: Awaiting 3rd Party</option>
                    <option value="ESCALATED">Status: Escalated</option>
                    <option value="RESOLVED">Status: Resolved</option>
                    <option value="CLOSED">Status: Closed</option>
                    <option value="REOPENED">Status: Reopened</option>
                  </select>

                  <select
                    value={selectedTicket.priority}
                    onChange={(e) => handlePriorityChange(e.target.value)}
                    className="text-xs font-bold px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 outline-none"
                  >
                    <option value="LOW">Priority: Low</option>
                    <option value="MEDIUM">Priority: Medium</option>
                    <option value="HIGH">Priority: High</option>
                    <option value="URGENT">Priority: Urgent</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleRunAiAssist}
                    disabled={loadingAssist}
                    className="text-xs font-bold px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800 hover:bg-orange-100 flex items-center gap-1 disabled:opacity-50"
                  >
                    <SparklesIcon className="w-3.5 h-3.5" />
                    {loadingAssist ? "Analyzing..." : "AI Assist"}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowAuditLogs((v) => !v)}
                    className="text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {showAuditLogs ? "Hide Audit" : `Audit (${selectedTicket.auditLogs?.length || 0})`}
                  </button>
                </div>
              </div>

              {/* Customer & Operational Metadata Strip */}
              <div className="px-5 py-2.5 bg-slate-100/50 dark:bg-slate-800/20 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 font-medium">
                <span>Customer: <strong className="text-slate-800 dark:text-slate-200">{selectedTicket.customerName}</strong></span>
                <span>Email: <strong className="text-slate-800 dark:text-slate-200">{selectedTicket.customerEmail}</strong></span>
                <span>Channel: <strong className="text-slate-800 dark:text-slate-200">{selectedTicket.channel}</strong></span>
                {selectedTicket.environment && (
                  <span>Env: <strong className="text-slate-800 dark:text-slate-200">{selectedTicket.environment.replace(/_/g, " ")}</strong></span>
                )}
                {selectedTicket.productModule && (
                  <span>Module: <strong className="text-slate-800 dark:text-slate-200">{selectedTicket.productModule}</strong></span>
                )}
                {selectedTicket.severity && (
                  <span>Severity: <strong className="text-slate-800 dark:text-slate-200">{selectedTicket.severity}</strong></span>
                )}
                {selectedTicket.resolutionDueAt && (
                  <span>
                    SLA Due:{" "}
                    <strong className={selectedTicket.slaBreachedAt ? "text-rose-600" : "text-slate-800 dark:text-slate-200"}>
                      {new Date(selectedTicket.resolutionDueAt).toLocaleString()}
                      {selectedTicket.slaPausedAt ? " (Paused)" : ""}
                    </strong>
                  </span>
                )}
                <span>Opened: {new Date(selectedTicket.createdAt).toLocaleDateString()}</span>
              </div>

              {/* AI Copilot Summary & Draft Panel */}
              {aiAssist && (
                <div className="px-5 py-3 bg-orange-50/70 dark:bg-orange-950/20 border-b border-orange-200 dark:border-orange-900/40 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-orange-700 dark:text-orange-300 flex items-center gap-1.5">
                      <SparklesIcon className="w-4 h-4" />
                      AI Copilot Summary & Draft
                    </span>
                    <button
                      type="button"
                      onClick={() => setAiAssist(null)}
                      className="text-[11px] text-slate-400 hover:text-slate-600"
                    >
                      Close
                    </button>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{aiAssist.summary}</p>
                  {aiAssist.isIncidentSpike && (
                    <div className="p-2 rounded-lg bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-bold text-[11px]">
                      Incident Spike Detected: {aiAssist.recentModuleCount} recent tickets in module &quot;{aiAssist.triage?.suggestedModule}&quot;.
                    </div>
                  )}
                  {aiAssist.duplicateTickets?.length > 0 && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">
                      Possible duplicates: {aiAssist.duplicateTickets.map((d: any) => d.ticketNumber).join(", ")}
                    </div>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsInternalNote(false);
                        setReplyText(aiAssist.suggestedReply || "");
                      }}
                      className="px-3 py-1 rounded-lg bg-orange-600 text-white font-bold text-[11px] hover:bg-orange-700"
                    >
                      Insert Draft into Reply
                    </button>
                    {aiAssist.requiresHumanApproval && (
                      <span className="text-[11px] text-rose-600 font-bold">
                        Sensitive topic — human review required before sending
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Collapsible Audit Trail */}
              {showAuditLogs && (
                <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 max-h-40 overflow-y-auto space-y-1.5 text-[11px]">
                  {selectedTicket.auditLogs && selectedTicket.auditLogs.length > 0 ? (
                    selectedTicket.auditLogs.map((log: any) => (
                      <div key={log.id} className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                        <span>
                          <strong>{log.actorName}</strong> ({log.action}):{" "}
                          {log.fromValue ? `${log.fromValue} → ` : ""}
                          <strong>{log.toValue || log.note || "—"}</strong>
                        </span>
                        <span className="text-slate-400">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="text-slate-400">No audit entries recorded yet.</div>
                  )}
                </div>
              )}

              {/* Message Thread */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {selectedTicket.messages?.map((msg: any) => (
                  <div
                    key={msg.id}
                    className={`rounded-2xl p-4 text-xs leading-relaxed ${
                      msg.isInternal
                        ? "bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-amber-900 dark:text-amber-200"
                        : msg.senderRole === "AGENT"
                        ? "bg-orange-50 dark:bg-orange-950/20 border border-orange-100 dark:border-orange-900/30 text-slate-800 dark:text-slate-200 ml-6"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 mr-6"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-slate-200/40 dark:border-slate-700/40">
                      <div className="flex items-center gap-1.5 font-bold">
                        {msg.isInternal && <LockClosedIcon className="w-3 h-3 text-amber-600" />}
                        <span>{msg.senderName}</span>
                        <span className="text-[10px] font-normal opacity-70">
                          ({msg.isInternal ? "Staff Private Note" : msg.senderRole})
                        </span>
                      </div>
                      <span className="text-[10px] opacity-70">
                        {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>

                    <div className="whitespace-pre-wrap">{msg.message}</div>
                    {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-slate-200/40 dark:border-slate-700/40 flex flex-wrap gap-2">
                        {msg.attachments.map((url: string, idx: number) => (
                          <a
                            key={idx}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-600 underline"
                          >
                            <PaperClipIcon className="w-3.5 h-3.5" />
                            Attachment {idx + 1}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              {/* Staff Reply / Note Composer */}
              <form
                onSubmit={handleSendMessage}
                className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsInternalNote(false)}
                      className={`text-xs font-bold px-3 py-1 rounded-lg transition-colors ${
                        !isInternalNote
                          ? "bg-orange-600 text-white"
                          : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      Reply to Customer
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsInternalNote(true)}
                      className={`text-xs font-bold px-3 py-1 rounded-lg transition-colors flex items-center gap-1 ${
                        isInternalNote
                          ? "bg-amber-600 text-white"
                          : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <LockClosedIcon className="w-3 h-3" />
                      Internal Staff Note
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span>Quick:</span>
                    <button
                      type="button"
                      onClick={() => setReplyText("Hello! We are actively reviewing this for your account and will update you within 30 minutes.")}
                      className="hover:text-orange-600 underline"
                    >
                      Reviewing
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplyText("This issue has been resolved. Please test on your end and let us know if everything is running smoothly.")}
                      className="hover:text-orange-600 underline"
                    >
                      Fixed
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <textarea
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      isInternalNote
                        ? "Add private note for staff team (customer cannot see this)..."
                        : "Type public reply to customer (they will receive email/in-app alert)..."
                    }
                    className={`w-full p-3 rounded-2xl text-xs outline-none focus:ring-2 resize-none ${
                      isInternalNote
                        ? "bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 focus:ring-amber-500"
                        : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-orange-500"
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={!replyText.trim() || isSending}
                    className={`absolute right-3 bottom-3 p-2 text-white rounded-xl shadow-md disabled:opacity-50 transition-colors ${
                      isInternalNote
                        ? "bg-amber-600 hover:bg-amber-700"
                        : "bg-orange-600 hover:bg-orange-700"
                    }`}
                  >
                    <PaperAirplaneIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-400">
              <ChatBubbleLeftRightIcon className="w-12 h-12 text-slate-300 dark:text-slate-700 mb-3" />
              <h4 className="font-bold text-sm text-slate-700 dark:text-slate-300">
                No Ticket Selected
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                Select any ticket from the left queue to review history and respond.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
