"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  MagnifyingGlassIcon,
  ArrowDownTrayIcon,
  ArrowPathIcon,
  PaperAirplaneIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ChatBubbleLeftEllipsisIcon,
} from "@heroicons/react/24/outline";
import { CrmScope } from "@/lib/crm/constants";

interface SentLeadsTabProps {
  companyId: string;
  crmScope: CrmScope;
  onOpenLead: (leadId: string) => void;
}

export default function SentLeadsTab({
  companyId,
  crmScope,
  onOpenLead,
}: SentLeadsTabProps) {
  const [items, setItems] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 25, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [channel, setChannel] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [source, setSource] = useState("ALL");
  const [search, setSearch] = useState("");

  const fetchSentLeads = useCallback(
    async (pageNum = 1) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({
          companyId,
          scope: crmScope,
          channel,
          status,
          source,
          page: String(pageNum),
          limit: "25",
          ...(search.trim() ? { search: search.trim() } : {}),
        });
        const res = await fetch(`/api/admin/leads/sent?${qs.toString()}`);
        const json = await res.json();
        if (json.success && json.data) {
          setItems(json.data.items || []);
          setSummary(json.data.summary || null);
          setPagination(json.data.pagination || { total: 0, page: 1, limit: 25, totalPages: 1 });
        }
      } finally {
        setLoading(false);
      }
    },
    [companyId, crmScope, channel, status, source, search]
  );

  useEffect(() => {
    const t = setTimeout(() => fetchSentLeads(1), 200);
    return () => clearTimeout(t);
  }, [fetchSentLeads]);

  const handleExportCsv = () => {
    const qs = new URLSearchParams({
      companyId,
      scope: crmScope,
      channel,
      status,
      source,
      format: "csv",
      ...(search.trim() ? { search: search.trim() } : {}),
    });
    window.open(`/api/admin/leads/sent?${qs.toString()}`, "_blank");
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            All Sent Leads &amp; Outreach Delivery Log
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Unified view of every lead contacted across AWS SES Email, WhatsApp, SMS, and legacy
            outreach runs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchSentLeads(pagination.page)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowPathIcon className="h-4 w-4" />
            Refresh
          </button>
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            <ArrowDownTrayIcon className="h-4 w-4" />
            Export Sent Leads CSV
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            ["Unique Leads Sent", summary.uniqueLeadsContacted, PaperAirplaneIcon, "text-indigo-600"],
            ["Delivered / Accepted", summary.deliveredOrSent, CheckCircleIcon, "text-emerald-600"],
            ["Replies", summary.repliedCount, ChatBubbleLeftEllipsisIcon, "text-violet-600"],
            ["Failed / Bounced", summary.failedCount, ExclamationCircleIcon, "text-rose-600"],
            ["Email Dispatches", summary.emailCount, PaperAirplaneIcon, "text-sky-600"],
            ["Legacy Sent Records", summary.legacyCount, PaperAirplaneIcon, "text-amber-600"],
          ].map(([label, val, Icon, color]: any) => (
            <div
              key={label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-500">{label}</span>
                <Icon className={`h-4 w-4 ${color}`} />
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                {Number(val || 0).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search lead name, email, phone, campaign, subject..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
        >
          <option value="ALL">All Channels</option>
          <option value="EMAIL">Email</option>
          <option value="WHATSAPP">WhatsApp</option>
          <option value="SMS">SMS</option>
          <option value="LEGACY_AUTOMATION">Legacy Automation</option>
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
        >
          <option value="ALL">All Statuses</option>
          <option value="SENT">Sent</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="DELIVERED">Delivered</option>
          <option value="REPLIED">Replied</option>
          <option value="FAILED">Failed</option>
        </select>
        <select
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
        >
          <option value="ALL">All Sources (Logs + Legacy)</option>
          <option value="LOGS">New Outreach Logs Only</option>
          <option value="LEGACY">Legacy Sent Leads Only</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-[11px] font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Lead &amp; Recipient</th>
              <th className="px-4 py-3">Channel</th>
              <th className="px-4 py-3">Campaign / Script</th>
              <th className="px-4 py-3">Subject / Preview</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Sent At</th>
              <th className="px-4 py-3 text-right">Profile</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  Loading sent leads...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  No sent leads match your current filter.
                </td>
              </tr>
            ) : (
              items.map((row) => (
                <tr
                  key={row.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                >
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {row.leadName}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {row.email || row.phone || row.recipient}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-indigo-50 dark:bg-indigo-950 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                      {row.channel}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {row.campaignName || "Direct Send"}
                    </div>
                    <div className="text-[11px] text-slate-400">{row.provider}</div>
                  </td>
                  <td className="px-4 py-3 max-w-xs">
                    {row.subject && (
                      <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {row.subject}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500 truncate">
                      {row.errorMessage ? `Error: ${row.errorMessage}` : row.messagePreview || "—"}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        row.status === "FAILED"
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                          : row.status === "REPLIED"
                            ? "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300"
                            : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                    {new Date(row.sentAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.leadId ? (
                      <button
                        onClick={() => onOpenLead(row.leadId)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Open Lead
                      </button>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-500">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total.toLocaleString()}{" "}
            sent records)
          </span>
          <div className="flex gap-2">
            <button
              disabled={pagination.page <= 1}
              onClick={() => fetchSentLeads(pagination.page - 1)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => fetchSentLeads(pagination.page + 1)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
