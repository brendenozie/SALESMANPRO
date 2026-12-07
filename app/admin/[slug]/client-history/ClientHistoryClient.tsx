"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  MagnifyingGlassIcon,
  UsersIcon,
  CalendarDaysIcon,
  CurrencyDollarIcon,
  DocumentTextIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";

export interface ClientHistoryRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  stage: string;
  status: string;
  totalOrders: number;
  totalSpent: number;
  sessionsCount: number;
  invoicesCount: number;
  notes: string;
  joinedAt: string;
  lastActivity: string;
}

interface Props {
  records: ClientHistoryRecord[];
  slug: string;
  currency?: string;
  companyName?: string;
}

const STAGE_FILTERS = ["all", "new", "contacted", "qualified", "negotiation", "converted", "lost"] as const;

export default function ClientHistoryClient({
  records = [],
  slug,
  currency = "KES",
  companyName,
}: Props) {
  const [searchTerm, setSearchTerm] = useState("");
  const [stageFilter, setStageFilter] = useState<string>("all");

  const filteredRecords = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return records.filter((item) => {
      const matchesStage = stageFilter === "all" || item.stage.toLowerCase() === stageFilter;
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q);
      return matchesStage && matchesSearch;
    });
  }, [records, stageFilter, searchTerm]);

  const metrics = useMemo(() => {
    const totalClients = records.length;
    const totalSessions = records.reduce((sum, r) => sum + r.sessionsCount, 0);
    const totalSpent = records.reduce((sum, r) => sum + r.totalSpent, 0);
    const converted = records.filter((r) => r.stage.toLowerCase() === "converted").length;
    return { totalClients, totalSessions, totalSpent, converted };
  }, [records]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8 transition-colors">
      <div className="max-w-7xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Client History &amp; Engagement Records
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {companyName ? `${companyName} · ` : ""}Consultation sessions, invoices, and lifecycle history
            </p>
          </div>
          <Link
            href={`/admin/${slug}/consumers`}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition self-start"
          >
            Manage Clients
          </Link>
        </header>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400 text-xs font-bold uppercase">
              <UsersIcon className="w-5 h-5 text-indigo-500" />
              <span>Total Clients</span>
            </div>
            <p className="text-3xl font-black text-slate-900 dark:text-white mt-2">
              {metrics.totalClients}
            </p>
          </div>
          <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400 text-xs font-bold uppercase">
              <CalendarDaysIcon className="w-5 h-5 text-purple-500" />
              <span>Total Sessions</span>
            </div>
            <p className="text-3xl font-black text-slate-900 dark:text-white mt-2">
              {metrics.totalSessions}
            </p>
          </div>
          <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400 text-xs font-bold uppercase">
              <CheckCircleIcon className="w-5 h-5 text-emerald-500" />
              <span>Converted Clients</span>
            </div>
            <p className="text-3xl font-black text-slate-900 dark:text-white mt-2">
              {metrics.converted}
            </p>
          </div>
          <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400 text-xs font-bold uppercase">
              <CurrencyDollarIcon className="w-5 h-5 text-amber-500" />
              <span>Cumulative Spend</span>
            </div>
            <p className="text-3xl font-black text-slate-900 dark:text-white mt-2">
              {currency} {metrics.totalSpent.toLocaleString()}
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by client name, email, phone, or notes..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STAGE_FILTERS.map((stage) => (
              <button
                key={stage}
                onClick={() => setStageFilter(stage)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition ${
                  stageFilter === stage
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                {stage}
              </button>
            ))}
          </div>
        </div>

        {/* Records Grid */}
        {filteredRecords.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center">
            <DocumentTextIcon className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <p className="text-base font-bold text-slate-800 dark:text-slate-200">
              No client history records found
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Client consultation history will appear here once clients are registered and sessions are logged.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredRecords.map((item) => (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="min-w-0">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {item.email || item.phone || "No contact info"}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shrink-0">
                      {item.stage}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-3 line-clamp-3">
                    {item.notes || "No consultation notes recorded yet."}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{item.sessionsCount} session(s) · {item.invoicesCount} invoice(s)</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {currency} {item.totalSpent.toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
