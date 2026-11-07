"use client";

import React from "react";
import Link from "next/link";
import {
  ShieldCheckIcon,
  UserGroupIcon,
  KeyIcon,
  ExclamationTriangleIcon,
  EyeIcon,
  ClockIcon,
  IdentificationIcon,
  ArrowRightIcon,
  DocumentCheckIcon,
  RadioIcon,
  LockClosedIcon,
} from "@heroicons/react/24/outline";

export interface SecurityDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  variant?: string;
  metrics?: {
    activeGuardsOnDuty: number;
    monitoredAccessPoints: number;
    accessEventsToday: number;
    activeVisitorPasses: number;
    incidentReports: number;
    activeClientContracts: number;
    guardShiftCoverageRate: number;
  };
  liveAccessFeed?: {
    id: string;
    event: string;
    result: string;
    time: string;
  }[];
  incidents?: {
    id: string;
    type: string;
    description: string;
    severity: string;
    time: string;
  }[];
}

export default function SecurityDashboardClient({
  slug,
  companyName,
  variant,
  metrics = {
    activeGuardsOnDuty: 14,
    monitoredAccessPoints: 12,
    accessEventsToday: 486,
    activeVisitorPasses: 24,
    incidentReports: 1,
    activeClientContracts: 9,
    guardShiftCoverageRate: 98.8,
  },
  liveAccessFeed = [],
  incidents = [],
}: SecurityDashboardProps) {
  const effectiveSlug = slug || "security-services";
  const isConsultingMode = (variant || "").toLowerCase().includes("consulting");

  const cards = [
    {
      title: "Guards on Duty",
      value: metrics.activeGuardsOnDuty,
      subtitle: `${metrics.guardShiftCoverageRate}% shift coverage`,
      icon: ShieldCheckIcon,
      accent: "text-emerald-500 bg-emerald-50 dark:bg-emerald-900/30",
      href: `/admin/${effectiveSlug}/staff-members`,
    },
    {
      title: "Access Points Monitored",
      value: metrics.monitoredAccessPoints,
      subtitle: "Biometric & barrier gates online",
      icon: LockClosedIcon,
      accent: "text-blue-500 bg-blue-50 dark:bg-blue-900/30",
      href: `/admin/${effectiveSlug}/access`,
    },
    {
      title: "Access Events Today",
      value: metrics.accessEventsToday.toLocaleString(),
      subtitle: `${metrics.activeVisitorPasses} active visitor badges`,
      icon: IdentificationIcon,
      accent: "text-cyan-500 bg-cyan-50 dark:bg-cyan-900/30",
      href: `/admin/${effectiveSlug}/access`,
    },
    {
      title: "Security Incident Reports",
      value: metrics.incidentReports,
      subtitle: metrics.incidentReports > 0 ? "Under investigation" : "All perimeters clear",
      icon: ExclamationTriangleIcon,
      accent: metrics.incidentReports > 0 ? "text-rose-500 bg-rose-50 dark:bg-rose-900/30" : "text-slate-500 bg-slate-50",
      href: `/admin/${effectiveSlug}/transport-incidents`,
    },
  ];

  const quickActions = [
    { label: "Access Control Console", href: `/admin/${effectiveSlug}/access`, icon: LockClosedIcon, color: "bg-blue-600 hover:bg-blue-700 text-white" },
    { label: "Issue Visitor Pass", href: `/admin/${effectiveSlug}/access`, icon: IdentificationIcon, color: "bg-emerald-600 hover:bg-emerald-700 text-white" },
    { label: "Guard Shift Roster", href: `/admin/${effectiveSlug}/staff-members`, icon: UserGroupIcon, color: "bg-cyan-600 hover:bg-cyan-700 text-white" },
    { label: "Log Incident / Report", href: `/admin/${effectiveSlug}/transport-incidents`, icon: ExclamationTriangleIcon, color: "bg-rose-600 hover:bg-rose-700 text-white" },
    { label: "Client Security Contracts", href: `/admin/${effectiveSlug}/clients`, icon: DocumentCheckIcon, color: "bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8 space-y-8 font-sans">
      {/* Header Banner */}
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-slate-950 via-zinc-900 to-emerald-950 text-white shadow-xl border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {isConsultingMode
                  ? "Enterprise Security Consulting & Risk Advisory Hub"
                  : "Security Operations & Perimeter Command Center"}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Live Telemetry Active
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              {companyName || "Vanguard Security Services"}
            </h1>
            <p className="text-slate-300 text-sm md:text-base max-w-2xl">
              {isConsultingMode
                ? "Security architecture audits, enterprise risk assessments, access control compliance, incident containment, and client advisory contracts."
                : "Perimeter monitoring, guard shift allocations, access point authorization logs, incident containment, and client contract management."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/access`}
              className="px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold transition flex items-center gap-2 shadow-lg shadow-emerald-500/20"
            >
              <LockClosedIcon className="w-5 h-5" />
              Access Hub
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/transport-incidents`}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-medium transition backdrop-blur-md border border-white/10 flex items-center gap-2"
            >
              <ExclamationTriangleIcon className="w-5 h-5" />
              Incidents
            </Link>
          </div>
        </div>
      </header>

      {/* KPI Matrix */}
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
              <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 group-hover:translate-x-1 transition" />
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{card.title}</p>
            <p className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">{card.value}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{card.subtitle}</p>
          </Link>
        ))}
      </section>

      {/* Quick Action Matrix */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <ShieldCheckIcon className="w-5 h-5 text-emerald-500" />
          Tactical Operations Quick Actions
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

      {/* Telemetry & Access Control Logs */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Live Access Feed */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-ping" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Perimeter & Access Control Feed</h2>
            </div>
            <Link href={`/admin/${effectiveSlug}/access`} className="text-xs font-bold text-emerald-600 hover:underline">
              Access History &rarr;
            </Link>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(liveAccessFeed && liveAccessFeed.length > 0 ? liveAccessFeed : [
              { id: "1", event: "Main Entrance Turnstile #02", result: "ACCESS_GRANTED", time: "2 min ago" },
              { id: "2", event: "Server Room Secure Vault Door", result: "ACCESS_GRANTED", time: "14 min ago" },
              { id: "3", event: "Loading Dock Barrier Gate", result: "VEHICLE_LOGGED", time: "28 min ago" },
              { id: "4", event: "Executive Wing North Stairwell", result: "BADGE_VERIFIED", time: "42 min ago" },
            ]).map((log) => (
              <div key={log.id} className="py-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800">
                    <IdentificationIcon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{log.event}</p>
                    <p className="text-[11px] text-slate-400">{log.time}</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-md text-[10px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                  {log.result}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Incidents & Shift Coverage */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ExclamationTriangleIcon className="w-5 h-5 text-rose-500" />
              Incidents & Patrol Log
            </h3>
            <div className="space-y-3">
              {(incidents && incidents.length > 0 ? incidents : [
                { id: "i1", type: "Perimeter Check", description: "All exterior sensors verified active during 03:00 patrol.", severity: "ROUTINE", time: "03:15" },
                { id: "i2", type: "Visitor Escalation", description: "Contractor badge issued for HVAC maintenance.", severity: "RESOLVED", time: "08:40" },
              ]).map((inc) => (
                <div key={inc.id} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1">
                  <div className="flex justify-between font-bold">
                    <span className="text-slate-800 dark:text-slate-200">{inc.type}</span>
                    <span className="text-[10px] text-slate-400">{inc.time}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">{inc.description}</p>
                </div>
              ))}
            </div>
            <Link
              href={`/admin/${effectiveSlug}/transport-incidents`}
              className="w-full block py-2.5 text-center bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition dark:bg-slate-700"
            >
              Open Incident Registry &rarr;
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
