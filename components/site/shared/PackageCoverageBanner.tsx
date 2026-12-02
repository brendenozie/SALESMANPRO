"use client";

import React, { useEffect, useState } from "react";
import {
  TicketIcon,
  CalendarIcon,
  CheckCircleIcon,
  SparklesIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

export interface PackageCoverageBannerProps {
  slug: string;
  listingId?: string | null;
  productId?: string | null;
  itemName?: string | null;
  isService?: boolean;
  className?: string;
}

export default function PackageCoverageBanner({
  slug,
  listingId,
  productId,
  itemName,
  isService,
  className = "",
}: PackageCoverageBannerProps) {
  const [coverage, setCoverage] = useState<any>(null);
  const [showBookingForm, setShowBookingForm] = useState(false);
  const [bookingDate, setBookingDate] = useState("");
  const [startTime, setStartTime] = useState("10:00");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!slug || (!listingId && !productId && !itemName)) return;
    let cancelled = false;
    const qs = new URLSearchParams();
    if (listingId) qs.set("listingId", listingId);
    if (productId) qs.set("productId", productId);
    if (itemName) qs.set("name", itemName);

    fetch(`/api/site/${encodeURIComponent(slug)}/me/packages/check?${qs.toString()}`)
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json?.covered && json?.data) {
          setCoverage(json.data);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [slug, listingId, productId, itemName]);

  if (!coverage) return null;

  const requiresSchedule = Boolean(
    isService || coverage.componentType === "SERVICE",
  );

  const handleClaimOrBook = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (requiresSchedule && !bookingDate) {
      setErrorMsg("Please select your preferred date.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/packages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerPackageId: coverage.customerPackageId,
          entitlementId: coverage.entitlementId,
          claimType: requiresSchedule ? "SERVICE_BOOKING" : "PRODUCT_CLAIM",
          bookingDate: requiresSchedule ? bookingDate : undefined,
          startTime: requiresSchedule ? startTime : undefined,
          quantity: 1,
          notes: notes || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not redeem package entitlement");
      }

      const nextRemaining = Math.max(0, (coverage.remainingUnits ?? 1) - 1);
      setCoverage({ ...coverage, remainingUnits: nextRemaining });
      setShowBookingForm(false);
      setBookingDate("");
      setNotes("");
      setSuccessMsg(
        requiresSchedule
          ? `Confirmed! Booked via ${coverage.voucherCode} (KES 0 — Checkout skipped).`
          : `Claimed via ${coverage.voucherCode} (KES 0 — Checkout skipped).`,
      );
    } catch (err: any) {
      setErrorMsg(err?.message || "Redemption failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/90 dark:bg-emerald-950/40 p-4 md:p-5 space-y-3 shadow-sm ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-emerald-600 text-white shrink-0">
            <TicketIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                <SparklesIcon className="w-3.5 h-3.5" />
                Covered by your active package
              </span>
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-600/15 text-emerald-800 dark:text-emerald-200">
                {coverage.voucherCode}
              </span>
            </div>
            <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
              {coverage.packageName}
              {coverage.tierName ? ` (${coverage.tierName})` : ""}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              <strong>{coverage.remainingUnits}</strong> / {coverage.totalUnits}{" "}
              {requiresSchedule ? "session(s)" : "unit(s)"} remaining
              {coverage.expiresAt
                ? ` • Valid until ${new Date(coverage.expiresAt).toLocaleDateString()}`
                : ""}
            </p>
          </div>
        </div>

        {coverage.remainingUnits > 0 && !showBookingForm && (
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              if (requiresSchedule) {
                setShowBookingForm(true);
              } else {
                handleClaimOrBook();
              }
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition shrink-0 disabled:opacity-50"
          >
            {requiresSchedule ? (
              <>
                <CalendarIcon className="w-4 h-4" />
                Book with Package (Free — Skip Checkout)
              </>
            ) : (
              <>
                <CheckCircleIcon className="w-4 h-4" />
                {submitting ? "Claiming..." : "Claim with Package (Free — Skip Checkout)"}
              </>
            )}
          </button>
        )}
      </div>

      {/* Inline Service Schedule Picker */}
      {showBookingForm && (
        <form
          onSubmit={handleClaimOrBook}
          className="pt-3 border-t border-emerald-500/20 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-200">
              Choose Date &amp; Time (No Payment Required)
            </span>
            <button
              type="button"
              onClick={() => setShowBookingForm(false)}
              className="p-1 rounded-lg hover:bg-emerald-500/10"
            >
              <XMarkIcon className="w-4 h-4 text-slate-500" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="date"
              required
              value={bookingDate}
              onChange={(e) => setBookingDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="text"
              placeholder="Optional notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
            >
              {submitting ? "Confirming Booking..." : "Confirm Free Package Booking"}
            </button>
          </div>
        </form>
      )}

      {successMsg && (
        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-600/15 text-emerald-900 dark:text-emerald-100 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircleIcon className="w-4 h-4 text-emerald-600 shrink-0" />
            {successMsg}
          </span>
          <a
            href={`/site/${slug}/my-packages`}
            className="underline whitespace-nowrap"
          >
            View My Packages
          </a>
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-medium">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
