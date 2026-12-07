"use client";

import React from "react";
import Link from "next/link";
import {
  MegaphoneIcon,
  CalendarDaysIcon,
  CurrencyDollarIcon,
  UserGroupIcon,
  DocumentTextIcon,
  ArrowRightIcon,
  PlusCircleIcon,
  StarIcon,
  MicrophoneIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  CubeIcon,
  ChatBubbleLeftRightIcon,
  BanknotesIcon,
  ChartBarIcon,
} from "@heroicons/react/24/outline";

export interface PublicSpeakingDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  currency?: string;
  metrics?: {
    totalEngagements: number;
    upcomingEngagements: number;
    completedEngagements: number;
    cancelledEngagements: number;
    draftEngagements: number;
    pendingBookingRequests: number;
    confirmedKeynotes: number;
    pendingProposals: number;
    acceptedProposals: number;
    speakingInquiries: number;
    newInquiriesCount: number;
    activeLeadsCount: number;
    totalClients: number;
    repeatClientsCount: number;
    totalServicesCount: number;
    totalPackagesCount: number;
    totalHonorariumYTD: number;
    totalInvoicedAmount: number;
    totalOutstandingBalance: number;
    paidInvoicesCount: number;
    unpaidInvoicesCount: number;
    overdueInvoicesCount: number;
    averageEngagementValue: number;
    averageAudienceRating: string | null;
    totalReviewsCount: number;
    approvedReviewsCount: number;
    pendingReviewsCount: number;
    scheduleConflictsCount: number;
    incompleteEventsCount: number;
  };
  revenueTrend?: {
    key: string;
    label: string;
    revenue: number;
    engagements: number;
  }[];
  upcomingSchedule?: {
    id: string;
    event: string;
    date: string;
    city: string;
    eventType?: string;
    status: string;
    hasMissingDetails?: boolean;
    price?: number | null;
  }[];
  upcomingBookings?: {
    id: string;
    customerName: string;
    serviceName: string;
    date: string;
    startTime: string;
    status: string;
    paymentStatus?: string;
    amount: number;
  }[];
  recentInquiries?: {
    id: string;
    clientName: string;
    clientEmail: string;
    message: string;
    status: string;
    receivedAt: string;
  }[];
  unpaidInvoices?: {
    id: string;
    invoiceNumber: string;
    customerName: string;
    amountDue: number;
    status: string;
    dueDate: string;
  }[];
  recentPayments?: {
    id: string;
    amount: number;
    status: string;
    method: string;
    date: string;
  }[];
  recentClients?: {
    id: string;
    name: string;
    email: string;
    joinedAt: string;
  }[];
  serviceCategories?: {
    name: string;
    count: number;
  }[];
  recentReviews?: {
    id: string;
    authorName: string;
    authorTitle: string;
    quote: string;
    rating: number;
    status: string;
  }[];
}

const DEFAULT_METRICS: NonNullable<PublicSpeakingDashboardProps["metrics"]> = {
  totalEngagements: 0,
  upcomingEngagements: 0,
  completedEngagements: 0,
  cancelledEngagements: 0,
  draftEngagements: 0,
  pendingBookingRequests: 0,
  confirmedKeynotes: 0,
  pendingProposals: 0,
  acceptedProposals: 0,
  speakingInquiries: 0,
  newInquiriesCount: 0,
  activeLeadsCount: 0,
  totalClients: 0,
  repeatClientsCount: 0,
  totalServicesCount: 0,
  totalPackagesCount: 0,
  totalHonorariumYTD: 0,
  totalInvoicedAmount: 0,
  totalOutstandingBalance: 0,
  paidInvoicesCount: 0,
  unpaidInvoicesCount: 0,
  overdueInvoicesCount: 0,
  averageEngagementValue: 0,
  averageAudienceRating: null,
  totalReviewsCount: 0,
  approvedReviewsCount: 0,
  pendingReviewsCount: 0,
  scheduleConflictsCount: 0,
  incompleteEventsCount: 0,
};

function statusBadgeClass(status: string): string {
  const s = (status || "").toUpperCase();
  if (["COMPLETED", "PAID", "APPROVED", "CONFIRMED", "ACCEPTED"].includes(s)) {
    return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300";
  }
  if (["PENDING", "DRAFT", "SENT", "NEW", "PARTIAL", "SCHEDULED"].includes(s)) {
    return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300";
  }
  if (["OVERDUE", "CANCELLED", "REJECTED", "POSTPONED", "HIDDEN"].includes(s)) {
    return "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300";
  }
  return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

export default function PublicSpeakingDashboardClient({
  slug,
  companyName,
  currency = "KES",
  metrics: incomingMetrics,
  revenueTrend = [],
  upcomingSchedule = [],
  upcomingBookings = [],
  recentInquiries = [],
  unpaidInvoices = [],
  recentPayments = [],
  recentClients = [],
  serviceCategories = [],
  recentReviews = [],
}: PublicSpeakingDashboardProps) {
  const effectiveSlug = slug || "public-speaking";
  const m = { ...DEFAULT_METRICS, ...(incomingMetrics || {}) };

  const formatMoney = (amount: number) =>
    `${currency} ${Math.round(Number(amount || 0)).toLocaleString()}`;

  // Action items requiring administrator attention
  const actionItems = [
    m.newInquiriesCount > 0 && {
      label: `${m.newInquiriesCount} new speaking ${m.newInquiriesCount === 1 ? "inquiry" : "inquiries"} awaiting review`,
      href: `/admin/${effectiveSlug}/inquiries`,
      severity: "amber" as const,
    },
    m.pendingBookingRequests > 0 && {
      label: `${m.pendingBookingRequests} pending booking ${m.pendingBookingRequests === 1 ? "request" : "requests"}`,
      href: `/admin/${effectiveSlug}/appointments`,
      severity: "amber" as const,
    },
    m.overdueInvoicesCount > 0 && {
      label: `${m.overdueInvoicesCount} overdue ${m.overdueInvoicesCount === 1 ? "invoice" : "invoices"} (${formatMoney(m.totalOutstandingBalance)} outstanding)`,
      href: `/admin/${effectiveSlug}/invoices`,
      severity: "rose" as const,
    },
    m.unpaidInvoicesCount > 0 &&
      m.overdueInvoicesCount === 0 && {
        label: `${m.unpaidInvoicesCount} unpaid ${m.unpaidInvoicesCount === 1 ? "invoice" : "invoices"} (${formatMoney(m.totalOutstandingBalance)})`,
        href: `/admin/${effectiveSlug}/invoices`,
        severity: "amber" as const,
      },
    m.scheduleConflictsCount > 0 && {
      label: `${m.scheduleConflictsCount} same-day schedule ${m.scheduleConflictsCount === 1 ? "conflict" : "conflicts"} detected`,
      href: `/admin/${effectiveSlug}/manage-events`,
      severity: "rose" as const,
    },
    m.incompleteEventsCount > 0 && {
      label: `${m.incompleteEventsCount} upcoming ${m.incompleteEventsCount === 1 ? "engagement" : "engagements"} missing venue or organizer contact`,
      href: `/admin/${effectiveSlug}/manage-events`,
      severity: "amber" as const,
    },
    m.pendingProposals > 0 && {
      label: `${m.pendingProposals} draft or sent ${m.pendingProposals === 1 ? "proposal" : "proposals"} awaiting response`,
      href: `/admin/${effectiveSlug}/quotations`,
      severity: "blue" as const,
    },
    m.pendingReviewsCount > 0 && {
      label: `${m.pendingReviewsCount} client ${m.pendingReviewsCount === 1 ? "review" : "reviews"} pending approval`,
      href: `/admin/${effectiveSlug}/reviews`,
      severity: "blue" as const,
    },
  ].filter(Boolean) as { label: string; href: string; severity: "amber" | "rose" | "blue" }[];

  const kpiCards = [
    {
      title: "Upcoming Engagements",
      value: m.upcomingEngagements,
      subtitle: `${m.confirmedKeynotes} stage events • ${m.completedEngagements} completed`,
      icon: MicrophoneIcon,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30",
      href: `/admin/${effectiveSlug}/manage-events`,
    },
    {
      title: "Requests & Proposals",
      value: m.pendingBookingRequests + m.pendingProposals,
      subtitle: `${m.newInquiriesCount} new inquiries • ${m.pendingProposals} open proposals`,
      icon: DocumentTextIcon,
      accent: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30",
      href: `/admin/${effectiveSlug}/inquiries`,
    },
    {
      title: "Honorarium Earned (YTD)",
      value: formatMoney(m.totalHonorariumYTD),
      subtitle:
        m.totalOutstandingBalance > 0
          ? `${formatMoney(m.totalOutstandingBalance)} outstanding`
          : `Avg value: ${formatMoney(m.averageEngagementValue)}`,
      icon: CurrencyDollarIcon,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30",
      href: `/admin/${effectiveSlug}/invoices`,
    },
    {
      title: "Clients & Organizers",
      value: m.totalClients,
      subtitle: `${m.repeatClientsCount} repeat • ${m.activeLeadsCount} active leads`,
      icon: UserGroupIcon,
      accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30",
      href: `/admin/${effectiveSlug}/consumers`,
    },
  ];

  const quickActions = [
    {
      label: "New Speaking Event",
      href: `/admin/${effectiveSlug}/manage-events`,
      icon: PlusCircleIcon,
      color: "bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold",
    },
    {
      label: "Review Inquiries",
      href: `/admin/${effectiveSlug}/inquiries`,
      icon: MegaphoneIcon,
      color: "bg-blue-600 hover:bg-blue-700 text-white font-semibold",
    },
    {
      label: "Create Proposal",
      href: `/admin/${effectiveSlug}/quotations`,
      icon: DocumentTextIcon,
      color: "bg-indigo-600 hover:bg-indigo-700 text-white font-semibold",
    },
    {
      label: "Manage Invoices",
      href: `/admin/${effectiveSlug}/invoices`,
      icon: BanknotesIcon,
      color: "bg-emerald-600 hover:bg-emerald-700 text-white font-semibold",
    },
    {
      label: "Topics & Services",
      href: `/admin/${effectiveSlug}/services`,
      icon: MicrophoneIcon,
      color: "bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-semibold",
    },
  ];

  const maxTrendRevenue = Math.max(...revenueTrend.map((b) => b.revenue), 1);
  const hasTrendData = revenueTrend.some((b) => b.revenue > 0 || b.engagements > 0);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 md:p-8 space-y-6 font-sans transition-colors">
      {/* Header Banner */}
      <header className="rounded-2xl p-6 md:p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                Public Speaking Operations
              </span>
              {m.averageAudienceRating && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                  <StarIcon className="w-3.5 h-3.5" />
                  {m.averageAudienceRating} ({m.totalReviewsCount} reviews)
                </span>
              )}
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {companyName || "Public Speaking Command Center"}
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-sm max-w-2xl">
              Monitor upcoming speaking engagements, booking requests, client relationships, honorarium billing, and audience feedback from one workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/manage-events`}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold text-sm transition flex items-center gap-2 shadow-sm"
            >
              <CalendarDaysIcon className="w-4 h-4" />
              Speaking Events
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/appointments`}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-sm transition border border-slate-200 dark:border-slate-700 flex items-center gap-2"
            >
              <ClockIcon className="w-4 h-4" />
              Consultations
            </Link>
          </div>
        </div>
      </header>

      {/* Action Items & Alerts */}
      {actionItems.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
              <ExclamationTriangleIcon className="w-4 h-4 text-amber-500" />
              Needs Your Attention ({actionItems.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {actionItems.map((item, idx) => {
              const badgeStyles =
                item.severity === "rose"
                  ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/40"
                  : item.severity === "blue"
                  ? "bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/60 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/40"
                  : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40";
              return (
                <Link
                  key={idx}
                  href={item.href}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition ${badgeStyles}`}
                >
                  <span className="truncate pr-2">{item.label}</span>
                  <ArrowRightIcon className="w-3.5 h-3.5 shrink-0" />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Primary KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:shadow-md transition-all"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`p-2.5 rounded-xl ${card.accent}`}>
                <card.icon className="w-5 h-5" />
              </div>
              <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-amber-500 group-hover:translate-x-0.5 transition" />
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {card.title}
            </p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
              {card.value}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
              {card.subtitle}
            </p>
          </Link>
        ))}
      </section>

      {/* Quick Actions */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3">
          Quick Operations
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {quickActions.map((action) => (
            <Link
              key={action.label}
              href={action.href}
              className={`px-4 py-3 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-sm ${action.color}`}
            >
              <action.icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{action.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Bookings & Inquiries Row */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upcoming Speaking Engagements */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Upcoming Speaking Engagements
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {m.totalEngagements} total recorded &bull; {m.cancelledEngagements} cancelled/postponed
              </p>
            </div>
            <Link
              href={`/admin/${effectiveSlug}/manage-events`}
              className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline"
            >
              Manage All &rarr;
            </Link>
          </div>

          {upcomingSchedule.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingSchedule.map((s) => (
                <div
                  key={s.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-slate-900 dark:text-white text-sm truncate">
                        {s.event}
                      </p>
                      {s.hasMissingDetails && (
                        <span
                          title="Missing venue/link or organizer contact"
                          className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                        >
                          Incomplete
                        </span>
                      )}
                    </div>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {s.city} &bull; {s.date}
                      {s.price ? ` • ${formatMoney(s.price)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {s.eventType && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {s.eventType}
                      </span>
                    )}
                    <span
                      className={`px-2.5 py-0.5 rounded text-[10px] font-bold uppercase ${statusBadgeClass(
                        s.status
                      )}`}
                    >
                      {s.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
              <CalendarDaysIcon className="w-8 h-8 mx-auto text-slate-400" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No upcoming speaking engagements scheduled
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add a keynote, workshop, or conference appearance to track your itinerary.
              </p>
              <Link
                href={`/admin/${effectiveSlug}/manage-events`}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline pt-1"
              >
                Schedule Speaking Event &rarr;
              </Link>
            </div>
          )}
        </div>

        {/* Recent Inquiries & Requests */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ChatBubbleLeftRightIcon className="w-4 h-4 text-blue-500" />
              Recent Inquiries
            </h2>
            <Link
              href={`/admin/${effectiveSlug}/inquiries`}
              className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
            >
              View All ({m.speakingInquiries}) &rarr;
            </Link>
          </div>

          {recentInquiries.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentInquiries.map((inq) => (
                <div key={inq.id} className="py-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white truncate">
                      {inq.clientName}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${statusBadgeClass(
                        inq.status
                      )}`}
                    >
                      {inq.status}
                    </span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 line-clamp-2">
                    {inq.message}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No inquiries yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Incoming speaking requests from your storefront will appear here.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Financials & Performance Row */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 6-Month Revenue & Engagement Trend */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ChartBarIcon className="w-4 h-4 text-emerald-500" />
                6-Month Performance Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Completed payments &amp; scheduled speaking engagements
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Invoiced:{" "}
                <strong className="text-slate-900 dark:text-white">
                  {formatMoney(m.totalInvoicedAmount)}
                </strong>
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                Paid Invoices:{" "}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {m.paidInvoicesCount}
                </strong>
              </span>
            </div>
          </div>

          {hasTrendData ? (
            <div className="grid grid-cols-6 gap-3 pt-4 items-end h-44">
              {revenueTrend.map((b) => {
                const heightPct = Math.max(8, Math.round((b.revenue / maxTrendRevenue) * 100));
                return (
                  <div key={b.key} className="flex flex-col items-center h-full justify-end gap-1.5">
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      {b.revenue > 0 ? formatMoney(b.revenue) : `${b.engagements} ev`}
                    </span>
                    <div className="w-full max-w-[44px] bg-slate-100 dark:bg-slate-800 rounded-t-lg h-28 flex items-end overflow-hidden">
                      <div
                        className="w-full bg-emerald-500 dark:bg-emerald-500/80 rounded-t-lg transition-all"
                        style={{ height: `${b.revenue > 0 ? heightPct : b.engagements > 0 ? 15 : 4}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {b.label}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No payment or engagement history in the last 6 months
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Revenue trends will populate automatically as invoices are paid and events are recorded.
              </p>
            </div>
          )}
        </div>

        {/* Outstanding Invoices & Recent Payments */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Billing &amp; Balances
            </h2>
            <Link
              href={`/admin/${effectiveSlug}/invoices`}
              className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Invoices &rarr;
            </Link>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Outstanding Balance
              </p>
              <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                {formatMoney(m.totalOutstandingBalance)}
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {m.unpaidInvoicesCount} unpaid
            </span>
          </div>

          {unpaidInvoices.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {unpaidInvoices.map((inv) => (
                <div key={inv.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">
                      {inv.customerName}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      #{inv.invoiceNumber} &bull; Due {inv.dueDate || "—"}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-slate-900 dark:text-white">
                      {formatMoney(inv.amountDue)}
                    </p>
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${statusBadgeClass(
                        inv.status
                      )}`}
                    >
                      {inv.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : recentPayments.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentPayments.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{p.method}</p>
                    <p className="text-slate-500 dark:text-slate-400">{p.date}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-emerald-600 dark:text-emerald-400">
                      {formatMoney(p.amount)}
                    </p>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${statusBadgeClass(p.status)}`}>
                      {p.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              <CheckCircleIcon className="w-6 h-6 mx-auto text-emerald-500 mb-1" />
              No unpaid invoices or pending balances.
            </div>
          )}
        </div>
      </section>

      {/* Clients, Services & Reviews Row */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Consultation Bookings & Clients */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Clients &amp; Consultations
            </h2>
            <Link
              href={`/admin/${effectiveSlug}/consumers`}
              className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              All Clients &rarr;
            </Link>
          </div>
          {upcomingBookings.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingBookings.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">
                      {b.customerName}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 truncate">
                      {b.serviceName} &bull; {b.date}
                    </p>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusBadgeClass(b.status)}`}>
                    {b.status}
                  </span>
                </div>
              ))}
            </div>
          ) : recentClients.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentClients.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{c.name}</p>
                    <p className="text-slate-500 dark:text-slate-400 truncate">{c.email || "No email"}</p>
                  </div>
                  <span className="text-slate-400 shrink-0">{c.joinedAt}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              No client bookings or registrations yet.
            </div>
          )}
        </div>

        {/* Services & Packages Catalog */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CubeIcon className="w-4 h-4 text-purple-500" />
              Services &amp; Packages
            </h2>
            <Link
              href={`/admin/${effectiveSlug}/services`}
              className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline"
            >
              Manage &rarr;
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <Link
              href={`/admin/${effectiveSlug}/services`}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 hover:border-purple-400 transition"
            >
              <p className="text-xl font-extrabold text-slate-900 dark:text-white">
                {m.totalServicesCount}
              </p>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Topics &amp; Services
              </p>
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/packages`}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 hover:border-purple-400 transition"
            >
              <p className="text-xl font-extrabold text-slate-900 dark:text-white">
                {m.totalPackagesCount}
              </p>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Speaking Packages
              </p>
            </Link>
          </div>
          {serviceCategories.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {serviceCategories.slice(0, 6).map((cat) => (
                <span
                  key={cat.name}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  {cat.name} ({cat.count})
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add keynote topics, workshops, or coaching packages to publish on your storefront.
            </p>
          )}
        </div>

        {/* Reviews & Reputation */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <StarIcon className="w-4 h-4 text-amber-500" />
              Reviews &amp; Reputation
            </h2>
            <Link
              href={`/admin/${effectiveSlug}/reviews`}
              className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline"
            >
              Moderate ({m.totalReviewsCount}) &rarr;
            </Link>
          </div>
          {recentReviews.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentReviews.map((r) => (
                <div key={r.id} className="py-2.5 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {r.authorName}
                    </span>
                    <span className="text-amber-500 font-bold">
                      {"★".repeat(Math.min(5, Math.max(1, r.rating)))}
                    </span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 line-clamp-2 italic">
                    &ldquo;{r.quote}&rdquo;
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5">
              <p className="font-semibold text-slate-700 dark:text-slate-300">
                No testimonials collected yet
              </p>
              <Link
                href={`/admin/${effectiveSlug}/reviews`}
                className="inline-block font-bold text-amber-600 dark:text-amber-400 hover:underline"
              >
                Add Client Testimonial &rarr;
              </Link>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
