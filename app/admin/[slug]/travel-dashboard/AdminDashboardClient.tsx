"use client";

import React, { useEffect, useState } from "react";
import TravelDashboardClient from "@/components/admin/TravelDashboardClient";
import type { TravelDashboardData } from "@/lib/multi-vertical-dashboard-service";

interface AdminDashboardClientProps {
  slug: string;
  companyId: string;
}

export default function AdminDashboardClient({ slug }: AdminDashboardClientProps) {
  const [data, setData] = useState<TravelDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/admin/dashboard/travel/${encodeURIComponent(slug)}`, {
          credentials: "include",
        });
        const json = await res.json();
        if (!res.ok || !json?.success || !json?.data) {
          throw new Error(json?.message || "Failed to load travel dashboard");
        }
        if (!cancelled) {
          setData(json.data);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || "Could not load travel dashboard");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 p-6 sm:p-8">
        <div className="max-w-7xl mx-auto space-y-6 animate-pulse">
          <div className="h-10 w-64 bg-slate-200 dark:bg-zinc-800 rounded-xl" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-32 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-72 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800" />
            <div className="h-72 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 p-8 flex items-center justify-center">
        <div className="max-w-md w-full bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-6 text-center">
          <p className="text-base font-bold text-rose-600 dark:text-rose-400">
            Unable to load Travel Dashboard
          </p>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">{error}</p>
        </div>
      </div>
    );
  }

  return <TravelDashboardClient slug={slug} {...(data || {})} />;
}
