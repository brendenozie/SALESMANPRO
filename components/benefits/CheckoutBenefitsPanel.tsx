"use client";

import React, { useState } from "react";
import {
  TagIcon,
  SparklesIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

export interface EvaluatedBreakdown {
  originalPrice: number;
  promotionalDiscount: number;
  couponDiscount: number;
  grantContribution: number;
  otherFunding: number;
  totalBenefitValue: number;
  taxAmount: number;
  finalPayableAmount: number;
  isZeroPayment: boolean;
  currency: string;
  appliedBenefits: Array<{
    source: string;
    id: string;
    name: string;
    code?: string;
    benefitType: string;
    amount: number;
  }>;
  rejectedBenefits: Array<{
    source: string;
    code?: string;
    reasonCode: string;
    message: string;
  }>;
}

interface CheckoutBenefitsPanelProps {
  companyId?: string | null;
  resourceType:
    | "MARKETPLACE_LISTING"
    | "PRODUCT"
    | "SERVICE"
    | "DIGITAL_PRODUCT"
    | "COURSE"
    | "CLASS"
    | "EVENT_TICKET"
    | "RENTAL";
  resourceId?: string | null;
  originalPrice: number;
  quantity?: number;
  taxAmount?: number;
  currency?: string;
  beneficiaryEmail?: string | null;
  onBreakdownChange?: (payload: {
    breakdown: EvaluatedBreakdown;
    couponCode: string;
    awardCode: string;
  }) => void;
}

export function CheckoutBenefitsPanel({
  companyId,
  resourceType,
  resourceId,
  originalPrice,
  quantity = 1,
  taxAmount = 0,
  currency = "KES",
  beneficiaryEmail,
  onBreakdownChange,
}: CheckoutBenefitsPanelProps) {
  const [couponCode, setCouponCode] = useState("");
  const [awardCode, setAwardCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [breakdown, setBreakdown] = useState<EvaluatedBreakdown | null>(null);

  const fmt = (n: number) =>
    `${breakdown?.currency || currency} ${Number(n || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  async function evaluate(nextCoupon = couponCode, nextAward = awardCode) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/benefits/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: companyId || undefined,
          resourceType,
          resourceId: resourceId || undefined,
          quantity,
          originalPrice,
          taxAmount,
          currency,
          couponCode: nextCoupon.trim() || undefined,
          awardCode: nextAward.trim() || undefined,
          beneficiaryEmail: beneficiaryEmail || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        setError(json?.message || "Could not evaluate benefits.");
        return;
      }
      const bd: EvaluatedBreakdown = json.data.breakdown;
      setBreakdown(bd);
      onBreakdownChange?.({
        breakdown: bd,
        couponCode: nextCoupon.trim(),
        awardCode: nextAward.trim(),
      });
    } catch {
      setError("Network error while checking benefits.");
    } finally {
      setLoading(false);
    }
  }

  function clearCodes() {
    setCouponCode("");
    setAwardCode("");
    setBreakdown(null);
    setError(null);
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <SparklesIcon className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Grants, Scholarships &amp; Coupons
          </h3>
        </div>
        {(couponCode || awardCode || breakdown) && (
          <button
            type="button"
            onClick={clearCodes}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1"
          >
            <XMarkIcon className="h-3.5 w-3.5" /> Reset
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Coupon / Voucher Code
          </label>
          <div className="relative">
            <TagIcon className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="e.g. GHUBA20"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Grant / Scholarship Award Code
          </label>
          <input
            type="text"
            value={awardCode}
            onChange={(e) => setAwardCode(e.target.value.toUpperCase())}
            placeholder="e.g. SCH-XXXX-YYYY"
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      <button
        type="button"
        disabled={loading}
        onClick={() => evaluate()}
        className="w-full py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
      >
        {loading ? "Validating benefits..." : "Apply & Recalculate Total"}
      </button>

      {error && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300">
          <ExclamationCircleIcon className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {breakdown && (
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          {breakdown.rejectedBenefits.map((rej, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-2.5 text-xs text-amber-800 dark:text-amber-300"
            >
              <ExclamationCircleIcon className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                {rej.code ? <strong>{rej.code}: </strong> : null}
                {rej.message}
              </span>
            </div>
          ))}

          {breakdown.appliedBenefits.map((app) => (
            <div
              key={`${app.source}-${app.id}`}
              className="flex items-center justify-between rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300"
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <CheckCircleIcon className="h-4 w-4 shrink-0" />
                {app.name} {app.code ? `(${app.code})` : ""}
              </span>
              <span className="font-bold">-{fmt(app.amount)}</span>
            </div>
          ))}

          <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex justify-between">
              <span>Original Price</span>
              <span className="font-medium">{fmt(breakdown.originalPrice)}</span>
            </div>
            {breakdown.promotionalDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Promotional Discount</span>
                <span>-{fmt(breakdown.promotionalDiscount)}</span>
              </div>
            )}
            {breakdown.couponDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Coupon Discount</span>
                <span>-{fmt(breakdown.couponDiscount)}</span>
              </div>
            )}
            {breakdown.grantContribution > 0 && (
              <div className="flex justify-between text-indigo-700 dark:text-indigo-400 font-semibold">
                <span>Grant / Scholarship Contribution</span>
                <span>-{fmt(breakdown.grantContribution)}</span>
              </div>
            )}
            {breakdown.taxAmount > 0 && (
              <div className="flex justify-between">
                <span>Applicable Tax</span>
                <span>{fmt(breakdown.taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-sm font-black text-slate-900 dark:text-white">
              <span>Final Amount Payable</span>
              <span>
                {breakdown.isZeroPayment ? (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {fmt(0)} (Fully Funded)
                  </span>
                ) : (
                  fmt(breakdown.finalPayableAmount)
                )}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
