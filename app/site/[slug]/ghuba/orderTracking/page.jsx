"use client";

import React, { Suspense } from "react";
import OrderTrackingView from "@/components/site/OrderTrackingView";
import { ArrowLeftIcon, SparklesIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import Link from "next/link";

export default function GhubaOrderTrackingPage() {
  return (
    <main className="min-h-screen relative overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {/* Decorative Dynamic Ambient Gradient Glows (Light & Dark Ready) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[600px] sm:w-[900px] h-[450px] bg-gradient-to-tr from-indigo-500/20 via-purple-500/15 to-pink-500/10 dark:from-indigo-600/25 dark:via-purple-600/15 dark:to-emerald-500/10 blur-[120px] rounded-full z-0"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 -right-40 w-[400px] h-[400px] bg-indigo-400/10 dark:bg-indigo-500/10 blur-[100px] rounded-full z-0"
      />

      {/* Top Mobile-Friendly Navigation Header */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-white/70 dark:bg-slate-950/70 border-b border-slate-200/60 dark:border-slate-800/60 px-4 sm:px-8 py-3.5 transition-colors">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
          >
            <ArrowLeftIcon className="w-4 h-4" />
            <span>Back to Shop</span>
          </Link>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-bold uppercase tracking-wider">
              <ShieldCheckIcon className="w-3.5 h-3.5" />
              <span>Ghuba Escrow Secured</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="relative z-10 px-3 sm:px-6 py-6 sm:py-10">
        <Suspense
          fallback={
            <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 text-slate-400">
              <SparklesIcon className="w-8 h-8 animate-spin text-indigo-500" />
              <p className="text-xs font-semibold tracking-wider uppercase">Loading Ghuba Tracking Portal...</p>
            </div>
          }
        >
          <OrderTrackingView storeName="Ghuba Marketplace" />
        </Suspense>
      </div>

      {/* Subtle Responsive Footer Brand Tag */}
      <footer className="relative z-10 py-6 border-t border-slate-200/50 dark:border-slate-800/50 text-center text-xs text-slate-500 dark:text-slate-400">
        <p>© {new Date().getFullYear()} Ghuba Marketplace. All live order telemetry protected with end-to-end escrow security.</p>
      </footer>
    </main>
  );
}