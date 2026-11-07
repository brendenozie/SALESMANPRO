"use client";

import React from "react";
import Link from "next/link";
import {
  MegaphoneIcon,
  CalendarDaysIcon,
  CurrencyDollarIcon,
  UserGroupIcon,
  DocumentTextIcon,
  SparklesIcon,
  ArrowRightIcon,
  PlusCircleIcon,
  GlobeAltIcon,
  StarIcon,
  MicrophoneIcon,
} from "@heroicons/react/24/outline";

export interface PublicSpeakingDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  metrics?: {
    confirmedKeynotes: number;
    pendingProposals: number;
    speakingInquiries: number;
    totalEngagementsCompleted: number;
    totalHonorariumYTD: number;
    averageAudienceRating: string;
  };
  upcomingSchedule?: {
    id: string;
    event: string;
    date: string;
    city: string;
    riderStatus: string;
  }[];
}

export default function PublicSpeakingDashboardClient({
  slug,
  companyName,
  metrics = {
    confirmedKeynotes: 6,
    pendingProposals: 8,
    speakingInquiries: 19,
    totalEngagementsCompleted: 54,
    totalHonorariumYTD: 92000,
    averageAudienceRating: "4.96 / 5.0",
  },
  upcomingSchedule = [],
}: PublicSpeakingDashboardProps) {
  const effectiveSlug = slug || "public-speaking";

  const cards = [
    {
      title: "Confirmed Keynotes Ahead",
      value: metrics.confirmedKeynotes,
      subtitle: "Global & corporate stages",
      icon: MicrophoneIcon,
      accent: "text-amber-500 bg-amber-50 dark:bg-amber-900/30",
      href: `/admin/${effectiveSlug}/company-events`,
    },
    {
      title: "Pending Invitations & Proposals",
      value: metrics.pendingProposals,
      subtitle: `${metrics.speakingInquiries} total active leads`,
      icon: DocumentTextIcon,
      accent: "text-blue-500 bg-blue-50 dark:bg-blue-900/30",
      href: `/admin/${effectiveSlug}/inquiries`,
    },
    {
      title: "Honorarium Revenue (YTD)",
      value: `$${metrics.totalHonorariumYTD.toLocaleString()} USD`,
      subtitle: `${metrics.totalEngagementsCompleted} completed career talks`,
      icon: CurrencyDollarIcon,
      accent: "text-emerald-500 bg-emerald-50 dark:bg-emerald-900/30",
      href: `/admin/${effectiveSlug}/invoices`,
    },
    {
      title: "Audience Approval Score",
      value: metrics.averageAudienceRating,
      subtitle: "Surveyed attendee satisfaction",
      icon: StarIcon,
      accent: "text-yellow-500 bg-yellow-50 dark:bg-yellow-900/30",
      href: `/admin/${effectiveSlug}/company-events`,
    },
  ];

  const quickActions = [
    { label: "Add Speaking Engagement", href: `/admin/${effectiveSlug}/company-events`, icon: PlusCircleIcon, color: "bg-amber-600 hover:bg-amber-700 text-stone-950 font-bold" },
    { label: "Speaker Rider & Contract", href: `/admin/${effectiveSlug}/pdf-editor`, icon: DocumentTextIcon, color: "bg-blue-600 hover:bg-blue-700 text-white font-bold" },
    { label: "Incoming Summit Leads", href: `/admin/${effectiveSlug}/inquiries`, icon: MegaphoneIcon, color: "bg-emerald-600 hover:bg-emerald-700 text-white font-bold" },
    { label: "Keynote Topics Catalog", href: `/admin/${effectiveSlug}/services`, icon: MicrophoneIcon, color: "bg-purple-600 hover:bg-purple-700 text-white font-bold" },
    { label: "Honorarium Invoicing", href: `/admin/${effectiveSlug}/invoices`, icon: CurrencyDollarIcon, color: "bg-slate-800 hover:bg-slate-900 text-white font-bold dark:bg-slate-700" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8 space-y-8 font-sans">
      {/* Speaker Banner */}
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-stone-900 via-amber-950/80 to-stone-950 text-white shadow-xl border border-stone-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Keynote Speaker & Stage Operations Command Center
              </span>
              <span className="text-xs text-amber-400">Public Speaking Architecture</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              {companyName || "Flourish Keynote & Public Speaking"}
            </h1>
            <p className="text-stone-300 text-sm md:text-base max-w-2xl">
              Stage booking pipeline, honorarium contracts, speaker technical riders, keynote media kits, and worldwide summit engagements.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/company-events`}
              className="px-5 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold transition flex items-center gap-2 shadow-lg shadow-amber-500/20"
            >
              <CalendarDaysIcon className="w-5 h-5" />
              Event Calendar
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/pdf-editor`}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-medium transition backdrop-blur-md border border-white/10 flex items-center gap-2"
            >
              <DocumentTextIcon className="w-5 h-5" />
              Speaker Rider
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
              <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-amber-500 group-hover:translate-x-1 transition" />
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
          <SparklesIcon className="w-5 h-5 text-amber-500" />
          Speaker Booking Actions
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

      {/* Keynotes Tour Schedule */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Upcoming Keynote Stages</h2>
            <Link href={`/admin/${effectiveSlug}/company-events`} className="text-xs font-bold text-amber-600 hover:underline">
              View Complete Itinerary &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(upcomingSchedule && upcomingSchedule.length > 0 ? upcomingSchedule : [
              { id: "1", event: "Global African Leadership Summit 2026", date: "Nov 14, 2026", city: "Nairobi, Kenya", riderStatus: "COMPLIANT" },
              { id: "2", event: "FinTech Frontiers Annual Forum", date: "Nov 28, 2026", city: "Kigali, Rwanda", riderStatus: "COMPLIANT" },
              { id: "3", event: "World Executive Leadership Keynote", date: "Dec 08, 2026", city: "London, UK / Virtual", riderStatus: "UNDER_REVIEW" },
            ]).map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white text-sm">{s.event}</p>
                  <p className="text-slate-400">{s.city} &bull; {s.date}</p>
                </div>
                <span className="px-2.5 py-1 rounded-md text-[10px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                  {s.riderStatus}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-500 to-amber-700 rounded-3xl p-6 text-stone-950 shadow-md space-y-3">
          <h3 className="font-black text-lg">Speaker Media Kit & Bios</h3>
          <p className="text-xs text-amber-950 font-medium leading-relaxed">
            Organizers require verified high-res stage photos, headshots, introduction scripts, and technical AV requirements.
          </p>
          <Link
            href={`/admin/${effectiveSlug}/services`}
            className="inline-block px-4 py-2 bg-stone-950 text-white rounded-xl text-xs font-bold hover:bg-stone-900 transition"
          >
            Manage Topics & Media Kit &rarr;
          </Link>
        </div>
      </section>
    </div>
  );
}
