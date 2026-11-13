"use client";

import React from "react";
import Link from "next/link";
import {
  SparklesIcon,
  TagIcon,
  TruckIcon,
  ClockIcon,
  CurrencyDollarIcon,
  CheckCircleIcon,
  ArrowRightIcon,
  PlusCircleIcon,
  QrCodeIcon,
  InboxArrowDownIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";

export interface DrycleaningDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  metrics?: {
    newIntakeToday: number;
    inProcessing: number;
    readyForCollection: number;
    dispatchedOrDone: number;
    delayedAlerts: number;
    monthRevenue: number;
  };
  pipeline?: {
    step: string;
    count: number;
  }[];
  recentOrders?: {
    id: string;
    ticket: string;
    customer: string;
    status: string;
    amount: number;
    received: string;
  }[];
}

export default function DrycleaningDashboardClient({
  slug,
  companyName,
  metrics = {
    newIntakeToday: 0,
    inProcessing: 0,
    readyForCollection: 0,
    dispatchedOrDone: 0,
    delayedAlerts: 0,
    monthRevenue: 0,
  },
  pipeline = [
    { step: "Inspection & Tagging", count: 0 },
    { step: "Delicate Wash & Dry Clean", count: 0 },
    { step: "Steam Press & Finishing", count: 0 },
    { step: "Ready on Hanger Rack", count: 0 },
  ],
  recentOrders = [],
}: DrycleaningDashboardProps) {
  const effectiveSlug = slug || "drycleaning";

  const cards = [
    {
      title: "Today's Intake",
      value: metrics.newIntakeToday,
      subtitle: "Garments tagged today",
      icon: InboxArrowDownIcon,
      accent: "text-cyan-500 bg-cyan-50 dark:bg-cyan-900/30",
      href: `/admin/${effectiveSlug}/job-cards`,
    },
    {
      title: "In Cleaning / Pressing",
      value: metrics.inProcessing,
      subtitle: "Active drum & steam cycles",
      icon: ArrowPathIcon,
      accent: "text-amber-500 bg-amber-50 dark:bg-amber-900/30",
      href: `/admin/${effectiveSlug}/job-cards`,
    },
    {
      title: "Ready for Collection",
      value: metrics.readyForCollection,
      subtitle: "Hanger racks & bag packs",
      icon: SparklesIcon,
      accent: "text-emerald-500 bg-emerald-50 dark:bg-emerald-900/30",
      href: `/admin/${effectiveSlug}/job-cards`,
    },
    {
      title: "Monthly Fabric Revenue",
      value: `KES ${metrics.monthRevenue.toLocaleString()}`,
      subtitle: "Commercial & retail laundry",
      icon: CurrencyDollarIcon,
      accent: "text-purple-500 bg-purple-50 dark:bg-purple-900/30",
      href: `/admin/${effectiveSlug}/service-pos`,
    },
  ];

  const quickActions = [
    { label: "New Garment Intake", href: `/admin/${effectiveSlug}/job-cards`, icon: PlusCircleIcon, color: "bg-cyan-600 hover:bg-cyan-700 text-white" },
    { label: "Laundry POS Register", href: `/admin/${effectiveSlug}/service-pos`, icon: TagIcon, color: "bg-emerald-600 hover:bg-emerald-700 text-white" },
    { label: "Customer Garment Pickup", href: `/admin/${effectiveSlug}/job-cards`, icon: SparklesIcon, color: "bg-amber-600 hover:bg-amber-700 text-white" },
    { label: "Dispatch Route Delivery", href: `/admin/${effectiveSlug}/deliveries`, icon: TruckIcon, color: "bg-purple-600 hover:bg-purple-700 text-white" },
    { label: "Barcode & Tag Scanner", href: `/admin/${effectiveSlug}/job-cards`, icon: QrCodeIcon, color: "bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8 space-y-8 font-sans">
      {/* Header Banner */}
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-teal-950 via-cyan-950 to-slate-950 text-white shadow-xl border border-teal-900/60">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                Garment Care & Dry Cleaning Command Center
              </span>
              <span className="flex items-center gap-1.5 text-xs text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Press Lines Operating
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              {companyName || "Pristine Garment Care & Dry Cleaning"}
            </h1>
            <p className="text-cyan-200 text-sm md:text-base max-w-2xl">
              Real-time garment intake, barcode rack tracking, delicate fabric wash cycles, steam press workflows, and home dispatch.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/service-pos`}
              className="px-5 py-3 rounded-2xl bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold transition flex items-center gap-2 shadow-lg shadow-cyan-500/20"
            >
              <TagIcon className="w-5 h-5" />
              Laundry POS
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/deliveries`}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-medium transition backdrop-blur-md border border-white/10 flex items-center gap-2"
            >
              <TruckIcon className="w-5 h-5" />
              Deliveries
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
              <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-cyan-500 group-hover:translate-x-1 transition" />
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
          <SparklesIcon className="w-5 h-5 text-cyan-500" />
          Garment Operations Fast Actions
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

      {/* Operational Pipeline & Order Tickets */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Garment Workflow Pipeline */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Active Textile Pipeline Stages</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {pipeline.map((p, i) => (
              <div key={i} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold text-cyan-600 dark:text-cyan-400 uppercase tracking-widest block">
                    Stage {i + 1}
                  </span>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5">{p.step}</p>
                </div>
                <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 font-extrabold text-lg text-slate-900 dark:text-white shadow-sm border border-slate-200 dark:border-slate-800">
                  {p.count}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Recent Garment Intake Tickets</h3>
            {recentOrders && recentOrders.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentOrders.map((o) => (
                  <div key={o.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <span className="font-extrabold text-cyan-600 dark:text-cyan-400">{o.ticket}</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">{o.customer}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-slate-400">{o.received}</span>
                      <span className="font-bold text-emerald-600">KES {o.amount.toLocaleString()}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold">{o.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Live order tickets ready for next customer intake.</p>
            )}
          </div>
        </div>

        {/* Dispatch & Delivery Banner */}
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-cyan-600 to-teal-800 rounded-3xl p-6 text-white shadow-lg space-y-4">
            <h3 className="font-extrabold text-xl">Doorstep Laundry Dispatch</h3>
            <p className="text-xs text-cyan-100 leading-relaxed">
              Track courier routes, delivery bags, and completed collections directly from the deliveries dashboard.
            </p>
            <Link
              href={`/admin/${effectiveSlug}/deliveries`}
              className="inline-block px-5 py-2.5 bg-white text-slate-950 font-bold rounded-xl text-xs hover:bg-cyan-50 transition shadow-md"
            >
              Open Dispatch Manager &rarr;
            </Link>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 text-xs space-y-3">
            <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">Quality Guarantee Standards</h4>
            <ul className="space-y-2 text-slate-600 dark:text-slate-400">
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                Button protection & cuff inspection
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                Eco-friendly non-toxic perchloroethylene alternatives
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                Antistatic dust-proof garment bags
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
