"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  HeartIcon,
  CalendarDaysIcon,
  UsersIcon,
  ChartBarIcon,
  ClockIcon,
  ArrowRightIcon,
  TrophyIcon,
  ArrowPathIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  BanknotesIcon,
  QrCodeIcon,
  UserPlusIcon,
  CheckBadgeIcon,
  WrenchScrewdriverIcon,
  CreditCardIcon,
} from "@heroicons/react/24/outline";
import { useParams } from "next/navigation";
import toast from "react-hot-toast";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

interface FitnessStats {
  totalMembers: number;
  activeMemberships?: number;
  expiringSoonCount?: number;
  expiredMemberships?: number;
  suspendedMemberships?: number;
  totalTrainers: number;
  inactiveTrainers?: number;
  monthlyCheckins: number;
  todayCheckins?: number;
  deniedCheckinsToday?: number;
  classesThisWeek: number;
  sessionsToday: number;
  pendingBookings?: number;
  unassignedSessions?: number;
  cancelledBookingsThisMonth?: number;
  monthlyRevenue?: number;
  todayRevenue?: number;
  outstandingBalance?: number;
  equipmentMaintenanceCount?: number;
  newMembersThisMonth?: number;
  newEnquiries?: number;
  renewalsThisMonth?: number;
  cancelledMembershipsThisMonth?: number;
  attendedThisMonth?: number;
  missedThisMonth?: number;
}

interface ClassSession {
  id: string;
  title: string;
  time: string;
  instructor: string;
  bookingType?: string;
  status?: string;
}

interface ExpiringMembershipItem {
  id: string;
  memberName: string;
  planName: string;
  endDate: string;
  daysLeft: number;
}

interface RecentCheckInItem {
  id: string;
  memberName: string;
  status: string;
  method: string;
  locationName: string;
  time: string;
}

interface PlanDistributionItem {
  planId: string;
  name: string;
  price: number;
  count: number;
  percentage: number;
}

interface Goal {
  target: number;
  achieved: number;
}

interface UpcomingScheduleItem {
  id: string;
  title: string;
  time: string;
  instructor: string;
  bookedCount: number;
  maxCapacity: number;
  waitlistCount: number;
  spotsLeft: number;
}

interface FitnessDashboardData {
  stats: FitnessStats;
  currency?: string;
  /** The caller may not see money. */
  hideMoney?: boolean;
  membershipGoal: Goal;
  locations?: Array<{ id: string; name: string }>;
  selectedLocationId?: string | null;
  upcomingSchedules?: UpcomingScheduleItem[];
  sessions: ClassSession[];
  expiringMemberships?: ExpiringMembershipItem[];
  recentCheckIns?: RecentCheckInItem[];
  planDistribution?: PlanDistributionItem[];
  charts: {
    checkInTrends: Array<{ label: string; count: number }>;
    classAttendance: Array<{ title: string; count: number; percentage: number }>;
  };
}


const LiveCheckInTrends: React.FC<{ trends?: Array<{ label: string; count: number }> }> = ({
  trends = [],
}) => {
  const items =
    Array.isArray(trends) && trends.length > 0
      ? trends
      : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => ({ label, count: 0 }));
  const maxVal = Math.max(5, ...items.map((i) => i.count || 0));

  return (
    <div className="h-48 pt-6">
      <div className="relative h-full flex items-end justify-between gap-2 px-1">
        {items.map((item, index) => {
          const heightPercentage = Math.round(((item.count || 0) / maxVal) * 100);
          return (
            <div
              key={item.label || index}
              className="flex-1 h-full flex flex-col justify-end items-center group"
            >
              <div className="w-full flex-1 flex items-end justify-center">
                <motion.div
                  className="w-full max-w-[36px] bg-emerald-500 dark:bg-emerald-400 rounded-t-md hover:bg-emerald-600 dark:hover:bg-emerald-300 transition-colors duration-200 relative min-h-[4px]"
                  style={{ height: `${Math.max(4, heightPercentage)}%` }}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.45, delay: 0.1 + index * 0.04 }}
                >
                  <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-xs font-semibold text-slate-700 dark:text-zinc-200 bg-white dark:bg-zinc-800 px-1.5 py-0.5 rounded shadow-sm border border-slate-200 dark:border-zinc-700 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    {item.count}
                  </span>
                </motion.div>
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 mt-2">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const LiveClassAttendance: React.FC<{
  classes?: Array<{ title: string; count: number; percentage: number }>;
}> = ({ classes = [] }) => {
  const items = Array.isArray(classes) ? classes : [];
  const palette = ["#EC4899", "#8B5CF6", "#0EA5E9", "#10B981", "#F59E0B"];
  const bgPalette = [
    "bg-pink-500",
    "bg-violet-500",
    "bg-sky-500",
    "bg-emerald-500",
    "bg-amber-500",
  ];

  if (items.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 text-sm text-slate-500 dark:text-zinc-400">
        No class bookings recorded this month yet.
      </div>
    );
  }

  let cumulative = 0;
  const stops = items.map((item, idx) => {
    const start = cumulative;
    cumulative += item.percentage;
    return `${palette[idx % palette.length]} ${start}% ${cumulative}%`;
  });
  if (cumulative < 100) {
    stops.push(`#94A3B8 ${cumulative}% 100%`);
  }

  const totalBookings = items.reduce((s, i) => s + i.count, 0);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-around gap-6 min-h-[12rem] py-2">
      <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
        <div
          className="absolute inset-0 rounded-full"
          style={{ background: `conic-gradient(${stops.join(", ")})` }}
        />
        <div className="relative w-24 h-24 bg-white dark:bg-zinc-900 rounded-full text-sm flex flex-col items-center justify-center border-4 border-slate-100 dark:border-zinc-800 shadow-inner">
          <span className="font-bold text-xl text-slate-900 dark:text-white">{totalBookings}</span>
          <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Bookings
          </span>
        </div>
      </div>

      <ul className="space-y-2 text-sm text-slate-600 dark:text-zinc-300 w-full sm:w-auto">
        {items.map((item, index) => (
          <li key={item.title} className="flex items-center justify-between gap-4">
            <span className="flex items-center truncate">
              <span
                className={`w-2.5 h-2.5 rounded-full mr-2 shrink-0 ${
                  bgPalette[index % bgPalette.length]
                }`}
              />
              <span className="truncate max-w-[160px]">{item.title}</span>
            </span>
            <span className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-nowrap">
              {item.percentage}% ({item.count})
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

type Props = Partial<FitnessDashboardData> & {
  slug?: string;
};

export default function FitnessDashboard({
  stats: initialStats,
  membershipGoal: initialGoal,
  sessions: initialSessions,
  expiringMemberships: initialExpiring,
  recentCheckIns: initialCheckIns,
  planDistribution: initialPlans,
  charts: initialCharts,
  slug: propSlug,
}: Props) {
  const { slug: paramSlug } = useParams();
  const companyId = propSlug || (typeof paramSlug === "string" ? paramSlug : "");
  const adminSlug = companyId || "gym-admin";

  const initialData: FitnessDashboardData | null = initialStats
    ? {
        stats: initialStats,
        membershipGoal: initialGoal || { target: 50, achieved: 0 },
        sessions: initialSessions || [],
        expiringMemberships: initialExpiring || [],
        recentCheckIns: initialCheckIns || [],
        planDistribution: initialPlans || [],
        charts: initialCharts || { checkInTrends: [], classAttendance: [] },
      }
    : null;

  const [data, setData] = useState<FitnessDashboardData | null>(initialData);
  const [isLoading, setIsLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<string>("");
  const [atRiskMembers, setAtRiskMembers] = useState<
    Array<{ consumerId: string; name: string; planName: string; daysInactive: number }>
  >([]);
  const [sendingWinBack, setSendingWinBack] = useState(false);

  const handleBranchChange = async (locId: string) => {
    setSelectedBranch(locId);
    if (!companyId) return;
    try {
      const url = locId
        ? `${apiBaseUrl}/admin/dashboard/fitness/${companyId}?locationId=${locId}`
        : `${apiBaseUrl}/admin/dashboard/fitness/${companyId}`;
      const res = await fetch(url, { credentials: "include" });
      const json = await res.json();
      if (res.ok && json.success) setData(json.data);
    } catch {}
  };

  useEffect(() => {
    if (!companyId) return;
    fetch(`${apiBaseUrl}/admin/fitness-retention?companyId=${companyId}&inactiveDays=14`, {
      credentials: "include",
    })
      .then((r) => r.json())
      .then((j) => {
        if (j.success && Array.isArray(j.data)) setAtRiskMembers(j.data.slice(0, 5));
      })
      .catch(() => {});
  }, [companyId]);

  const handleWinBack = async () => {
    if (!companyId || atRiskMembers.length === 0) return;
    setSendingWinBack(true);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/fitness-retention?companyId=${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ consumerIds: atRiskMembers.map((m) => m.consumerId) }),
      });
      const json = await res.json();
      toast[res.ok && json.success ? "success" : "error"](json.message || "The messages could not be sent");
      if (res.ok && json.success && json.data?.sentCount > 0) setAtRiskMembers([]);
    } finally {
      setSendingWinBack(false);
    }
  };

  useEffect(() => {
    if (initialData) return;
    if (!companyId) {
      setIsLoading(false);
      return;
    }
    const fetchData = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch(`${apiBaseUrl}/admin/dashboard/fitness/${companyId}`, {
          method: "GET",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.data?.message || "Failed to fetch dashboard data.");
        }
        setData(result.data);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [companyId, initialData]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-emerald-600 dark:text-emerald-400 flex flex-col items-center justify-center p-6">
        <ArrowPathIcon className="w-10 h-10 animate-spin mb-3" />
        <p className="text-base font-semibold text-slate-700 dark:text-zinc-200">
          Loading Fitness Performance Center...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex flex-col items-center justify-center text-center p-6">
        <ExclamationCircleIcon className="w-14 h-14 text-rose-500 mb-3" />
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">
          Dashboard Unavailable
        </h2>
        <p className="text-sm text-slate-600 dark:text-zinc-400">
          {error || "Could not retrieve fitness data."}
        </p>
      </div>
    );
  }

  const {
    stats,
    sessions = [],
    membershipGoal,
    expiringMemberships = [],
    recentCheckIns = [],
    planDistribution = [],
  } = data;

  const s = {
    totalMembers: stats?.totalMembers ?? 0,
    activeMemberships: stats?.activeMemberships ?? 0,
    expiringSoonCount: stats?.expiringSoonCount ?? 0,
    expiredMemberships: stats?.expiredMemberships ?? 0,
    suspendedMemberships: stats?.suspendedMemberships ?? 0,
    totalTrainers: stats?.totalTrainers ?? 0,
    inactiveTrainers: stats?.inactiveTrainers ?? 0,
    monthlyCheckins: Number(stats?.monthlyCheckins ?? 0),
    todayCheckins: Number(stats?.todayCheckins ?? 0),
    deniedCheckinsToday: Number(stats?.deniedCheckinsToday ?? 0),
    classesThisWeek: stats?.classesThisWeek ?? 0,
    sessionsToday: stats?.sessionsToday ?? 0,
    pendingBookings: stats?.pendingBookings ?? 0,
    unassignedSessions: stats?.unassignedSessions ?? 0,
    cancelledBookingsThisMonth: stats?.cancelledBookingsThisMonth ?? 0,
    monthlyRevenue: Number(stats?.monthlyRevenue ?? 0),
    todayRevenue: Number(stats?.todayRevenue ?? 0),
    outstandingBalance: Number(stats?.outstandingBalance ?? 0),
    equipmentMaintenanceCount: stats?.equipmentMaintenanceCount ?? 0,
  };

  const currency = data.currency || "KES";
  const formatCurrency = (val: number) => `${currency} ${val.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  const extra = (key: keyof FitnessStats) => Number(stats?.[key] ?? 0);
  const recorded = extra("attendedThisMonth") + extra("missedThisMonth");

  const alerts: Array<{
    label: string;
    detail: string;
    href: string;
    tone: "amber" | "rose" | "blue";
    icon: React.ElementType;
  }> = [];

  if (s.expiringSoonCount > 0) {
    alerts.push({
      label: `${s.expiringSoonCount} Membership${s.expiringSoonCount === 1 ? "" : "s"} Expiring Soon`,
      detail: "Within next 7 days — send renewal reminders",
      href: `/admin/${adminSlug}/fitness-memberships`,
      tone: "amber",
      icon: CheckBadgeIcon,
    });
  }
  if (extra("newEnquiries") > 0) {
    alerts.push({
      label: `${extra("newEnquiries")} New ${extra("newEnquiries") === 1 ? "Enquiry" : "Enquiries"}`,
      detail: "People waiting for an answer",
      href: `/admin/${adminSlug}/inquiries`,
      tone: "blue",
      icon: UserPlusIcon,
    });
  }
  if (s.outstandingBalance > 0 && !data.hideMoney) {
    alerts.push({
      label: `${formatCurrency(s.outstandingBalance)} Outstanding Balance`,
      detail: "On memberships, sessions and orders",
      href: `/admin/${adminSlug}/fitness-memberships`,
      tone: "rose",
      icon: CreditCardIcon,
    });
  }
  if (s.pendingBookings > 0 || s.unassignedSessions > 0) {
    alerts.push({
      label: `${s.pendingBookings} Pending · ${s.unassignedSessions} Unassigned Sessions`,
      detail: "Review schedule & assign trainers",
      href: `/admin/${adminSlug}/fitness-bookings`,
      tone: "blue",
      icon: CalendarDaysIcon,
    });
  }
  if (s.equipmentMaintenanceCount > 0) {
    alerts.push({
      label: `${s.equipmentMaintenanceCount} Equipment Alert${s.equipmentMaintenanceCount === 1 ? "" : "s"}`,
      detail: "In maintenance or out of service",
      href: `/admin/${adminSlug}/fitness-equipment`,
      tone: "amber",
      icon: WrenchScrewdriverIcon,
    });
  }

  const kpiCards = [
    {
      title: "Active Memberships",
      value: s.activeMemberships.toLocaleString(),
      subtext: `This month: ${extra("newMembersThisMonth")} new, ${extra("renewalsThisMonth")} renewed, ${extra("cancelledMembershipsThisMonth")} cancelled`,
      icon: UsersIcon,
      href: `/admin/${adminSlug}/fitness-memberships`,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10",
    },
    {
      title: "Monthly Revenue",
      value: formatCurrency(s.monthlyRevenue),
      subtext: `Today: ${formatCurrency(s.todayRevenue)}`,
      icon: BanknotesIcon,
      href: `/admin/${adminSlug}/fitness-reports`,
      accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10",
    },
    {
      title: "Outstanding Balance",
      value: formatCurrency(s.outstandingBalance),
      subtext: "Memberships, sessions and orders",
      icon: CreditCardIcon,
      href: `/admin/${adminSlug}/fitness-memberships`,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10",
    },
    {
      title: "Check-Ins (Month)",
      value: s.monthlyCheckins.toLocaleString(),
      subtext: `Today: ${s.todayCheckins} (${s.deniedCheckinsToday} denied)`,
      icon: QrCodeIcon,
      href: `/admin/${adminSlug}/fitness-check-in`,
      accent: "text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10",
    },
    {
      title: "Sessions Today",
      value: s.sessionsToday.toLocaleString(),
      subtext: `${s.classesThisWeek} classes in the next 7 days. ${recorded ? `${Math.round((extra("attendedThisMonth") / recorded) * 100)}% came this month` : "No attendance recorded this month"}`,
      icon: CalendarDaysIcon,
      href: `/admin/${adminSlug}/fitness-bookings`,
      accent: "text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10",
    },
    {
      title: "Active Trainers",
      value: s.totalTrainers.toLocaleString(),
      subtext: `${s.inactiveTrainers} inactive / on leave`,
      icon: HeartIcon,
      href: `/admin/${adminSlug}/fitness-trainers`,
      accent: "text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-500/10",
    },
  ].filter((card) => !data.hideMoney || !["Monthly Revenue", "Outstanding Balance"].includes(card.title));

  const goalTarget = Math.max(1, membershipGoal.target || 50);
  const goalProgress = Math.min(100, Math.round((membershipGoal.achieved / goalTarget) * 100));

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-screen-xl mx-auto space-y-6">
        {/* Header & Quick Actions */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-zinc-800">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Fitness & Wellness{" "}
              <span className="text-emerald-600 dark:text-emerald-400">Command Center</span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
              Real-time overview of memberships, classes, check-ins, trainers, and revenue.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {Array.isArray(data.locations) && data.locations.length > 0 && (
              <select
                value={selectedBranch}
                onChange={(e) => handleBranchChange(e.target.value)}
                aria-label="Filter by branch"
                className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 text-xs font-semibold"
              >
                <option value="">All Branches</option>
                {data.locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            )}
            <Link
              href={`/admin/${adminSlug}/fitness-check-in`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition"
            >
              <QrCodeIcon className="w-4 h-4" /> Check-In Desk
            </Link>
            <Link
              href={`/admin/${adminSlug}/fitness-clients`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition"
            >
              <UserPlusIcon className="w-4 h-4" /> Members
            </Link>
            <Link
              href={`/admin/${adminSlug}/fitness-memberships`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition"
            >
              <CheckBadgeIcon className="w-4 h-4" /> Memberships
            </Link>
            <Link
              href={`/admin/${adminSlug}/fitness-bookings`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition"
            >
              <CalendarDaysIcon className="w-4 h-4" /> Bookings
            </Link>
            <Link
              href={`/admin/${adminSlug}/fitness-pos`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition"
            >
              <BanknotesIcon className="w-4 h-4" /> POS
            </Link>
          </div>
        </header>

        {/* Actionable Operational Alerts */}
        {alerts.length > 0 && (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {alerts.map((alert) => {
              const Icon = alert.icon;
              const toneClasses =
                alert.tone === "rose"
                  ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200"
                  : alert.tone === "amber"
                  ? "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-200"
                  : "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900/60 text-sky-800 dark:text-sky-200";
              return (
                <Link
                  key={alert.label}
                  href={alert.href}
                  className={`flex items-start gap-3 p-3.5 rounded-xl border transition hover:shadow-sm ${toneClasses}`}
                >
                  <Icon className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{alert.label}</p>
                    <p className="text-[11px] opacity-80 truncate">{alert.detail}</p>
                  </div>
                </Link>
              );
            })}
          </section>
        )}

        {/* Primary KPI Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {kpiCards.map((card, index) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.title}
                href={card.href}
                className="group bg-white dark:bg-zinc-900 p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm hover:shadow-md hover:border-emerald-400 dark:hover:border-emerald-600 transition-all flex flex-col justify-between"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    {card.title}
                  </span>
                  <div className={`p-2 rounded-xl ${card.accent}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                    {card.value}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 truncate">
                    {card.subtext}
                  </p>
                </div>
              </Link>
            );
          })}
        </section>

        {/* Charts Row */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center justify-between mb-2 pb-3 border-b border-slate-100 dark:border-zinc-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ChartBarIcon className="w-5 h-5 text-emerald-500" />
                Weekly Check-In Trends
              </h3>
              <Link
                href={`/admin/${adminSlug}/fitness-check-in`}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                View Log
              </Link>
            </div>
            <LiveCheckInTrends trends={data.charts?.checkInTrends} />
          </div>

          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center justify-between mb-2 pb-3 border-b border-slate-100 dark:border-zinc-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <UsersIcon className="w-5 h-5 text-pink-500" />
                Class Attendance Distribution
              </h3>
              <Link
                href={`/admin/${adminSlug}/fitness-classes`}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Manage Classes
              </Link>
            </div>
            <LiveClassAttendance classes={data.charts?.classAttendance} />
          </div>
        </section>

        {/* Membership Health & Plan Distribution + Monthly Signups */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-zinc-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CheckBadgeIcon className="w-5 h-5 text-emerald-500" />
                Membership Health & Plan Distribution
              </h3>
              <Link
                href={`/admin/${adminSlug}/fitness-memberships`}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
              >
                Manage Plans <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50">
                <p className="text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                  Active
                </p>
                <p className="text-xl font-extrabold text-emerald-900 dark:text-emerald-200">
                  {s.activeMemberships}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/50">
                <p className="text-[11px] font-semibold uppercase text-amber-700 dark:text-amber-400">
                  Expiring (7d)
                </p>
                <p className="text-xl font-extrabold text-amber-900 dark:text-amber-200">
                  {s.expiringSoonCount}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700">
                <p className="text-[11px] font-semibold uppercase text-slate-600 dark:text-zinc-400">
                  Suspended
                </p>
                <p className="text-xl font-extrabold text-slate-900 dark:text-zinc-100">
                  {s.suspendedMemberships}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/50">
                <p className="text-[11px] font-semibold uppercase text-rose-700 dark:text-rose-400">
                  Expired
                </p>
                <p className="text-xl font-extrabold text-rose-900 dark:text-rose-200">
                  {s.expiredMemberships}
                </p>
              </div>
            </div>

            {planDistribution.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400 py-4 text-center">
                No active plan subscriptions yet.
              </p>
            ) : (
              <div className="space-y-3">
                {planDistribution.map((plan) => (
                  <div key={plan.planId} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-slate-700 dark:text-zinc-200">
                        {plan.name}{" "}
                        <span className="text-slate-400 dark:text-zinc-500">
                          ({formatCurrency(plan.price)})
                        </span>
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {plan.count} ({plan.percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 dark:bg-emerald-400 rounded-full"
                        style={{ width: `${Math.max(3, plan.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-zinc-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <TrophyIcon className="w-5 h-5 text-amber-500" />
                  New Signups (This Month)
                </h3>
              </div>
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-4xl font-extrabold text-slate-900 dark:text-white">
                  {membershipGoal.achieved}
                </span>
                <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
                  Target: {goalTarget} ({goalProgress}%)
                </span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-zinc-800 rounded-full h-3 overflow-hidden">
                <div
                  className="h-3 rounded-full bg-emerald-500 dark:bg-emerald-400 transition-all duration-700"
                  style={{ width: `${goalProgress}%` }}
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-3">
                {goalProgress >= 100
                  ? "Monthly acquisition goal achieved!"
                  : `${Math.max(0, goalTarget - membershipGoal.achieved)} more active memberships to reach monthly target.`}
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-zinc-400">Cancelled Bookings (Month)</span>
              <span className="font-bold text-slate-900 dark:text-zinc-100">
                {s.cancelledBookingsThisMonth}
              </span>
            </div>
          </div>
        </section>

        {/* Live Schedule, Expiring Memberships & Recent Check-Ins */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Today's Schedule */}
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100 dark:border-zinc-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarDaysIcon className="w-5 h-5 text-purple-500" />
                Today&apos;s Schedule
              </h2>
              <Link
                href={`/admin/${adminSlug}/fitness-bookings`}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
              >
                Full Schedule <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
            {sessions.length > 0 ? (
              <ul className="space-y-3">
                {sessions.map((session) => (
                  <li
                    key={session.id}
                    className="flex justify-between items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-100 dark:border-zinc-800"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {session.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                        Trainer: {session.instructor}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 py-1 px-2.5 rounded-full whitespace-nowrap">
                      {session.time}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-center py-8 text-sm text-slate-500 dark:text-zinc-400">
                No sessions scheduled for today.
              </div>
            )}
          </div>

          {/* Expiring Soon */}
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100 dark:border-zinc-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ExclamationTriangleIcon className="w-5 h-5 text-amber-500" />
                Expiring in 7 Days
              </h2>
              <Link
                href={`/admin/${adminSlug}/fitness-memberships`}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
              >
                Renewals <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
            {expiringMemberships.length > 0 ? (
              <ul className="space-y-3">
                {expiringMemberships.map((item) => (
                  <li
                    key={item.id}
                    className="flex justify-between items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-100 dark:border-zinc-800"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {item.memberName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                        {item.planName} · Ends {item.endDate}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 py-1 px-2.5 rounded-full whitespace-nowrap">
                      {item.daysLeft}d left
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-center py-8 text-sm text-slate-500 dark:text-zinc-400">
                No memberships expiring in the next 7 days.
              </div>
            )}
          </div>

          {/* Recent Check-Ins */}
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100 dark:border-zinc-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ClockIcon className="w-5 h-5 text-sky-500" />
                Recent Check-Ins
              </h2>
              <Link
                href={`/admin/${adminSlug}/fitness-check-in`}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
              >
                Check-In Desk <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
            {recentCheckIns.length > 0 ? (
              <ul className="space-y-3">
                {recentCheckIns.map((ci) => {
                  const granted = ci.status === "SUCCESS";
                  return (
                    <li
                      key={ci.id}
                      className="flex justify-between items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-100 dark:border-zinc-800"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {ci.memberName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                          {ci.locationName} · {ci.method.replace("_", " ")} · {ci.time}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-bold py-1 px-2 rounded-full whitespace-nowrap ${
                          granted
                            ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
                            : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60"
                        }`}
                      >
                        {granted ? "GRANTED" : "DENIED"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="text-center py-8 text-sm text-slate-500 dark:text-zinc-400">
                No recent check-ins recorded.
              </div>
            )}
          </div>
        </section>

        {/* Class Capacity & Churn-Risk Intelligence */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100 dark:border-zinc-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarDaysIcon className="w-5 h-5 text-emerald-500" />
                Class Capacity & Waitlists
              </h2>
              <Link
                href={`/admin/${adminSlug}/fitness-bookings`}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Manage Slots
              </Link>
            </div>
            {Array.isArray(data.upcomingSchedules) && data.upcomingSchedules.length > 0 ? (
              <ul className="space-y-3">
                {data.upcomingSchedules.map((sch) => (
                  <li
                    key={sch.id}
                    className="flex justify-between items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-100 dark:border-zinc-800"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {sch.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                        {sch.time} · {sch.instructor}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                          sch.spotsLeft === 0
                            ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                            : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        {sch.bookedCount}/{sch.maxCapacity} spots
                      </span>
                      {sch.waitlistCount > 0 && (
                        <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1 font-semibold">
                          +{sch.waitlistCount} waitlisted
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-center py-6 text-sm text-slate-500 dark:text-zinc-400">
                No scheduled group class capacity slots yet.
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-sm">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100 dark:border-zinc-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ExclamationTriangleIcon className="w-5 h-5 text-rose-500" />
                At-Risk Members (14d+ Inactive)
              </h2>
              {atRiskMembers.length > 0 && (
                <button
                  disabled={sendingWinBack}
                  onClick={handleWinBack}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {sendingWinBack ? "Sending..." : "Send Win-Back"}
                </button>
              )}
            </div>
            {atRiskMembers.length > 0 ? (
              <ul className="space-y-3">
                {atRiskMembers.map((m) => (
                  <li
                    key={m.consumerId}
                    className="flex justify-between items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-100 dark:border-zinc-800"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {m.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                        {m.planName}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 py-1 px-2.5 rounded-full whitespace-nowrap">
                      {m.daysInactive}d inactive
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-center py-6 text-sm text-slate-500 dark:text-zinc-400">
                All active members have checked in recently.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
