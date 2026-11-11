"use client";

import React, { useState, Suspense } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  BanknotesIcon,
  FunnelIcon,
  ArrowTrendingUpIcon,
} from "@heroicons/react/24/outline";
import AnalyticsDashboardClient from "./AnalyticsDashboardClient";
import AnalyticsClient from "./AnalyticsClient";

export interface AnalyticsViewWrapperProps {
  companyId: string;
  slug: string;
  storeName?: string;
  currency?: string;
  initialTab?: "revenue" | "funnel";
}

function AnalyticsViewTabs({
  companyId,
  slug,
  storeName,
  currency = "KES",
  initialTab = "revenue",
}: AnalyticsViewWrapperProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Pick tab from query param if available, fallback to initialTab
  const queryTab = searchParams?.get("tab");
  const [activeTab, setActiveTab] = useState<"revenue" | "funnel">(
    queryTab === "funnel" ? "funnel" : initialTab
  );

  const handleTabChange = (tab: "revenue" | "funnel") => {
    setActiveTab(tab);
    // Non-reloading smooth URL state update
    const params = new URLSearchParams(searchParams?.toString() || "");
    params.set("tab", tab);
    window.history.replaceState(null, "", `${pathname}?${params.toString()}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 font-sans transition-colors duration-200">
      {/* Top Tab Navigator */}
      <div className="sticky top-0 z-30 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between py-2.5">
          <div className="inline-flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 shadow-inner">
            <button
              onClick={() => handleTabChange("revenue")}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 ${
                activeTab === "revenue"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-200/60 dark:border-slate-700/80"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <BanknotesIcon className="w-4 h-4" />
              <span>Revenue &amp; Operations</span>
              <span className="hidden md:inline-block ml-1 px-1.5 py-0.5 rounded-md text-[10px] uppercase font-mono tracking-wider bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                Live
              </span>
            </button>

            <button
              onClick={() => handleTabChange("funnel")}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 ${
                activeTab === "funnel"
                  ? "bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm border border-slate-200/60 dark:border-slate-700/80"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <FunnelIcon className="w-4 h-4" />
              <span>Traffic &amp; Funnel</span>
              <span className="hidden md:inline-block ml-1 px-1.5 py-0.5 rounded-md text-[10px] uppercase font-mono tracking-wider bg-amber-500/10 text-amber-600 dark:text-amber-400">
                Telemetry
              </span>
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
            <ArrowTrendingUpIcon className="w-4 h-4 text-emerald-500" />
            <span>{storeName ? `${storeName}` : "Store Performance"}</span>
          </div>
        </div>
      </div>

      {/* Main View Area */}
      <div>
        {activeTab === "revenue" ? (
          <AnalyticsDashboardClient
            companyId={companyId}
            slug={slug}
            currency={currency}
            storeName={storeName}
          />
        ) : (
          <AnalyticsClient
            slug={slug}
            storeName={storeName}
            currency={currency}
          />
        )}
      </div>
    </div>
  );
}

export default function AnalyticsViewWrapper(props: AnalyticsViewWrapperProps) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-slate-950" />}>
      <AnalyticsViewTabs {...props} />
    </Suspense>
  );
}
