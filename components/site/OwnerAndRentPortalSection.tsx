'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BanknotesIcon,
  BuildingOffice2Icon,
  DocumentTextIcon,
  WrenchScrewdriverIcon,
  PrinterIcon,
} from '@heroicons/react/24/outline';

interface Props {
  slug: string;
  basePath: 'realestate' | 'propertymanagement';
  invoices?: any[];
  tenancies?: any[];
  currency?: string;
  /** Called after a request is saved, so the page shows it. */
  onChanged?: () => void;
}

export default function OwnerAndRentPortalSection({ slug, basePath, invoices = [], tenancies = [], currency = 'KES', onChanged }: Props) {
  const leased = tenancies.filter((t) => t.lease);
  const [ownerData, setOwnerData] = useState<any>(null);
  const [noticeLeaseId, setNoticeLeaseId] = useState<string>('');
  const [moveOutDate, setMoveOutDate] = useState<string>('');
  const [noticeReason, setNoticeReason] = useState<string>('');
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [submittingNotice, setSubmittingNotice] = useState(false);

  // Maintenance submission state
  const [maintForm, setMaintForm] = useState({
    category: 'GENERAL',
    priority: 'NORMAL',
    description: '',
    photoUrl: '',
  });
  const [maintMsg, setMaintMsg] = useState<string | null>(null);
  const [submittingMaint, setSubmittingMaint] = useState(false);

  // Printable Receipt & Owner Statement modals
  const [receiptInvoice, setReceiptInvoice] = useState<any>(null);
  const [ownerStatement, setOwnerStatement] = useState<any>(null);

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/site/${encodeURIComponent(slug)}/me/owner-portfolio`)
      .then((r) => r.json())
      .then((json) => {
        if (json?.success && json?.data?.isOwner) {
          setOwnerData(json.data);
        }
      })
      .catch(() => {});
  }, [slug]);

  const handleNoticeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeLeaseId || !moveOutDate) return;
    setSubmittingNotice(true);
    setNoticeMsg(null);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/tenancy-actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SUBMIT_NOTICE_TO_VACATE',
          leaseId: noticeLeaseId,
          moveOutDate,
          reason: noticeReason,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to submit notice');
      setNoticeMsg('Notice to vacate submitted successfully.');
      setNoticeLeaseId('');
      setMoveOutDate('');
      setNoticeReason('');
      onChanged?.();
    } catch (err: any) {
      setNoticeMsg(err.message || 'Could not submit notice.');
    } finally {
      setSubmittingNotice(false);
    }
  };

  const handleMaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintForm.description.trim()) return;
    setSubmittingMaint(true);
    setMaintMsg(null);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/tenancy-actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SUBMIT_MAINTENANCE_REQUEST',
          ...maintForm,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to submit request');
      setMaintMsg('Maintenance request submitted! Our operations team has been notified.');
      setMaintForm({ category: 'GENERAL', priority: 'NORMAL', description: '', photoUrl: '' });
      onChanged?.();
    } catch (err: any) {
      setMaintMsg(err.message || 'Could not submit maintenance request.');
    } finally {
      setSubmittingMaint(false);
    }
  };

  return (
    <div className="space-y-6 mt-6">
      {/* Rent Invoices with Pay Rent & Download Receipt CTAs */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <BanknotesIcon className="w-5 h-5 text-emerald-600" />
          <h3 className="text-lg font-black text-slate-900 dark:text-white">Rent Invoices &amp; Receipts</h3>
        </div>
        {invoices.length === 0 ? (
          <p className="text-sm text-slate-500">No rent invoices found.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {invoices.map((inv: any) => {
              const balance = Math.max(0, Number(inv.totalAmount || 0) - Number(inv.amountPaid || 0));
              const isUnpaid = inv.status !== 'PAID' && balance > 0;
              const hasPayment = Number(inv.amountPaid || 0) > 0;
              return (
                <div key={inv.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm text-slate-900 dark:text-white">
                      {inv.invoiceNumber} · Unit {inv.room?.roomNumber || 'N/A'}
                    </p>
                    <p className="text-xs text-slate-500">
                      Due: {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : 'N/A'} · Status: {inv.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-black text-sm text-slate-900 dark:text-white">
                      {currency} {balance.toLocaleString()}
                    </span>
                    {hasPayment && (
                      <button
                        onClick={() => setReceiptInvoice(inv)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <PrinterIcon className="w-3.5 h-3.5" /> Receipt
                      </button>
                    )}
                    {isUnpaid && (
                      <Link
                        href={`/${basePath}/checkout?feeId=${encodeURIComponent(inv.id)}`}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        Pay Rent
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Tenant Maintenance Request Form */}
      {tenancies.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <WrenchScrewdriverIcon className="w-5 h-5 text-amber-600" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">Report Maintenance Issue</h3>
          </div>
          <form onSubmit={handleMaintSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={maintForm.category}
              onChange={(e) => setMaintForm({ ...maintForm, category: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-sm"
            >
              <option value="GENERAL">General Repair</option>
              <option value="PLUMBING">Plumbing &amp; Water</option>
              <option value="ELECTRICAL">Electrical</option>
              <option value="STRUCTURAL">Doors / Windows / Walls</option>
              <option value="APPLIANCE">Appliance</option>
            </select>
            <select
              value={maintForm.priority}
              onChange={(e) => setMaintForm({ ...maintForm, priority: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-sm"
            >
              <option value="LOW">Low Priority</option>
              <option value="NORMAL">Normal Priority</option>
              <option value="HIGH">High Priority</option>
              <option value="URGENT">Urgent / Emergency</option>
            </select>
            <input
              type="url"
              placeholder="Photo URL (optional)"
              value={maintForm.photoUrl}
              onChange={(e) => setMaintForm({ ...maintForm, photoUrl: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-sm"
            />
            <textarea
              rows={2}
              placeholder="Describe the maintenance issue..."
              value={maintForm.description}
              onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })}
              className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-sm"
              required
            />
            <button
              type="submit"
              disabled={submittingMaint}
              className="sm:col-span-3 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold w-fit"
            >
              {submittingMaint ? 'Submitting...' : 'Submit Maintenance Request'}
            </button>
          </form>
          {maintMsg && <p className="text-xs font-semibold text-emerald-600">{maintMsg}</p>}
        </div>
      )}

      {/* Submit Notice to Vacate */}
      {leased.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <DocumentTextIcon className="w-5 h-5 text-indigo-600" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">Submit Notice to Vacate</h3>
          </div>
          <form onSubmit={handleNoticeSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={noticeLeaseId} onChange={(e) => setNoticeLeaseId(e.target.value)} aria-label="Lease" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-sm" required>
              <option value="">Choose your lease</option>
              {leased.map((t) => <option key={t.lease.id} value={t.lease.id}>{t.lease.leaseNumber}, unit {t.room?.roomNumber}</option>)}
            </select>
            <input
              type="date"
              aria-label="Move-out date"
              min={new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)}
              value={moveOutDate}
              onChange={(e) => setMoveOutDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-sm"
              required
            />
            <input
              type="text"
              placeholder="Reason (optional)"
              value={noticeReason}
              onChange={(e) => setNoticeReason(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              disabled={submittingNotice}
              className="sm:col-span-3 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold w-fit"
            >
              {submittingNotice ? 'Submitting...' : 'Submit Notice to Vacate'}
            </button>
          </form>
          {noticeMsg && <p className="text-xs font-semibold text-indigo-600">{noticeMsg}</p>}
        </div>
      )}

      {/* Landlord / Owner Portfolio */}
      {ownerData?.isOwner && ownerData.portfolios?.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-indigo-200 dark:border-indigo-900 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BuildingOffice2Icon className="w-5 h-5 text-indigo-600" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">Landlord / Owner Portfolio</h3>
          </div>
          {ownerData.portfolios.map((p: any) => (
            <div key={p.ownerId} className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50">
              <div className="flex items-center justify-between">
                <p className="font-bold text-sm text-slate-900 dark:text-white">{p.name}</p>
                {p.statement && (
                  <button
                    onClick={() => setOwnerStatement({ ...p.statement, ownerName: p.name, managementFeePercent: p.managementFeePercent, payoutMethod: p.payoutMethod, payoutAccount: p.payoutAccount })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                  >
                    <PrinterIcon className="w-3.5 h-3.5" /> View Monthly Statement
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <p className="text-xs text-slate-500">Active Leases</p>
                  <p className="text-xl font-black">{p.activeLeasesCount}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Monthly Expected Rent</p>
                  <p className="text-xl font-black text-emerald-600">
                    {ownerData.currency} {Number(p.monthlyExpectedRent).toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Approved Expenses</p>
                  <p className="text-xl font-black text-rose-600">
                    {ownerData.currency} {Number(p.approvedExpenses).toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Net Projected Income</p>
                  <p className="text-xl font-black text-indigo-600">
                    {ownerData.currency} {Number(p.netProjectedIncome).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Printable Rent Receipt Modal */}
      {receiptInvoice && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <p className="text-xs font-bold uppercase text-emerald-600">Official Rent Receipt</p>
                <h3 className="text-lg font-extrabold">{receiptInvoice.invoiceNumber}</h3>
              </div>
              <div className="flex gap-2 print:hidden">
                <button onClick={() => window.print()} className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                  Print / Save PDF
                </button>
                <button onClick={() => setReceiptInvoice(null)} className="px-3 py-1 rounded-lg border text-xs font-bold">
                  Close
                </button>
              </div>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Unit</span><span className="font-bold">Unit {receiptInvoice.room?.roomNumber || 'N/A'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Total Billed</span><span>{currency} {Number(receiptInvoice.totalAmount || 0).toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Amount Paid</span><span className="font-bold text-emerald-600">{currency} {Number(receiptInvoice.amountPaid || 0).toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Balance Remaining</span><span className="font-bold">{currency} {Math.max(0, Number(receiptInvoice.totalAmount || 0) - Number(receiptInvoice.amountPaid || 0)).toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Status</span><span className="font-bold">{receiptInvoice.status}</span></div>
              {receiptInvoice.payments?.map((p: any, i: number) => (
                <div key={i} className="flex justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                  <span>{new Date(p.at).toLocaleDateString()}, {p.type === 'REFUND' ? 'refund' : String(p.method).replace(/_/g, ' ').toLowerCase()}{p.receipt ? ` ${p.receipt}` : ''}</span>
                  <span>{p.type === 'REFUND' ? '-' : ''}{currency} {Number(p.amount).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Printable Owner Monthly Statement Modal */}
      {ownerStatement && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <p className="text-xs font-bold uppercase text-indigo-600">{ownerStatement.companyName}</p>
                <h3 className="text-lg font-extrabold">Owner Statement · {ownerStatement.periodLabel}</h3>
                <p className="text-xs text-slate-500">{ownerStatement.ownerName} · Payout: {ownerStatement.payoutMethod || 'N/A'} {ownerStatement.payoutAccount || ''}</p>
              </div>
              <div className="flex gap-2 print:hidden">
                <button onClick={() => window.print()} className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold">
                  Print / Save PDF
                </button>
                <button onClick={() => setOwnerStatement(null)} className="px-3 py-1 rounded-lg border text-xs font-bold">
                  Close
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800"><p className="text-slate-500">Collected</p><p className="font-bold">{ownerStatement.currency} {ownerStatement.summary.grossCollected.toLocaleString()}</p></div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800"><p className="text-slate-500">Mgmt Fee ({ownerStatement.managementFeePercent}%)</p><p className="font-bold text-rose-600">-{ownerStatement.currency} {ownerStatement.summary.managementFeeAmount.toLocaleString()}</p></div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800"><p className="text-slate-500">Expenses</p><p className="font-bold text-rose-600">-{ownerStatement.currency} {ownerStatement.summary.totalExpenses.toLocaleString()}</p></div>
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40"><p className="text-emerald-700 dark:text-emerald-300 font-semibold">Net Payout</p><p className="font-extrabold text-emerald-700 dark:text-emerald-300">{ownerStatement.currency} {ownerStatement.summary.netPayoutDue.toLocaleString()}</p></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
