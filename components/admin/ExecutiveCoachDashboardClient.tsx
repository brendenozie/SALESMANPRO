"use client";

import React from "react";
import Link from "next/link";
import {
  UserIcon,
  CalendarDaysIcon,
  CurrencyDollarIcon,
  AcademicCapIcon,
  LockClosedIcon,
  SparklesIcon,
  ArrowRightIcon,
  PlusCircleIcon,
  CheckBadgeIcon,
  ClockIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";

export interface ExecutiveCoachDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  currency?: string;
  metrics?: {
    activeExecutiveClients: number;
    coachingSessionsToday: number;
    activePrograms: number;
    monthlyRetainerRevenue: number;
    clientRetentionRate: string;
    hoursInSessionMonth: number;
  };
  todaySchedule?: {
    id: string;
    executive: string;
    topic: string;
    time: string;
    confidentiality: string;
  }[];
}

export default function ExecutiveCoachDashboardClient({
  slug,
  companyName,
  currency = "KES",
  metrics = {
    activeExecutiveClients: 0,
    coachingSessionsToday: 0,
    activePrograms: 0,
    monthlyRetainerRevenue: 0,
    clientRetentionRate: "N/A",
    hoursInSessionMonth: 0,
  },
  todaySchedule = [],
}: ExecutiveCoachDashboardProps) {
  const effectiveSlug = slug || "executive-coach";

  const cards = [
    {
      title: "Active C-Suite Clients",
      value: metrics.activeExecutiveClients,
      subtitle:
        metrics.clientRetentionRate && metrics.clientRetentionRate !== "N/A"
          ? `${metrics.clientRetentionRate} repeat client rate`
          : "Registered executive clients",
      icon: UserIcon,
      accent: "text-indigo-500 bg-indigo-50 dark:bg-indigo-900/30",
      href: `/admin/${effectiveSlug}/consumers`,
    },
    {
      title: "Sessions Scheduled Today",
      value: metrics.coachingSessionsToday,
      subtitle: `${metrics.hoursInSessionMonth} coaching hours this month`,
      icon: CalendarDaysIcon,
      accent: "text-blue-500 bg-blue-50 dark:bg-blue-900/30",
      href: `/admin/${effectiveSlug}/appointments`,
    },
    {
      title: "Monthly Retainer Revenue",
      value: `${currency} ${metrics.monthlyRetainerRevenue.toLocaleString()}`,
      subtitle: "Billed executive advisory retainers",
      icon: CurrencyDollarIcon,
      accent: "text-emerald-500 bg-emerald-50 dark:bg-emerald-900/30",
      href: `/admin/${effectiveSlug}/invoices`,
    },
    {
      title: "Executive Frameworks Active",
      value: metrics.activePrograms,
      subtitle: "Active packages & coaching programs",
      icon: AcademicCapIcon,
      accent: "text-purple-500 bg-purple-50 dark:bg-purple-900/30",
      href: `/admin/${effectiveSlug}/packages`,
    },
  ];

  const quickActions = [
    { label: "Schedule C-Suite Session", href: `/admin/${effectiveSlug}/appointments`, icon: PlusCircleIcon, color: "bg-indigo-600 hover:bg-indigo-700 text-white font-bold" },
    { label: "Onboard Executive Client", href: `/admin/${effectiveSlug}/consumers`, icon: UserIcon, color: "bg-emerald-600 hover:bg-emerald-700 text-white font-bold" },
    { label: "Leadership Frameworks", href: `/admin/${effectiveSlug}/packages`, icon: AcademicCapIcon, color: "bg-blue-600 hover:bg-blue-700 text-white font-bold" },
    { label: "Executive Retainers & Billing", href: `/admin/${effectiveSlug}/invoices`, icon: CurrencyDollarIcon, color: "bg-purple-600 hover:bg-purple-700 text-white font-bold" },
    { label: "Confidentiality & Agreements", href: `/admin/${effectiveSlug}/quotations`, icon: ShieldCheckIcon, color: "bg-slate-800 hover:bg-slate-900 text-white font-bold dark:bg-slate-700" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8 space-y-8 font-sans">
      {/* Header Banner */}
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 text-white shadow-xl border border-indigo-900/40">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Executive Coaching & C-Suite Leadership Advisory
              </span>
              <span className="flex items-center gap-1.5 text-xs text-indigo-300">
                <LockClosedIcon className="w-3.5 h-3.5" />
                NDA Protected Environment
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              {companyName || "Flourish Leadership Executive Coaching"}
            </h1>
            <p className="text-slate-300 text-sm md:text-base max-w-2xl">
              Confidential executive practice: CEO alignment journeys, 360-degree leadership diagnostics, retainer contracts, and executive session logs.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/appointments`}
              className="px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold transition flex items-center gap-2 shadow-lg shadow-indigo-600/30"
            >
              <CalendarDaysIcon className="w-5 h-5" />
              Session Calendar
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/consumers`}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-medium transition backdrop-blur-md border border-white/10 flex items-center gap-2"
            >
              <UserIcon className="w-5 h-5" />
              Executive Roster
            </Link>
          </div>
        </div>
      </header>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="group relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:shadow-xl transition-all hover:-translate-y-0.5"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`p-2.5 rounded-xl ${card.accent} group-hover:scale-110 transition`}>
                <card.icon className="w-6 h-6" />
              </div>
              <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-1 transition" />
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{card.title}</p>
            <p className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">{card.value}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{card.subtitle}</p>
          </Link>
        ))}
      </section>

      {/* Action Center */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <SparklesIcon className="w-5 h-5 text-indigo-500" />
          Executive Advisory Actions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {quickActions.map((action) => (
            <Link
              key={action.label}
              href={action.href}
              className={`p-4 rounded-2xl font-semibold text-sm transition flex flex-col items-center justify-center text-center gap-2 shadow-sm ${action.color}`}
            >
              <action.icon className="w-5 h-5" />
              <span>{action.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Today's Confidential Sessions */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Today&apos;s Confidential Advisory Schedule</h2>
            <Link href={`/admin/${effectiveSlug}/appointments`} className="text-xs font-bold text-indigo-600 hover:underline">
              View Complete Calendar &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {todaySchedule && todaySchedule.length > 0 ? (
              todaySchedule.map((s) => (
                <div key={s.id} className="py-3.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white text-sm">{s.executive}</p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">{s.topic}</p>
                  </div>
                  <div className="text-right">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block">{s.time}</span>
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-extrabold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                      {s.confidentiality}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No executive sessions scheduled for today.{" "}
                <Link href={`/admin/${effectiveSlug}/appointments`} className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline">
                  Schedule a session →
                </Link>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-3 shadow-sm text-xs">
          <h3 className="font-bold text-slate-900 dark:text-white text-sm">Client Engagement Standards</h3>
          <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
            All coaching notes, evaluations, and session records are scoped strictly to your practice workspace.
          </p>
          <div className="p-3.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/30 text-indigo-900 dark:text-indigo-300 space-y-1">
            <p className="font-bold">Active Practice Summary</p>
            <p className="text-[11px] text-indigo-700 dark:text-indigo-400">
              {metrics.activeExecutiveClients} active clients · {metrics.activePrograms} active frameworks
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
