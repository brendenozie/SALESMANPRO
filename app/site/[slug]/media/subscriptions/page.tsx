"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  CheckCircleIcon,
  SparklesIcon,
  XMarkIcon,
} from "@heroicons/react/24/solid";

interface PlanItem {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  interval: string;
  durationDays: number;
  features: string[];
}

export default function PublicMediaSubscriptionsPage() {
  const { slug } = useParams() as { slug: string };
  const { status: authStatus } = useSession();

  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [currency, setCurrency] = useState("KES");
  const [activeSub, setActiveSub] = useState<{
    active: boolean;
    planName?: string;
    expiresAt?: string;
  }>({ active: false });
  const [loading, setLoading] = useState(true);

  const [selectedPlan, setSelectedPlan] = useState<PlanItem | null>(null);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/media/subscriptions`);
      if (res.ok) {
        const json = await res.json();
        setPlans(Array.isArray(json.plans) ? json.plans : []);
        setCurrency(json.currency || "KES");
        setActiveSub(json.activeSubscription || { active: false });
      }
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;

    if (authStatus === "unauthenticated") {
      window.location.href = `/auth/signin?callbackUrl=${encodeURIComponent(window.location.href)}`;
      return;
    }

    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/media/subscriptions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: selectedPlan.id,
          phoneNumber: phoneNumber.trim(),
          paymentMethod: "MPESA",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to initiate subscription");

      if (json.active) {
        setMessage(`Subscribed to ${selectedPlan.name}!`);
        await loadPlans();
        setTimeout(() => setSelectedPlan(null), 1500);
        return;
      }

      setMessage("M-Pesa prompt sent to your phone. Waiting for confirmation...");
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const check = await fetch(`/api/site/${encodeURIComponent(slug)}/media/subscriptions`);
        if (check.ok) {
          const checkJson = await check.json();
          if (checkJson?.activeSubscription?.active) {
            setActiveSub(checkJson.activeSubscription);
            setMessage("Membership activated! All premium content is now unlocked.");
            setTimeout(() => setSelectedPlan(null), 1500);
            return;
          }
        }
      }
      setMessage("Payment prompt sent. Refresh once you confirm on your phone.");
    } catch (err: any) {
      setError(err.message || "Subscription error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100 pt-28 pb-20 px-4">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-12">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/15 text-violet-300 text-xs font-bold uppercase tracking-wider mb-3">
            <SparklesIcon className="w-4 h-4" /> All-Access Memberships
          </span>
          <h1 className="text-3xl md:text-5xl font-black text-white mb-3">
            Choose Your Membership Pass
          </h1>
          <p className="text-sm text-slate-400 max-w-xl mx-auto">
            Unlock unlimited premium videos, articles, galleries, and podcasts with a single pass.
          </p>
        </div>

        {activeSub.active && (
          <div className="mb-10 p-5 rounded-2xl bg-emerald-950/40 border border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CheckCircleIcon className="w-7 h-7 text-emerald-400 shrink-0" />
              <div>
                <p className="font-bold text-white">Active Membership: {activeSub.planName}</p>
                {activeSub.expiresAt && (
                  <p className="text-xs text-emerald-300">
                    Valid until {new Date(activeSub.expiresAt).toLocaleDateString()}
                  </p>
                )}
              </div>
            </div>
            <Link
              href={`/site/${slug}/media/products`}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 text-black font-bold text-xs uppercase tracking-wider text-center"
            >
              Browse All Content
            </Link>
          </div>
        )}

        {loading ? (
          <div className="text-center py-16 text-slate-400">Loading plans...</div>
        ) : plans.length === 0 ? (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/50 p-12 text-center">
            <p className="text-lg font-bold text-white mb-2">No membership plans published yet</p>
            <p className="text-sm text-slate-400 mb-6">
              You can still unlock individual videos and articles directly from the catalog.
            </p>
            <Link
              href={`/site/${slug}/media/products`}
              className="inline-block px-6 py-2.5 rounded-xl bg-violet-600 text-white font-bold text-sm"
            >
              Explore Catalog
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className="rounded-3xl bg-slate-900 border border-slate-800 p-7 flex flex-col justify-between hover:border-violet-500/60 transition"
              >
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-violet-400">
                    {plan.interval}
                  </span>
                  <h2 className="text-2xl font-black text-white mt-1 mb-2">{plan.name}</h2>
                  {plan.description && (
                    <p className="text-xs text-slate-400 mb-5">{plan.description}</p>
                  )}
                  <p className="text-4xl font-black text-white mb-6">
                    {currency} {plan.price.toLocaleString()}
                    <span className="text-xs font-normal text-slate-400">
                      {" "}
                      / {plan.durationDays} days
                    </span>
                  </p>
                  <ul className="space-y-2 text-xs text-slate-300 mb-8">
                    {(plan.features || []).map((f, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <CheckCircleIcon className="w-4 h-4 text-violet-400 shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  onClick={() => {
                    setSelectedPlan(plan);
                    setError(null);
                    setMessage(null);
                  }}
                  className="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs uppercase tracking-wider transition"
                >
                  Subscribe Now
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedPlan && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-7 relative">
            <button
              onClick={() => setSelectedPlan(null)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
            <h3 className="text-xl font-bold text-white mb-1">{selectedPlan.name}</h3>
            <p className="text-xs text-slate-400 mb-5">
              {currency} {selectedPlan.price.toLocaleString()} for {selectedPlan.durationDays} days
            </p>
            <form onSubmit={handleSubscribe} className="space-y-4">
              {selectedPlan.price > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    M-Pesa Phone Number
                  </label>
                  <input
                    required
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="e.g. 254712345678"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                </div>
              )}
              {message && (
                <div className="p-3 rounded-xl bg-violet-950/50 border border-violet-800 text-violet-200 text-xs">
                  {message}
                </div>
              )}
              {error && (
                <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-800 text-rose-300 text-xs">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs uppercase tracking-wider disabled:opacity-50"
              >
                {submitting
                  ? "Processing..."
                  : selectedPlan.price > 0
                    ? `Pay via M-Pesa (${currency} ${selectedPlan.price.toLocaleString()})`
                    : "Activate Free Pass"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
