"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BanknotesIcon,
  ArrowPathIcon,
  PaperAirplaneIcon,
  CheckCircleIcon,
  ClockIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";

interface BalanceSummary {
  currency: string;
  lifetimeEarnings: number;
  lifetimeWithdrawn: number;
  availableBalance: number;
  reservedBalance: number;
}

interface StorePaymentRow {
  id: string;
  trackingNumber: string;
  customerName: string;
  provider: string;
  channel: string;
  currency: string;
  grossAmount: number;
  feeAmount: number;
  netAmount: number;
  status: string;
  settlementStatus: string;
  isGhubaDefault: boolean;
  createdAt: string;
}

interface WithdrawalRow {
  id: string;
  reference: string;
  amount: number;
  payoutMethod: string;
  status: string;
  providerReference?: string | null;
  rejectionReason?: string | null;
  failureReason?: string | null;
  createdAt: string;
}

export default function GhubaSellerPaymentsPanel() {
  const [balance, setBalance] = useState<BalanceSummary>({
    currency: "KES",
    lifetimeEarnings: 0,
    lifetimeWithdrawn: 0,
    availableBalance: 0,
    reservedBalance: 0,
  });
  const [payments, setPayments] = useState<StorePaymentRow[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>([]);
  const [channelFilter, setChannelFilter] = useState<"ALL" | "GHUBA" | "DIRECT">("ALL");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [payoutMethod, setPayoutMethod] = useState<"MPESA_B2C" | "BANK_TRANSFER">("MPESA_B2C");
  const [amount, setAmount] = useState("");
  const [phone, setPhone] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/ghuba/seller/payments?channel=${channelFilter}`);
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          if (json.balance) setBalance(json.balance);
          setPayments(json.payments || []);
          setWithdrawals(json.withdrawals || []);
          if (!amount && json.balance?.availableBalance > 0) {
            setAmount(String(json.balance.availableBalance));
          }
          if (!phone && json.company?.contactPhone) {
            setPhone(json.company.contactPhone);
          }
        }
      }
    } catch (err) {
      console.error("Failed to load seller payments:", err);
    } finally {
      setLoading(false);
    }
  }, [channelFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRequestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsedAmount = Number(amount);
    if (!parsedAmount || parsedAmount <= 0 || parsedAmount > balance.availableBalance) {
      setFeedback({
        type: "err",
        text: `Enter an amount between 1 and ${balance.currency} ${balance.availableBalance.toLocaleString()}.`,
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/ghuba/seller/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parsedAmount,
          payoutMethod,
          destinationDetails:
            payoutMethod === "MPESA_B2C"
              ? { phone: phone.trim() }
              : {
                  bankName: bankName.trim(),
                  accountNumber: accountNumber.trim(),
                  accountName: accountName.trim(),
                },
          notes: notes.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({ type: "err", text: json.error || "Failed to submit disbursement request." });
        return;
      }
      setFeedback({
        type: "ok",
        text: "Disbursement request submitted for Ghuba Super Admin review.",
      });
      setShowRequestForm(false);
      setNotes("");
      await loadData();
    } catch {
      setFeedback({ type: "err", text: "Network error submitting disbursement request." });
    } finally {
      setSubmitting(false);
    }
  };

  const formatMoney = (val: number) =>
    `${balance.currency} ${Number(val || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;

  return (
    <div className="p-6 rounded-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-zinc-900 dark:text-white flex items-center gap-2">
            <BanknotesIcon className="w-5 h-5 text-amber-500" />
            Store Payments & Disbursements
          </h3>
          <p className="text-xs text-zinc-500">
            Track Ghuba Default & Direct Store payments and request payouts from Ghuba Super Admin.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="px-3 py-1.5 rounded-full border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-1"
          >
            <ArrowPathIcon className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            disabled={balance.availableBalance <= 0}
            onClick={() => setShowRequestForm((v) => !v)}
            className="px-4 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-zinc-950 text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            <PaperAirplaneIcon className="w-3.5 h-3.5" />
            Request Disbursement
          </button>
        </div>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Available to Withdraw</div>
          <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatMoney(balance.availableBalance)}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20">
          <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">Reserved (Pending)</div>
          <div className="text-lg font-extrabold text-amber-600 dark:text-amber-400">
            {formatMoney(balance.reservedBalance)}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-zinc-100 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700">
          <div className="text-[11px] font-semibold text-zinc-500">Lifetime Ghuba Net</div>
          <div className="text-lg font-extrabold text-zinc-900 dark:text-white">
            {formatMoney(balance.lifetimeEarnings)}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-zinc-100 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700">
          <div className="text-[11px] font-semibold text-zinc-500">Total Disbursed</div>
          <div className="text-lg font-extrabold text-zinc-900 dark:text-white">
            {formatMoney(balance.lifetimeWithdrawn)}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold ${
            feedback.type === "ok"
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25"
              : "bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {showRequestForm && (
        <form
          onSubmit={handleRequestWithdrawal}
          className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700 space-y-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPayoutMethod("MPESA_B2C")}
              className={`px-3 py-1 rounded-full text-xs font-bold border ${
                payoutMethod === "MPESA_B2C"
                  ? "bg-amber-500 text-zinc-950 border-amber-500"
                  : "border-zinc-300 dark:border-zinc-600 text-zinc-600 dark:text-zinc-300"
              }`}
            >
              M-Pesa B2C
            </button>
            <button
              type="button"
              onClick={() => setPayoutMethod("BANK_TRANSFER")}
              className={`px-3 py-1 rounded-full text-xs font-bold border ${
                payoutMethod === "BANK_TRANSFER"
                  ? "bg-amber-500 text-zinc-950 border-amber-500"
                  : "border-zinc-300 dark:border-zinc-600 text-zinc-600 dark:text-zinc-300"
              }`}
            >
              Bank Transfer
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <input
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (KES)"
              className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
              required
            />
            {payoutMethod === "MPESA_B2C" ? (
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="M-Pesa Phone (e.g. 2547...)"
                className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                required
              />
            ) : (
              <>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Bank Name"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                  required
                />
                <input
                  type="text"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="Account Number"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                  required
                />
                <input
                  type="text"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Account Name"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
                />
              </>
            )}
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes (optional)"
              className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 sm:col-span-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowRequestForm(false)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold text-zinc-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-zinc-950 text-xs font-bold"
            >
              {submitting ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </form>
      )}

      {/* Disbursement Requests */}
      {withdrawals.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            Disbursement Requests ({withdrawals.length})
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-800/50 text-zinc-500 border-b border-zinc-100 dark:border-zinc-800">
                <tr>
                  <th className="p-2.5">Reference</th>
                  <th className="p-2.5">Method</th>
                  <th className="p-2.5">Amount</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5">Payout Ref / Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {withdrawals.map((w) => (
                  <tr key={w.id}>
                    <td className="p-2.5 font-mono font-semibold">{w.reference}</td>
                    <td className="p-2.5">{w.payoutMethod.replace(/_/g, " ")}</td>
                    <td className="p-2.5 font-bold">{formatMoney(w.amount)}</td>
                    <td className="p-2.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-zinc-100 dark:bg-zinc-800">
                        {w.status === "PAID" ? (
                          <CheckCircleIcon className="w-3.5 h-3.5 text-emerald-500" />
                        ) : w.status === "REJECTED" || w.status === "FAILED" ? (
                          <XCircleIcon className="w-3.5 h-3.5 text-red-500" />
                        ) : (
                          <ClockIcon className="w-3.5 h-3.5 text-amber-500" />
                        )}
                        {w.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-2.5 text-zinc-500">
                      {w.providerReference || w.rejectionReason || w.failureReason || "Pending Super Admin"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Store Payments Table */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            All Store Payments ({payments.length})
          </h4>
          <div className="flex items-center gap-1.5">
            {(["ALL", "GHUBA", "DIRECT"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setChannelFilter(f)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                  channelFilter === f
                    ? "bg-amber-500 text-zinc-950 border-amber-500"
                    : "border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
                }`}
              >
                {f === "ALL" ? "All" : f === "GHUBA" ? "Ghuba Default" : "Direct Store"}
              </button>
            ))}
          </div>
        </div>

        {payments.length === 0 ? (
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 text-xs text-zinc-500">
            No store payments recorded for this filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-800/50 text-zinc-500 border-b border-zinc-100 dark:border-zinc-800">
                <tr>
                  <th className="p-2.5">Order</th>
                  <th className="p-2.5">Source</th>
                  <th className="p-2.5">Provider</th>
                  <th className="p-2.5">Gross</th>
                  <th className="p-2.5">Fee</th>
                  <th className="p-2.5">Net</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5">Settlement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="p-2.5 font-semibold">
                      #{p.trackingNumber} <span className="text-zinc-400">· {p.customerName}</span>
                    </td>
                    <td className="p-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          p.isGhubaDefault
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                        }`}
                      >
                        {p.isGhubaDefault ? "Ghuba Default" : "Direct Store"}
                      </span>
                    </td>
                    <td className="p-2.5">{p.provider || "MPESA"}</td>
                    <td className="p-2.5">{formatMoney(p.grossAmount)}</td>
                    <td className="p-2.5 text-zinc-500">{formatMoney(p.feeAmount)}</td>
                    <td className="p-2.5 font-bold">{formatMoney(p.netAmount)}</td>
                    <td className="p-2.5">{p.status}</td>
                    <td className="p-2.5 text-zinc-500">{p.settlementStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
