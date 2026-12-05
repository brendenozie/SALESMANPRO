"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheckIcon, DocumentCheckIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";

export default function CounterpartySignClient({
  slug,
  token,
}: {
  slug: string;
  token: string;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [contract, setContract] = useState<any>(null);
  const [signerName, setSignerName] = useState("");
  const [signerEmail, setSignerEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<any>(null);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/site/${slug}/contracts/sign/${token}`)
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) {
          setError(json.message || "Invalid or expired signing link");
        } else {
          setCompanyName(json.data.companyName || "");
          setContract(json.data.contract);
          setSignerName(json.data.contract?.counterpartyName || "");
          setSignerEmail(json.data.contract?.counterpartyEmail || "");
        }
      })
      .catch(() => setError("Unable to load contract details"))
      .finally(() => setLoading(false));
  }, [slug, token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/site/${slug}/contracts/sign/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signerName, signerEmail, consent }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to execute signature");
      }
      setReceipt(json.data);
    } catch (err: any) {
      setError(err?.message || "Failed to execute signature");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-12 px-4">
      <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="p-2.5 rounded-xl bg-teal-100 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400">
            <DocumentCheckIcon className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              {companyName || "Electronic Signature Portal"}
            </p>
            <h1 className="text-xl font-extrabold">Contract Review &amp; E-Signature</h1>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500 py-8 text-center">Verifying signing link...</p>
        ) : error ? (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-200 text-sm flex items-center gap-3">
            <ExclamationTriangleIcon className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : receipt ? (
          <div className="p-6 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-500/40 space-y-3">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-lg">
              <ShieldCheckIcon className="w-6 h-6" />
              Signature Recorded &amp; Cryptographically Attested
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300">
              Contract <strong>{receipt.contractNumber}</strong> has been signed.
            </p>
            <div className="text-xs font-mono bg-white dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800 break-all space-y-1">
              <div>Document SHA-256: {receipt.documentHash}</div>
              <div>Signature Digest: {receipt.counterpartySignatureHash}</div>
            </div>
          </div>
        ) : contract ? (
          <>
            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-4 space-y-2 text-sm border border-slate-200 dark:border-slate-800">
              <div className="flex justify-between">
                <span className="text-slate-500">Contract #</span>
                <span className="font-mono font-bold">{contract.contractNumber} (v{contract.version})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Title</span>
                <span className="font-semibold">{contract.title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Value</span>
                <span className="font-mono font-bold">{contract.currency} {Number(contract.value || 0).toLocaleString()}</span>
              </div>
              {contract.paymentTerms && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Terms</span>
                  <span>{contract.paymentTerms}</span>
                </div>
              )}
              {contract.obligationsSummary && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                  <span className="text-xs font-semibold text-slate-500 block mb-1">Key Obligations</span>
                  <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{contract.obligationsSummary}</p>
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Authorized Signer Full Legal Name *</label>
                <input
                  required
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Signer Email</label>
                <input
                  type="email"
                  value={signerEmail}
                  onChange={(e) => setSignerEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>
              <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-teal-600"
                />
                <span>
                  I confirm that I am authorized to execute this agreement and consent to binding electronic signature with SHA-256 cryptographic attestation.
                </span>
              </label>
              <button
                type="submit"
                disabled={submitting || !consent}
                className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-bold text-sm transition-colors"
              >
                {submitting ? "Executing Signature..." : "Sign & Execute Agreement"}
              </button>
            </form>
          </>
        ) : null}
      </div>
    </div>
  );
}
