"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  BanknotesIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

interface InstructorLedgerRow {
  id: string;
  name: string;
  email: string;
  coursesCount: number;
  sharePct: number;
  grossRevenue: number;
  earnedShare: number;
  totalPaid: number;
  balanceOwed: number;
}

interface PayoutRecord {
  id: string;
  educatorId: string;
  educatorName: string;
  amount: number;
  reference: string;
  note: string;
  createdAt: string;
}

export default function PayoutsClient({
  slug,
  companyId,
  companyName,
  currency,
}: {
  slug: string;
  companyId: string;
  companyName: string;
  currency: string;
}) {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    totalGross: 0,
    totalRefundedOrCancelled: 0,
    totalInstructorEarned: 0,
    totalPaidOut: 0,
  });
  const [instructors, setInstructors] = useState<InstructorLedgerRow[]>([]);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [banner, setBanner] = useState<string | null>(null);

  const [payoutTarget, setPayoutTarget] = useState<InstructorLedgerRow | null>(null);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutRef, setPayoutRef] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/lms/payouts?companyId=${encodeURIComponent(companyId)}`);
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setSummary(json.data.summary);
        setInstructors(json.data.instructors || []);
        setPayouts(json.data.payouts || []);
      }
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleShareChange = async (educatorId: string, sharePct: number) => {
    setBanner(null);
    const res = await fetch("/api/lms/payouts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId, action: "SET_SHARE", educatorId, sharePct }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      setBanner("Instructor revenue share updated.");
      loadData();
    } else {
      setBanner(json.message || "Failed to update revenue share.");
    }
  };

  const handleRecordPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutTarget) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/lms/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          action: "CREATE_PAYOUT",
          educatorId: payoutTarget.id,
          amount: Number(payoutAmount),
          reference: payoutRef,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setPayoutTarget(null);
        setPayoutAmount("");
        setPayoutRef("");
        setBanner("Payout recorded.");
        loadData();
      } else {
        setBanner(json.message || "Could not record payout.");
      }
    } finally {
      setSaving(false);
    }
  };

  const fmt = (n: number) => `${currency} ${Math.round(n).toLocaleString()}`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 space-y-6 font-sans">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <Link
          href={`/admin/${slug}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline mb-2"
        >
          <ArrowLeftIcon className="w-4 h-4" /> Back to Dashboard
        </Link>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <BanknotesIcon className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
          Instructor Revenue Share &amp; Payouts
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{companyName}</p>
      </div>

      {banner && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          {banner}
        </div>
      )}

      {/* Course-Scoped Financial Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Course Gross Sales</p>
          <p className="text-xl font-extrabold mt-1">{fmt(summary.totalGross)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Instructor Earnings</p>
          <p className="text-xl font-extrabold text-purple-600 dark:text-purple-400 mt-1">
            {fmt(summary.totalInstructorEarned)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Paid Out</p>
          <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {fmt(summary.totalPaidOut)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Cancelled / Refunded</p>
          <p className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
            {fmt(summary.totalRefundedOrCancelled)}
          </p>
        </div>
      </div>

      {/* Instructor Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Instructor Earnings Ledger</h2>
        {loading ? (
          <p className="text-xs text-slate-400 py-6 text-center">Loading financial ledger...</p>
        ) : instructors.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No instructors assigned yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">Instructor</th>
                  <th className="py-2.5 px-3 text-right">Courses</th>
                  <th className="py-2.5 px-3 text-right">Share %</th>
                  <th className="py-2.5 px-3 text-right">Course Sales</th>
                  <th className="py-2.5 px-3 text-right">Earned</th>
                  <th className="py-2.5 px-3 text-right">Paid</th>
                  <th className="py-2.5 px-3 text-right">Balance Owed</th>
                  <th className="py-2.5 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {instructors.map((inst) => (
                  <tr key={inst.id}>
                    <td className="py-3 pr-4">
                      <p className="font-bold text-slate-900 dark:text-white">{inst.name}</p>
                      <p className="text-[11px] text-slate-400">{inst.email}</p>
                    </td>
                    <td className="py-3 px-3 text-right">{inst.coursesCount}</td>
                    <td className="py-3 px-3 text-right">
                      <select
                        value={inst.sharePct}
                        onChange={(e) => handleShareChange(inst.id, Number(e.target.value))}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                      >
                        {[50, 60, 70, 75, 80, 85, 90, 100].map((pct) => (
                          <option key={pct} value={pct}>
                            {pct}%
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold">{fmt(inst.grossRevenue)}</td>
                    <td className="py-3 px-3 text-right font-semibold text-purple-600 dark:text-purple-400">
                      {fmt(inst.earnedShare)}
                    </td>
                    <td className="py-3 px-3 text-right text-emerald-600 dark:text-emerald-400">
                      {fmt(inst.totalPaid)}
                    </td>
                    <td className="py-3 px-3 text-right font-bold">{fmt(inst.balanceOwed)}</td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setPayoutTarget(inst);
                          setPayoutAmount(String(inst.balanceOwed || 0));
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                      >
                        Record Payout
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Payouts */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Recorded Payouts ({payouts.length})</h2>
        {payouts.length === 0 ? (
          <p className="text-xs text-slate-400">No instructor payouts recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {payouts.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{p.educatorName}</p>
                  <p className="text-slate-400">
                    {new Date(p.createdAt).toLocaleDateString()} {p.reference ? `• Ref: ${p.reference}` : ""}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                  <CheckCircleIcon className="w-4 h-4" /> {fmt(p.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {payoutTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Record Payout: {payoutTarget.name}
              </h3>
              <button type="button" onClick={() => setPayoutTarget(null)}>
                <XMarkIcon className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleRecordPayout} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Amount ({currency})</label>
                <input
                  type="number"
                  min={1}
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Payment Reference</label>
                <input
                  type="text"
                  value={payoutRef}
                  onChange={(e) => setPayoutRef(e.target.value)}
                  placeholder="e.g. MPESA-XYZ123 or Bank Transfer"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayoutTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  {saving ? "Saving..." : "Confirm Payout"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
