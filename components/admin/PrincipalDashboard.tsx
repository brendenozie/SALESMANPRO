'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import WeeklyLearningImpactCard from '@/components/learning/WeeklyLearningImpactCard';
import ClassMasteryHeatmap from '@/components/school/ClassMasteryHeatmap';
import TermClosingDashboard from '@/components/school/TermClosingDashboard';
import AcademicProgressionCentre from '@/components/school/AcademicProgressionCentre';
import GradingPolicyCard from '@/components/school/GradingPolicyCard';
import type { PrincipalDashboardPayload } from '@/lib/school/schoolService';
import {
  UsersIcon,
  BriefcaseIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  StarIcon,
  ArrowTrendingUpIcon,
  RocketLaunchIcon,
  ClockIcon,
  MegaphoneIcon,
  BanknotesIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ArrowPathIcon,
  AcademicCapIcon,
  FunnelIcon,
} from '@heroicons/react/24/outline';

const ApexCharts = dynamic(() => import('react-apexcharts'), { ssr: false });

interface PrincipalDashboardProps {
  data?: PrincipalDashboardPayload | null;
  adminSlug?: string;
  initialError?: string | null;
}

export default function PrincipalDashboard({
  data: initialData,
  adminSlug,
  initialError = null,
}: PrincipalDashboardProps) {
  const [payload, setPayload] = useState<PrincipalDashboardPayload | null>(initialData ?? null);
  const [loading, setLoading] = useState<boolean>(!initialData && !initialError);
  const [error, setError] = useState<string | null>(initialError);

  const [selectedYearId, setSelectedYearId] = useState<string>(
    initialData?.filters?.activeAcademicYearId || ''
  );
  const [selectedTermId, setSelectedTermId] = useState<string>(
    initialData?.filters?.activeTermId || ''
  );
  const [selectedLevelId, setSelectedLevelId] = useState<string>(
    initialData?.filters?.selectedAcademicLevelId || ''
  );

  // Observe global document.documentElement `dark` class (managed by AdminLayout)
  const [isDark, setIsDark] = useState<boolean>(false);
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const currentSlug = adminSlug || payload?.adminSlug || payload?.companyId || '';

  const fetchDashboard = useCallback(
    async (opts?: { yearId?: string; termId?: string; levelId?: string }) => {
      if (!currentSlug) return;
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        const yId = opts?.yearId !== undefined ? opts.yearId : selectedYearId;
        const tId = opts?.termId !== undefined ? opts.termId : selectedTermId;
        const lId = opts?.levelId !== undefined ? opts.levelId : selectedLevelId;
        if (yId) params.set('academicYearId', yId);
        if (tId) params.set('termId', tId);
        if (lId) params.set('academicLevelId', lId);

        const qs = params.toString();
        const res = await fetch(
          `/api/admin/dashboard/school/${encodeURIComponent(currentSlug)}${qs ? `?${qs}` : ''}`,
          { cache: 'no-store' }
        );
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.message || `Failed to load dashboard (${res.status})`);
        }
        setPayload(json.data);
      } catch (err: any) {
        setError(err?.message || 'Failed to refresh school dashboard.');
      } finally {
        setLoading(false);
      }
    },
    [currentSlug, selectedYearId, selectedTermId, selectedLevelId]
  );

  useEffect(() => {
    if (!initialData && !initialError && currentSlug) {
      fetchDashboard();
    }
  }, [initialData, initialError, currentSlug, fetchDashboard]);

  const handleYearChange = (yearId: string) => {
    setSelectedYearId(yearId);
    const matchingTerms = (payload?.filters?.terms || []).filter((t) => t.academicYearId === yearId);
    const nextTermId = matchingTerms.find((t) => t.isActive)?.id || matchingTerms[0]?.id || '';
    setSelectedTermId(nextTermId);
    fetchDashboard({ yearId, termId: nextTermId, levelId: selectedLevelId });
  };

  const handleTermChange = (termId: string) => {
    setSelectedTermId(termId);
    fetchDashboard({ yearId: selectedYearId, termId, levelId: selectedLevelId });
  };

  const handleLevelChange = (levelId: string) => {
    setSelectedLevelId(levelId);
    fetchDashboard({ yearId: selectedYearId, termId: selectedTermId, levelId });
  };

  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }),
    []
  );

  // Real 7-day attendance chart config (theme-aware)
  const attendanceTrend = payload?.trends?.attendanceDaily || [];
  const hasAttendanceTrendData = attendanceTrend.some((d) => d.total > 0);

  const attendanceChartOptions: any = useMemo(
    () => ({
      chart: {
        type: 'area',
        toolbar: { show: false },
        zoom: { enabled: false },
        background: 'transparent',
        foreColor: isDark ? '#94a3b8' : '#64748b',
      },
      theme: { mode: isDark ? 'dark' : 'light' },
      colors: ['#2563eb'],
      stroke: { curve: 'smooth', width: 3 },
      fill: {
        type: 'gradient',
        gradient: { opacityFrom: isDark ? 0.35 : 0.45, opacityTo: 0.05 },
      },
      grid: {
        borderColor: isDark ? '#1e293b' : '#e2e8f0',
        strokeDashArray: 4,
      },
      xaxis: {
        categories: attendanceTrend.map((d) => d.label),
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: {
        min: 0,
        max: 100,
        labels: { formatter: (v: number) => `${Math.round(v)}%` },
      },
      dataLabels: { enabled: false },
      tooltip: {
        theme: isDark ? 'dark' : 'light',
        y: {
          formatter: (val: number, opts: any) => {
            const point = attendanceTrend[opts?.dataPointIndex];
            return point && point.total > 0
              ? `${val}% (${point.present}/${point.total} present)`
              : 'No attendance marked';
          },
        },
      },
    }),
    [attendanceTrend, isDark]
  );

  const attendanceChartSeries = useMemo(
    () => [{ name: 'Daily Attendance Rate', data: attendanceTrend.map((d) => d.rate) }],
    [attendanceTrend]
  );

  // Real 6-month fee collections chart config (theme-aware)
  const monthlyCollections = payload?.trends?.monthlyCollections || [];
  const hasCollectionData = monthlyCollections.some((m) => m.collected > 0);

  const collectionChartOptions: any = useMemo(
    () => ({
      chart: {
        type: 'bar',
        toolbar: { show: false },
        background: 'transparent',
        foreColor: isDark ? '#94a3b8' : '#64748b',
      },
      theme: { mode: isDark ? 'dark' : 'light' },
      colors: ['#10b981'],
      plotOptions: {
        bar: { borderRadius: 6, columnWidth: '48%' },
      },
      grid: {
        borderColor: isDark ? '#1e293b' : '#e2e8f0',
        strokeDashArray: 4,
      },
      xaxis: {
        categories: monthlyCollections.map((m) => m.label),
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: {
        labels: {
          formatter: (v: number) =>
            v >= 1000 ? `${Math.round(v / 1000)}k` : `${Math.round(v)}`,
        },
      },
      dataLabels: { enabled: false },
      tooltip: {
        theme: isDark ? 'dark' : 'light',
        y: { formatter: (v: number) => `KES ${Number(v).toLocaleString()}` },
      },
    }),
    [monthlyCollections, isDark]
  );

  const collectionChartSeries = useMemo(
    () => [{ name: 'Fees Collected', data: monthlyCollections.map((m) => m.collected) }],
    [monthlyCollections]
  );

  const availableTerms = useMemo(() => {
    const terms = payload?.filters?.terms || [];
    if (!selectedYearId) return terms;
    return terms.filter((t) => t.academicYearId === selectedYearId);
  }, [payload?.filters?.terms, selectedYearId]);

  const overview = payload?.overview;
  const attendance = payload?.attendance;
  const finance = payload?.finance;
  const academics = payload?.academics;
  const alerts = payload?.actionableAlerts || [];
  const upcoming = payload?.upcoming;
  const recentActivity = payload?.recentActivity || [];

  const admissionDelta =
    overview ? overview.newAdmissionsThisMonth - overview.newAdmissionsLastMonth : 0;

  const attendanceDelta =
    attendance && attendance.rateToday !== null && attendance.previousDayRate !== null
      ? attendance.rateToday - attendance.previousDayRate
      : null;

  return (
    <div className="p-4 sm:p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-screen transition-colors">
      {/* Header & Global Period Filters */}
      <div className="mb-6 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white lg:text-3xl">
            School Admin Command Center
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {payload?.filters?.activeTermLabel
              ? `${payload.filters.activeTermLabel} • Live operational overview`
              : 'Live school operations, academics, attendance & finance'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 bg-white dark:bg-slate-900 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 shadow-sm">
            <CalendarDaysIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span>{todayLabel}</span>
          </div>

          {(payload?.filters?.academicYears?.length || 0) > 0 && (
            <select
              aria-label="Filter by Academic Year"
              value={selectedYearId}
              onChange={(e) => handleYearChange(e.target.value)}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {payload!.filters.academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </select>
          )}

          {availableTerms.length > 0 && (
            <select
              aria-label="Filter by Term"
              value={selectedTermId}
              onChange={(e) => handleTermChange(e.target.value)}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {availableTerms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}

          {(payload?.filters?.academicLevels?.length || 0) > 0 && (
            <div className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5">
              <FunnelIcon className="h-3.5 w-3.5 text-slate-400" />
              <select
                aria-label="Filter by Academic Level"
                value={selectedLevelId}
                onChange={(e) => handleLevelChange(e.target.value)}
                className="bg-transparent text-slate-700 dark:text-slate-200 text-xs font-semibold focus:outline-none"
              >
                <option value="" className="dark:bg-slate-900">
                  All Levels / Classes
                </option>
                {payload!.filters.academicLevels.map((lvl) => (
                  <option key={lvl.id} value={lvl.id} className="dark:bg-slate-900">
                    {lvl.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => fetchDashboard()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl px-3 py-2 transition disabled:opacity-50"
          >
            <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* API Error Banner */}
      {error && (
        <div className="mb-6 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-rose-800 dark:text-rose-200 text-sm font-semibold">
            <ExclamationTriangleIcon className="h-5 w-5 flex-shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchDashboard()}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition"
          >
            Retry
          </button>
        </div>
      )}

      {/* A. School Overview KPI Cards (All clickable to destination pages) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 mb-6">
        <Link
          href={`/admin/${currentSlug}/students`}
          className="group bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 transition"
        >
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Enrolled Students
            </p>
            <UsersIcon className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <h3 className="text-2xl font-black text-slate-900 dark:text-white">
            {overview ? overview.totalStudents.toLocaleString() : '—'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {overview
              ? `${overview.newAdmissionsThisMonth} new this month (${admissionDelta >= 0 ? '+' : ''}${admissionDelta} vs last mo)`
              : 'Loading enrollment...'}
          </p>
        </Link>

        <Link
          href={`/admin/${currentSlug}/teachers`}
          className="group bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-600 transition"
        >
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Teachers & Staff
            </p>
            <BriefcaseIcon className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <h3 className="text-2xl font-black text-slate-900 dark:text-white">
            {overview ? overview.activeTeachers.toLocaleString() : '—'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {overview
              ? `${overview.onLeaveTeachers} on leave • ${overview.activeStaff} active staff`
              : 'Loading faculty...'}
          </p>
        </Link>

        <Link
          href={`/admin/${currentSlug}/attendance`}
          className="group bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-600 transition"
        >
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Attendance Today
            </p>
            <CheckCircleIcon className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          </div>
          <h3 className="text-2xl font-black text-slate-900 dark:text-white">
            {attendance
              ? attendance.rateToday !== null
                ? `${attendance.rateToday}%`
                : 'Not Marked'
              : '—'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {attendance
              ? attendance.markedToday > 0
                ? `${attendance.presentToday} present, ${attendance.absentToday} absent${
                    attendanceDelta !== null && attendance.previousDayLabel
                      ? ` (${attendanceDelta >= 0 ? '+' : ''}${attendanceDelta}% vs ${attendance.previousDayLabel})`
                      : ''
                  }`
                : `${overview?.totalClassrooms || 0} classroom(s) awaiting roll call`
              : 'Loading attendance...'}
          </p>
        </Link>

        {finance ? (
          <Link
            href={`/admin/${currentSlug}/fee`}
            className="group bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 hover:border-violet-400 dark:hover:border-violet-600 transition"
          >
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Outstanding Fees
              </p>
              <BanknotesIcon className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            </div>
            <h3 className="text-2xl font-black text-slate-900 dark:text-white">
              KES {finance.outstandingFees.toLocaleString()}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              {finance.collectionRate !== null
                ? `${finance.collectionRate}% collected • ${finance.overdueCount} overdue`
                : 'No fee invoices billed for period'}
            </p>
          </Link>
        ) : (
          <Link
            href={`/admin/${currentSlug}/classrooms`}
            className="group bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 hover:border-violet-400 dark:hover:border-violet-600 transition"
          >
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Classes & Subjects
              </p>
              <BookOpenIcon className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            </div>
            <h3 className="text-2xl font-black text-slate-900 dark:text-white">
              {overview ? overview.totalClassrooms.toLocaleString() : '—'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              {overview
                ? `${overview.totalAcademicLevels} levels • ${overview.totalCourses} published courses`
                : 'Loading classes...'}
            </p>
          </Link>
        )}
      </div>

      {/* B. Administrative Attention (Priority Hierarchy) */}
      {alerts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 mb-6">
          {alerts.map((alert) => {
            const tone =
              alert.severity === 'critical'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-900 dark:text-rose-100'
                : alert.severity === 'warning'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-100'
                : 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900/60 text-blue-900 dark:text-blue-100';

            const badge =
              alert.severity === 'critical'
                ? 'bg-rose-600 text-white'
                : alert.severity === 'warning'
                ? 'bg-amber-600 text-white'
                : 'bg-blue-600 text-white';

            return (
              <Link
                key={alert.id}
                href={alert.href}
                className={`p-4 rounded-2xl border flex items-center justify-between gap-3 transition hover:shadow-md ${tone}`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${badge}`}>
                      {alert.severity}
                    </span>
                    <p className="text-xs font-extrabold truncate">{alert.title}</p>
                  </div>
                  <p className="text-[11px] opacity-85 line-clamp-1">{alert.detail}</p>
                </div>
                <span className="text-xs font-bold flex-shrink-0">Resolve →</span>
              </Link>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        {/* Left 8 columns: Operations, Finance & Academics */}
        <div className="lg:col-span-8 space-y-6">
          {/* C1. Attendance Trend Chart (7 Days) */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  7-Day Student Attendance Trend
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Live daily attendance percentage (Present + Tardy over marked records)
                </p>
              </div>
              <Link
                href={`/admin/${currentSlug}/attendance`}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Open Roll Call →
              </Link>
            </div>

            {hasAttendanceTrendData ? (
              <ApexCharts
                options={attendanceChartOptions}
                series={attendanceChartSeries}
                type="area"
                height={270}
              />
            ) : (
              <div className="py-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  No attendance records logged in the last 7 days.
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Teachers and admins can mark daily attendance to populate this trend.
                </p>
              </div>
            )}
          </div>

          {/* C2. Financial Overview (Permitted Roles Only) */}
          {finance && (
            <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Fee Collection & Financial Overview
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Billed vs collected fees and 6-month payment trend
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-bold">
                  <Link href={`/admin/${currentSlug}/fee-invoices`} className="text-blue-600 dark:text-blue-400 hover:underline">
                    Invoices
                  </Link>
                  <Link href={`/admin/${currentSlug}/fee-profit-loss`} className="text-emerald-600 dark:text-emerald-400 hover:underline">
                    P&L Report →
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Billed</p>
                  <p className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                    KES {finance.totalBilled.toLocaleString()}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Collected</p>
                  <p className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                    KES {finance.totalCollected.toLocaleString()}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">This Month</p>
                  <p className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                    KES {finance.collectedThisMonth.toLocaleString()}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Prev: KES {finance.collectedLastMonth.toLocaleString()}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Recorded Expenses</p>
                  <p className="text-base font-black text-rose-600 dark:text-rose-400 mt-0.5">
                    KES {finance.totalExpenses.toLocaleString()}
                  </p>
                </div>
              </div>

              {hasCollectionData ? (
                <ApexCharts
                  options={collectionChartOptions}
                  series={collectionChartSeries}
                  type="bar"
                  height={230}
                />
              ) : (
                <div className="py-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    No fee payments recorded in the last 6 months.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* D. Academic Performance & Pending Grading */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ArrowTrendingUpIcon className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  Subject Performance
                </h3>
                <Link
                  href={`/admin/${currentSlug}/grading-report-card`}
                  className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Report Cards →
                </Link>
              </div>
              <div className="space-y-3">
                {!academics || academics.subjectPerformance.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                    No graded records found for the selected period.
                  </p>
                ) : (
                  academics.subjectPerformance.map((item) => (
                    <div
                      key={item.courseName}
                      className="flex justify-between items-center p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {item.courseName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.gradedCount} graded • {item.passRate}% pass rate
                        </p>
                      </div>
                      <span
                        className={`text-sm font-black flex-shrink-0 ${
                          item.currentAvg >= 50
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {item.currentAvg}%
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Upcoming Exams & School Events */}
            <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <AcademicCapIcon className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                  Upcoming Exams & Events
                </h3>
                <Link
                  href={`/admin/${currentSlug}/exams`}
                  className="text-xs font-bold text-violet-600 dark:text-violet-400 hover:underline"
                >
                  Exams →
                </Link>
              </div>
              <div className="space-y-2.5">
                {(upcoming?.exams?.length || 0) === 0 && (upcoming?.events?.length || 0) === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                    No upcoming exams or events in the next 14 days.
                  </p>
                ) : (
                  <>
                    {upcoming?.exams?.slice(0, 3).map((ex) => (
                      <Link
                        key={ex.id}
                        href={`/admin/${currentSlug}/exams`}
                        className="block p-3 rounded-xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-100 dark:border-violet-900/50 hover:border-violet-300 dark:hover:border-violet-700 transition"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {ex.title}
                          </span>
                          <span className="text-[10px] font-bold text-violet-700 dark:text-violet-300 flex-shrink-0">
                            {new Date(ex.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {[ex.courseName, ex.levelName].filter(Boolean).join(' • ') || 'Scheduled Exam'}
                        </p>
                      </Link>
                    ))}
                    {upcoming?.events?.slice(0, 3).map((ev) => (
                      <Link
                        key={ev.id}
                        href={`/admin/${currentSlug}/school-events`}
                        className="block p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 transition"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {ev.title}
                          </span>
                          <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 flex-shrink-0">
                            {new Date(ev.startDateTime).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                        {ev.location && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {ev.location}
                          </p>
                        )}
                      </Link>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 columns: Shortcuts, Spotlight, Announcements & Activity */}
        <div className="lg:col-span-4 space-y-6">
          {/* Command Shortcuts (All verified canonical routes) */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <RocketLaunchIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              Command Shortcuts
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href={`/admin/${currentSlug}/students`}
                className="p-3 bg-slate-50 dark:bg-slate-800/70 hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-slate-200/70 dark:border-slate-700/60 rounded-2xl transition"
              >
                <div className="text-blue-600 dark:text-blue-400 font-bold text-xs">Students →</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Admissions & profiles</div>
              </Link>
              <Link
                href={`/admin/${currentSlug}/staff-members`}
                className="p-3 bg-slate-50 dark:bg-slate-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-slate-200/70 dark:border-slate-700/60 rounded-2xl transition"
              >
                <div className="text-emerald-600 dark:text-emerald-400 font-bold text-xs">Staffing →</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Faculty & roles</div>
              </Link>
              <Link
                href={`/admin/${currentSlug}/grading-report-card`}
                className="p-3 bg-slate-50 dark:bg-slate-800/70 hover:bg-violet-50 dark:hover:bg-violet-950/40 border border-slate-200/70 dark:border-slate-700/60 rounded-2xl transition"
              >
                <div className="text-violet-600 dark:text-violet-400 font-bold text-xs">Report Cards →</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">CBC & transcripts</div>
              </Link>
              <Link
                href={`/admin/${currentSlug}/attendance`}
                className="p-3 bg-slate-50 dark:bg-slate-800/70 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-slate-200/70 dark:border-slate-700/60 rounded-2xl transition"
              >
                <div className="text-amber-600 dark:text-amber-400 font-bold text-xs">Attendance →</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Daily roll call</div>
              </Link>
              {finance && (
                <>
                  <Link
                    href={`/admin/${currentSlug}/fee`}
                    className="p-3 bg-slate-50 dark:bg-slate-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-slate-200/70 dark:border-slate-700/60 rounded-2xl transition"
                  >
                    <div className="text-emerald-600 dark:text-emerald-400 font-bold text-xs">Fee Ledger →</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Balances & receipts</div>
                  </Link>
                  <Link
                    href={`/admin/${currentSlug}/fee-invoices`}
                    className="p-3 bg-slate-50 dark:bg-slate-800/70 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200/70 dark:border-slate-700/60 rounded-2xl transition"
                  >
                    <div className="text-indigo-600 dark:text-indigo-400 font-bold text-xs">Fee Invoices →</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Mass billing & items</div>
                  </Link>
                </>
              )}
              <Link
                href={`/admin/${currentSlug}/lessons`}
                className="p-3 bg-slate-50 dark:bg-slate-800/70 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 border border-slate-200/70 dark:border-slate-700/60 rounded-2xl transition"
              >
                <div className="text-cyan-600 dark:text-cyan-400 font-bold text-xs">Timetable →</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Class schedules</div>
              </Link>
              <Link
                href={`/admin/${currentSlug}/school-reports`}
                className="p-3 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/60 rounded-2xl transition"
              >
                <div className="text-slate-700 dark:text-slate-200 font-bold text-xs">School Reports →</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Analytics & exports</div>
              </Link>
            </div>
          </div>

          {/* Academic Spotlight (Real data only) */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
              <StarIcon className="h-5 w-5 text-amber-500" />
              Academic Spotlight
            </h3>
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="h-10 w-10 rounded-full bg-amber-100 dark:bg-amber-950/60 flex items-center justify-center text-lg flex-shrink-0">
                  🎓
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-black text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                    Top Performing Student
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {academics?.spotlight?.student?.name || 'No graded students yet'}
                  </p>
                  {academics?.spotlight?.student?.detail && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {academics.spotlight.student.detail}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3.5">
                <div className="h-10 w-10 rounded-full bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-lg flex-shrink-0">
                  👨‍🏫
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                    Most Active Grader
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {academics?.spotlight?.teacher?.name || 'No grading activity yet'}
                  </p>
                  {academics?.spotlight?.teacher?.detail && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {academics.spotlight.teacher.detail}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Announcements */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <MegaphoneIcon className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                Announcements
              </h3>
              <Link
                href={`/admin/${currentSlug}/schoolAnnouncements`}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Manage →
              </Link>
            </div>
            <div className="space-y-2.5">
              {!upcoming || upcoming.announcements.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  No active announcements.
                </p>
              ) : (
                upcoming.announcements.map((note) => (
                  <div
                    key={note.id}
                    className={`p-3 rounded-xl text-xs border-l-4 ${
                      note.type === 'warning'
                        ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-800 dark:text-rose-200'
                        : 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 text-blue-800 dark:text-blue-200'
                    }`}
                  >
                    <p className="font-bold">{note.title}</p>
                    {note.text && note.text !== note.title && (
                      <p className="opacity-85 mt-0.5 line-clamp-2">{note.text}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Recent Activity Feed */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <ClockIcon className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              Recent Activity
            </h3>
            <div className="space-y-3">
              {recentActivity.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  No recent school activity recorded.
                </p>
              ) : (
                recentActivity.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-2.5 last:border-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {act.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {act.detail}
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-400 flex-shrink-0">
                      {new Date(act.timestamp).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Weekly Learning-Impact Digest */}
      {payload?.companyId && (
        <>
          <WeeklyLearningImpactCard companyId={payload.companyId} contextType="SCHOOL" />

          <ClassMasteryHeatmap companyId={payload.companyId} slug={effectiveSlug} />

          <GradingPolicyCard companyId={payload.companyId} slug={effectiveSlug} />

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <TermClosingDashboard companyId={payload.companyId} slug={effectiveSlug} />
            <AcademicProgressionCentre companyId={payload.companyId} slug={effectiveSlug} />
          </div>
        </>
      )}
    </div>
  );
}
