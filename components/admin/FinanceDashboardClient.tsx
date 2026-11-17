"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  BriefcaseIcon,
  DocumentCheckIcon,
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

interface FinanceLegalDashboardData {
  currency?: string;
  companyName?: string;
  metrics: {
    totalClients: number;
    activeContracts: number;
    pendingInvoices: number;
    revenueThisMonth: number;
    scheduledMeetings: number;
    outstandingReceivables?: number;
    expensesThisMonth?: number;
    pendingExpenses?: number;
    activeCases?: number;
    totalDocuments?: number;
  };
  tasks: Task[];
  charts: {
    caseDistribution: { type: string; count: number }[];
    revenueGrowth: number[];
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
  color: string;
  delay: number;
}

const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  icon: Icon,
  subtitle,
  link,
  color,
  delay,
}) => {
  return (
    <motion.a
      href={link}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
      className={`group bg-gray-800 p-6 rounded-2xl shadow-xl border-t-4 ${color.replace(
        "text-",
        "border-"
      )} hover:ring-2 ${color.replace(
        "text-",
        "ring-"
      )} transition-all block`}
    >
      <div className="flex justify-between items-start">
        <div className={`p-3 rounded-xl bg-gray-700 ${color}`}>
          <Icon className="w-6 h-6" />
        </div>
        <ArrowRightIcon className="w-4 h-4 text-gray-500 group-hover:text-white group-hover:translate-x-1 transition-all" />
      </div>

      <div className="mt-4">
        <p className="text-3xl font-extrabold text-white truncate">
          {typeof value === "number" ? value.toLocaleString() : value}
        </p>
        <p className="text-xs text-gray-400 uppercase tracking-wider mt-1">
          {title}
        </p>
        {subtitle && (
          <p className="text-xs text-gray-500 mt-1">{subtitle}</p>
        )}
      </div>
    </motion.a>
  );
};

/* ----------------------------------
   CHARTS
---------------------------------- */

const RevenueGrowthChart: React.FC<{
  data: number[];
  labels?: string[];
  currency: string;
}> = ({ data, labels, currency }) => {
  const safeData = data.length > 0 ? data : [0];
  const maxVal = Math.max(...safeData, 1);
  const monthLabels =
    labels && labels.length === safeData.length
      ? labels
      : safeData.map((_, idx) => `M${idx + 1}`);

  return (
    <div className="p-6 bg-gray-800 rounded-2xl shadow-xl">
      <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
        <ChartBarIcon className="w-5 h-5 text-green-400" />
        Revenue Collections (Last 6 Months)
      </h2>

      <div className="flex items-end h-56 gap-3 pb-6">
        {safeData.map((val, i) => {
          const pct = val > 0 ? Math.max(6, (val / maxVal) * 100) : 2;
          return (
            <motion.div
              key={i}
              initial={{ height: 0 }}
              animate={{ height: `${pct}%` }}
              transition={{ duration: 0.5, delay: i * 0.05 }}
              className="flex-1 bg-blue-600 hover:bg-blue-500 rounded-t-lg relative group transition-colors"
            >
              <span className="absolute -top-7 left-1/2 -translate-x-1/2 text-xs text-gray-200 bg-gray-900 px-2 py-0.5 rounded opacity-0 group-hover:opacity-100 whitespace-nowrap pointer-events-none">
                {currency} {val.toLocaleString()}
              </span>
              <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-xs text-gray-400">
                {monthLabels[i]}
              </span>
            </motion.div>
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
    FINANCE: "bg-yellow-500",
    LEGAL: "bg-red-500",
    ADVISORY: "bg-blue-500",
    COMPLIANCE: "bg-emerald-500",
  };

  return (
    <div className="p-6 bg-gray-800 rounded-2xl shadow-xl">
      <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
        <ChartPieIcon className="w-5 h-5 text-purple-400" />
        Case & Matter Distribution
      </h2>

      {safeData.length === 0 || total === 0 ? (
        <p className="text-sm text-gray-400 italic">No case or matter records yet.</p>
      ) : (
        <ul className="space-y-3">
          {safeData.map((item) => (
            <li key={item.type} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className={`w-3 h-3 rounded-full ${colors[item.type] || "bg-gray-500"
                    }`}
                />
                <span className="text-gray-200 font-medium">{item.type}</span>
              </div>
              <span className="text-gray-400 text-sm">
                {item.count} ({total > 0 ? Math.round((item.count / total) * 100) : 0}%)
              </span>
            </li>
          ))}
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
  tasks = [],
  charts,
  slug,
  currency = "KES",
}: Props) {
  const adminSlug = slug || "finance-legal";
  const safeMetrics = {
    totalClients: metrics?.totalClients ?? 0,
    activeContracts: metrics?.activeContracts ?? 0,
    pendingInvoices: metrics?.pendingInvoices ?? 0,
    revenueThisMonth: metrics?.revenueThisMonth ?? 0,
    scheduledMeetings: metrics?.scheduledMeetings ?? 0,
    outstandingReceivables: metrics?.outstandingReceivables ?? 0,
    expensesThisMonth: metrics?.expensesThisMonth ?? 0,
    pendingExpenses: metrics?.pendingExpenses ?? 0,
    activeCases: metrics?.activeCases ?? 0,
    totalDocuments: metrics?.totalDocuments ?? 0,
  };

  const cards: MetricCardProps[] = [
    {
      title: "Clients",
      value: safeMetrics.totalClients,
      icon: UserGroupIcon,
      color: "text-blue-400",
      link: `/admin/${adminSlug}/finance-clients`,
      delay: 0.05,
    },
    {
      title: "Active Cases & Matters",
      value: safeMetrics.activeCases,
      icon: ScaleIcon,
      subtitle: `${safeMetrics.activeContracts} active contracts`,
      color: "text-teal-400",
      link: `/admin/${adminSlug}/finance-cases`,
      delay: 0.1,
    },
    {
      title: "Pending Invoices",
      value: safeMetrics.pendingInvoices,
      icon: BriefcaseIcon,
      subtitle: `${currency} ${safeMetrics.outstandingReceivables.toLocaleString()} due`,
      color: "text-red-400",
      link: `/admin/${adminSlug}/finance-invoices`,
      delay: 0.15,
    },
    {
      title: "Monthly Revenue",
      value: `${currency} ${safeMetrics.revenueThisMonth.toLocaleString()}`,
      icon: CurrencyDollarIcon,
      subtitle: `${currency} ${safeMetrics.expensesThisMonth.toLocaleString()} expenses`,
      color: "text-green-400",
      link: `/admin/${adminSlug}/finance`,
      delay: 0.2,
    },
    {
      title: "Today's Meetings",
      value: safeMetrics.scheduledMeetings,
      icon: CalendarDaysIcon,
      subtitle: `${safeMetrics.totalDocuments} vault documents`,
      color: "text-purple-400",
      link: `/admin/${adminSlug}/finance-appointments`,
      delay: 0.25,
    },
  ];

  return (
    <div className="min-h-screen bg-gray-900 py-10 px-6">
      <div className="max-w-screen-xl mx-auto">
        <header className="mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-4xl font-extrabold text-white">
              Legal & Financial{" "}
              <span className="text-amber-400">Command Center</span>
            </h1>
            <p className="text-gray-400 mt-2">
              Unified financial operations, billing, legal matters, documents, and compliance.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href={`/admin/${adminSlug}/finance`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-gray-900 font-semibold text-sm transition-colors"
            >
              <BanknotesIcon className="w-5 h-5" />
              Financial Hub (P&amp;L / AR / AP)
            </a>
            <a
              href={`/admin/${adminSlug}/finance-documents`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-white border border-gray-700 font-semibold text-sm transition-colors"
            >
              <DocumentTextIcon className="w-5 h-5 text-blue-400" />
              Document Vault
            </a>
          </div>
        </header>

        {safeMetrics.pendingExpenses > 0 && (
          <div className="mb-6 bg-amber-900/30 border border-amber-500/40 rounded-xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-3 text-amber-200 text-sm">
              <ExclamationTriangleIcon className="w-5 h-5 text-amber-400 shrink-0" />
              <span>
                <strong>{safeMetrics.pendingExpenses}</strong> expense request(s) awaiting financial approval.
              </span>
            </div>
            <a
              href={`/admin/${adminSlug}/finance?tab=expenses`}
              className="text-xs font-semibold text-amber-300 hover:text-amber-200 underline"
            >
              Review Expenses →
            </a>
          </div>
        )}

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 mb-10">
          {cards.map((c) => (
            <MetricCard key={c.title} {...c} />
          ))}
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
          <RevenueGrowthChart
            data={charts?.revenueGrowth || []}
            labels={charts?.revenueMonthLabels}
            currency={currency}
          />
          <CaseDistributionChart data={charts?.caseDistribution || []} />
        </section>

        <section className="bg-gray-800 p-6 rounded-2xl shadow-xl">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
              <ClockIcon className="w-6 h-6 text-red-400" />
              Upcoming Deadlines &amp; Tasks
            </h2>
            <a
              href={`/admin/${adminSlug}/finance-cases`}
              className="text-sm text-amber-400 hover:text-amber-300 font-medium"
            >
              Manage Matters →
            </a>
          </div>

          {tasks.length === 0 ? (
            <p className="text-gray-400 text-center py-6">
              No critical deadlines in the next 7 days.
            </p>
          ) : (
            <ul className="space-y-4">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  className="flex justify-between items-center bg-gray-700/70 p-4 rounded-lg"
                >
                  <div className="flex items-center gap-2 text-gray-200">
                    <ScaleIcon className="w-5 h-5 text-amber-400" />
                    {task.name}
                  </div>
                  <span className="text-sm text-gray-400">
                    {task.dueDate} @ {task.dueTime}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
