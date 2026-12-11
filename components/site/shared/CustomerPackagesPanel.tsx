"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  TicketIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  PrinterIcon,
  CubeIcon,
  ClipboardDocumentIcon,
  CheckIcon,
  XMarkIcon,
  SparklesIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";

export default function CustomerPackagesPanel({ slug }: { slug: string }) {
  const [packages, setPackages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingModal, setBookingModal] = useState<{ cp: any; ent: any } | null>(
    null
  );
  const [bookingDate, setBookingDate] = useState("");
  const [startTime, setStartTime] = useState("10:00");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/site/${slug}/me/packages`);
      const json = await res.json();
      if (json.success) setPackages(json.data || []);
    } catch {
      setFeedback({
        text: "Unable to load your packages right now.",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && bookingModal && !submitting) {
        setBookingModal(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [bookingModal, submitting]);

  const summary = useMemo(() => {
    let remainingCredits = 0;
    let activeCount = 0;
    let pendingRenewals = 0;

    packages.forEach((cp) => {
      if (["ACTIVE", "PARTIALLY_REDEEMED"].includes(cp.status)) {
        activeCount += 1;
      }
      if (cp.pendingRenewalOrder) {
        pendingRenewals += 1;
      }
      remainingCredits += (cp.entitlements || []).reduce(
        (sum: number, e: any) => sum + Number(e.remainingUnits || 0),
        0
      );
    });

    return {
      totalPackages: packages.length,
      activeCount,
      remainingCredits,
      pendingRenewals,
    };
  }, [packages]);

  const handleCopyVoucher = (code: string) => {
    if (!code) return;
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingModal) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/site/${slug}/me/packages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerPackageId: bookingModal.cp.id,
          entitlementId: bookingModal.ent.id,
          bookingDate,
          startTime,
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not complete booking");
      }
      setFeedback({
        text: "Session booked and 1 credit redeemed from your package.",
        type: "success",
      });
      setBookingModal(null);
      setBookingDate("");
      setStartTime("10:00");
      setNotes("");
      load();
    } catch (err: any) {
      setFeedback({
        text: err?.message || "Booking failed",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintVoucher = (cp: any) => {
    const win = window.open("", "_blank", "width=640,height=720");
    if (!win) return;
    win.document.write(`
      <html>
        <head>
          <title>Voucher ${cp.voucherCode}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 32px; color: #18181b; }
            .card { border: 2px dashed #4f46e5; padding: 24px; border-radius: 18px; background: #fafafa; }
            .code { font-size: 26px; font-weight: 800; color: #4f46e5; letter-spacing: 2px; margin: 10px 0 16px; font-family: monospace; }
            .meta { font-size: 13px; color: #52525b; margin-bottom: 16px; }
            ul { padding-left: 18px; margin: 8px 0 0; }
            li { margin-bottom: 6px; font-size: 14px; }
          </style>
        </head>
        <body>
          <div class="card">
            <h2 style="margin:0;">${cp.packageName}${cp.tierName ? ` — ${cp.tierName}` : ""}</h2>
            <div class="code">${cp.voucherCode}</div>
            <div class="meta">
              Status: <strong>${cp.status}</strong> · Purchased: ${new Date(cp.createdAt).toLocaleDateString()}
              ${cp.expiresAt ? ` · Expires: ${new Date(cp.expiresAt).toLocaleDateString()}` : ""}
            </div>
            <hr style="border:none;border-top:1px solid #e4e4e7;margin:16px 0;" />
            <h3 style="margin:0 0 8px;font-size:14px;text-transform:uppercase;letter-spacing:0.05em;">Included Entitlements</h3>
            <ul>
              ${(cp.entitlements || [])
                .map(
                  (e: any) =>
                    `<li>${e.title}: <strong>${e.remainingUnits} / ${e.totalUnits}</strong> remaining</li>`
                )
                .join("")}
            </ul>
          </div>
          <script>window.print()</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400">
        <ArrowPathIcon className="w-7 h-7 animate-spin text-indigo-600 dark:text-indigo-400 mb-2.5" />
        <p className="text-xs font-semibold">Loading your packages...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-zinc-900 dark:text-zinc-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/25 flex items-center justify-center shrink-0">
            <TicketIcon className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
              My Packages &amp; Passes
            </h2>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
              View remaining credits, redeem sessions, print vouchers, and manage renewals.
            </p>
          </div>
        </div>

        <a
          href={`/site/${slug}/packages`}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 text-xs font-extrabold transition self-start sm:self-auto"
        >
          <SparklesIcon className="w-4 h-4" />
          <span>Explore More Packages</span>
        </a>
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/25"
              : "bg-rose-50 dark:bg-rose-500/10 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-500/25"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircleIcon className="w-5 h-5 shrink-0" />
            ) : (
              <XMarkIcon className="w-5 h-5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
            aria-label="Dismiss message"
          >
            <XMarkIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Quick Stats */}
      {packages.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 block">
              Active Packages
            </span>
            <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white mt-0.5 block">
              {summary.activeCount}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block">
              Available Credits
            </span>
            <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white mt-0.5 block">
              {summary.remainingCredits}
            </span>
          </div>

          <div className="col-span-2 sm:col-span-1 p-4 rounded-2xl bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 block">
              Renewals Due
            </span>
            <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white mt-0.5 block">
              {summary.pendingRenewals}
            </span>
          </div>
        </div>
      )}

      {/* Empty State */}
      {packages.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-zinc-900/70 rounded-3xl border border-zinc-200 dark:border-zinc-800">
          <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto mb-3">
            <CubeIcon className="w-6 h-6" />
          </div>
          <p className="font-bold text-sm sm:text-base text-zinc-900 dark:text-white">
            No purchased packages yet
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
            Bundle multiple sessions or recurring visits at a better value and redeem them anytime.
          </p>
          <a
            href={`/site/${slug}/packages`}
            className="inline-flex items-center justify-center mt-4 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 text-xs font-extrabold transition"
          >
            Browse Packages
          </a>
        </div>
      ) : (
        /* Packages List */
        <div className="grid grid-cols-1 gap-5">
          {packages.map((cp) => {
            const totalUnits = (cp.entitlements || []).reduce(
              (s: number, e: any) => s + Number(e.totalUnits || 0),
              0
            );
            const remainingUnits = (cp.entitlements || []).reduce(
              (s: number, e: any) => s + Number(e.remainingUnits || 0),
              0
            );
            const pct =
              totalUnits > 0
                ? Math.max(
                    0,
                    Math.min(100, Math.round((remainingUnits / totalUnits) * 100))
                  )
                : 0;

            const daysUntilExpiry = cp.expiresAt
              ? Math.ceil(
                  (new Date(cp.expiresAt).getTime() - Date.now()) /
                    (1000 * 60 * 60 * 24)
                )
              : null;

            const isExpiringSoon =
              daysUntilExpiry !== null &&
              daysUntilExpiry > 0 &&
              daysUntilExpiry <= 7 &&
              remainingUnits > 0 &&
              ["ACTIVE", "PARTIALLY_REDEEMED"].includes(cp.status);

            const isActiveStatus = [
              "ACTIVE",
              "PARTIALLY_REDEEMED",
            ].includes(cp.status);

            return (
              <div
                key={cp.id}
                className={`bg-white dark:bg-zinc-900/70 rounded-3xl border p-5 sm:p-6 space-y-5 transition ${
                  cp.pendingRenewalOrder
                    ? "border-indigo-400 dark:border-indigo-500/60"
                    : isExpiringSoon
                      ? "border-amber-400 dark:border-amber-500/60"
                      : "border-zinc-200 dark:border-zinc-800"
                }`}
              >
                {/* Top Meta & Actions */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          isActiveStatus
                            ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/25"
                            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700"
                        }`}
                      >
                        {String(cp.status || "").replace(/_/g, " ")}
                      </span>

                      {cp.voucherCode && (
                        <button
                          type="button"
                          onClick={() => handleCopyVoucher(cp.voucherCode)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/25 font-mono text-xs font-bold transition cursor-pointer"
                          title="Copy voucher code"
                        >
                          <span>{cp.voucherCode}</span>
                          {copiedCode === cp.voucherCode ? (
                            <CheckIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <ClipboardDocumentIcon className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}

                      {isExpiringSoon && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/25">
                          Expires in {daysUntilExpiry}{" "}
                          {daysUntilExpiry === 1 ? "day" : "days"}
                        </span>
                      )}

                      {cp.packageType === "SUBSCRIPTION" && cp.nextRenewalAt && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/25">
                          Renews{" "}
                          {new Date(cp.nextRenewalAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    <h3 className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white pt-1">
                      {cp.packageName}{" "}
                      {cp.tierName ? (
                        <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                          — {cp.tierName}
                        </span>
                      ) : null}
                    </h3>

                    <p className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-3">
                      <span>
                        Purchased:{" "}
                        {new Date(cp.createdAt).toLocaleDateString()}
                      </span>
                      {cp.expiresAt && (
                        <span className="inline-flex items-center gap-1">
                          <ClockIcon className="w-3.5 h-3.5" />
                          Expires:{" "}
                          {new Date(cp.expiresAt).toLocaleDateString()}
                        </span>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handlePrintVoucher(cp)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-950 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-zinc-700 dark:text-zinc-200 transition shrink-0 cursor-pointer"
                  >
                    <PrinterIcon className="w-4 h-4" />
                    <span>Print Voucher</span>
                  </button>
                </div>

                {/* Renewal Alert */}
                {cp.pendingRenewalOrder && (
                  <div className="p-4 rounded-2xl bg-indigo-50/80 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-indigo-950 dark:text-indigo-200">
                        Subscription Renewal Ready
                      </p>
                      <p className="text-xs text-indigo-700 dark:text-indigo-300 mt-0.5 font-mono">
                        Due: {cp.currency || "KES"}{" "}
                        {Number(
                          cp.pendingRenewalOrder.totalFinalPrice || 0
                        ).toLocaleString()}
                      </p>
                    </div>
                    <a
                      href={`/site/${slug}/pay?orderId=${encodeURIComponent(
                        cp.pendingRenewalOrder.id
                      )}`}
                      className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 text-xs font-extrabold shrink-0 transition"
                    >
                      Pay Renewal
                    </a>
                  </div>
                )}

                {/* Credit Meter */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-zinc-600 dark:text-zinc-400">
                      Remaining Balance
                    </span>
                    <span className="font-mono tabular-nums text-zinc-900 dark:text-white">
                      {remainingUnits} / {totalUnits} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Entitlements Grid */}
                {(cp.entitlements || []).length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(cp.entitlements || []).map((ent: any) => {
                      const canBook =
                        ent.remainingUnits > 0 &&
                        ent.status === "ACTIVE" &&
                        isActiveStatus;

                      return (
                        <div
                          key={ent.id}
                          className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-white truncate">
                              {ent.title}
                            </p>
                            <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {ent.remainingUnits} of {ent.totalUnits} left
                            </p>
                          </div>

                          {canBook ? (
                            <button
                              type="button"
                              onClick={() => setBookingModal({ cp, ent })}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 text-xs font-extrabold shrink-0 transition cursor-pointer"
                            >
                              <CalendarIcon className="w-3.5 h-3.5 stroke-[2.2]" />
                              <span>Redeem</span>
                            </button>
                          ) : (
                            <span className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 shrink-0">
                              {ent.remainingUnits <= 0
                                ? "Used up"
                                : ent.status}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Redemption History */}
                {Array.isArray(cp.redemptions) && cp.redemptions.length > 0 && (
                  <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-2">
                      Recent Redemptions ({cp.redemptions.length})
                    </p>
                    <div className="space-y-1.5">
                      {cp.redemptions.map((r: any) => (
                        <div
                          key={r.id}
                          className="text-xs text-zinc-600 dark:text-zinc-400 flex items-center gap-2"
                        >
                          <CheckCircleIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>
                            <span className="font-mono text-[11px]">
                              {new Date(r.createdAt).toLocaleDateString()}
                            </span>{" "}
                            — Used{" "}
                            <strong className="text-zinc-900 dark:text-zinc-200">
                              {r.unitsUsed}
                            </strong>{" "}
                            {r.unitsUsed === 1 ? "credit" : "credits"}
                            {r.notes ? ` (${r.notes})` : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Redeem / Book Modal */}
      {bookingModal && (
        <div
          className="fixed inset-0 z-50 bg-zinc-950/60 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) {
              setBookingModal(null);
            }
          }}
        >
          <form
            onSubmit={handleBook}
            className="bg-white dark:bg-zinc-950 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 border-t sm:border border-zinc-200 dark:border-zinc-800"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                  Book Session
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Redeem 1 credit for{" "}
                  <strong className="text-zinc-800 dark:text-zinc-200">
                    {bookingModal.ent.title}
                  </strong>{" "}
                  (<span className="font-mono">{bookingModal.cp.voucherCode}</span>)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingModal(null)}
                className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                aria-label="Close booking modal"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                  Date *
                </label>
                <input
                  type="date"
                  required
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white text-xs sm:text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                  Time *
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white text-xs sm:text-sm outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                Notes (Optional)
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any preferences or requests..."
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white text-xs sm:text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBookingModal(null)}
                className="px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 text-xs font-extrabold disabled:opacity-50 inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                {submitting && <ArrowPathIcon className="w-4 h-4 animate-spin" />}
                <span>{submitting ? "Confirming..." : "Confirm Booking"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}