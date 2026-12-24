"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  BellAlertIcon,
  ChartBarIcon,
  CurrencyDollarIcon,
  StarIcon,
  UserGroupIcon,
  ArrowTrendingUpIcon,
} from "@heroicons/react/24/outline";
import { ReportSummary } from "@/constant/Data";

/* ---------------- Animations ---------------- */

const container = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.08 },
  },
};

const card = {
  hidden: { opacity: 0, y: 24 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: "easeOut" },
  },
};

/* ---------------- Sub-Components ---------------- */

const StatCard = ({
  title,
  value,
  description,
  icon,
  accent,
}: {
  title: string;
  value: React.ReactNode;
  description: string;
  icon: React.ReactNode;
  accent: string;
}) => (
  <motion.div
    variants={card}
    whileHover={{ scale: 1.02 }}
    className="group relative overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 
               bg-white dark:bg-zinc-900 p-6 shadow-sm hover:shadow-md
               transition-all"
  >
    <div
      className={`absolute inset-0 opacity-0 group-hover:opacity-100 transition 
      bg-gradient-to-br ${accent}`}
    />

    <div className="relative z-10 flex items-start justify-between">
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-widest text-slate-500 dark:text-gray-400 font-semibold">
          {title}
        </p>
        <p className="text-3xl font-bold text-slate-900 dark:text-white">{value}</p>
        <p className="text-sm text-slate-500 dark:text-gray-400">{description}</p>
      </div>

      <div className="flex h-12 w-12 items-center justify-center rounded-2xl 
                      bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-white">
        {icon}
      </div>
    </div>
  </motion.div>
);

const ChartCard = ({
  title,
  items,
}: {
  title: string;
  items: Array<{ label: string; value: string | number; pct: number; color: string }>;
}) => (
  <motion.div
    variants={card}
    className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 
    p-6 shadow-sm min-h-[18rem] flex flex-col justify-between"
      >
    <div className="mb-4 flex items-center justify-between">
      <h3 className="font-semibold text-slate-900 dark:text-white">{title}</h3>
      <ArrowTrendingUpIcon className="h-5 w-5 text-emerald-500 dark:text-emerald-400" />
    </div>

    <div className="space-y-4 my-auto">
      {items.map((item) => (
        <div key={item.label} className="space-y-1.5">
          <div className="flex justify-between text-xs text-slate-600 dark:text-gray-300">
            <span>{item.label}</span>
            <span className="font-bold text-slate-900 dark:text-white">{item.value}</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 dark:bg-white/10 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${item.color}`}
              style={{ width: `${Math.max(4, Math.min(100, item.pct))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  </motion.div>
);

/* ---------------- Client Component ---------------- */

interface ReportsClientProps {
  reports: ReportSummary;
}

export default function ReportsClient({ reports }: ReportsClientProps) {
  const r = reports as any;
  const totalMembers = r.totalMembers ?? 0;
  const activeMembers = r.activeMembers ?? 0;
  const checkInsCount = r.checkInsCount ?? 0;
  const totalBookings = r.totalBookings ?? 0;
  const equipmentMaint = r.equipmentRequiringMaint ?? 0;

  const exportCsv = () => {
    const rows = [
      ["Metric", "Value"],
      ["Period", r.period],
      ["Currency", r.currency || "KES"],
      ["Total Revenue", r.totalRevenue],
      ["Total Members", totalMembers],
      ["Active Memberships", activeMembers],
      ["New Members", r.newMembers],
      ["Verified Check-Ins", checkInsCount],
      ["Total Bookings", totalBookings],
      ["Attendance Rate (%)", r.classAttendanceRate],
      ["Top Class", r.topPerformingClass],
      ["Top Trainer", r.mostBookedTrainer],
      ["Equipment Needing Maintenance", equipmentMaint],
    ];
    const csv = rows.map((row) => row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fitness-report-${r.period || "summary"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 px-6 py-10 text-slate-900 dark:text-gray-100">
      {/* Header */}
        <div className="mb-12 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Analytics Overview
            </h1>
            <p className="text-slate-500 dark:text-gray-400">
              What came in and who came
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold"><span>Period</span>
            <select value={reports.period} onChange={(e) => { window.location.search = `?period=${e.target.value}`; }} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-white/10 dark:bg-zinc-900">
              <option value="last7days">Last 7 days</option><option value="last30days">Last 30 days</option><option value="lastyear">Last 12 months</option><option value="alltime">All time</option>
            </select>
          </label>
          <button
            onClick={exportCsv}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold self-start"
          >
            Export CSV
          </button>
        </div>

        {/* Stats */}
        <motion.div
          variants={container}
          initial="hidden"
          animate="visible"
          className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 mb-12"
        >
          <StatCard
            title="Revenue"
            value={`${r.currency || "KES"} ${Number(reports.totalRevenue).toLocaleString("en-US", { maximumFractionDigits: 2 })}`}
            description={`Received, less refunds. ${(r.revenueBySource || []).filter((x: any) => x.value).map((x: any) => `${x.name} ${Number(x.value).toLocaleString("en-US")}`).join(", ")}`}
            icon={<CurrencyDollarIcon className="h-6 w-6" />}
            accent="from-emerald-500/20 to-transparent"
          />

          <StatCard
            title="New Members"
            value={reports.newMembers}
            description={`Active: ${activeMembers} / ${totalMembers}`}
            icon={<UserGroupIcon className="h-6 w-6" />}
            accent="from-blue-500/20 to-transparent"
          />

          <StatCard
            title="Attendance"
            value={totalBookings ? `${reports.classAttendanceRate}%` : "None yet"}
            description={`Came to what they booked. ${checkInsCount} visits`}
            icon={<ChartBarIcon className="h-6 w-6" />}
            accent="from-purple-500/20 to-transparent"
          />

          <StatCard
            title="Top Class"
            value={reports.topPerformingClass}
            description={`${totalBookings} places booked`}
            icon={<BellAlertIcon className="h-6 w-6" />}
            accent="from-indigo-500/20 to-transparent"
          />

          <StatCard
            title="Top Trainer"
            value={reports.mostBookedTrainer}
            description={`Maint alerts: ${equipmentMaint}`}
            icon={<StarIcon className="h-6 w-6" />}
            accent="from-yellow-400/20 to-transparent"
          />
        </motion.div>

        {/* Charts */}
        <motion.div
          variants={container}
          initial="hidden"
          animate="visible"
          className="grid gap-6 lg:grid-cols-2"
        >
          <ChartCard
            title="Membership & Utilization"
            items={[
              {
                label: "Active Memberships vs Total Members",
                value: `${activeMembers} / ${totalMembers}`,
                pct: totalMembers > 0 ? Math.round((activeMembers / totalMembers) * 100) : 0,
                color: "bg-emerald-500",
              },
              {
                label: "New Signups in Period",
                value: reports.newMembers,
                pct: totalMembers > 0 ? Math.round((reports.newMembers / totalMembers) * 100) : 0,
                color: "bg-blue-500",
              },
              {
                label: "Came to What They Booked",
                value: `${reports.classAttendanceRate}%`,
                pct: reports.classAttendanceRate,
                color: "bg-purple-500",
              },
            ]}
          />
          <ChartCard
            title="Operations & Facility Activity"
            items={[
              {
                label: "Verified Gym Check-Ins",
                value: checkInsCount,
                pct: Math.min(100, checkInsCount * 5),
                color: "bg-teal-500",
              },
              {
                label: "Confirmed Class & PT Bookings",
                value: totalBookings,
                pct: Math.min(100, totalBookings * 10),
                color: "bg-indigo-500",
              },
              {
                label: "Equipment Requiring Maintenance",
                value: equipmentMaint,
                pct: Math.min(100, equipmentMaint * 20),
                color: "bg-amber-500",
              },
            ]}
          />
        </motion.div>
      </div>
      );
}