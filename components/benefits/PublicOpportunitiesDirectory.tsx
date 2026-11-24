"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  SparklesIcon,
  AcademicCapIcon,
  MagnifyingGlassIcon,
  GiftIcon,
  CheckBadgeIcon,
  CalendarIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

export function PublicOpportunitiesDirectory() {
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [benefitType, setBenefitType] = useState("ALL");
  const [category, setCategory] = useState("ALL");

  const [selected, setSelected] = useState<any | null>(null);
  const [statement, setStatement] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const fetchOpportunities = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (benefitType !== "ALL") params.set("benefitType", benefitType);
      if (category !== "ALL") params.set("category", category);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/benefits/opportunities?${params.toString()}`);
      const json = await res.json();
      if (json?.success) {
        setOpportunities(json.data.opportunities || []);
      }
    } finally {
      setLoading(false);
    }
  }, [benefitType, category, search]);

  useEffect(() => {
    fetchOpportunities();
  }, [fetchOpportunities]);

  async function submitApplication(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/benefits/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programmeId: selected.id,
          applicantPhone: phone || undefined,
          statement,
        }),
      });
      const json = await res.json();
      if (res.status === 401) {
        setFeedback({ ok: false, msg: "Please sign in first to apply for this opportunity." });
      } else if (json?.success) {
        setFeedback({ ok: true, msg: json.message || "Application submitted! Track status in My Benefits & Access." });
        setStatement("");
      } else {
        setFeedback({ ok: false, msg: json?.message || "Could not submit application." });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Hero */}
        <div className="rounded-3xl bg-gradient-to-br from-emerald-700 via-teal-700 to-slate-900 p-6 sm:p-10 text-white shadow-lg">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold tracking-wide">
                <SparklesIcon className="h-4 w-4" /> Ghuba &amp; SalesmanPro Access Ecosystem
              </span>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
                Grants, Scholarships &amp; Sponsored Opportunities
              </h1>
              <p className="text-sm text-emerald-50/90">
                Discover funded scholarships, free professional courses, sponsored products, business startup grants, and exclusive promotional offers verified on Ghuba.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/ghuba/my-benefits"
                className="px-4 py-2.5 rounded-xl bg-white text-emerald-800 text-xs font-black shadow-sm hover:bg-emerald-50 transition-colors"
              >
                My Benefits &amp; Access
              </Link>
              <Link
                href="/sponsor"
                className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/25 transition-colors"
              >
                Sponsor a Programme
              </Link>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search scholarships, laptop grants, free courses, offers..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <select
            value={benefitType}
            onChange={(e) => setBenefitType(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold"
          >
            <option value="ALL">All Benefit Types</option>
            <option value="SCHOLARSHIP">Scholarships</option>
            <option value="GRANT">Grants</option>
            <option value="SPONSORED_ACCESS">Sponsored Access</option>
            <option value="FREE_ACCESS">Free Access</option>
            <option value="PROMOTION">Promotional Offers</option>
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold"
          >
            <option value="ALL">All Categories</option>
            <option value="EDUCATION">Education &amp; Courses</option>
            <option value="ELECTRONICS">Sponsored Electronics</option>
            <option value="STARTUP_SUPPORT">Startup Support</option>
            <option value="SERVICES">Discounted Services</option>
            <option value="EVENTS">Sponsored Events</option>
          </select>
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-56 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
            ))}
          </div>
        ) : opportunities.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center space-y-2">
            <GiftIcon className="h-10 w-10 text-slate-400 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No matching opportunities right now</h3>
            <p className="text-xs text-slate-500">Try clearing filters or check back soon as new sponsors publish grants and scholarships.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {opportunities.map((op) => (
              <div
                key={op.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                      {op.benefitType === "SCHOLARSHIP" ? (
                        <AcademicCapIcon className="h-3.5 w-3.5" />
                      ) : (
                        <SparklesIcon className="h-3.5 w-3.5" />
                      )}
                      {op.benefitType.replace(/_/g, " ")}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">{op.category}</span>
                  </div>

                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white leading-snug">{op.name}</h3>
                    {op.sponsor && (
                      <div className="flex items-center gap-1 text-xs text-slate-500 mt-1">
                        <span>Sponsored by <strong className="text-slate-700 dark:text-slate-300">{op.sponsor.name}</strong></span>
                        {op.sponsor.isVerified && <CheckBadgeIcon className="h-4 w-4 text-emerald-500" />}
                      </div>
                    )}
                  </div>

                  {op.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3">{op.description}</p>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div>
                      <span className="text-[10px] uppercase text-slate-400 font-bold block">Benefit Value</span>
                      <span className="font-black text-emerald-700 dark:text-emerald-400">
                        {op.mechanism === "FULL_FUNDING" || op.mechanism === "FREE_ENROLLMENT"
                          ? "100% Funded"
                          : op.discountPercentage
                            ? `${op.discountPercentage}% Off`
                            : `${op.currency} ${Number(op.perBeneficiaryAllocation || op.discountAmount || 0).toLocaleString()}`}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-slate-400 font-bold block">Availability</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {op.seatsRemaining !== null
                          ? `${op.seatsRemaining} seats left`
                          : op.slotsRemaining !== null
                            ? `${op.slotsRemaining} slots left`
                            : "Open"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <CalendarIcon className="h-3.5 w-3.5" />
                    {op.applicationDeadline
                      ? `Closes ${new Date(op.applicationDeadline).toLocaleDateString()}`
                      : op.expiresAt
                        ? `Ends ${new Date(op.expiresAt).toLocaleDateString()}`
                        : "Ongoing"}
                  </div>
                  {op.grantMode === "APPLICATION_BASED" ? (
                    <button
                      onClick={() => {
                        setSelected(op);
                        setFeedback(null);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      Apply Now
                    </button>
                  ) : (
                    <Link
                      href="/ghuba/productlist"
                      className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-bold"
                    >
                      Explore Eligible Items
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Application Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-black uppercase text-emerald-600">{selected.benefitType}</span>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">{selected.name}</h2>
              </div>
              <button onClick={() => setSelected(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            {feedback && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold ${
                  feedback.ok
                    ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300"
                    : "bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300"
                }`}
              >
                {feedback.msg}
              </div>
            )}

            <form onSubmit={submitApplication} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Phone Number (optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+254 7XX XXX XXX"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Statement of Need / Eligibility
                </label>
                <textarea
                  required
                  rows={4}
                  value={statement}
                  onChange={(e) => setStatement(e.target.value)}
                  placeholder="Briefly explain why you qualify and how this grant or scholarship will help you..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {submitting ? "Submitting..." : "Submit Application"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
