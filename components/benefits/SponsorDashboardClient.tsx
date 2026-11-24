"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { BanknotesIcon, ArrowDownTrayIcon, PlusIcon, CheckBadgeIcon } from "@heroicons/react/24/outline";

export function SponsorDashboardClient() {
  const [sponsors, setSponsors] = useState<any[]>([]);
  const [activeSponsorId, setActiveSponsorId] = useState<string | null>(null);
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [onboardForm, setOnboardForm] = useState({
    name: "",
    sponsorType: "FOUNDATION",
    contactEmail: "",
    description: "",
  });

  const [fundForm, setFundForm] = useState({
    programmeId: "",
    amount: "",
    fundingSource: "BANK_TRANSFER",
    paymentReference: "",
    phone: "",
  });

  const [bulkForm, setBulkForm] = useState({
    programmeId: "",
    amountPerBeneficiary: "",
    emailsText: "",
  });
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  const loadSponsors = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/benefits/sponsors?mine=true");
      if (res.status === 401) {
        setUnauth(true);
        return;
      }
      const json = await res.json();
      if (json?.success) {
        const list = json.data.sponsors || [];
        setSponsors(list);
        if (list.length > 0 && !activeSponsorId) {
          setActiveSponsorId(list[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [activeSponsorId]);

  useEffect(() => {
    loadSponsors();
  }, [loadSponsors]);

  useEffect(() => {
    if (!activeSponsorId) return;
    fetch(`/api/benefits/sponsors/${activeSponsorId}/report`)
      .then((r) => r.json())
      .then((j) => {
        if (j?.success) setReport(j.data);
      });
  }, [activeSponsorId]);

  async function createSponsor(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/benefits/sponsors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(onboardForm),
    });
    const json = await res.json();
    setNotice(json?.message || "Sponsor profile created");
    if (json?.success) {
      setActiveSponsorId(json.data.id);
      loadSponsors();
    }
  }

  async function submitFunding(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSponsorId) return;

    // Self-serve online deposit via M-Pesa STK Push or Paystack
    if (fundForm.fundingSource === "MPESA" || fundForm.fundingSource === "PAYSTACK") {
      const res = await fetch(`/api/benefits/sponsors/${activeSponsorId}/funding/initiate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programmeId: fundForm.programmeId || undefined,
          amount: Number(fundForm.amount),
          gateway: fundForm.fundingSource,
          phone: fundForm.phone || undefined,
          callbackOrigin: typeof window !== "undefined" ? window.location.origin : undefined,
        }),
      });
      const json = await res.json();
      setNotice(json?.message || "Online deposit initiated");
      if (json?.data?.authorizationUrl) {
        window.location.href = json.data.authorizationUrl;
        return;
      }
      if (json?.success) {
        setFundForm({ programmeId: "", amount: "", fundingSource: "BANK_TRANSFER", paymentReference: "", phone: "" });
      }
      return;
    }

    const res = await fetch(`/api/benefits/sponsors/${activeSponsorId}/funding`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        programmeId: fundForm.programmeId || undefined,
        amount: Number(fundForm.amount),
        fundingSource: fundForm.fundingSource,
        paymentReference: fundForm.paymentReference || undefined,
      }),
    });
    const json = await res.json();
    setNotice(json?.message || "Funding submitted");
    if (json?.success) {
      setFundForm({ programmeId: "", amount: "", fundingSource: "BANK_TRANSFER", paymentReference: "", phone: "" });
      fetch(`/api/benefits/sponsors/${activeSponsorId}/report`)
        .then((r) => r.json())
        .then((j) => j?.success && setReport(j.data));
    }
  }

  async function submitBulkAwards(e: React.FormEvent) {
    e.preventDefault();
    if (!bulkForm.programmeId || !bulkForm.amountPerBeneficiary) return;
    const emails = bulkForm.emailsText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.includes("@"));
    if (emails.length === 0) {
      setNotice("Enter at least one valid beneficiary email address.");
      return;
    }
    setBulkSubmitting(true);
    try {
      const res = await fetch("/api/benefits/awards/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programmeId: bulkForm.programmeId,
          amountPerBeneficiary: Number(bulkForm.amountPerBeneficiary),
          beneficiaries: emails.map((email) => ({ email })),
        }),
      });
      const json = await res.json();
      setNotice(json?.message || "Bulk awards processed");
      if (json?.success) {
        setBulkForm({ programmeId: "", amountPerBeneficiary: "", emailsText: "" });
        if (activeSponsorId) {
          fetch(`/api/benefits/sponsors/${activeSponsorId}/report`)
            .then((r) => r.json())
            .then((j) => j?.success && setReport(j.data));
        }
      }
    } finally {
      setBulkSubmitting(false);
    }
  }

  function exportCsv() {
    if (!report?.redemptions) return;
    const rows = [
      ["EntitlementId", "Programme", "ResourceType", "GrantSource", "Status", "SponsoredAmount", "PaidAmount", "Currency"],
      ...report.redemptions.map((r: any) => [
        r.id,
        r.programme?.name || "",
        r.resourceType,
        r.grantSource,
        r.status,
        r.sponsoredAmount,
        r.paidAmount,
        r.currency,
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sponsor-impact-report-${activeSponsorId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (unauth) {
    return (
      <div className="max-w-lg mx-auto my-20 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-4">
        <BanknotesIcon className="h-10 w-10 text-emerald-600 mx-auto" />
        <h1 className="text-xl font-black">Sponsor Impact Portal</h1>
        <p className="text-xs text-slate-500">Sign in to fund scholarships, sponsor products, and track verified impact.</p>
        <Link href="/signin?callbackUrl=/sponsor" className="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
          Sign In
        </Link>
      </div>
    );
  }

  const fmt = (n: number) => `KES ${Number(n || 0).toLocaleString()}`;
  const kpis = report?.kpis || {};

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-black uppercase tracking-widest text-emerald-600">Sponsor Impact Portal</span>
            <h1 className="text-2xl font-black">Sponsorship Funding &amp; Impact Dashboard</h1>
          </div>
          {report && (
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
            >
              <ArrowDownTrayIcon className="h-4 w-4" /> Download Impact CSV
            </button>
          )}
        </div>

        {notice && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            {notice}
          </div>
        )}

        {!loading && sponsors.length === 0 ? (
          <form onSubmit={createSponsor} className="max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-black">Register as a Sponsor</h2>
            <p className="text-xs text-slate-500">Fund educational scholarships, startup grants, or sponsored marketplace access.</p>
            <input required placeholder="Organization or Sponsor Name" value={onboardForm.name} onChange={(e) => setOnboardForm({ ...onboardForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
            <select value={onboardForm.sponsorType} onChange={(e) => setOnboardForm({ ...onboardForm, sponsorType: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
              {["INDIVIDUAL", "BUSINESS", "NGO", "FOUNDATION", "EDUCATIONAL_INSTITUTION", "CORPORATE"].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <input required type="email" placeholder="Contact Email" value={onboardForm.contactEmail} onChange={(e) => setOnboardForm({ ...onboardForm, contactEmail: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
            <textarea placeholder="Mission & sponsorship focus..." value={onboardForm.description} onChange={(e) => setOnboardForm({ ...onboardForm, description: e.target.value })} rows={3} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">Create Sponsor Profile</button>
          </form>
        ) : (
          report && (
            <>
              <div className="flex items-center gap-2 text-sm font-bold">
                <span>{report.sponsor?.name}</span>
                {report.sponsor?.isVerified && <CheckBadgeIcon className="h-5 w-5 text-emerald-500" />}
                <span className="text-xs font-normal text-slate-500">({report.sponsor?.sponsorType})</span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: "Total Verified Allocated", value: fmt(kpis.totalAllocated) },
                  { label: "Committed to Awards", value: fmt(kpis.totalCommitted) },
                  { label: "Utilized Impact", value: fmt(kpis.totalUtilized) },
                  { label: "Remaining Available", value: fmt(kpis.remainingFunding) },
                ].map((c) => (
                  <div key={c.label} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                    <span className="text-[10px] font-black uppercase text-slate-400">{c.label}</span>
                    <div className="text-xl font-black mt-2">{c.value}</div>
                  </div>
                ))}
              </div>

              {/* Record / Initiate Funding Deposit */}
              <form onSubmit={submitFunding} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <PlusIcon className="h-4 w-4 text-emerald-500" /> Fund a Grant / Scholarship Pool (Online M-Pesa, Paystack, or Bank Transfer)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                  <select
                    value={fundForm.programmeId}
                    onChange={(e) => setFundForm({ ...fundForm, programmeId: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="">General Sponsor Pool</option>
                    {(report.programmes || []).map((p: any) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  <input required type="number" min="1" placeholder="Amount (KES)" value={fundForm.amount} onChange={(e) => setFundForm({ ...fundForm, amount: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
                  <select value={fundForm.fundingSource} onChange={(e) => setFundForm({ ...fundForm, fundingSource: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
                    <option value="MPESA">M-Pesa STK Push (Auto-Verify)</option>
                    <option value="PAYSTACK">Paystack Card / Mobile (Auto-Verify)</option>
                    <option value="BANK_TRANSFER">Bank Transfer (Manual Ref)</option>
                  </select>
                  {fundForm.fundingSource === "MPESA" ? (
                    <input required type="tel" placeholder="M-Pesa Phone (07XX...)" value={fundForm.phone} onChange={(e) => setFundForm({ ...fundForm, phone: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
                  ) : (
                    <input placeholder="Reference / Receipt # (optional)" value={fundForm.paymentReference} onChange={(e) => setFundForm({ ...fundForm, paymentReference: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
                  )}
                  <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
                    {fundForm.fundingSource === "MPESA" || fundForm.fundingSource === "PAYSTACK" ? "Pay & Auto-Credit" : "Submit Deposit"}
                  </button>
                </div>
              </form>

              {/* Bulk Group Sponsorship Issuance */}
              <form onSubmit={submitBulkAwards} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <h3 className="text-sm font-bold">Bulk Group Sponsorship Issuance (up to 500 beneficiaries)</h3>
                <p className="text-xs text-slate-500">Paste comma- or newline-separated beneficiary emails to issue traceable grant or scholarship award codes in one batch.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <select
                    required
                    value={bulkForm.programmeId}
                    onChange={(e) => setBulkForm({ ...bulkForm, programmeId: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="">Select Programme...</option>
                    {(report.programmes || []).map((p: any) => (
                      <option key={p.id} value={p.id}>{p.name} (Rem: {fmt(p.remainingFunding)})</option>
                    ))}
                  </select>
                  <input
                    required
                    type="number"
                    min="1"
                    placeholder="Award Amount per Beneficiary (KES)"
                    value={bulkForm.amountPerBeneficiary}
                    onChange={(e) => setBulkForm({ ...bulkForm, amountPerBeneficiary: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
                <textarea
                  required
                  rows={3}
                  placeholder="student1@example.com, student2@example.com&#10;student3@example.com"
                  value={bulkForm.emailsText}
                  onChange={(e) => setBulkForm({ ...bulkForm, emailsText: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={bulkSubmitting}
                    className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold disabled:opacity-50"
                  >
                    {bulkSubmitting ? "Issuing Awards..." : "Issue Group Awards"}
                  </button>
                </div>
              </form>
            </>
          )
        )}
      </div>
    </div>
  );
}
