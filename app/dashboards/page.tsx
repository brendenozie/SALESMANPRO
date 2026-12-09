"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { motion, AnimatePresence } from "framer-motion";
import {
  BuildingStorefrontIcon,
  PlusIcon,
  ComputerDesktopIcon,
  DevicePhoneMobileIcon,
  ArrowLeftOnRectangleIcon,
  ExclamationCircleIcon,
  ShieldCheckIcon,
  ArrowDownTrayIcon,
  ChevronDownIcon,
  Bars3Icon,
  XMarkIcon,
  GlobeAltIcon,
} from "@heroicons/react/24/outline";

import fit1 from "@/assets/fit1.png";
import PeriodSelector from "@/components/dashboard/PeriodSelector";
import PortfolioKPISection from "@/components/dashboard/PortfolioKPISection";
import PortfolioTrendsChart from "@/components/dashboard/PortfolioTrendsChart";
import TopPerformingStores from "@/components/dashboard/TopPerformingStores";
import OperationalAlertsSection from "@/components/dashboard/OperationalAlertsSection";
import RecentActivityFeed from "@/components/dashboard/RecentActivityFeed";
import { ReportingPeriod } from "@/lib/dashboard/dateRangeHelper";
import { PortfolioDashboardData } from "@/lib/dashboard/portfolioService";

const fetcher = async (url: string) => {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.message || "Failed to load portfolio overview");
  }
  const json = await res.json();
  return json.data;
};

// ------------------------------------------------------------------
// --- 1. SKELETON SCREEN LOADER ---
// ------------------------------------------------------------------
function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      {/* Top Navbar Skeleton */}
      <div className="h-16 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        <div className="max-w-7xl w-full mx-auto flex justify-between items-center animate-pulse">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-5 w-36 bg-zinc-200 dark:bg-zinc-800 rounded" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-28 bg-zinc-200 dark:bg-zinc-800 rounded-lg hidden sm:block" />
            <div className="h-9 w-24 bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 animate-pulse">
        {/* Header Skeleton */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 flex flex-col md:flex-row justify-between gap-6">
          <div className="space-y-3">
            <div className="h-5 w-28 bg-zinc-200 dark:bg-zinc-800 rounded-full" />
            <div className="h-9 w-64 bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
            <div className="h-4 w-80 max-w-full bg-zinc-100 dark:bg-zinc-800/60 rounded" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="h-10 w-36 bg-zinc-200 dark:bg-zinc-800 rounded-xl" />
            <div className="h-10 w-32 bg-zinc-200 dark:bg-zinc-800 rounded-xl" />
          </div>
        </div>

        {/* 8 KPI Cards Grid Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <div
              key={i}
              className="h-36 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4"
            >
              <div className="flex justify-between items-center">
                <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800" />
                <div className="w-16 h-5 rounded-md bg-zinc-100 dark:bg-zinc-800" />
              </div>
              <div className="h-7 w-28 bg-zinc-200 dark:bg-zinc-800 rounded" />
              <div className="h-3.5 w-40 bg-zinc-100 dark:bg-zinc-800/70 rounded" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// --- 2. MAIN ADMIN DASHBOARD ---
// ------------------------------------------------------------------
export default function AdminDashboardPage() {
  const { data: session, status } = useSession();
  const pathname = usePathname();

  const [greeting, setGreeting] = useState("Good Day");
  const [period, setPeriod] = useState<ReportingPeriod>("last7days");
  const [scope, setScope] = useState<"mine" | "all">("all");
  const [customRange, setCustomRange] = useState<{ start?: string; end?: string }>({});
  const [rankingMetric, setRankingMetric] = useState("revenue");
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Mobile menu & Client Downloads dropdown states
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [appsDropdownOpen, setAppsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isSuperAdmin =
    (session?.user as any)?.role === "SUPER_ADMIN" ||
    session?.user?.email === "brendenozie@gmail.com";

  // Authentication Redirect
  if (status === "unauthenticated") {
    if (typeof window !== "undefined") {
      const callbackUrl = `${window.location.origin}${pathname}`;
      const authUrl = new URL("https://auth.salesmanpro.store/signin");
      authUrl.searchParams.set("callbackUrl", callbackUrl);
      window.location.href = authUrl.toString();
    }
    return null;
  }

  // Greeting by local time
  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting("Good Morning");
    else if (hour < 18) setGreeting("Good Afternoon");
    else setGreeting("Good Evening");
  }, []);

  // Close downloads dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setAppsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const userName = session?.user?.name?.split(" ")[0] || "Administrator";

  // Build SWR Query URL
  const queryParams = new URLSearchParams();
  queryParams.set("period", period);
  if (isSuperAdmin && scope === "all") {
    queryParams.set("scope", "all");
  }
  if (period === "custom" && customRange.start && customRange.end) {
    queryParams.set("startDate", customRange.start);
    queryParams.set("endDate", customRange.end);
  }
  queryParams.set("rankingMetric", rankingMetric);

  const endpointUrl = session?.user?.id
    ? `/api/admin/dashboard/overview?${queryParams.toString()}`
    : null;

  const {
    data: dashboardData,
    error,
    isLoading,
    mutate,
  } = useSWR<PortfolioDashboardData>(endpointUrl, fetcher, {
    revalidateOnFocus: false,
    revalidateIfStale: true,
    dedupingInterval: 30000,
  });

  const handlePeriodChange = (newPeriod: ReportingPeriod, start?: string, end?: string) => {
    setPeriod(newPeriod);
    if (newPeriod === "custom" && start && end) {
      setCustomRange({ start, end });
    } else {
      setCustomRange({});
    }
  };

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      const refreshParams = new URLSearchParams(queryParams);
      refreshParams.set("refresh", "true");
      await mutate(
        await fetcher(`/api/admin/dashboard/overview?${refreshParams.toString()}`),
        false
      );
    } catch (e) {
      console.error("Refresh error:", e);
    } finally {
      setIsRefreshing(false);
    }
  };

  if (status === "loading" || (isLoading && !dashboardData)) {
    return <DashboardSkeleton />;
  }

  const kpis = dashboardData?.kpis;
  const totalStores = kpis?.totalStores.total || 0;
  const currency = dashboardData?.primaryCurrency || "KES";
  const periodLabel = dashboardData?.metadata.periodLabel || "Last 7 Days";

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.06 } },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
    },
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50 font-sans selection:bg-orange-500/20 transition-colors duration-200">
      {/* --- STICKY TOP NAVIGATION BAR --- */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand Identity */}
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-9 h-9 bg-zinc-100 dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shrink-0">
              <img src={fit1.src} alt="SalesmanPro" className="w-5 h-5 object-contain" />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight text-zinc-900 dark:text-white leading-none">
                  Salesman<span className="text-orange-600 dark:text-orange-500">Pro</span>
                </span>
                <span className="hidden xs:inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
                  BI Hub
                </span>
              </div>
            </div>
          </div>

          {/* Desktop Navigation Actions */}
          <div className="hidden md:flex items-center gap-2.5">
            {isSuperAdmin && (
              <Link
                href="/super-admin"
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-500/20 transition-colors"
              >
                <ShieldCheckIcon className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Super Admin</span>
              </Link>
            )}

            <Link
              href="/stores"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 transition-colors"
            >
              <BuildingStorefrontIcon className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
              <span>Store Manager</span>
            </Link>

            {/* Client Apps Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setAppsDropdownOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
              >
                <ArrowDownTrayIcon className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                <span>Client Apps</span>
                <ChevronDownIcon
                  className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-150 ${
                    appsDropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <AnimatePresence>
                {appsDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg p-1.5 z-50"
                  >
                    <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                      POS & Offline Runtimes
                    </div>
                    <a
                      href="/api/download-desktop"
                      download="SalesmanProDesktop-2.7.7-win-x64-OfflineUSB.zip"
                      onClick={() => setAppsDropdownOpen(false)}
                      className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                        <ComputerDesktopIcon className="w-4 h-4" />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                          Windows Desktop v2.7
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Offline-First x64 (.zip)
                        </span>
                      </div>
                    </a>

                    <a
                      href="/download-mobile/app-release.apk"
                      onClick={() => setAppsDropdownOpen(false)}
                      className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors mt-0.5"
                    >
                      <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                        <DevicePhoneMobileIcon className="w-4 h-4" />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                          Android POS Mobile
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Direct Installer (.apk)
                        </span>
                      </div>
                    </a>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="h-5 w-px bg-zinc-200 dark:bg-zinc-800 mx-1" />

            <button
              onClick={() => {
                const returnTo = window.location.origin;
                signOut({
                  redirect: true,
                  callbackUrl: `/logout?returnTo=${encodeURIComponent(returnTo)}`,
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl text-zinc-600 dark:text-zinc-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
              title="Sign Out"
            >
              <span>Sign Out</span>
              <ArrowLeftOnRectangleIcon className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile Controls */}
          <div className="flex md:hidden items-center gap-2">
            <Link
              href="/stores/create"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-orange-600 hover:bg-orange-500 text-white transition-colors"
            >
              <PlusIcon className="w-4 h-4 stroke-[2.5]" />
              <span>New Store</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle Navigation Menu"
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              {mobileMenuOpen ? (
                <XMarkIcon className="w-5 h-5" />
              ) : (
                <Bars3Icon className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="md:hidden overflow-hidden border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
            >
              <div className="px-4 py-4 space-y-2">
                {isSuperAdmin && (
                  <Link
                    href="/super-admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/20"
                  >
                    <ShieldCheckIcon className="w-5 h-5" />
                    <span>Super Admin Console</span>
                  </Link>
                )}

                <Link
                  href="/stores"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <BuildingStorefrontIcon className="w-5 h-5 text-zinc-500" />
                  <span>Store Manager</span>
                </Link>

                <div className="pt-2 pb-1 px-3.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Client Downloads
                </div>

                <a
                  href="/api/download-desktop"
                  download="SalesmanProDesktop-2.7.7-win-x64-OfflineUSB.zip"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <span className="flex items-center gap-3">
                    <ComputerDesktopIcon className="w-5 h-5 text-blue-500" />
                    <span>Desktop Runtime v2.7 (Win x64)</span>
                  </span>
                  <ArrowDownTrayIcon className="w-4 h-4 text-zinc-400" />
                </a>

                <a
                  href="/download-mobile/app-release.apk"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <span className="flex items-center gap-3">
                    <DevicePhoneMobileIcon className="w-5 h-5 text-emerald-500" />
                    <span>Android Mobile (.apk)</span>
                  </span>
                  <ArrowDownTrayIcon className="w-4 h-4 text-zinc-400" />
                </a>

                <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <button
                    onClick={() => {
                      const returnTo = window.location.origin;
                      signOut({
                        redirect: true,
                        callbackUrl: `/logout?returnTo=${encodeURIComponent(returnTo)}`,
                      });
                    }}
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                  >
                    <ArrowLeftOnRectangleIcon className="w-5 h-5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* --- MAIN CONTENT WORKSPACE --- */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="space-y-6 sm:space-y-8"
        >
          {/* --- EXECUTIVE OVERVIEW HEADER CARD --- */}
          <motion.section
            variants={itemVariants}
            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-8 shadow-xs"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              {/* Left: Greeting & Context */}
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  <span>Operations Live</span>
                </div>

                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                  {greeting},{" "}
                  <span className="text-orange-600 dark:text-orange-500">{userName}</span>
                </h1>

                <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
                  Real-time revenue, fulfillment, and operational health across{" "}
                  <span className="font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    {totalStores} {totalStores === 1 ? "active store" : "active stores"}
                  </span>
                  .
                </p>
              </div>

              {/* Right: Controls & Primary CTA */}
              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
                {isSuperAdmin && (
                  <div className="grid grid-cols-2 sm:flex items-center p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setScope("mine")}
                      className={`px-3 py-1.5 rounded-lg transition-all text-center ${
                        scope === "mine"
                          ? "bg-white dark:bg-zinc-900 text-orange-600 dark:text-orange-400 shadow-xs"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                      }`}
                    >
                      My Stores
                    </button>
                    <button
                      type="button"
                      onClick={() => setScope("all")}
                      className={`px-3 py-1.5 rounded-lg transition-all text-center ${
                        scope === "all"
                          ? "bg-white dark:bg-zinc-900 text-orange-600 dark:text-orange-400 shadow-xs"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                      }`}
                    >
                      All Platform
                    </button>
                  </div>
                )}

                <div className="w-full sm:w-auto">
                  <PeriodSelector
                    currentPeriod={period}
                    onPeriodChange={handlePeriodChange}
                    lastUpdated={dashboardData?.metadata.lastUpdated}
                    isRefreshing={isRefreshing}
                    onRefresh={handleManualRefresh}
                  />
                </div>

                <Link
                  href="/stores/create"
                  className="hidden md:inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white shadow-xs transition-colors"
                >
                  <PlusIcon className="w-4 h-4 stroke-[2.5]" />
                  <span>New Store</span>
                </Link>
              </div>
            </div>

            {/* Multi-Currency Breakdown Strip */}
            {dashboardData?.currencyBreakdown && dashboardData.currencyBreakdown.length > 1 && (
              <div className="mt-6 pt-5 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-2.5">
                <span className="font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider text-[11px] flex items-center gap-1.5 mr-1">
                  <GlobeAltIcon className="w-4 h-4 text-zinc-400" />
                  <span>Currency Volume:</span>
                </span>
                {dashboardData.currencyBreakdown.map((cb) => (
                  <div
                    key={cb.currency}
                    className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 text-xs"
                  >
                    <span className="w-2 h-2 rounded-full bg-orange-500" />
                    <span className="font-semibold text-zinc-600 dark:text-zinc-300">
                      {cb.currency}
                    </span>
                    <span className="font-mono font-bold text-zinc-900 dark:text-white tabular-nums">
                      {cb.sales.toLocaleString()}
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      ({cb.storeCount} {cb.storeCount === 1 ? "store" : "stores"})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </motion.section>

          {/* --- ERROR BANNER --- */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-400 flex items-center justify-between gap-4 text-sm font-medium"
              >
                <div className="flex items-center gap-3">
                  <ExclamationCircleIcon className="w-5 h-5 shrink-0" />
                  <span>
                    Failed to sync recent metrics: {error.message}. Displaying cached snapshot.
                  </span>
                </div>
                <button
                  onClick={handleManualRefresh}
                  className="px-3 py-1 text-xs font-bold rounded-lg bg-rose-100 dark:bg-rose-500/20 hover:bg-rose-200 dark:hover:bg-rose-500/30 transition-colors shrink-0"
                >
                  Retry
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* --- EMPTY PORTFOLIO STATE --- */}
          {totalStores === 0 && (
            <motion.div
              variants={itemVariants}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-10 sm:p-16 text-center max-w-xl mx-auto space-y-5"
            >
              <div className="mx-auto w-14 h-14 rounded-2xl bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/20 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                <BuildingStorefrontIcon className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-extrabold text-zinc-900 dark:text-white">
                  No Stores in Your Portfolio
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Launch your first storefront, retail branch, or service outlet to start tracking
                  real-time sales, inventory, and fulfillment metrics.
                </p>
              </div>
              <div className="pt-2">
                <Link
                  href="/stores/create"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm transition-colors"
                >
                  <PlusIcon className="w-4 h-4 stroke-[2.5]" />
                  <span>Create Your First Store</span>
                </Link>
              </div>
            </motion.div>
          )}

          {/* --- CORE ANALYTICS SECTIONS --- */}
          {kpis && totalStores > 0 && (
            <div className="space-y-6 sm:space-y-8">
              <motion.section
                variants={itemVariants}
                aria-label="Portfolio Key Performance Indicators"
              >
                <PortfolioKPISection kpis={kpis} periodLabel={periodLabel} />
              </motion.section>

              <motion.section variants={itemVariants} aria-label="Portfolio Trends & Fulfillment">
                <PortfolioTrendsChart
                  timeline={dashboardData.performanceTrends.timeline}
                  orderStatusBreakdown={dashboardData.performanceTrends.orderStatusBreakdown}
                  currency={currency}
                  periodLabel={periodLabel}
                />
              </motion.section>

              <motion.section
                variants={itemVariants}
                aria-label="Store Rankings and Live Activity"
                className="grid grid-cols-1 xl:grid-cols-12 gap-6 sm:gap-8"
              >
                <div className="xl:col-span-7">
                  <TopPerformingStores
                    stores={dashboardData.topPerformingStores}
                    totalStoresCount={totalStores}
                    selectedMetric={rankingMetric}
                    onMetricChange={setRankingMetric}
                  />
                </div>
                <div className="xl:col-span-5">
                  <RecentActivityFeed
                    activities={dashboardData.recentActivity}
                    totalStoresCount={totalStores}
                  />
                </div>
              </motion.section>

              <motion.section
                variants={itemVariants}
                aria-label="Store Health and Operational Alerts"
              >
                <OperationalAlertsSection alerts={dashboardData.operationalAlerts} />
              </motion.section>
            </div>
          )}

          {/* --- SYSTEM FOOTER --- */}
          <motion.footer
            variants={itemVariants}
            className="pt-6 pb-4 flex flex-col sm:flex-row justify-between items-center text-xs text-zinc-500 dark:text-zinc-400 gap-4 border-t border-zinc-200 dark:border-zinc-800"
          >
            <div className="flex items-center gap-2 font-medium">
              <span className="text-zinc-700 dark:text-zinc-300 font-semibold">
                SalesmanPro Operations Hub
              </span>
              <span className="text-zinc-300 dark:text-zinc-700">•</span>
              <span>Multi-Tenant BI</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 font-medium">
              <span className="inline-flex items-center gap-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-2.5 py-1 rounded-md text-[11px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>Cache Connected</span>
              </span>
              <Link
                href="/stores"
                className="hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
              >
                Store Manager
              </Link>
              <Link
                href="/stores/create"
                className="hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
              >
                New Store
              </Link>
            </div>
          </motion.footer>
        </motion.div>
      </main>
    </div>
  );
}