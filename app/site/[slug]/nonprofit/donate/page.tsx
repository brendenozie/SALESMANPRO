'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { HeartIcon, CheckCircleIcon, ArrowPathIcon } from '@heroicons/react/24/outline';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function DonatePage() {
  const { slug } = useParams() as { slug: string };
  const searchParams = useSearchParams();
  const callbackRef = searchParams.get("reference");

  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [org, setOrg] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    donorName: '',
    donorEmail: '',
    phoneNumber: '',
    amount: '1000',
    paymentMethod: 'MPESA',
    donationType: 'ONE_TIME',
    campaignId: '',
    isAnonymous: false,
    notes: '',
  });

  useEffect(() => {
    (async () => {
      const res = await fetch(`${apiBaseUrl}/site/${slug}/nonprofit/public`);
      if (res.ok) {
        const json = await res.json();
        setOrg(json.organization);
        setCampaigns(json.campaigns || []);
      }
    })();
  }, [slug]);

  useEffect(() => {
    if (!callbackRef) return;
    checkStatus(callbackRef);
  }, [callbackRef, slug]);

  const checkStatus = async (ref: string) => {
    setCheckingStatus(true);
    try {
      const res = await fetch(`${apiBaseUrl}/site/${slug}/nonprofit/donate?reference=${encodeURIComponent(ref)}`);
      if (res.ok) {
        const json = await res.json();
        if (json.donation) {
          setResult({
            message:
              json.donation.status === "SUCCESS"
                ? "Thank you! Your donation has been verified and confirmed."
                : `Donation status: ${json.donation.status}`,
            donation: json.donation,
          });
        }
      }
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`${apiBaseUrl}/site/${slug}/nonprofit/donate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount),
          currency: org?.currency || 'KES',
          campaignId: form.campaignId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to initiate donation');

      if (json.authorizationUrl) {
        window.location.href = json.authorizationUrl;
        return;
      }

      setResult(json);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const currency = org?.currency || 'KES';

  return (
    <div className="min-h-screen bg-[#F3F6F4] py-12 px-4">
      <div className="max-w-3xl mx-auto bg-white rounded-3xl shadow-sm p-6 md:p-10">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <HeartIcon className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Support {org?.name || 'Our Mission'}</h1>
            <p className="text-sm text-slate-500">Every contribution is verified via M-Pesa or Paystack settlement webhooks.</p>
          </div>
        </div>

        {result ? (
          <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-3">
            <div className="flex items-center gap-2 text-emerald-800 font-bold text-lg">
              <CheckCircleIcon className="w-6 h-6" /> {result.message}
            </div>
            <p className="text-sm text-emerald-700">Reference: <span className="font-mono font-bold">{result.donation?.transactionId}</span></p>
            <p className="text-sm text-emerald-700">Status: <span className="font-semibold">{result.donation?.status}</span></p>
            {result.donation?.receiptNumber && (
              <p className="text-sm text-emerald-700">Receipt #: <span className="font-mono font-bold">{result.donation.receiptNumber}</span></p>
            )}
            <div className="flex flex-wrap gap-3 pt-2">
              {result.donation?.status === "PENDING" && result.donation?.transactionId && (
                <button
                  onClick={() => checkStatus(result.donation.transactionId)}
                  disabled={checkingStatus}
                  className="px-4 py-2 bg-white border border-emerald-300 text-emerald-800 rounded-xl text-sm font-semibold flex items-center gap-1.5"
                >
                  <ArrowPathIcon className={`w-4 h-4 ${checkingStatus ? 'animate-spin' : ''}`} />
                  {checkingStatus ? "Checking..." : "Refresh Payment Status"}
                </button>
              )}
              <button onClick={() => setResult(null)} className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-semibold">
                Make Another Contribution
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && <div className="p-4 bg-red-50 text-red-700 rounded-xl text-sm">{error}</div>}

            {campaigns.length > 0 && (
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Select Fundraising Campaign (Optional)</label>
                <select
                  value={form.campaignId}
                  onChange={(e) => setForm({ ...form, campaignId: e.target.value })}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl"
                >
                  <option value="">General Organizational Fund</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.currency} {(c.currentAmount || 0).toLocaleString()} / {(c.goalAmount || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Amount ({currency})</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Payment Method</label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl"
                >
                  <option value="MPESA">M-Pesa (STK Push)</option>
                  <option value="PAYSTACK">Paystack (Card / Mobile Money)</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="PLEDGE">Pledge (Pay Later)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={form.donorName}
                onChange={(e) => setForm({ ...form, donorName: e.target.value })}
                className="px-4 py-2.5 border border-slate-200 rounded-xl"
              />
              <input
                type="email"
                required
                placeholder="Email for Receipt"
                value={form.donorEmail}
                onChange={(e) => setForm({ ...form, donorEmail: e.target.value })}
                className="px-4 py-2.5 border border-slate-200 rounded-xl"
              />
              <input
                type="text"
                required={form.paymentMethod === "MPESA"}
                placeholder="Phone (e.g., 2547...)"
                value={form.phoneNumber}
                onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                className="px-4 py-2.5 border border-slate-200 rounded-xl"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={form.isAnonymous}
                onChange={(e) => setForm({ ...form, isAnonymous: e.target.checked })}
              />
              Keep my donation anonymous on public recognition lists
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition disabled:opacity-50"
            >
              {submitting ? 'Initiating Payment...' : `Donate ${currency} ${Number(form.amount || 0).toLocaleString()}`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
