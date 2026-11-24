"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  GiftIcon,
  AcademicCapIcon,
  ClockIcon,
  CheckCircleIcon,
  SparklesIcon,
  ClipboardDocumentIcon,
} from "@heroicons/react/24/outline";

export function ConsumerMyBenefitsDashboard() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [tab, setTab] = useState<"awards" | "applications" | "entitlements" | "courses">("awards");

  useEffect(() => {
    fetch("/api/benefits/my-benefits")
      .then(async (res) => {
        if (res.status === 401) {
          setUnauth(true);
          return;
        }
        const json = await res.json();
        if (json?.success) setData(json.data);
      })
      .finally(() => setLoading(false));
  }, []);

  function copyCode(code: string) {
    navigator.clipboard?.writeText(code);
    setCopied(code);
    setTimeout(() => setCopied(null), 2000);
  }

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto p-6 space-y-4">
        <div className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (unauth) {
    return (
      <div className="max-w-lg mx-auto my-20 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-4 shadow-sm">
        <GiftIcon className="h-10 w-10 text-emerald-600 mx-auto" />
        <h1 className="text-xl font-black text-slate-900 dark:text-white">Sign in to view My Benefits &amp; Access</h1>
        <p className="text-xs text-slate-500">
          Track your scholarship applications, grant balances, approved award codes, and enrolled courses in one place.
        </p>
        <Link
          href="/signin?callbackUrl=/ghuba/my-benefits"
          className="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const summary = data?.summary || {};
  const fmt = (n: number) => `KES ${Number(n || 0).toLocaleString()}`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
              Beneficiary Hub
            </span>
            <h1 className="text-2xl font-black tracking-tight">My Benefits &amp; Access</h1>
            <p className="text-xs text-slate-500 mt-1">
              Your approved grants, scholarships, active entitlements, and enrolled courses.
            </p>
          </div>
          <Link
            href="/ghuba/opportunities"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
          >
            <SparklesIcon className="h-4 w-4" /> Explore Opportunities
          </Link>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Remaining Grant Balance", value: fmt(summary.totalRemainingGrantBalance), icon: GiftIcon },
            { label: "Active Awards", value: summary.activeAwardsCount ?? 0, icon: CheckCircleIcon },
            { label: "Pending Applications", value: summary.pendingApplicationsCount ?? 0, icon: ClockIcon },
            { label: "Enrolled Courses", value: summary.enrolledCoursesCount ?? 0, icon: AcademicCapIcon },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[10px] font-black uppercase tracking-wider">{k.label}</span>
                <k.icon className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="text-xl font-black mt-2">{k.value}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          {(
            [
              ["awards", `Approved Awards (${data?.awards?.length || 0})`],
              ["applications", `Applications (${data?.applications?.length || 0})`],
              ["entitlements", `Active Access & Redemptions (${data?.entitlements?.length || 0})`],
              ["courses", `My Courses (${data?.enrollments?.length || 0})`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                tab === k
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "awards" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(data?.awards || []).map((a: any) => (
              <div key={a.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                    {a.status}
                  </span>
                  <button
                    onClick={() => copyCode(a.awardCode)}
                    className="inline-flex items-center gap-1 text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400"
                  >
                    <ClipboardDocumentIcon className="h-4 w-4" />
                    {copied === a.awardCode ? "Copied!" : a.awardCode}
                  </button>
                </div>
                <h3 className="text-sm font-black">{a.programme?.name || "Grant / Scholarship Award"}</h3>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Awarded: <strong>{fmt(a.awardedAmount)}</strong></span>
                  <span>Remaining: <strong className="text-emerald-600">{fmt(a.remainingBalance)}</strong></span>
                </div>
              </div>
            ))}
            {(!data?.awards || data.awards.length === 0) && (
              <div className="col-span-full p-10 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                No approved grant or scholarship awards yet.{" "}
                <Link href="/ghuba/opportunities" className="text-emerald-600 font-bold underline">
                  Browse open opportunities
                </Link>
                .
              </div>
            )}
          </div>
        )}

        {tab === "applications" && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.applications || []).map((app: any) => (
              <div key={app.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold">{app.programme?.name}</div>
                  <div className="text-[11px] text-slate-500">
                    Submitted {new Date(app.createdAt).toLocaleDateString()} · Requested {fmt(app.requestedAmount)}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-slate-100 dark:bg-slate-800">
                  {app.status}
                </span>
              </div>
            ))}
            {(!data?.applications || data.applications.length === 0) && (
              <div className="p-8 text-center text-xs text-slate-500">You have not submitted any grant or scholarship applications yet.</div>
            )}
          </div>
        )}

        {tab === "entitlements" && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.entitlements || []).map((e: any) => (
              <div key={e.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold">{e.resourceType} · {e.grantSource}</div>
                  <div className="text-[11px] text-slate-500">
                    Original {fmt(e.originalPrice)} · Sponsored {fmt(e.sponsoredAmount)} · Discount {fmt(e.discountAmount)} · Paid {fmt(e.paidAmount)}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                  {e.status}
                </span>
              </div>
            ))}
            {(!data?.entitlements || data.entitlements.length === 0) && (
              <div className="p-8 text-center text-xs text-slate-500">No redeemed benefits or entitlements yet.</div>
            )}
          </div>
        )}

        {tab === "courses" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(data?.enrollments || []).map((en: any) => (
              <div key={en.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold">{en.course?.title || "Enrolled Course"}</div>
                  <div className="text-xs text-slate-500">Progress: {en.progress ?? 0}% · {en.status}</div>
                </div>
                {en.course?.company?.slug && (
                  <Link
                    href={`/admin/${en.course.company.slug}/learn/${en.courseId}`}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    Open Player
                  </Link>
                )}
              </div>
            ))}
            {(!data?.enrollments || data.enrollments.length === 0) && (
              <div className="col-span-full p-8 text-center text-xs text-slate-500">No enrolled courses yet.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
