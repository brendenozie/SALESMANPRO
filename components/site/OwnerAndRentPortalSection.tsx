'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BanknotesIcon, BuildingOffice2Icon, DocumentTextIcon } from '@heroicons/react/24/outline';

interface Props {
  slug: string;
  basePath: 'realestate' | 'propertymanagement';
  invoices?: any[];
  tenancies?: any[];
}

export default function OwnerAndRentPortalSection({ slug, basePath, invoices = [], tenancies = [] }: Props) {
  const [ownerData, setOwnerData] = useState<any>(null);
  const [noticeLeaseId, setNoticeLeaseId] = useState<string>('');
  const [moveOutDate, setMoveOutDate] = useState<string>('');
  const [noticeReason, setNoticeReason] = useState<string>('');
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [submittingNotice, setSubmittingNotice] = useState(false);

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
    } catch (err: any) {
      setNoticeMsg(err.message || 'Could not submit notice.');
    } finally {
      setSubmittingNotice(false);
    }
  };

  return (
    <div className="space-y-6 mt-6">
      {/* Rent Invoices with Pay Rent CTA */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <BanknotesIcon className="w-5 h-5 text-emerald-600" />
          <h3 className="text-lg font-black text-slate-900 dark:text-white">Rent Invoices & Payments</h3>
        </div>
        {invoices.length === 0 ? (
          <p className="text-sm text-slate-500">No rent invoices found.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {invoices.map((inv: any) => {
              const balance = Math.max(0, Number(inv.totalAmount || 0) - Number(inv.amountPaid || 0));
              const isUnpaid = inv.status !== 'PAID' && balance > 0;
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
                  <div className="flex items-center gap-3">
                    <span className="font-black text-sm text-slate-900 dark:text-white">
                      KES {balance.toLocaleString()}
                    </span>
                    {isUnpaid && (
                      <Link
                        href={`/site/${slug}/${basePath}/checkout?feeId=${encodeURIComponent(inv.id)}`}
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

      {/* Submit Notice to Vacate */}
      {tenancies.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <DocumentTextIcon className="w-5 h-5 text-indigo-600" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">Submit Notice to Vacate</h3>
          </div>
          <form onSubmit={handleNoticeSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Lease ID"
              value={noticeLeaseId}
              onChange={(e) => setNoticeLeaseId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-sm"
              required
            />
            <input
              type="date"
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

      {/* Landlord / Owner Portfolio (shown if user is a registered PropertyOwner) */}
      {ownerData?.isOwner && ownerData.portfolios?.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-indigo-200 dark:border-indigo-900 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BuildingOffice2Icon className="w-5 h-5 text-indigo-600" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">Landlord / Owner Portfolio</h3>
          </div>
          {ownerData.portfolios.map((p: any) => (
            <div key={p.ownerId} className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50">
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
          ))}
        </div>
      )}
    </div>
  );
}
