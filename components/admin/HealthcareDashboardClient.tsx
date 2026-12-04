"use client";

import React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  UsersIcon,
  CalendarDaysIcon,
  CurrencyDollarIcon,
  ClipboardDocumentListIcon,
  AcademicCapIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  ArrowRightIcon,
  BeakerIcon,
  ArrowsRightLeftIcon,
  CubeIcon,
  HeartIcon,
  PlusCircleIcon,
  QueueListIcon,
  CreditCardIcon,
  ChartBarIcon,
  Cog6ToothIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

/* -------------------- TYPES -------------------- */

interface AlertItem {
  id: string;
  taskName: string;
  dueTime: string;
  severity?: "CRITICAL" | "WARNING" | "INFO";
  hrefSuffix?: string;
}

interface AppointmentSummary {
  id: string;
  patientName: string;
  doctorName: string;
  service: string;
  status: string;
  time: string;
}

interface PractitionerSummary {
  id: string;
  name: string;
  specialty: string;
  status: string;
  todaysAppointments: number;
}

interface LowStockItem {
  id: string;
  name: string;
  sku?: string;
  quantity: number;
  reorderThreshold: number;
  status: "OUT_OF_STOCK" | "LOW_STOCK";
}

interface Activity {
  id: string;
  type: string;
  description: string;
  time: string;
}

export interface HealthcareDashboardData {
  facility?: {
    name?: string;
    currency?: string;
  };
  metrics: {
    totalActivePatients: number;
    newPatientsThisMonth?: number;
    upcomingAppointments: number;
    appointmentsTodayTotal?: number;
    patientsAwaitingAttention?: number;
    inConsultationCount?: number;
    completedConsultationsToday?: number;
    canceledOrNoShowToday?: number;
    unsignedDocuments: number;
    activePhysicians: number;
    onLeavePhysicians?: number;
    totalStaff?: number;
    activeServicesCount?: number;
    todaysRevenue: number;
    weekRevenue?: number;
    monthRevenue?: number;
    unpaidInvoicesCount?: number;
    overdueInvoicesCount?: number;
    outstandingBalance?: number;
    lowStockCount?: number;
    outOfStockCount?: number;
    pendingReferralsCount?: number;
    dueFollowUpsCount?: number;
    labOrders?: {
      ordered: number;
      processing: number;
      completedUnverified: number;
      verified: number;
    };
  };
  todaysAppointments?: AppointmentSummary[];
  practitioners?: PractitionerSummary[];
  lowStockItems?: LowStockItem[];
  criticalAlerts: AlertItem[];
  recentActivities: Activity[];
  charts?: {
    patientFlow?: {
      labels: string[];
      inflow: number[];
      completed?: number[];
      canceled?: number[];
    };
    revenueTrend?: {
      labels: string[];
      revenue: number[];
    };
  };
}

type Props = HealthcareDashboardData & {
  slug: string;
  companyName?: string;
};

/* -------------------- HELPERS -------------------- */

const statusBadgeClass = (status: string) => {
  switch (String(status).toUpperCase()) {
    case "COMPLETED":
      return "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300";
    case "IN_CONSULTATION":
      return "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300";
    case "CHECKED_IN":
    case "WAITING":
      return "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300";
    case "CANCELED":
    case "NO_SHOW":
      return "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300";
    default:
      return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  }
};

/* -------------------- CHARTS -------------------- */

const PatientFlowChart: React.FC<{
  data?: NonNullable<HealthcareDashboardData["charts"]>["patientFlow"];
  isDark: boolean;
}> = ({ data, isDark }) => {
  const labels = data?.labels || [];
  const inflow = data?.inflow || [];
  const completed = data?.completed || [];
  const hasAnyData = inflow.some((v: number) => v > 0) || completed.some((v: number) => v > 0);

  if (!labels.length || !hasAnyData) {
    return (
      <div className="h-[280px] flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 px-4">
        <CalendarDaysIcon className="w-9 h-9 mb-2 opacity-60" />
        <p className="text-sm font-medium">No appointment volume recorded in the last 7 days</p>
        <p className="text-xs mt-1">Scheduled and completed visits will chart here automatically.</p>
      </div>
    );
  }

  const series = [
    { name: "Total Appointments", data: inflow },
    ...(completed.length ? [{ name: "Completed", data: completed }] : []),
  ];

  const options: any = {
    chart: {
      type: "area",
      toolbar: { show: false },
      background: "transparent",
      fontFamily: "inherit",
    },
    theme: { mode: isDark ? "dark" : "light" },
    colors: ["#0d9488", "#3b82f6"],
    dataLabels: { enabled: false },
    stroke: { curve: "smooth", width: 2.5 },
    fill: {
      type: "gradient",
      gradient: { opacityFrom: 0.35, opacityTo: 0.05 },
    },
    grid: {
      borderColor: isDark ? "#1e293b" : "#e2e8f0",
      strokeDashArray: 4,
    },
    xaxis: {
      categories: labels,
      labels: { style: { colors: isDark ? "#94a3b8" : "#64748b" } },
    },
    yaxis: {
      min: 0,
      forceNiceScale: true,
      labels: { style: { colors: isDark ? "#94a3b8" : "#64748b" } },
    },
    legend: {
      position: "top",
      horizontalAlign: "right",
      labels: { colors: isDark ? "#cbd5e1" : "#334155" },
    },
  };

  return <Chart options={options} series={series} type="area" height={280} />;
};

const RevenueTrendChart: React.FC<{
  data?: { labels: string[]; revenue: number[] };
  currency: string;
  isDark: boolean;
}> = ({ data, currency, isDark }) => {
  const labels = data?.labels || [];
  const revenue = data?.revenue || [];
  const hasAnyData = revenue.some((v) => v > 0);

  if (!labels.length || !hasAnyData) {
    return (
      <div className="h-[280px] flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 px-4">
        <CurrencyDollarIcon className="w-9 h-9 mb-2 opacity-60" />
        <p className="text-sm font-medium">No paid invoice revenue in the last 7 days</p>
        <p className="text-xs mt-1">Paid patient invoices will appear here automatically.</p>
      </div>
    );
  }

  const options: any = {
    chart: {
      type: "bar",
      toolbar: { show: false },
      background: "transparent",
      fontFamily: "inherit",
    },
    theme: { mode: isDark ? "dark" : "light" },
    colors: ["#10b981"],
    plotOptions: {
      bar: { borderRadius: 6, columnWidth: "48%" },
    },
    dataLabels: { enabled: false },
    grid: {
      borderColor: isDark ? "#1e293b" : "#e2e8f0",
      strokeDashArray: 4,
    },
    xaxis: {
      categories: labels,
      labels: { style: { colors: isDark ? "#94a3b8" : "#64748b" } },
    },
    yaxis: {
      min: 0,
      labels: {
        style: { colors: isDark ? "#94a3b8" : "#64748b" },
        formatter: (val: number) => `${currency} ${Math.round(val).toLocaleString()}`,
      },
    },
  };

  return (
    <Chart
      options={options}
      series={[{ name: "Collected Revenue", data: revenue }]}
      type="bar"
      height={280}
    />
  );
};

/* -------------------- MAIN COMPONENT -------------------- */

export default function HealthcareSystemOverview({
  facility,
  metrics,
  todaysAppointments = [],
  practitioners = [],
  lowStockItems = [],
  criticalAlerts = [],
  charts,
  slug,
  companyName,
}: Props) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const base = `/admin/${slug}`;
  const currency = facility?.currency || "KES";
  const displayFacilityName = facility?.name || companyName || "Healthcare Facility";

  const safeMetrics = {
    totalActivePatients: metrics?.totalActivePatients ?? 0,
    newPatientsThisMonth: metrics?.newPatientsThisMonth ?? 0,
    upcomingAppointments: metrics?.upcomingAppointments ?? 0,
    appointmentsTodayTotal: metrics?.appointmentsTodayTotal ?? 0,
    patientsAwaitingAttention: metrics?.patientsAwaitingAttention ?? 0,
    inConsultationCount: metrics?.inConsultationCount ?? 0,
    completedConsultationsToday: metrics?.completedConsultationsToday ?? 0,
    canceledOrNoShowToday: metrics?.canceledOrNoShowToday ?? 0,
    unsignedDocuments: metrics?.unsignedDocuments ?? 0,
    activePhysicians: metrics?.activePhysicians ?? 0,
    onLeavePhysicians: metrics?.onLeavePhysicians ?? 0,
    totalStaff: metrics?.totalStaff ?? 0,
    activeServicesCount: metrics?.activeServicesCount ?? 0,
    todaysRevenue: metrics?.todaysRevenue ?? 0,
    weekRevenue: metrics?.weekRevenue ?? 0,
    monthRevenue: metrics?.monthRevenue ?? 0,
    unpaidInvoicesCount: metrics?.unpaidInvoicesCount ?? 0,
    overdueInvoicesCount: metrics?.overdueInvoicesCount ?? 0,
    outstandingBalance: metrics?.outstandingBalance ?? 0,
    lowStockCount: metrics?.lowStockCount ?? 0,
    outOfStockCount: metrics?.outOfStockCount ?? 0,
    pendingReferralsCount: metrics?.pendingReferralsCount ?? 0,
    dueFollowUpsCount: metrics?.dueFollowUpsCount ?? 0,
    labOrders: metrics?.labOrders ?? {
      ordered: 0,
      processing: 0,
      completedUnverified: 0,
      verified: 0,
    },
  };

  const fmtMoney = (n?: number) =>
    `${currency} ${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const kpiCards = [
    {
      title: "Active Patients",
      value: safeMetrics.totalActivePatients.toLocaleString(),
      sub: `+${safeMetrics.newPatientsThisMonth} registered this month`,
      icon: UsersIcon,
      accent: "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50",
      href: `${base}/health-patients`,
    },
    {
      title: "Today's Appointments",
      value: safeMetrics.appointmentsTodayTotal.toLocaleString(),
      sub: `${safeMetrics.upcomingAppointments} upcoming · ${safeMetrics.completedConsultationsToday} completed`,
      icon: CalendarDaysIcon,
      accent: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50",
      href: `${base}/health-appointments`,
    },
    {
      title: "Awaiting Attention",
      value: safeMetrics.patientsAwaitingAttention.toLocaleString(),
      sub: `${safeMetrics.inConsultationCount} in consultation · ${safeMetrics.canceledOrNoShowToday} missed/canceled`,
      icon: QueueListIcon,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50",
      href: `${base}/health-queue`,
    },
    {
      title: "Doctors On-Duty",
      value: safeMetrics.activePhysicians.toLocaleString(),
      sub: `${safeMetrics.onLeavePhysicians} on leave · ${safeMetrics.totalStaff} active staff`,
      icon: AcademicCapIcon,
      accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50",
      href: `${base}/health-doctors`,
    },
    {
      title: "Today's Revenue",
      value: fmtMoney(safeMetrics.todaysRevenue),
      sub: `30d: ${fmtMoney(safeMetrics.monthRevenue)} · ${safeMetrics.unpaidInvoicesCount} unpaid (${fmtMoney(safeMetrics.outstandingBalance)})`,
      icon: CurrencyDollarIcon,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50",
      href: `${base}/health-billing`,
    },
    {
      title: "Operational Alerts",
      value: criticalAlerts.length.toLocaleString(),
      sub:
        criticalAlerts.length > 0
          ? "Actionable items requiring review"
          : "All clinic operations nominal",
      icon: ExclamationTriangleIcon,
      accent:
        criticalAlerts.length > 0
          ? "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50"
          : "text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800",
      href: "#operational-alerts",
    },
  ];

  const quickActions = [
    { label: "Reception & Queue", href: `${base}/health-queue`, icon: QueueListIcon, primary: true },
    { label: "Appointments", href: `${base}/health-appointments`, icon: CalendarDaysIcon },
    { label: "Patients", href: `${base}/health-patients`, icon: PlusCircleIcon },
    { label: "Billing & Invoices", href: `${base}/health-billing`, icon: CreditCardIcon },
    { label: "Clinic POS", href: `${base}/health-pos`, icon: CurrencyDollarIcon },
  ];

  const quickModules = [
    { label: "Doctors & Schedules", href: `${base}/health-doctors`, icon: AcademicCapIcon },
    { label: "Clinic Staff", href: `${base}/health-staff`, icon: UsersIcon },
    { label: "Medical Services", href: `${base}/health-services`, icon: HeartIcon },
    { label: "Prescriptions", href: `${base}/health-prescriptions`, icon: ClipboardDocumentListIcon },
    { label: "Laboratory", href: `${base}/health-lab`, icon: BeakerIcon },
    { label: "Referrals & Follow-ups", href: `${base}/health-referrals`, icon: ArrowsRightLeftIcon },
    { label: "Medical Inventory", href: `${base}/health-inventory`, icon: CubeIcon },
    { label: "Clinic Reports", href: `${base}/health-reports`, icon: ChartBarIcon },
    { label: "Clinic Settings", href: `${base}/health-settings`, icon: Cog6ToothIcon },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16 transition-colors">
      <div className="max-w-7xl mx-auto py-6 sm:py-8 px-4 sm:px-6 space-y-6 sm:space-y-8">
        {/* 1. HEADER & QUICK ACTIONS */}
        <header className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
          <div className="flex flex-col md:flex-row justify-between gap-4 md:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                  Live Clinic Operations
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{todayLabel}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black mt-2 tracking-tight">
                {displayFacilityName}
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Patient flow, reception queue, practitioner availability, diagnostics, and clinic billing overview.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {quickActions.map((act) => (
                <Link
                  key={act.label}
                  href={act.href}
                  className={
                    act.primary
                      ? "inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-sm transition"
                      : "inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium transition"
                  }
                >
                  <act.icon className="w-4 h-4" />
                  <span>{act.label}</span>
                </Link>
              ))}
            </div>
          </div>
        </header>

        {/* 2. KEY PERFORMANCE INDICATORS */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {kpiCards.map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className="group p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md hover:border-teal-300 dark:hover:border-teal-700 transition flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {card.title}
                  </p>
                  <p className="text-2xl sm:text-3xl font-extrabold mt-1.5 tracking-tight">
                    {card.value}
                  </p>
                </div>
                <div className={`p-2.5 rounded-xl ${card.accent}`}>
                  <card.icon className="w-6 h-6" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{card.sub}</p>
                <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-teal-600 dark:group-hover:text-teal-400 shrink-0 transition" />
              </div>
            </Link>
          ))}
        </section>

        {/* 3. MAIN OPERATIONAL SECTION: TODAY'S SCHEDULE & OPERATIONAL ALERTS */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Today's Appointments & Queue */}
          <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold">Today&apos;s Appointments &amp; Patient Flow</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Operational schedule without exposing confidential clinical notes
                </p>
              </div>
              <Link
                href={`${base}/health-queue`}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
              >
                Open Queue <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>

            {todaysAppointments.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs uppercase text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pr-4 font-semibold">Time</th>
                      <th className="py-2.5 pr-4 font-semibold">Patient</th>
                      <th className="py-2.5 pr-4 font-semibold">Practitioner</th>
                      <th className="py-2.5 pr-4 font-semibold">Service</th>
                      <th className="py-2.5 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {todaysAppointments.map((appt) => (
                      <tr key={appt.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-3 pr-4 whitespace-nowrap font-medium">{appt.time}</td>
                        <td className="py-3 pr-4 whitespace-nowrap">{appt.patientName}</td>
                        <td className="py-3 pr-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {appt.doctorName}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {appt.service}
                        </td>
                        <td className="py-3 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusBadgeClass(
                              appt.status,
                            )}`}
                          >
                            {appt.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-10 text-center text-slate-400 dark:text-slate-500">
                <CalendarDaysIcon className="w-8 h-8 mx-auto mb-2 opacity-60" />
                <p className="text-sm font-medium">No appointments scheduled for today</p>
                <Link
                  href={`${base}/health-appointments`}
                  className="inline-block mt-2 text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                >
                  Schedule an appointment
                </Link>
              </div>
            )}
          </div>

          {/* Operational Alerts */}
          <div
            id="operational-alerts"
            className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col"
          >
            <div className="flex items-center gap-2 mb-4">
              <ExclamationTriangleIcon className="w-5 h-5 text-rose-600 dark:text-rose-400" />
              <h2 className="text-lg font-bold">Operational Alerts</h2>
            </div>

            {criticalAlerts.length > 0 ? (
              <div className="space-y-3 flex-1">
                {criticalAlerts.map((alert) => {
                  const isCrit = alert.severity === "CRITICAL";
                  const isWarn = alert.severity === "WARNING";
                  const boxClass = isCrit
                    ? "bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-900 dark:text-rose-200"
                    : isWarn
                      ? "bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-900 dark:text-amber-200"
                      : "bg-blue-50 dark:bg-blue-950/40 border-blue-500 text-blue-900 dark:text-blue-200";

                  const href = alert.hrefSuffix ? `${base}/${alert.hrefSuffix}` : `${base}/health-appointments`;
                  return (
                    <Link
                      key={alert.id}
                      href={href}
                      className={`block p-3.5 rounded-xl border-l-4 ${boxClass} hover:opacity-90 transition`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold leading-snug">{alert.taskName}</p>
                        <ArrowRightIcon className="w-4 h-4 shrink-0 mt-0.5 opacity-70" />
                      </div>
                      <p className="text-xs opacity-75 mt-1 flex items-center gap-1">
                        <ClockIcon className="w-3.5 h-3.5" />
                        {alert.dueTime}
                      </p>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center text-slate-400 dark:text-slate-500">
                <CheckCircleIcon className="w-9 h-9 mb-2 text-emerald-500 opacity-80" />
                <p className="text-sm font-medium">No pending operational alerts</p>
                <p className="text-xs mt-1">All queues, lab results, invoices, and stock look healthy.</p>
              </div>
            )}
          </div>
        </section>

        {/* 4. DIAGNOSTICS/PHARMACY, PRACTITIONER WORKLOAD & MEDICAL INVENTORY */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Clinical & Diagnostic Operations Summary */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h2 className="text-lg font-bold">Clinical &amp; Diagnostic Pipeline</h2>
            <div className="space-y-3">
              <Link
                href={`${base}/health-prescriptions`}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <div className="flex items-center gap-3">
                  <ClipboardDocumentListIcon className="w-5 h-5 text-orange-500" />
                  <div>
                    <p className="text-sm font-semibold">Pending Prescriptions</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Awaiting pharmacy dispense</p>
                  </div>
                </div>
                <span className="text-lg font-bold">{safeMetrics.unsignedDocuments}</span>
              </Link>

              <Link
                href={`${base}/health-lab`}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <div className="flex items-center gap-3">
                  <BeakerIcon className="w-5 h-5 text-purple-500" />
                  <div>
                    <p className="text-sm font-semibold">Laboratory Orders</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {safeMetrics.labOrders.ordered} ordered · {safeMetrics.labOrders.processing} processing ·{" "}
                      {safeMetrics.labOrders.completedUnverified} unverified
                    </p>
                  </div>
                </div>
                <span className="text-lg font-bold">
                  {safeMetrics.labOrders.ordered +
                    safeMetrics.labOrders.processing +
                    safeMetrics.labOrders.completedUnverified}
                </span>
              </Link>

              <Link
                href={`${base}/health-referrals`}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <div className="flex items-center gap-3">
                  <ArrowsRightLeftIcon className="w-5 h-5 text-cyan-500" />
                  <div>
                    <p className="text-sm font-semibold">Referrals &amp; Follow-ups</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {safeMetrics.dueFollowUpsCount} follow-ups due in 7 days
                    </p>
                  </div>
                </div>
                <span className="text-lg font-bold">{safeMetrics.pendingReferralsCount}</span>
              </Link>

              <Link
                href={`${base}/health-services`}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <div className="flex items-center gap-3">
                  <HeartIcon className="w-5 h-5 text-teal-500" />
                  <div>
                    <p className="text-sm font-semibold">Active Medical Services</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Configured clinic offerings</p>
                  </div>
                </div>
                <span className="text-lg font-bold">{safeMetrics.activeServicesCount}</span>
              </Link>
            </div>
          </div>

          {/* Practitioner Workload & Availability */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Practitioner Availability</h2>
              <Link
                href={`${base}/health-doctors`}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
              >
                Manage
              </Link>
            </div>

            {practitioners.length > 0 ? (
              <div className="space-y-3 flex-1">
                {practitioners.slice(0, 5).map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{doc.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {doc.specialty}
                      </p>
                    </div>
                    <div className="text-right shrink-0 ml-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          doc.status === "ACTIVE"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                        }`}
                      >
                        {doc.status}
                      </span>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {doc.todaysAppointments} today
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center text-slate-400 dark:text-slate-500">
                <AcademicCapIcon className="w-8 h-8 mb-2 opacity-60" />
                <p className="text-sm">No practitioners configured yet</p>
              </div>
            )}
          </div>

          {/* Medical Inventory Alerts */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Medical Stock Alerts</h2>
              <Link
                href={`${base}/health-inventory`}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
              >
                Inventory
              </Link>
            </div>

            {lowStockItems.length > 0 ? (
              <div className="space-y-3 flex-1">
                {lowStockItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{item.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Qty: {item.quantity} (Min: {item.reorderThreshold})
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ml-2 ${
                        item.status === "OUT_OF_STOCK"
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {item.status === "OUT_OF_STOCK" ? "OUT" : "LOW"}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center py-8 text-center text-slate-400 dark:text-slate-500">
                <CubeIcon className="w-8 h-8 mb-2 opacity-60" />
                <p className="text-sm">All medical supplies are adequately stocked</p>
              </div>
            )}
          </div>
        </section>

        {/* 5. PERFORMANCE & TRENDS (REAL DATA) */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <h2 className="text-lg font-bold">7-Day Appointment &amp; Consultation Volume</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Daily scheduled visits compared to completed consultations
            </p>
            <PatientFlowChart data={charts?.patientFlow} isDark={isDark} />
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <h2 className="text-lg font-bold">7-Day Collected Clinic Revenue</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Paid patient invoices · 7d total: {fmtMoney(safeMetrics.weekRevenue)}
            </p>
            <RevenueTrendChart data={charts?.revenueTrend} currency={currency} isDark={isDark} />
          </div>
        </section>

        {/* 6. QUICK MANAGEMENT ACCESS */}
        <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">
            Clinic Management Modules
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {quickModules.map((mod) => (
              <Link
                key={mod.label}
                href={mod.href}
                className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-teal-400 dark:hover:border-teal-600 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition text-sm font-medium"
              >
                <mod.icon className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="truncate">{mod.label}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
