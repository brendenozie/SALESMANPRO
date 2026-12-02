"use client";

import React, { useEffect, useState, useCallback } from "react";
import toast from "react-hot-toast";
import {
  EnvelopeIcon,
  ArrowDownTrayIcon,
  ArrowPathIcon,
  CreditCardIcon,
  DevicePhoneMobileIcon,
  ExclamationTriangleIcon,
  CheckBadgeIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";

interface Props {
  companyId: string;
  storeSlug: string;
  companyName: string;
}

export default function EmailBillingClient({
  companyId,
  storeSlug,
  companyName,
}: Props) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPkg, setSelectedPkg] = useState<any | null>(null);
  const [gateway, setGateway] = useState<"MPESA" | "PAYSTACK">("MPESA");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/email/billing?companyId=${companyId}`).then((r) =>
        r.json()
      );
      if (res.success) {
        setData(res.data);
      } else {
        toast.error(res.message || "Failed to load email billing");
      }
    } catch {
      toast.error("Failed to load email billing");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPkg) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/email/billing?companyId=${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId: selectedPkg.id,
          gateway,
          phoneNumber: gateway === "MPESA" ? phoneNumber : undefined,
          storeSlug,
        }),
      }).then((r) => r.json());

      if (!res.success) {
        toast.error(res.message || "Checkout failed");
        return;
      }

      if (gateway === "PAYSTACK" && res.data?.authorizationUrl) {
        toast.success("Redirecting to Paystack checkout...");
        window.location.href = res.data.authorizationUrl;
      } else {
        toast.success(
          res.data?.customerMessage ||
            "M-Pesa STK Push sent! Enter your PIN to receive your credits."
        );
        setSelectedPkg(null);
        setTimeout(() => loadBilling(), 4000);
      }
    } catch {
      toast.error("Failed to initiate checkout");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryHeld = async () => {
    setRetrying(true);
    try {
      const res = await fetch(
        `/api/admin/email/billing/held-jobs?companyId=${companyId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      ).then((r) => r.json());
      if (res.success) {
        toast.success(res.message || "Held emails retried");
        loadBilling();
      } else {
        toast.error(res.message || "Failed to retry held emails");
      }
    } catch {
      toast.error("Failed to retry held emails");
    } finally {
      setRetrying(false);
    }
  };

  const acc = data?.account || {};
  const packages = data?.packages || [];
  const heldJobsCount = data?.heldJobsCount || 0;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <EnvelopeIcon className="w-7 h-7 text-indigo-600" />
            Email Usage & Billing
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Monitor {companyName}&apos;s free email allowance, purchase prepaid top-up credits, and track email history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={`/api/admin/email/billing/export?companyId=${companyId}`}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <ArrowDownTrayIcon className="w-4 h-4" />
            Download CSV Report
          </a>
          <button
            onClick={loadBilling}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Warning / Held Jobs Banner */}
      {(acc.status === "EXHAUSTED" || acc.isSuspended || heldJobsCount > 0) && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ExclamationTriangleIcon className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-amber-900">
                {acc.isSuspended
                  ? "Email sending is currently suspended"
                  : acc.status === "EXHAUSTED"
                  ? "Metered email credits exhausted"
                  : `${heldJobsCount} email(s) are safely held waiting for credits`}
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                {acc.isSuspended
                  ? acc.suspensionReason || "Contact SalesmanPro support for assistance."
                  : "Protected transactional emails (OTPs, password resets, payment confirmations) remain active. Top up below to resume campaigns and retry held emails."}
              </p>
            </div>
          </div>
          {heldJobsCount > 0 && acc.totalAvailableCredits > 0 && !acc.isSuspended && (
            <button
              onClick={handleRetryHeld}
              disabled={retrying}
              className="px-4 py-2 bg-amber-600 text-white rounded-lg text-xs font-semibold hover:bg-amber-700 shrink-0"
            >
              {retrying ? "Retrying..." : `Retry ${heldJobsCount} Held Email(s)`}
            </button>
          )}
        </div>
      )}

      {/* Hero Usage Overview Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Email Usage Status
            </span>
            <div className="flex items-center gap-2 mt-1">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  acc.status === "ACTIVE"
                    ? "bg-emerald-100 text-emerald-700"
                    : acc.status === "SUSPENDED"
                    ? "bg-rose-100 text-rose-700"
                    : "bg-amber-100 text-amber-700"
                }`}
              >
                <CheckBadgeIcon className="w-3.5 h-3.5" />
                {acc.status || "ACTIVE"}
              </span>
              {acc.freePeriodEnd && (
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <ClockIcon className="w-3.5 h-3.5" />
                  Free allowance resets{" "}
                  {new Date(acc.freePeriodEnd).toLocaleDateString()} ({acc.freeResetFrequency})
                </span>
              )}
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">Total Available</p>
            <p className="text-3xl font-extrabold text-indigo-700">
              {(acc.totalAvailableCredits || 0).toLocaleString()}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-xs text-slate-500">Free Emails Used</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {(acc.freeAllowanceUsed || 0).toLocaleString()}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-xs text-slate-500">Free Emails Remaining</p>
            <p className="text-2xl font-bold text-emerald-700 mt-1">
              {(acc.freeAllowanceRemaining || 0).toLocaleString()}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-xs text-slate-500">Paid Email Credits</p>
            <p className="text-2xl font-bold text-indigo-700 mt-1">
              {(acc.paidCreditsBalance || 0).toLocaleString()}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-xs text-slate-500">Protected Sent (Free)</p>
            <p className="text-2xl font-bold text-slate-700 mt-1">
              {(acc.totalProtectedSent || 0).toLocaleString()}
            </p>
          </div>
        </div>

        {/* Progress Bar */}
        <div>
          <div className="flex justify-between text-xs font-medium text-slate-600 mb-1.5">
            <span>Free Allowance Usage</span>
            <span>{acc.freeUsagePct || 0}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                (acc.freeUsagePct || 0) >= 90
                  ? "bg-rose-500"
                  : (acc.freeUsagePct || 0) >= 80
                  ? "bg-amber-500"
                  : "bg-indigo-600"
              }`}
              style={{ width: `${Math.min(100, acc.freeUsagePct || 0)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Top-Up Packages */}
      <div className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Purchase Email Top-Up Credits</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {packages.map((pkg: any) => (
            <div
              key={pkg.id}
              className={`bg-white rounded-xl border p-5 flex flex-col justify-between ${
                pkg.isRecommended
                  ? "border-indigo-500 ring-1 ring-indigo-500 shadow-sm"
                  : "border-slate-200"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900">{pkg.name}</h3>
                  {pkg.isRecommended && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-semibold">
                      Recommended
                    </span>
                  )}
                </div>
                <p className="text-3xl font-extrabold text-slate-900 mt-3">
                  {pkg.currency} {Number(pkg.price).toLocaleString()}
                </p>
                <p className="text-sm font-semibold text-indigo-600 mt-1">
                  +{Number(pkg.emailCredits).toLocaleString()} emails
                </p>
                <p className="text-xs text-slate-500 mt-2">
                  {pkg.expiryMode === "NEVER"
                    ? "Credits never expire"
                    : pkg.expiryMode === "FIXED_DAYS"
                    ? `Valid for ${pkg.expiryDays || 30} days`
                    : "Valid until end of current month"}
                </p>
                {pkg.description && (
                  <p className="text-xs text-slate-500 mt-2">{pkg.description}</p>
                )}
              </div>
              <button
                onClick={() => setSelectedPkg(pkg)}
                className="mt-4 w-full py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700"
              >
                Buy Package
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Usage History & Purchase History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-base font-bold text-slate-900 mb-3">Recent Email Usage</h3>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b">
                  <th className="pb-2">Recipient</th>
                  <th className="pb-2">Category</th>
                  <th className="pb-2">Billing</th>
                  <th className="pb-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.usageTransactions || []).map((u: any) => (
                  <tr key={u.id}>
                    <td className="py-2 font-medium text-slate-800 truncate max-w-[160px]">
                      {u.recipient}
                    </td>
                    <td className="py-2 text-slate-600">{u.category}</td>
                    <td className="py-2 text-slate-600">{u.billingTreatment}</td>
                    <td className="py-2 text-right">
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          u.status === "CONSUMED"
                            ? "bg-emerald-100 text-emerald-700"
                            : u.status === "RELEASED"
                            ? "bg-slate-100 text-slate-600"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {(!data?.usageTransactions || data.usageTransactions.length === 0) && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400">
                      No metered email history yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-base font-bold text-slate-900 mb-3">
            Credit & Purchase History
          </h3>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b">
                  <th className="pb-2">Type</th>
                  <th className="pb-2 text-right">Credits</th>
                  <th className="pb-2 text-right">Amount</th>
                  <th className="pb-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.creditTransactions || []).map((tx: any) => (
                  <tr key={tx.id}>
                    <td className="py-2">
                      <div className="font-medium text-slate-800">{tx.type}</div>
                      <div className="text-slate-400 truncate max-w-[160px]">
                        {tx.receiptNumber || tx.reason || tx.gateway || "—"}
                      </div>
                    </td>
                    <td className="py-2 text-right font-semibold">
                      {tx.creditsDelta >= 0 ? `+${tx.creditsDelta}` : tx.creditsDelta}
                    </td>
                    <td className="py-2 text-right">
                      {tx.amountPaid ? `${tx.currency || "KES"} ${tx.amountPaid}` : "—"}
                    </td>
                    <td className="py-2 text-right">
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          tx.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-700"
                            : tx.status === "PENDING"
                            ? "bg-amber-100 text-amber-700"
                            : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Checkout Modal */}
      {selectedPkg && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCheckout}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-slate-900">
              Confirm Email Top-Up Purchase
            </h3>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Package</span>
                <span className="font-bold text-slate-900">{selectedPkg.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Email Credits</span>
                <span className="font-bold text-indigo-700">
                  +{Number(selectedPkg.emailCredits).toLocaleString()} emails
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">New Total After Purchase</span>
                <span className="font-semibold text-slate-900">
                  {(
                    (acc.totalAvailableCredits || 0) + Number(selectedPkg.emailCredits)
                  ).toLocaleString()}{" "}
                  emails
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200">
                <span className="font-semibold text-slate-800">Total Price</span>
                <span className="font-extrabold text-slate-900">
                  {selectedPkg.currency} {Number(selectedPkg.price).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setGateway("MPESA")}
                className={`p-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 ${
                  gateway === "MPESA"
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                <DevicePhoneMobileIcon className="w-5 h-5" />
                M-Pesa
              </button>
              <button
                type="button"
                onClick={() => setGateway("PAYSTACK")}
                className={`p-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 ${
                  gateway === "PAYSTACK"
                    ? "border-indigo-600 bg-indigo-50 text-indigo-800"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                <CreditCardIcon className="w-5 h-5" />
                Paystack Card
              </button>
            </div>

            {gateway === "MPESA" && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  M-Pesa Phone Number
                </label>
                <input
                  type="tel"
                  required
                  placeholder="254712345678"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedPkg(null)}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? "Processing..." : "Pay & Top Up"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
