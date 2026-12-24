"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  PlusIcon,
  CheckCircleIcon,
  PauseCircleIcon,
  SparklesIcon,
  UserGroupIcon,
  CurrencyDollarIcon,
  XMarkIcon,
  ArrowTopRightOnSquareIcon,
} from "@heroicons/react/24/outline";
import { Badge, Dialog, adminRequest, errorText, field, plainButton, primaryButton } from "@/components/admin/media/kit";

interface PlanRecord {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  interval: string;
  durationDays: number;
  features: string[];
  isActive: boolean;
  activeSubscribers: number;
  expiringSoonCount?: number;
  expiredCount?: number;
  mrr?: number;
  totalRevenue: number;
}

interface SubscriptionSummary {
  activeSubscribers: number;
  expiringSoonCount: number;
  expiredCount: number;
  totalMrr: number;
  renewalRatePct: number | null;
  failedCheckoutsCount: number;
}

interface ExpiringRecord {
  id: string;
  planName: string;
  amount: number;
  currency: string;
  expiresAt: string;
}

interface FailedCheckoutRecord {
  id: string;
  planName: string;
  amount: number;
  currency: string;
  createdAt: string;
}

interface MemberRecord {
  id: string;
  name: string;
  email: string;
  planName: string;
  active: boolean;
  endsSoon: boolean;
  expiresAt: string | null;
}

interface SaleRecord {
  id: string;
  title: string;
  status: string;
  refunded: number;
  buyer: string;
  contentType: string;
  amount: number;
  currency: string;
  createdAt: string;
}

const SALE_LABEL: Record<string, string> = { VIDEO: "Video", PHOTO_ALBUM: "Gallery", CONTENT: "Feature", BLOG: "Article", PODCAST: "Episode", MEDIA_SUBSCRIPTION: "Membership" };

export default function SubscriptionsClient({
  companyId,
  slug,
  currency = "KES",
}: {
  companyId: string;
  slug: string;
  currency?: string;
}) {
  const [plans, setPlans] = useState<PlanRecord[]>([]);
  const [summary, setSummary] = useState<SubscriptionSummary | null>(null);
  const [expiringSoon, setExpiringSoon] = useState<ExpiringRecord[]>([]);
  const [failedCheckouts, setFailedCheckouts] = useState<FailedCheckoutRecord[]>([]);
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [recentSales, setRecentSales] = useState<SaleRecord[]>([]);
  const [canRefund, setCanRefund] = useState(false);
  const [refunding, setRefunding] = useState<SaleRecord | null>(null);
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    description: "",
    price: "",
    interval: "MONTHLY",
    features: "",
  });

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/media-subscriptions?companyId=${encodeURIComponent(companyId)}`, {
        credentials: "include",
      });
      setLoadError(res.ok ? "" : "The memberships could not be loaded.");
      if (res.ok) {
        const json = await res.json();
        setMembers(json.data?.members || []);
        setRecentSales(json.data?.recentSales || []);
        setCanRefund(Boolean(json.data?.canRefund));
        if (Array.isArray(json.data)) {
          setPlans(json.data);
        } else if (json.data) {
          setPlans(Array.isArray(json.data.plans) ? json.data.plans : []);
          setSummary(json.data.summary || null);
          setExpiringSoon(Array.isArray(json.data.expiringSoon) ? json.data.expiringSoon : []);
          setFailedCheckouts(Array.isArray(json.data.failedCheckouts) ? json.data.failedCheckouts : []);
        }
      }
    } catch {
      setLoadError("You seem to be offline. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    if (companyId) fetchPlans();
  }, [companyId, fetchPlans]);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const numericPrice = parseFloat(form.price);
      if (Number.isNaN(numericPrice) || numericPrice < 0) {
        throw new Error("Please enter a valid price");
      }

      const res = await fetch(`/api/admin/media-subscriptions?companyId=${encodeURIComponent(companyId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: form.name,
          description: form.description,
          price: numericPrice,
          interval: form.interval,
          features: form.features
            .split(",")
            .map((f) => f.trim())
            .filter(Boolean),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || "Failed to create plan");

      setIsCreateOpen(false);
      setForm({
        name: "",
        description: "",
        price: "",
        interval: "MONTHLY",
        features: "",
      });
      fetchPlans();
    } catch (err: any) {
      setError(err.message || "Error creating plan");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (plan: PlanRecord) => {
    try {
      const res = await fetch(`/api/admin/media-subscriptions?companyId=${encodeURIComponent(companyId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ id: plan.id, isActive: !plan.isActive }),
      });
      if (res.ok) fetchPlans();
    } catch {}
  };

  const totalActiveSubscribers = plans.reduce((acc, p) => acc + (p.activeSubscribers || 0), 0);
  const totalRevenue = plans.reduce((acc, p) => acc + (p.totalRevenue || 0), 0);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6 transition-colors">
      <div className="max-w-7xl mx-auto">
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-sky-600 dark:text-sky-400 mb-1">
              Recurring Monetization
            </p>
            <h1 className="text-3xl font-black text-slate-900 dark:text-white">Media Membership Plans</h1>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/site/${slug}/media/subscriptions`}
              target="_blank"
              className="bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition"
            >
              <ArrowTopRightOnSquareIcon className="w-4 h-4 text-sky-600 dark:text-sky-400" /> View Public Page
            </Link>
            <button
              onClick={() => setIsCreateOpen(true)}
              className="bg-sky-600 hover:bg-sky-500 text-white px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition shadow-sm"
            >
              <PlusIcon className="w-4 h-4" /> New Plan
            </button>
          </div>
        </header>

        {/* Summary Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500 dark:text-slate-400 mb-2">
              <SparklesIcon className="w-4 h-4 text-sky-600 dark:text-sky-400" /> Active Plans
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white">
              {plans.filter((p) => p.isActive).length}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500 dark:text-slate-400 mb-2">
              <UserGroupIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> Active Subscribers
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white">{totalActiveSubscribers}</p>
          </div>
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500 dark:text-slate-400 mb-2">
              <CurrencyDollarIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Est. Monthly MRR
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white">
              {currency} {(summary?.totalMrr ?? totalRevenue).toLocaleString()}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500 dark:text-slate-400 mb-2">
              Expiring (7 Days)
            </div>
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400">
              {summary?.expiringSoonCount ?? 0}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500 dark:text-slate-400 mb-2">
              Retention / Failed
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white">
              {summary?.renewalRatePct !== null && summary?.renewalRatePct !== undefined
                ? `${summary.renewalRatePct}%`
                : "—"}{" "}
              <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                ({summary?.failedCheckoutsCount ?? 0} failed)
              </span>
            </p>
          </div>
        </section>

        {(expiringSoon.length > 0 || failedCheckouts.length > 0) && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
              <h2 className="text-sm font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-3">
                Expiring Within 7 Days ({expiringSoon.length})
              </h2>
              {expiringSoon.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No passes expiring in the next 7 days.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {expiringSoon.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{item.planName}</p>
                        <p className="text-slate-500 dark:text-slate-400">
                          Expires {new Date(item.expiresAt).toLocaleDateString()}
                        </p>
                      </div>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {item.currency} {item.amount.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  Failed Checkouts & Renewals ({failedCheckouts.length})
                </h2>
                <Link
                  href={`/admin/${slug}/companyPaymentsDashboard`}
                  className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Payments →
                </Link>
              </div>
              {failedCheckouts.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No failed subscription checkouts.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {failedCheckouts.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{item.planName}</p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {new Date(item.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <span className="font-bold text-rose-600 dark:text-rose-400">
                        {item.currency} {item.amount.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {loadError && (
          <div role="alert" className="mb-6 rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-800 dark:text-rose-200">
            {loadError} <button type="button" onClick={fetchPlans} className="font-semibold underline">Try again</button>
          </div>
        )}

        {/* Plans List */}
        {loading ? (
          <div className="text-center py-16 text-slate-500 dark:text-slate-400">Loading membership plans...</div>
        ) : plans.length === 0 ? (
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center shadow-sm">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">No membership plans yet</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
              Create monthly or annual passes to let subscribers unlock your entire premium library.
            </p>
            <button
              onClick={() => setIsCreateOpen(true)}
              className="bg-sky-600 hover:bg-sky-500 text-white px-6 py-2.5 rounded-xl font-bold text-sm"
            >
              Create First Plan
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 flex flex-col justify-between shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      {plan.interval}
                    </span>
                    <span
                      className={`text-xs font-bold flex items-center gap-1 ${
                        plan.isActive ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400 dark:text-slate-500"
                      }`}
                    >
                      {plan.isActive ? (
                        <>
                          <CheckCircleIcon className="w-4 h-4" /> Active
                        </>
                      ) : (
                        <>
                          <PauseCircleIcon className="w-4 h-4" /> Paused
                        </>
                      )}
                    </span>
                  </div>
                  <h3 className="text-xl font-black text-slate-900 dark:text-white mb-1">{plan.name}</h3>
                  {plan.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">{plan.description}</p>
                  )}
                  <p className="text-3xl font-black text-slate-900 dark:text-white mb-4">
                    {currency} {plan.price.toLocaleString()}
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      {" "}
                      / {plan.durationDays}d
                    </span>
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 mb-6">
                    {(plan.features || []).map((f, idx) => (
                      <li key={idx} className="flex items-center gap-2">
                        <CheckCircleIcon className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    {plan.activeSubscribers} active • {currency} {plan.totalRevenue.toLocaleString()}
                  </span>
                  <button
                    onClick={() => handleToggleActive(plan)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 font-semibold text-slate-800 dark:text-white"
                  >
                    {plan.isActive ? "Pause" : "Activate"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {!loading && (members.length > 0 || recentSales.length > 0) && (
        <div className="mx-auto mt-8 grid max-w-7xl grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <h2 className="mb-3 font-bold text-slate-900 dark:text-white">Members</h2>
            {members.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">No members yet.</p>}
            <ul className="max-h-96 divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto text-sm">
              {members.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">{m.name}</p>
                    <p className="truncate text-slate-500 dark:text-slate-400">{m.planName}{m.email && m.email !== m.name ? ` · ${m.email}` : ""}</p>
                  </div>
                  <span className={`shrink-0 text-xs font-semibold ${!m.active ? "text-slate-500 dark:text-slate-400" : m.endsSoon ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                    {m.active ? "Until" : "Ended"} {m.expiresAt ? new Date(m.expiresAt).toLocaleDateString() : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <h2 className="mb-3 font-bold text-slate-900 dark:text-white">Payments received</h2>
            {notice && <p role="status" className="mb-2 text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
            {recentSales.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">No payments yet.</p>}
            <ul className="max-h-96 divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto text-sm">
              {recentSales.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">{s.title}</p>
                    <p className="truncate text-slate-500 dark:text-slate-400">{s.buyer} · {SALE_LABEL[s.contentType] || "Item"} · {new Date(s.createdAt).toLocaleDateString()}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {s.status === "REFUNDED" ? <Badge tone="slate">Refunded</Badge> : s.refunded > 0 ? <Badge tone="amber">{s.currency} {s.refunded.toLocaleString()} refunded</Badge> : null}
                    <span className="font-semibold text-slate-900 dark:text-white">{s.currency} {s.amount.toLocaleString()}</span>
                    {canRefund && s.status !== "REFUNDED" && (
                      <button type="button" onClick={() => { setNotice(""); setRefunding(s); }} className={`${plainButton} !px-3 !py-1`} aria-label={`Refund ${s.title} for ${s.buyer}`}>Refund</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {refunding && (
        <RefundDialog
          sale={refunding}
          companyId={companyId}
          onClose={() => setRefunding(null)}
          onDone={(message) => { setRefunding(null); setNotice(message); fetchPlans(); }}
        />
      )}

      {/* Create Plan Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-black text-slate-900 dark:text-white">Create Membership Plan</h2>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePlan} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Plan Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. All-Access Monthly Pass"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Unlimited access to all videos, articles, and podcasts"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Price ({currency})
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    placeholder="999"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Billing Interval</label>
                  <select
                    value={form.interval}
                    onChange={(e) => setForm({ ...form, interval: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="WEEKLY">Weekly (7 days)</option>
                    <option value="MONTHLY">Monthly (30 days)</option>
                    <option value="QUARTERLY">Quarterly (90 days)</option>
                    <option value="YEARLY">Yearly (365 days)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Features (comma-separated)
                </label>
                <input
                  value={form.features}
                  onChange={(e) => setForm({ ...form, features: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>
              {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold disabled:opacity-50"
                >
                  {submitting ? "Creating..." : "Create Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/** Records money already returned. Nothing is sent from here, so the dialog says so first. */
function RefundDialog({ sale, companyId, onClose, onDone }: { sale: SaleRecord; companyId: string; onClose: () => void; onDone: (message: string) => void }) {
  const left = Math.round((sale.amount - sale.refunded) * 100) / 100;
  const [amount, setAmount] = useState(String(left));
  const [note, setNote] = useState("");
  const [requestId] = useState(() => `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const full = Number(amount) >= left;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await adminRequest<{ full: boolean }>(companyId, "media-subscriptions/refund", "POST", { accessId: sale.id, amount: Number(amount), note, requestId });
      onDone(result.full ? "Refund recorded. Their access has ended." : "Part refund recorded. They keep access.");
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog title={`Refund ${sale.title}`} onClose={() => !busy && onClose()}>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Send the money to {sale.buyer} first, by M-Pesa or from your card gateway. This records the refund; it does not send money.
      </p>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <label className="block text-sm font-medium">
          Amount returned ({sale.currency})
          <input type="number" required min="0.01" max={left} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className={field} />
        </label>
        <label className="block text-sm font-medium">
          How you returned it
          <input required minLength={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="M-Pesa code or card refund reference" className={field} />
        </label>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {full ? `${sale.buyer} loses access and is told by email.` : `${sale.buyer} keeps access and is told by email.`}
        </p>
        {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className={plainButton}>Cancel</button>
          <button disabled={busy} className={primaryButton}>{busy ? "Saving..." : "Record refund"}</button>
        </div>
      </form>
    </Dialog>
  );
}
