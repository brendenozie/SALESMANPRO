"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  MagnifyingGlassIcon,
  PlusIcon,
  ArrowPathIcon,
  ChartBarIcon,
  UserGroupIcon,
  MegaphoneIcon,
  ArrowUpTrayIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  Squares2X2Icon,
  TableCellsIcon,
  XMarkIcon,
  ArrowDownTrayIcon,
  ShieldCheckIcon,
  PaperAirplaneIcon,
} from "@heroicons/react/24/outline";
import {
  CrmScope,
  GHUBA_PLATFORM_COMPANY_ID,
  LEAD_VIEWS,
  LeadViewKey,
  PIPELINE_STAGES,
} from "@/lib/crm/constants";
import LeadProfileDrawer from "./LeadProfileDrawer";
import CampaignStudioTab from "./CampaignStudioTab";
import SentLeadsTab from "./SentLeadsTab";

interface CrmWorkspaceProps {
  companyId: string;
  companyName: string;
  slug: string;
  isSuperAdmin: boolean;
  defaultScope?: CrmScope;
  lockScope?: boolean;
}

export default function CrmWorkspace({
  companyId,
  companyName,
  slug,
  isSuperAdmin,
  defaultScope,
  lockScope = false,
}: CrmWorkspaceProps) {
  const initialScope: CrmScope =
    defaultScope || (isSuperAdmin && companyId === GHUBA_PLATFORM_COMPANY_ID ? "PLATFORM" : "STORE");

  const [crmScope, setCrmScope] = useState<CrmScope>(initialScope);
  const [activeTab, setActiveTab] = useState<"overview" | "leads" | "sent" | "campaigns" | "import">("overview");
  const [layoutMode, setLayoutMode] = useState<"table" | "kanban">("table");

  // Analytics state
  const [analytics, setAnalytics] = useState<any>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);

  // Leads state
  const [leads, setLeads] = useState<any[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 25, totalPages: 1 });
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [activeView, setActiveView] = useState<LeadViewKey>("all");
  const [search, setSearch] = useState("");
  const [scoreTier, setScoreTier] = useState("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add Lead Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newLead, setNewLead] = useState({
    name: "",
    businessName: "",
    email: "",
    phone: "",
    businessType: "",
    city: "",
    source: "MANUAL",
  });
  const [creatingLead, setCreatingLead] = useState(false);

  // Import state
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);

  const effectiveCompanyId = crmScope === "PLATFORM" ? GHUBA_PLATFORM_COMPANY_ID : companyId;

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const fetchAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    try {
      const res = await fetch(
        `/api/admin/leads/analytics?companyId=${effectiveCompanyId}&scope=${crmScope}`
      );
      const json = await res.json();
      if (json.success) setAnalytics(json.data);
    } finally {
      setLoadingAnalytics(false);
    }
  }, [effectiveCompanyId, crmScope]);

  const fetchLeads = useCallback(
    async (pageNum = 1) => {
      setLoadingLeads(true);
      try {
        const qs = new URLSearchParams({
          companyId: effectiveCompanyId,
          scope: crmScope,
          view: activeView,
          page: String(pageNum),
          limit: "25",
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(scoreTier !== "all" ? { scoreTier } : {}),
        });
        const res = await fetch(`/api/admin/leads?${qs.toString()}`);
        const json = await res.json();
        if (json.success && json.data) {
          setLeads(json.data.leads || []);
          setPagination(json.data.pagination || { total: 0, page: 1, limit: 25, totalPages: 1 });
        }
      } finally {
        setLoadingLeads(false);
      }
    },
    [effectiveCompanyId, crmScope, activeView, search, scoreTier]
  );

  useEffect(() => {
    setSelectedIds([]);
    fetchAnalytics();
    fetchLeads(1);
  }, [crmScope]);

  useEffect(() => {
    const t = setTimeout(() => fetchLeads(1), 250);
    return () => clearTimeout(t);
  }, [activeView, search, scoreTier, fetchLeads]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === leads.length) setSelectedIds([]);
    else setSelectedIds(leads.map((l) => l.id));
  };

  const handleBulkAction = async (
    action: "update_stage" | "mark_dnc" | "archive" | "export_csv",
    extra?: Record<string, any>
  ) => {
    if (selectedIds.length === 0) return;

    if (action === "export_csv") {
      const res = await fetch(`/api/admin/leads/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: crmScope, action, leadIds: selectedIds }),
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `salesmanpro-leads-${crmScope.toLowerCase()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      }
      return;
    }

    const res = await fetch(`/api/admin/leads/bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: crmScope, action, leadIds: selectedIds, ...extra }),
    });
    const json = await res.json();
    if (json.success) {
      showNotice(json.message);
      setSelectedIds([]);
      fetchLeads(pagination.page);
      fetchAnalytics();
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingLead(true);
    try {
      const res = await fetch(`/api/admin/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: crmScope, ...newLead }),
      });
      const json = await res.json();
      if (json.success) {
        showNotice("Lead added to CRM.");
        setShowAddModal(false);
        setNewLead({ name: "", businessName: "", email: "", phone: "", businessType: "", city: "", source: "MANUAL" });
        fetchLeads(1);
        fetchAnalytics();
      } else {
        showNotice(json.message || "Failed to add lead.");
      }
    } finally {
      setCreatingLead(false);
    }
  };

  const handleImportCsv = async () => {
    if (!importFile) return;
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", importFile);
      fd.append("companyId", effectiveCompanyId);
      const res = await fetch(`/api/admin/leads/import`, { method: "POST", body: fd });
      const json = await res.json();
      setImportResult(json);
      if (json.success) {
        showNotice(json.message || "Import completed.");
        fetchAnalytics();
        fetchLeads(1);
      }
    } finally {
      setImporting(false);
    }
  };

  const ov = analytics?.overview;
  const dq = analytics?.dataQuality;
  const eng = analytics?.engagement;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {crmScope === "PLATFORM"
                ? "SalesmanPro Platform Acquisition CRM"
                : `${companyName} — Store CRM`}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${crmScope === "PLATFORM"
                  ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                  : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                }`}
            >
              {crmScope === "PLATFORM" ? "Super Admin Acquisition" : "Isolated Store CRM"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {crmScope === "PLATFORM"
              ? "Manage SalesmanPro prospect leads, email acquisition sequences, AI lead intelligence, and transactional user/store conversions."
              : "Manage your store's prospective customers, inquiries, follow-ups, and vertical-specific conversions."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scope Switcher — ONLY visible to Super Admin when unlocked */}
          {isSuperAdmin && !lockScope && (
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-xs">
              <button
                onClick={() => setCrmScope("PLATFORM")}
                className={`rounded-md px-3 py-1.5 font-semibold transition ${crmScope === "PLATFORM"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
              >
                Platform Acquisition CRM
              </button>
              <button
                onClick={() => setCrmScope("STORE")}
                className={`rounded-md px-3 py-1.5 font-semibold transition ${crmScope === "STORE"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
              >
                {companyName} Store CRM
              </button>
            </div>
          )}

          <button
            onClick={() => {
              fetchAnalytics();
              fetchLeads(pagination.page);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowPathIcon className="h-4 w-4" />
            Refresh
          </button>

          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <PlusIcon className="h-4 w-4" />
            Add Lead
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-4 py-2.5 text-xs font-medium text-indigo-800 dark:text-indigo-200">
          {notice}
        </div>
      )}

      {/* Email Gateway Warning Banner (Platform Scope) */}
      {crmScope === "PLATFORM" && analytics?.emailGateway?.isFallbackSharedGmail && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200">
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <div className="font-semibold">
              Campaign Deliverability Protection Active: Personal/Shared Gmail Gateway Detected (
              {analytics.emailGateway.fromEmail})
            </div>
            <p className="mt-0.5 text-amber-800 dark:text-amber-300">
              Bulk acquisition campaigns (&gt;25 recipients) are safely blocked until an official
              authenticated sender domain (e.g. AWS SES / Resend / SMTP on{" "}
              <code>@salesmanpro.store</code> with SPF/DKIM/DMARC) is activated in Super Admin Email
              Settings.
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6 text-sm overflow-x-auto">
        {(
          [
            ["overview", "Overview Dashboard", ChartBarIcon],
            ["leads", `Leads (${ov?.totalLeads?.toLocaleString() ?? "..."})`, UserGroupIcon],
            ["sent", `Sent Leads (${ov?.contactedLeads?.toLocaleString() ?? "..."})`, PaperAirplaneIcon],
            ["campaigns", "Email & Outreach Campaigns", MegaphoneIcon],
            ["import", "Import & Data Quality", ArrowUpTrayIcon],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`inline-flex items-center gap-2 whitespace-nowrap py-3 font-medium border-b-2 transition ${activeTab === key
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW DASHBOARD */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {loadingAnalytics || !ov ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Calculating live CRM metrics...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  ["Total Leads", ov.totalLeads.toLocaleString(), "Active pipeline"],
                  ["Email Eligible", ov.eligibleForEmail.toLocaleString(), "Verified & opted-in"],
                  ["Uncontacted", ov.uncontactedLeads.toLocaleString(), "Ready for outreach"],
                  ["Engaged / Qualified", (ov.engagedLeads + ov.qualifiedLeads + ov.interestedLeads).toLocaleString(), "Active interest"],
                  ["Converted", ov.convertedLeads.toLocaleString(), ov.conversionRate !== null ? `${ov.conversionRate}% conv. rate` : "N/A"],
                  ["Data Quality", `${dq?.score ?? 0}/100`, `${dq?.invalidEmailCount ?? 0} invalid emails`],
                ].map(([title, value, sub]) => (
                  <div
                    key={String(title)}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
                  >
                    <div className="text-xs text-slate-500">{title}</div>
                    <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                      {value}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">{sub}</div>
                  </div>
                ))}
              </div>

              {/* Engagement & Funnel Metrics (Clearly distinguishing N/A from 0) */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 lg:col-span-2">
                  <h3 className="text-sm font-semibold">Pipeline Stage Breakdown</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(analytics.pipelineStages || []).map((st: any) => (
                      <button
                        key={st.key}
                        onClick={() => {
                          setActiveView("all");
                          setActiveTab("leads");
                        }}
                        className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <span className="text-slate-600 dark:text-slate-300">{st.label}</span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {st.count.toLocaleString()}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <h3 className="text-sm font-semibold">Outreach Engagement</h3>
                  <div className="space-y-2 text-xs">
                    {[
                      ["Emails Sent", eng?.emailsSent ?? 0],
                      ["Delivery Rate", eng?.deliveryRate !== null ? `${eng.deliveryRate}%` : "No sends yet"],
                      ["Click-Through Rate", eng?.clickThroughRate !== null ? `${eng.clickThroughRate}%` : "No sends yet"],
                      ["Reply Rate", eng?.replyRate !== null ? `${eng.replyRate}%` : "No sends yet"],
                      ["Unsubscribe Rate", eng?.unsubscribeRate !== null ? `${eng.unsubscribeRate}%` : "0%"],
                      ["Follow-Ups Due", ov.followUpDue],
                      ["Open Tasks", ov.openTasks],
                    ].map(([k, v]) => (
                      <div key={String(k)} className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
                        <span className="text-slate-500">{k}</span>
                        <span className="font-semibold text-slate-900 dark:text-white">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: LEADS TABLE / KANBAN */}
      {activeTab === "leads" && (
        <div className="space-y-4">
          {/* 17 Views Scrollable Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {LEAD_VIEWS.map((v) => (
              <button
                key={v.key}
                onClick={() => setActiveView(v.key)}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition ${activeView === v.key
                    ? "bg-indigo-600 text-white"
                    : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          {/* Search, Filters & View Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 min-w-[260px] items-center gap-2">
              <div className="relative flex-1 max-w-md">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, business, email, phone, city..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
                />
              </div>
              <select
                value={scoreTier}
                onChange={(e) => setScoreTier(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="all">All Score Tiers</option>
                <option value="HIGH_INTENT">High Intent (80-100)</option>
                <option value="QUALIFIED">Qualified (60-79)</option>
                <option value="ENGAGED">Engaged (40-59)</option>
                <option value="DEVELOPING">Developing (20-39)</option>
                <option value="LOW">Low Priority (0-19)</option>
              </select>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
              <button
                onClick={() => setLayoutMode("table")}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${layoutMode === "table" ? "bg-slate-900 text-white dark:bg-indigo-600" : "text-slate-500"
                  }`}
              >
                <TableCellsIcon className="h-4 w-4" />
                Table
              </button>
              <button
                onClick={() => setLayoutMode("kanban")}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${layoutMode === "kanban" ? "bg-slate-900 text-white dark:bg-indigo-600" : "text-slate-500"
                  }`}
              >
                <Squares2X2Icon className="h-4 w-4" />
                Kanban
              </button>
            </div>
          </div>

          {/* Bulk Actions Bar */}
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs text-white">
              <span className="font-semibold">{selectedIds.length} lead(s) selected</span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleBulkAction("update_stage", { stage: "ready_for_outreach" })}
                  className="rounded-md bg-white/15 px-2.5 py-1 hover:bg-white/25"
                >
                  Mark Ready for Outreach
                </button>
                <button
                  onClick={() => handleBulkAction("update_stage", { stage: "qualified" })}
                  className="rounded-md bg-white/15 px-2.5 py-1 hover:bg-white/25"
                >
                  Mark Qualified
                </button>
                <button
                  onClick={() => handleBulkAction("mark_dnc")}
                  className="rounded-md bg-rose-500/80 px-2.5 py-1 hover:bg-rose-500"
                >
                  Mark Do Not Contact
                </button>
                <button
                  onClick={() => handleBulkAction("export_csv")}
                  className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 hover:bg-white/25"
                >
                  <ArrowDownTrayIcon className="h-3.5 w-3.5" />
                  Export CSV
                </button>
                <button
                  onClick={() => handleBulkAction("archive")}
                  className="rounded-md bg-white/15 px-2.5 py-1 hover:bg-white/25"
                >
                  Archive
                </button>
              </div>
            </div>
          )}

          {/* Table or Kanban */}
          {layoutMode === "table" ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 w-10">
                      <input
                        type="checkbox"
                        checked={leads.length > 0 && selectedIds.length === leads.length}
                        onChange={toggleSelectAll}
                      />
                    </th>
                    <th className="px-4 py-3">Lead / Business</th>
                    <th className="px-4 py-3">Email & Phone</th>
                    <th className="px-4 py-3">Category / City</th>
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Stage</th>
                    <th className="px-4 py-3">Consent</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loadingLeads ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                        Loading leads...
                      </td>
                    </tr>
                  ) : leads.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                        No leads match the current view or filters.
                      </td>
                    </tr>
                  ) : (
                    leads.map((lead) => (
                      <tr
                        key={lead.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(lead.id)}
                            onChange={() => toggleSelect(lead.id)}
                          />
                        </td>
                        <td
                          className="px-4 py-3 cursor-pointer"
                          onClick={() => setSelectedLeadId(lead.id)}
                        >
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {lead.businessName || lead.name || "Unnamed Lead"}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {lead.source || "IMPORTED"} •{" "}
                            {new Date(lead.createdAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-800 dark:text-slate-200">
                            {lead.email || <span className="text-slate-400">—</span>}
                          </div>
                          <div className="text-[11px] text-slate-400">{lead.phone || "—"}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          <div>{lead.businessType || "Uncategorized"}</div>
                          <div className="text-[11px] text-slate-400">
                            {lead.city || lead.location || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center rounded-md bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                            {lead.leadScore ?? 0}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 font-medium capitalize text-slate-700 dark:text-slate-300">
                            {String(lead.stage || "new").replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${lead.doNotContact || lead.consentStatus === "UNSUBSCRIBED"
                                ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                                : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                              }`}
                          >
                            {lead.doNotContact ? "DNC" : lead.consentStatus || "OPTED_IN"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => setSelectedLeadId(lead.id)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Open Profile
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {/* Pagination */}
              <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-500">
                <span>
                  Showing page {pagination.page} of {pagination.totalPages} ({pagination.total.toLocaleString()} leads)
                </span>
                <div className="flex gap-2">
                  <button
                    disabled={pagination.page <= 1}
                    onClick={() => fetchLeads(pagination.page - 1)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => fetchLeads(pagination.page + 1)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3 overflow-x-auto">
              {PIPELINE_STAGES.slice(0, 10).map((st) => {
                const colLeads = leads.filter(
                  (l) =>
                    l.stage === st.key ||
                    (st.legacyAliases && st.legacyAliases.includes(l.stage))
                );
                return (
                  <div
                    key={st.key}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 min-h-[300px]"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{st.label}</span>
                      <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5">
                        {colLeads.length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {colLeads.map((l) => (
                        <div
                          key={l.id}
                          onClick={() => setSelectedLeadId(l.id)}
                          className="cursor-pointer rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs hover:border-indigo-400 transition"
                        >
                          <div className="font-semibold truncate">
                            {l.businessName || l.name || "Unnamed"}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">{l.email}</div>
                          <div className="mt-1 flex items-center justify-between text-[11px]">
                            <span>{l.businessType || "General"}</span>
                            <span className="font-mono font-bold text-indigo-600">
                              {l.leadScore ?? 0}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2B: SENT LEADS */}
      {activeTab === "sent" && (
        <SentLeadsTab
          companyId={effectiveCompanyId}
          crmScope={crmScope}
          onOpenLead={(id) => setSelectedLeadId(id)}
        />
      )}

      {/* TAB 3: CAMPAIGNS */}
      {activeTab === "campaigns" && (
        <CampaignStudioTab
          companyId={effectiveCompanyId}
          crmScope={crmScope}
          isSuperAdmin={isSuperAdmin}
        />
      )}

      {/* TAB 4: IMPORT & DATA QUALITY */}
      {activeTab === "import" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheckIcon className="h-5 w-5 text-indigo-600" />
              <h3 className="text-base font-semibold">Live Data Quality Assessment</h3>
            </div>
            {dq && (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-bold text-indigo-600">{dq.score}</span>
                  <span className="text-sm text-slate-500">/ 100 Quality Score</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3">
                    Valid Emails: <strong>{dq.validEmailCount}</strong>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3">
                    Invalid / Missing Emails:{" "}
                    <strong>{dq.invalidEmailCount + dq.missingEmailCount}</strong>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3">
                    Duplicate Emails: <strong>{dq.duplicateEmails}</strong>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3">
                    With Business Category: <strong>{dq.hasBusinessTypeCount}</strong>
                  </div>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-600 dark:text-slate-300">
                    Recommendations:
                  </div>
                  {(dq.recommendations || []).map((rec: string, i: number) => (
                    <div key={i} className="flex items-start gap-2 text-slate-600 dark:text-slate-400">
                      <CheckCircleIcon className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="text-base font-semibold">Import Leads (CSV / JSON)</h3>
            <p className="text-xs text-slate-500">
              Upload a CSV file with columns such as <code>name</code>, <code>email</code>,{" "}
              <code>phone</code>, <code>businessType</code>, <code>city</code>. Duplicates within
              this workspace are safely merged without overwriting other tenants.
            </p>
            <input
              type="file"
              accept=".csv,.tsv,.json"
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
            />
            <button
              onClick={handleImportCsv}
              disabled={!importFile || importing}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {importing ? "Importing..." : "Validate & Import Leads"}
            </button>
            {importResult && (
              <pre className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3 text-[11px] overflow-x-auto">
                {JSON.stringify(importResult.data || importResult, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}

      {/* Slide-Over Lead Profile Drawer */}
      <LeadProfileDrawer
        leadId={selectedLeadId}
        companyId={effectiveCompanyId}
        crmScope={crmScope}
        onClose={() => setSelectedLeadId(null)}
        onUpdated={() => {
          fetchLeads(pagination.page);
          fetchAnalytics();
        }}
      />

      {/* Add Lead Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateLead}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Add New {crmScope} Lead</h3>
              <button type="button" onClick={() => setShowAddModal(false)}>
                <XMarkIcon className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <input
                placeholder="Contact Full Name"
                value={newLead.name}
                onChange={(e) => setNewLead({ ...newLead, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
              <input
                placeholder="Business Name (optional)"
                value={newLead.businessName}
                onChange={(e) => setNewLead({ ...newLead, businessName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
              <input
                type="email"
                placeholder="Email Address"
                value={newLead.email}
                onChange={(e) => setNewLead({ ...newLead, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
              <input
                placeholder="Phone Number (e.g. +2547...)"
                value={newLead.phone}
                onChange={(e) => setNewLead({ ...newLead, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Business Category"
                  value={newLead.businessType}
                  onChange={(e) => setNewLead({ ...newLead, businessType: e.target.value })}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <input
                  placeholder="City / Location"
                  value={newLead.city}
                  onChange={(e) => setNewLead({ ...newLead, city: e.target.value })}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingLead || (!newLead.email && !newLead.phone)}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {creatingLead ? "Saving..." : "Save Lead"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
