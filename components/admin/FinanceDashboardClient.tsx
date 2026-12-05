"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  BriefcaseIcon,
  UserGroupIcon,
  CurrencyDollarIcon,
  CalendarDaysIcon,
  ScaleIcon,
  ClockIcon,
  ChartBarIcon,
  ChartPieIcon,
  BanknotesIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  ArrowRightIcon,
  ShieldCheckIcon,
  DocumentCheckIcon,
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon,
} from "@heroicons/react/24/outline";

/* ----------------------------------
   TYPES
---------------------------------- */

interface Task {
  id: string;
  name: string;
  dueDate: string;
  dueTime: string;
}

interface RecentInvoice {
  id: string;
  invoiceNumber: string;
  customerName: string;
  amount: number;
  amountDue: number;
  currency: string;
  dueDate: string;
  status: string;
}

interface FinanceLegalDashboardData {
  currency?: string;
  companyName?: string;
  metrics: {
    totalClients: number;
    activeContracts: number;
    contractsAwaitingApproval?: number;
    contractsExpiringSoon?: number;
    pendingInvoices: number;
    overdueInvoices?: number;
    overdueInvoicesAmount?: number;
    revenueThisMonth: number;
    scheduledMeetings: number;
    outstandingReceivables?: number;
    outstandingPayables?: number;
    unpaidBillsCount?: number;
    expensesThisMonth?: number;
    netCashPositionThisMonth?: number;
    pendingExpenses?: number;
    activeCases?: number;
    totalDocuments?: number;
    overdueCompliance?: number;
    pendingCompliance?: number;
    unreconciledBankLines?: number;
    totalTrustLiability?: number;
  };
  recentInvoices?: RecentInvoice[];
  tasks: Task[];
  charts: {
    caseDistribution: { type: string; count: number }[];
    revenueGrowth: number[];
    expensesGrowth?: number[];
    revenueMonthLabels?: string[];
  };
}

type Props = FinanceLegalDashboardData & {
  slug: string;
};

/* ----------------------------------
   METRIC CARD
---------------------------------- */

interface MetricCardProps {
  title: string;
  value: string | number;
  icon: React.ElementType;
  link: string;
  subtitle?: string;
  accentBorder: string;
  iconBg: string;
  delay: number;
}

const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  icon: Icon,
  subtitle,
  link,
  accentBorder,
  iconBg,
  delay,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
    >
      <Link
        href={link}
        className={`group bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 border-t-4 ${accentBorder} hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-all block h-full`}
      >
        <div className="flex justify-between items-start">
          <div className={`p-2.5 rounded-xl ${iconBg}`}>
            <Icon className="w-5 h-5" />
          </div>
          <ArrowRightIcon className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-200 group-hover:translate-x-1 transition-all" />
        </div>

        <div className="mt-4">
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white truncate">
            {typeof value === "number" ? value.toLocaleString() : value}
          </p>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">
            {title}
          </p>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </Link>
    </motion.div>
  );
};

/* ----------------------------------
   CHARTS
---------------------------------- */

const RevenueExpensesChart: React.FC<{
  revenue: number[];
  expenses: number[];
  labels?: string[];
  currency: string;
}> = ({ revenue, expenses, labels, currency }) => {
  const safeRev = revenue.length > 0 ? revenue : [0];
  const safeExp = expenses.length === safeRev.length ? expenses : safeRev.map(() => 0);
  const maxVal = Math.max(...safeRev, ...safeExp, 1);
  const monthLabels =
    labels && labels.length === safeRev.length
      ? labels
      : safeRev.map((_, idx) => `M${idx + 1}`);

  return (
    <div className="p-6 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ChartBarIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          Collections vs. Expenses (6 Months)
        </h2>
        <div className="flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            Collections
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500/80" />
            Expenses
          </span>
        </div>
      </div>

      <div className="flex items-end h-56 gap-3 pb-7 border-b border-slate-100 dark:border-slate-800">
        {safeRev.map((val, i) => {
          const expVal = safeExp[i] || 0;
          const revPct = val > 0 ? Math.max(6, (val / maxVal) * 100) : 3;
          const expPct = expVal > 0 ? Math.max(6, (expVal / maxVal) * 100) : 3;
          return (
            <div key={i} className="flex-1 h-full flex items-end justify-center gap-1.5 relative group">
              <div className="absolute -top-8 left-1/2 -translate-x-1/2 text-[11px] font-semibold text-white bg-slate-900 dark:bg-slate-700 px-2.5 py-1 rounded-md opacity-0 group-hover:opacity-100 whitespace-nowrap pointer-events-none z-10 shadow-lg">
                In: {currency} {val.toLocaleString()} | Out: {currency} {expVal.toLocaleString()}
              </div>
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: `${revPct}%` }}
                transition={{ duration: 0.45, delay: i * 0.04 }}
                className="w-1/2 bg-emerald-500 hover:bg-emerald-400 rounded-t-md transition-colors"
              />
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: `${expPct}%` }}
                transition={{ duration: 0.45, delay: i * 0.04 + 0.05 }}
                className="w-1/2 bg-rose-500/80 hover:bg-rose-400 rounded-t-md transition-colors"
              />
              <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-xs font-medium text-slate-500 dark:text-slate-400">
                {monthLabels[i]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const CaseDistributionChart: React.FC<{
  data?: { type: string; count: number }[];
}> = ({ data = [] }) => {
  const safeData = data || [];
  const total = safeData.reduce((s, d) => s + (d.count || 0), 0);
  const colors: Record<string, string> = {
    FINANCE: "bg-amber-500",
    LEGAL: "bg-rose-500",
    ADVISORY: "bg-blue-500",
    COMPLIANCE: "bg-emerald-500",
  };

  return (
    <div className="p-6 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
      <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-5 flex items-center gap-2">
        <ChartPieIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
        Case &amp; Matter Distribution
      </h2>

      {safeData.length === 0 || total === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 italic">
          No case or matter records yet.
        </p>
      ) : (
        <ul className="space-y-3.5">
          {safeData.map((item) => {
            const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
            return (
              <li key={item.type} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2.5">
                    <span className={`w-2.5 h-2.5 rounded-full ${colors[item.type] || "bg-slate-400"}`} />
                    <span className="text-slate-700 dark:text-slate-200 font-medium">{item.type}</span>
                  </div>
                  <span className="text-slate-500 dark:text-slate-400 font-medium">
                    {item.count} ({pct}%)
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${colors[item.type] || "bg-slate-400"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

/* ----------------------------------
   MAIN COMPONENT
---------------------------------- */

export default function FinanceLegalDashboardClient({
  metrics,
  recentInvoices = [],
  tasks = [],
  charts,
  slug,
  currency = "KES",
  companyName,
}: Props) {
  const adminSlug = slug || "finance-legal";
  const currentMonthLabel = new Date().toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const safeMetrics = {
    totalClients: metrics?.totalClients ?? 0,
    activeContracts: metrics?.activeContracts ?? 0,
    contractsAwaitingApproval: metrics?.contractsAwaitingApproval ?? 0,
    contractsExpiringSoon: metrics?.contractsExpiringSoon ?? 0,
    pendingInvoices: metrics?.pendingInvoices ?? 0,
    overdueInvoices: metrics?.overdueInvoices ?? 0,
    overdueInvoicesAmount: metrics?.overdueInvoicesAmount ?? 0,
    revenueThisMonth: metrics?.revenueThisMonth ?? 0,
    scheduledMeetings: metrics?.scheduledMeetings ?? 0,
    outstandingReceivables: metrics?.outstandingReceivables ?? 0,
    outstandingPayables: metrics?.outstandingPayables ?? 0,
    unpaidBillsCount: metrics?.unpaidBillsCount ?? 0,
    expensesThisMonth: metrics?.expensesThisMonth ?? 0,
    netCashPositionThisMonth:
      metrics?.netCashPositionThisMonth ??
      (metrics?.revenueThisMonth ?? 0) - (metrics?.expensesThisMonth ?? 0),
    pendingExpenses: metrics?.pendingExpenses ?? 0,
    activeCases: metrics?.activeCases ?? 0,
    totalDocuments: metrics?.totalDocuments ?? 0,
    overdueCompliance: metrics?.overdueCompliance ?? 0,
    pendingCompliance: metrics?.pendingCompliance ?? 0,
    unreconciledBankLines: metrics?.unreconciledBankLines ?? 0,
    totalTrustLiability: metrics?.totalTrustLiability ?? 0,
  };

  const alerts: { label: string; href: string; cta: string; tone: "danger" | "warning" }[] = [];
  if (safeMetrics.overdueInvoices > 0) {
    alerts.push({
      label: `${safeMetrics.overdueInvoices} overdue invoice(s) totaling ${currency} ${safeMetrics.overdueInvoicesAmount.toLocaleString()}`,
      href: `/admin/${adminSlug}/finance-invoices`,
      cta: "Collect Receivables",
      tone: "danger",
    });
  }
  if (safeMetrics.overdueCompliance > 0) {
    alerts.push({
      label: `${safeMetrics.overdueCompliance} overdue compliance obligation(s) require immediate review`,
      href: `/admin/${adminSlug}/finance-compliance`,
      cta: "Open Compliance",
      tone: "danger",
    });
  }
  if (safeMetrics.contractsExpiringSoon > 0) {
    alerts.push({
      label: `${safeMetrics.contractsExpiringSoon} contract(s) expiring within 30 days`,
      href: `/admin/${adminSlug}/finance-contracts`,
      cta: "Review Renewals",
      tone: "warning",
    });
  }
  if (safeMetrics.pendingExpenses > 0) {
    alerts.push({
      label: `${safeMetrics.pendingExpenses} expense request(s) awaiting financial approval`,
      href: `/admin/${adminSlug}/finance?tab=expenses`,
      cta: "Review Expenses",
      tone: "warning",
    });
  }
  if (safeMetrics.unreconciledBankLines > 0) {
    alerts.push({
      label: `${safeMetrics.unreconciledBankLines} unreconciled bank/M-Pesa statement line(s)`,
      href: `/admin/${adminSlug}/finance?tab=reconciliation`,
      cta: "Reconcile Now",
      tone: "warning",
    });
  }

  const financialCards: MetricCardProps[] = [
    {
      title: "Monthly Collections",
      value: `${currency} ${safeMetrics.revenueThisMonth.toLocaleString()}`,
      icon: ArrowTrendingUpIcon,
      subtitle: `${currentMonthLabel} cash & invoice receipts`,
      accentBorder: "border-t-emerald-500",
      iconBg: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400",
      link: `/admin/${adminSlug}/finance?tab=pnl`,
      delay: 0.04,
    },
    {
      title: "Monthly Expenses",
      value: `${currency} ${safeMetrics.expensesThisMonth.toLocaleString()}`,
      icon: ArrowTrendingDownIcon,
      subtitle: `${safeMetrics.pendingExpenses} pending approval`,
      accentBorder: "border-t-rose-500",
      iconBg: "bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400",
      link: `/admin/${adminSlug}/finance?tab=expenses`,
      delay: 0.08,
    },
    {
      title: "Net Monthly Cash Flow",
      value: `${safeMetrics.netCashPositionThisMonth >= 0 ? "" : "-"}${currency} ${Math.abs(safeMetrics.netCashPositionThisMonth).toLocaleString()}`,
      icon: CurrencyDollarIcon,
      subtitle: "Collections minus approved/paid expenses",
      accentBorder: safeMetrics.netCashPositionThisMonth >= 0 ? "border-t-blue-500" : "border-t-amber-500",
      iconBg: "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400",
      link: `/admin/${adminSlug}/finance?tab=cashflow`,
      delay: 0.12,
    },
    {
      title: "Outstanding Receivables",
      value: `${currency} ${safeMetrics.outstandingReceivables.toLocaleString()}`,
      icon: BriefcaseIcon,
      subtitle: `${safeMetrics.pendingInvoices} open (${safeMetrics.overdueInvoices} overdue)`,
      accentBorder: "border-t-amber-500",
      iconBg: "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400",
      link: `/admin/${adminSlug}/finance-invoices`,
      delay: 0.16,
    },
    {
      title: "Outstanding Payables",
      value: `${currency} ${safeMetrics.outstandingPayables.toLocaleString()}`,
      icon: BanknotesIcon,
      subtitle: `${safeMetrics.unpaidBillsCount} unpaid supplier bill(s)`,
      accentBorder: "border-t-purple-500",
      iconBg: "bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400",
      link: `/admin/${adminSlug}/finance?tab=payables`,
      delay: 0.2,
    },
  ];

  const invoiceBadgeClass = (status: string) => {
    switch (status) {
      case "PAID":
        return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";
      case "OVERDUE":
        return "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300";
      case "PARTIALLY_PAID":
        return "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300";
      default:
        return "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-screen-xl mx-auto space-y-8">
        {/* 1. HEADER & CONTEXTUAL ACTIONS */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-1.5">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                {currentMonthLabel}
              </span>
              {companyName && (
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {companyName}
                </span>
              )}
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Finance &amp; Legal{" "}
              <span className="text-amber-600 dark:text-amber-400">Command Center</span>
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Real-time financial health, receivables, payables, contracts, and compliance oversight.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              href={`/admin/${adminSlug}/finance`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors shadow-sm"
            >
              <BanknotesIcon className="w-4 h-4" />
              Financial Hub
            </Link>
            <Link
              href={`/admin/${adminSlug}/finance-invoices`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold text-sm transition-colors"
            >
              <BriefcaseIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Invoices
            </Link>
            <Link
              href={`/admin/${adminSlug}/finance-contracts`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold text-sm transition-colors"
            >
              <DocumentCheckIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Contracts
            </Link>
            <Link
              href={`/admin/${adminSlug}/finance-documents`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold text-sm transition-colors"
            >
              <DocumentTextIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Document Vault
            </Link>
          </div>
        </header>

        {/* 2. ACTIONABLE ALERTS */}
        {alerts.length > 0 && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {alerts.map((alert) => (
              <div
                key={alert.label}
                className={`rounded-xl p-4 border flex items-center justify-between gap-4 ${
                  alert.tone === "danger"
                    ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-200"
                    : "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-500/40 text-amber-900 dark:text-amber-200"
                }`}
              >
                <div className="flex items-center gap-3 text-sm font-medium">
                  <ExclamationTriangleIcon
                    className={`w-5 h-5 shrink-0 ${
                      alert.tone === "danger"
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-amber-600 dark:text-amber-400"
                    }`}
                  />
                  <span>{alert.label}</span>
                </div>
                <Link
                  href={alert.href}
                  className="text-xs font-bold whitespace-nowrap underline hover:opacity-80"
                >
                  {alert.cta} →
                </Link>
              </div>
            ))}
          </section>
        )}

        {/* 3. HIGH-PRIORITY FINANCIAL OVERVIEW */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Financial Health &amp; Cash Position
            </h2>
            <Link
              href={`/admin/${adminSlug}/finance`}
              className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
            >
              Open Full P&amp;L &amp; Ledger →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {financialCards.map((c) => (
              <MetricCard key={c.title} {...c} />
            ))}
          </div>
        </section>

        {/* 4. TRENDS & LEGAL/COMPLIANCE HEALTH */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <RevenueExpensesChart
              revenue={charts?.revenueGrowth || []}
              expenses={charts?.expensesGrowth || []}
              labels={charts?.revenueMonthLabels}
              currency={currency}
            />
          </div>

          <div className="p-6 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-5 flex items-center gap-2">
                <ShieldCheckIcon className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                Legal &amp; Compliance Health
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <Link
                  href={`/admin/${adminSlug}/finance-contracts`}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <p className="text-xl font-extrabold text-slate-900 dark:text-white">
                    {safeMetrics.activeContracts}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Active Contracts</p>
                </Link>
                <Link
                  href={`/admin/${adminSlug}/finance-contracts`}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <p className="text-xl font-extrabold text-amber-600 dark:text-amber-400">
                    {safeMetrics.contractsAwaitingApproval}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Awaiting Approval</p>
                </Link>
                <Link
                  href={`/admin/${adminSlug}/finance-compliance`}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <p className={`text-xl font-extrabold ${safeMetrics.overdueCompliance > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                    {safeMetrics.overdueCompliance}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Overdue Compliance</p>
                </Link>
                <Link
                  href={`/admin/${adminSlug}/finance-cases`}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <p className="text-xl font-extrabold text-slate-900 dark:text-white">
                    {safeMetrics.activeCases}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Active Matters</p>
                </Link>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <UserGroupIcon className="w-4 h-4" />
                {safeMetrics.totalClients} Clients
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDaysIcon className="w-4 h-4" />
                {safeMetrics.scheduledMeetings} Meetings Today
              </span>
              <span className="inline-flex items-center gap-1.5">
                <DocumentTextIcon className="w-4 h-4" />
                {safeMetrics.totalDocuments} Docs
              </span>
            </div>
          </div>
        </section>

        {/* 5. RECENT INVOICES, CASE DISTRIBUTION & UPCOMING DEADLINES */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BriefcaseIcon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                Recent Invoices &amp; Receivables
              </h2>
              <Link
                href={`/admin/${adminSlug}/finance-invoices`}
                className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
              >
                View All Invoices →
              </Link>
            </div>

            {recentInvoices.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                No invoices issued yet. Create your first invoice to track client billing.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pr-4 font-semibold">Invoice #</th>
                      <th className="py-2.5 pr-4 font-semibold">Client</th>
                      <th className="py-2.5 pr-4 font-semibold">Total</th>
                      <th className="py-2.5 pr-4 font-semibold">Balance Due</th>
                      <th className="py-2.5 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recentInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-white">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                          {inv.customerName}
                        </td>
                        <td className="py-3 pr-4 text-slate-700 dark:text-slate-200">
                          {inv.currency} {inv.amount.toLocaleString()}
                        </td>
                        <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-white">
                          {inv.currency} {inv.amountDue.toLocaleString()}
                        </td>
                        <td className="py-3">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${invoiceBadgeClass(inv.status)}`}>
                            {inv.status.replace("_", " ")}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="space-y-6">
            <CaseDistributionChart data={charts?.caseDistribution || []} />

            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ClockIcon className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                  Upcoming Deadlines
                </h2>
                <Link
                  href={`/admin/${adminSlug}/finance-cases`}
                  className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                >
                  Matters →
                </Link>
              </div>

              {tasks.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-4">
                  No critical deadlines in the next 7 days.
                </p>
              ) : (
                <ul className="space-y-3">
                  {tasks.map((task) => (
                    <li
                      key={task.id}
                      className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/70 p-3 rounded-xl text-sm"
                    >
                      <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-medium truncate pr-2">
                        <ScaleIcon className="w-4 h-4 text-amber-500 shrink-0" />
                        <span className="truncate">{task.name}</span>
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {task.dueDate}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
