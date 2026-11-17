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
  totalRevenue: number;
}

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
  const [loading, setLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    description: "",
    price: "",
    interval: "MONTHLY",
    features: "Unlimited HD Video, Exclusive Articles, Early Premieres",
  });

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/media-subscriptions?companyId=${encodeURIComponent(companyId)}`, {
        credentials: "include",
      });
      if (res.ok) {
        const json = await res.json();
        setPlans(Array.isArray(json.data) ? json.data : []);
      }
    } catch {
      setPlans([]);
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
        features: "Unlimited HD Video, Exclusive Articles, Early Premieres",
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
    <div className="min-h-screen bg-[#0B0F1A] text-gray-100 py-10 px-6">
      <div className="max-w-7xl mx-auto">
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-cyan-400 mb-1">
              Recurring Monetization
            </p>
            <h1 className="text-3xl font-black text-white">Media Membership Plans</h1>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/site/${slug}/media/subscriptions`}
              target="_blank"
              className="bg-gray-800 hover:bg-gray-700 px-4 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition"
            >
              <ArrowTopRightOnSquareIcon className="w-4 h-4 text-cyan-400" /> View Public Page
            </Link>
            <button
              onClick={() => setIsCreateOpen(true)}
              className="bg-cyan-500 hover:bg-cyan-400 text-gray-950 px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 transition"
            >
              <PlusIcon className="w-4 h-4" /> New Plan
            </button>
          </div>
        </header>

        {/* Summary Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className="bg-gray-800/50 border border-gray-700 rounded-2xl p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-gray-400 mb-2">
              <SparklesIcon className="w-4 h-4 text-cyan-400" /> Active Plans
            </div>
            <p className="text-2xl font-black text-white">
              {plans.filter((p) => p.isActive).length}
            </p>
          </div>
          <div className="bg-gray-800/50 border border-gray-700 rounded-2xl p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-gray-400 mb-2">
              <UserGroupIcon className="w-4 h-4 text-emerald-400" /> Active Subscribers
            </div>
            <p className="text-2xl font-black text-white">{totalActiveSubscribers}</p>
          </div>
          <div className="bg-gray-800/50 border border-gray-700 rounded-2xl p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-gray-400 mb-2">
              <CurrencyDollarIcon className="w-4 h-4 text-amber-400" /> Subscription Revenue
            </div>
            <p className="text-2xl font-black text-white">
              {currency} {totalRevenue.toLocaleString()}
            </p>
          </div>
        </section>

        {/* Plans List */}
        {loading ? (
          <div className="text-center py-16 text-gray-400">Loading membership plans...</div>
        ) : plans.length === 0 ? (
          <div className="bg-gray-900/60 border border-gray-800 rounded-3xl p-12 text-center">
            <h3 className="text-lg font-bold text-white mb-2">No membership plans yet</h3>
            <p className="text-sm text-gray-400 mb-6">
              Create monthly or annual passes to let subscribers unlock your entire premium library.
            </p>
            <button
              onClick={() => setIsCreateOpen(true)}
              className="bg-cyan-500 hover:bg-cyan-400 text-gray-950 px-6 py-2.5 rounded-xl font-bold text-sm"
            >
              Create First Plan
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className="bg-gray-900 border border-gray-800 rounded-3xl p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-cyan-500/15 text-cyan-300">
                      {plan.interval}
                    </span>
                    <span
                      className={`text-xs font-bold flex items-center gap-1 ${
                        plan.isActive ? "text-emerald-400" : "text-gray-500"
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
                  <h3 className="text-xl font-black text-white mb-1">{plan.name}</h3>
                  {plan.description && (
                    <p className="text-xs text-gray-400 mb-4">{plan.description}</p>
                  )}
                  <p className="text-3xl font-black text-white mb-4">
                    {currency} {plan.price.toLocaleString()}
                    <span className="text-xs font-normal text-gray-400">
                      {" "}
                      / {plan.durationDays}d
                    </span>
                  </p>
                  <ul className="space-y-1.5 text-xs text-gray-300 mb-6">
                    {(plan.features || []).map((f, idx) => (
                      <li key={idx} className="flex items-center gap-2">
                        <CheckCircleIcon className="w-4 h-4 text-cyan-400 shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-gray-800 flex items-center justify-between text-xs">
                  <span className="text-gray-400">
                    {plan.activeSubscribers} active • {currency} {plan.totalRevenue.toLocaleString()}
                  </span>
                  <button
                    onClick={() => handleToggleActive(plan)}
                    className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 font-semibold text-white"
                  >
                    {plan.isActive ? "Pause" : "Activate"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Plan Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-3xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-black text-white">Create Membership Plan</h2>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="p-2 rounded-xl bg-gray-800 text-gray-400 hover:text-white"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePlan} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-300 mb-1">Plan Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. All-Access Monthly Pass"
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-950 border border-gray-800 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-300 mb-1">Description</label>
                <input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Unlimited access to all videos, articles, and podcasts"
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-950 border border-gray-800 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-300 mb-1">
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
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-950 border border-gray-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-300 mb-1">Billing Interval</label>
                  <select
                    value={form.interval}
                    onChange={(e) => setForm({ ...form, interval: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-950 border border-gray-800 text-sm text-white"
                  >
                    <option value="WEEKLY">Weekly (7 days)</option>
                    <option value="MONTHLY">Monthly (30 days)</option>
                    <option value="QUARTERLY">Quarterly (90 days)</option>
                    <option value="YEARLY">Yearly (365 days)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-300 mb-1">
                  Features (comma-separated)
                </label>
                <input
                  value={form.features}
                  onChange={(e) => setForm({ ...form, features: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-950 border border-gray-800 text-sm text-white"
                />
              </div>
              {error && <p className="text-xs text-rose-400">{error}</p>}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-xl bg-gray-800 text-gray-300 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-gray-950 text-sm font-bold disabled:opacity-50"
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
