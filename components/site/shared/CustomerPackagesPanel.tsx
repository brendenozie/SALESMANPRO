"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  TicketIcon as Ticket,
  CalendarIcon as Calendar,
  CheckCircleIcon as CheckCircle2,
  ClockIcon as Clock,
  PrinterIcon as Printer,
  CubeIcon as PackageIcon,
} from "@heroicons/react/24/outline";

export default function CustomerPackagesPanel({ slug }: { slug: string }) {
  const [packages, setPackages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingModal, setBookingModal] = useState<{ cp: any; ent: any } | null>(null);
  const [bookingDate, setBookingDate] = useState("");
  const [startTime, setStartTime] = useState("10:00");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/site/${slug}/me/packages`);
      const json = await res.json();
      if (json.success) setPackages(json.data || []);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingModal) return;
    setSubmitting(true);
    setMessage(null);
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
      if (!res.ok || !json.success) throw new Error(json.message);
      setMessage("Service booked and 1 session redeemed from your package!");
      setBookingModal(null);
      setBookingDate("");
      setNotes("");
      load();
    } catch (err: any) {
      setMessage(err?.message || "Booking failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintVoucher = (cp: any) => {
    const win = window.open("", "_blank", "width=640,height=720");
    if (!win) return;
    win.document.write(`
      <html><head><title>Package Voucher ${cp.voucherCode}</title>
      <style>body{font-family:system-ui,sans-serif;padding:32px;color:#0f172a} .card{border:2px dashed #4f46e5;padding:24px;border-radius:16px} .code{font-size:28px;font-weight:800;color:#4f46e5;letter-spacing:2px}</style>
      </head><body>
      <div class="card">
        <h2>${cp.packageName}${cp.tierName ? ` (${cp.tierName})` : ""}</h2>
        <div class="code">${cp.voucherCode}</div>
        <p>Status: <strong>${cp.status}</strong> | Purchased: ${new Date(cp.createdAt).toLocaleDateString()}</p>
        ${cp.expiresAt ? `<p>Expires: ${new Date(cp.expiresAt).toLocaleDateString()}</p>` : ""}
        <hr/>
        <h3>Entitlements</h3>
        <ul>${(cp.entitlements || []).map((e: any) => `<li>${e.title}: <strong>${e.remainingUnits} / ${e.totalUnits}</strong> remaining</li>`).join("")}</ul>
      </div>
      <script>window.print()</script>
      </body></html>
    `);
    win.document.close();
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading your purchased packages...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Ticket className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            My Purchased Packages
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track remaining sessions, usage history, expiry dates, and book eligible services.
          </p>
        </div>
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-sm font-medium">
          {message}
        </div>
      )}

      {packages.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <PackageIcon className="w-10 h-10 mx-auto text-slate-400 mb-3" />
          <p className="font-semibold">You have no purchased packages yet.</p>
          <a
            href={`/site/${slug}/packages`}
            className="inline-block mt-3 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
          >
            Browse Packages
          </a>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {packages.map((cp) => {
            const totalUnits = (cp.entitlements || []).reduce((s: number, e: any) => s + e.totalUnits, 0);
            const remainingUnits = (cp.entitlements || []).reduce((s: number, e: any) => s + e.remainingUnits, 0);
            const pct = totalUnits > 0 ? Math.round((remainingUnits / totalUnits) * 100) : 0;
            const daysUntilExpiry = cp.expiresAt
              ? Math.ceil((new Date(cp.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
              : null;
            const isExpiringSoon =
              daysUntilExpiry !== null &&
              daysUntilExpiry > 0 &&
              daysUntilExpiry <= 7 &&
              remainingUnits > 0 &&
              ["ACTIVE", "PARTIALLY_REDEEMED"].includes(cp.status);

            return (
              <div
                key={cp.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-6 space-y-5 shadow-sm ${
                  cp.pendingRenewalOrder
                    ? "border-indigo-300 dark:border-indigo-700 ring-1 ring-indigo-500/20"
                    : isExpiringSoon
                      ? "border-amber-300 dark:border-amber-700"
                      : "border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center flex-wrap gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          cp.status === "ACTIVE" || cp.status === "PARTIALLY_REDEEMED"
                            ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {cp.status.replace(/_/g, " ")}
                      </span>
                      <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        {cp.voucherCode}
                      </span>
                      {isExpiringSoon && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300">
                          Expires in {daysUntilExpiry} day{daysUntilExpiry === 1 ? "" : "s"}
                        </span>
                      )}
                      {cp.packageType === "SUBSCRIPTION" && cp.nextRenewalAt && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300">
                          Renews {new Date(cp.nextRenewalAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <h3 className="text-xl font-bold mt-2">
                      {cp.packageName} {cp.tierName ? `— ${cp.tierName}` : ""}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap gap-3">
                      <span>Purchased: {new Date(cp.createdAt).toLocaleDateString()}</span>
                      {cp.expiresAt && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> Expires: {new Date(cp.expiresAt).toLocaleDateString()}
                        </span>
                      )}
                    </p>
                  </div>

                  <button
                    onClick={() => handlePrintVoucher(cp)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Printer className="w-4 h-4" />
                    Voucher / Receipt
                  </button>
                </div>

                {/* Pending Subscription Renewal Banner */}
                {cp.pendingRenewalOrder && (
                  <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-indigo-900 dark:text-indigo-200">
                        Subscription Renewal Invoice Ready
                      </p>
                      <p className="text-xs text-indigo-700 dark:text-indigo-300 mt-0.5">
                        Amount due: {cp.currency || "KES"} {Number(cp.pendingRenewalOrder.totalFinalPrice || 0).toLocaleString()} — Complete payment to keep your package active.
                      </p>
                    </div>
                    <a
                      href={`/site/${slug}/pay?orderId=${encodeURIComponent(cp.pendingRenewalOrder.id)}`}
                      className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm shrink-0 transition"
                    >
                      Complete Renewal Payment
                    </a>
                  </div>
                )}

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>Remaining Credits / Sessions</span>
                    <span>
                      {remainingUnits} / {totalUnits}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Entitlements List */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(cp.entitlements || []).map((ent: any) => (
                    <div
                      key={ent.id}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-sm">{ent.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {ent.remainingUnits} of {ent.totalUnits} remaining
                        </p>
                      </div>
                      {ent.remainingUnits > 0 &&
                        ent.status === "ACTIVE" &&
                        ["ACTIVE", "PARTIALLY_REDEEMED"].includes(cp.status) && (
                          <button
                            onClick={() => setBookingModal({ cp, ent })}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            Book / Redeem
                          </button>
                        )}
                    </div>
                  ))}
                </div>

                {/* Usage History */}
                {Array.isArray(cp.redemptions) && cp.redemptions.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-bold uppercase text-slate-400 mb-2">Usage History</p>
                    <div className="space-y-1.5">
                      {cp.redemptions.map((r: any) => (
                        <div key={r.id} className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>
                            {new Date(r.createdAt).toLocaleString()} — Redeemed {r.unitsUsed} unit(s)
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

      {/* Book Service from Package Modal */}
      {bookingModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleBook}
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800"
          >
            <h3 className="text-lg font-bold">Book from Package</h3>
            <p className="text-sm text-slate-500">
              Redeem 1 session of <strong>{bookingModal.ent.title}</strong> from{" "}
              <span className="font-mono">{bookingModal.cp.voucherCode}</span>.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold uppercase text-slate-500">Date *</label>
                <input
                  type="date"
                  required
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-slate-500">Time *</label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-slate-500">Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any preferences..."
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBookingModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold disabled:opacity-50"
              >
                {submitting ? "Booking..." : "Confirm Booking"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
