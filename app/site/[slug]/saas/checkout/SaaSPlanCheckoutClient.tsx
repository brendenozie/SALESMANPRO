"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircleIcon,
  CreditCardIcon,
  DevicePhoneMobileIcon,
  SparklesIcon,
  KeyIcon,
} from "@heroicons/react/24/outline";
import { toast } from "react-hot-toast";

interface PlanSummary {
  id: string;
  name: string;
  description?: string | null;
  priceMonthly: number;
  priceAnnually: number;
  currency: string;
  features: string[];
}

export default function SaaSPlanCheckoutClient({
  slug,
  storeName,
  plan,
  retryPaymentId,
}: {
  slug: string;
  storeName: string;
  plan: PlanSummary | null;
  retryPaymentId?: string;
}) {
  const router = useRouter();
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUALLY">("MONTHLY");
  const [paymentMethod, setPaymentMethod] = useState<"TRIAL" | "MPESA" | "PAYSTACK">("TRIAL");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const currency = plan?.currency || "KES";
  const displayPrice =
    billingCycle === "ANNUALLY"
      ? plan?.priceAnnually ?? (plan?.priceMonthly ?? 0) * 12
      : plan?.priceMonthly ?? 0;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/saas/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: plan?.id,
          retryPaymentId,
          billingCycle,
          paymentMethod: retryPaymentId && paymentMethod === "TRIAL" ? "MPESA" : paymentMethod,
          phoneNumber: phoneNumber.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Checkout failed");
      }
      toast.success(json.message || "Checkout complete!");
      router.push(json.redirectUrl || `/site/${slug}/saas/profile`);
    } catch (err: any) {
      toast.error(err?.message || "Could not complete SaaS checkout");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-12 px-4 sm:px-6 text-slate-900 dark:text-slate-100">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <KeyIcon className="w-4 h-4" />
              {storeName} SaaS Checkout
            </span>
            <h1 className="text-2xl font-extrabold mt-1">
              {retryPaymentId ? "Complete Pending Subscription Payment" : plan?.name || "SaaS Plan"}
            </h1>
            {plan?.description && (
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{plan.description}</p>
            )}
          </div>
          {plan && (
            <div className="text-right shrink-0">
              <p className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">
                {currency} {displayPrice.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                per {billingCycle === "ANNUALLY" ? "year" : "month"}
              </p>
            </div>
          )}
        </div>

        {plan && plan.features.length > 0 && (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 text-xs">
            {plan.features.slice(0, 6).map((feat, i) => (
              <li key={i} className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleCheckout} className="space-y-5">
          {!retryPaymentId && (
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                Billing Cycle
              </label>
              <div className="grid grid-cols-2 gap-3">
                {(["MONTHLY", "ANNUALLY"] as const).map((cycle) => (
                  <button
                    key={cycle}
                    type="button"
                    onClick={() => setBillingCycle(cycle)}
                    className={`p-3 rounded-xl border text-sm font-semibold transition-colors ${
                      billingCycle === cycle
                        ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    {cycle === "MONTHLY" ? "Monthly Billing" : "Annual Billing"}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              Activation / Payment Method
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {!retryPaymentId && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod("TRIAL")}
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 ${
                    paymentMethod === "TRIAL"
                      ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <SparklesIcon className="w-4 h-4" />
                  14-Day Free Trial
                </button>
              )}
              <button
                type="button"
                onClick={() => setPaymentMethod("MPESA")}
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 ${
                  paymentMethod === "MPESA"
                    ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                    : "border-slate-200 dark:border-slate-700"
                }`}
              >
                <DevicePhoneMobileIcon className="w-4 h-4" />
                M-Pesa STK Push
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("PAYSTACK")}
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 ${
                  paymentMethod === "PAYSTACK"
                    ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                    : "border-slate-200 dark:border-slate-700"
                }`}
              >
                <CreditCardIcon className="w-4 h-4" />
                Card / Paystack
              </button>
            </div>
          </div>

          {paymentMethod === "MPESA" && (
            <div>
              <label className="block text-xs font-semibold mb-1">M-Pesa Phone Number</label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="2547XXXXXXXX"
                className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                required
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md transition-colors disabled:opacity-50"
          >
            {submitting
              ? "Provisioning workspace & license key..."
              : paymentMethod === "TRIAL" && !retryPaymentId
              ? "Start 14-Day Trial & Provision License Key"
              : "Submit Payment & Open Portal"}
          </button>
        </form>
      </div>
    </div>
  );
}
