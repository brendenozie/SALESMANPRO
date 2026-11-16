'use client';

import React, { useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { DocumentTextIcon, UserGroupIcon, PlusIcon, ArrowPathIcon, BanknotesIcon } from '@heroicons/react/24/outline';

interface Props {
  companyId: string;
  currency: string;
  initialLeases: any[];
  initialOwners: any[];
  initialDeposits?: any[];
  initialExpenses?: any[];
  initialInspections?: any[];
  rooms: any[];
  members: any[];
}

export default function PropertyLeasesClient({
  companyId,
  currency,
  initialLeases,
  initialOwners,
  initialDeposits = [],
  initialExpenses = [],
  initialInspections = [],
  rooms,
  members,
}: Props) {
  const [tab, setTab] = useState<'leases' | 'owners' | 'deposits' | 'expenses' | 'inspections'>('leases');
  const [leases, setLeases] = useState<any[]>(initialLeases);
  const [owners, setOwners] = useState<any[]>(initialOwners);
  const [deposits, setDeposits] = useState<any[]>(initialDeposits);
  const [expenses, setExpenses] = useState<any[]>(initialExpenses);
  const [inspections, setInspections] = useState<any[]>(initialInspections);
  const [showLeaseModal, setShowLeaseModal] = useState(false);
  const [showOwnerModal, setShowOwnerModal] = useState(false);

  const [leaseForm, setLeaseForm] = useState({
    roomId: rooms[0]?.id || '',
    hostelMemberId: members[0]?.id || '',
    ownerId: initialOwners[0]?.id || '',
    startDate: new Date().toISOString().split('T')[0],
    endDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0],
    rentAmount: '',
    depositAmount: '',
    paymentFrequency: 'MONTHLY',
  });

  const [ownerForm, setOwnerForm] = useState({
    name: '',
    email: '',
    phone: '',
    managementFeePercent: '10',
    payoutMethod: 'MPESA',
    payoutAccount: '',
  });

  const handleCreateLease = async (e: React.FormEvent) => {
    e.preventDefault();
    const toastId = toast.loading('Creating lease...');
    try {
      const res = await fetch(`/api/admin/property/leases?companyId=${encodeURIComponent(companyId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...leaseForm, currency, companyId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to create lease');
      setLeases([json.data, ...leases]);
      setShowLeaseModal(false);
      toast.success('Lease created!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    }
  };

  const handleGenerateInvoice = async (leaseId: string) => {
    const toastId = toast.loading('Generating rent invoice...');
    try {
      const res = await fetch(
        `/api/admin/property/leases/${encodeURIComponent(leaseId)}/generate-invoice?companyId=${encodeURIComponent(companyId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to generate invoice');
      toast.success(`Invoice ${json.data.invoiceNumber} generated!`, { id: toastId });
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    }
  };

  const handleRenewLease = async (leaseId: string) => {
    const toastId = toast.loading('Renewing lease...');
    try {
      const res = await fetch(
        `/api/admin/property/leases/${encodeURIComponent(leaseId)}?companyId=${encodeURIComponent(companyId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to renew lease');
      setLeases([
        json.data,
        ...leases.map((l) => (l.id === leaseId ? { ...l, status: 'RENEWED' } : l)),
      ]);
      toast.success('Lease renewed (history preserved)!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    }
  };

  const handleCreateOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    const toastId = toast.loading('Adding property owner...');
    try {
      const res = await fetch(`/api/admin/property/owners?companyId=${encodeURIComponent(companyId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...ownerForm, companyId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to add owner');
      setOwners([json.data, ...owners]);
      setShowOwnerModal(false);
      toast.success('Property owner added!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6 bg-slate-50 dark:bg-slate-950 min-h-screen font-sans">
      <Toaster position="top-right" />

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <h1 className="text-3xl font-black text-slate-900 dark:text-white flex items-center gap-3">
            <DocumentTextIcon className="w-8 h-8 text-indigo-600" /> Leases, Deposits & Landlords
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Manage tenancy agreements, security deposits, rent invoice generation, and property owner portfolios.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowOwnerModal(true)}
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <UserGroupIcon className="w-4 h-4" /> Add Landlord
          </button>
          <button
            onClick={() => setShowLeaseModal(true)}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-2"
          >
            <PlusIcon className="w-4 h-4" /> New Lease
          </button>
        </div>
      </div>

        <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
          <button
            onClick={() => setTab('leases')}
            className={`px-4 py-2 rounded-lg text-sm font-bold ${tab === 'leases' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
          >
            Leases ({leases.length})
          </button>
          <button
            onClick={() => setTab('owners')}
            className={`px-4 py-2 rounded-lg text-sm font-bold ${tab === 'owners' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
          >
            Landlords / Owners ({owners.length})
          </button>
          <button
            onClick={() => setTab('deposits')}
            className={`px-4 py-2 rounded-lg text-sm font-bold ${tab === 'deposits' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
          >
            Deposits ({deposits.length})
          </button>
          <button
            onClick={() => setTab('expenses')}
            className={`px-4 py-2 rounded-lg text-sm font-bold ${tab === 'expenses' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
          >
            Expenses ({expenses.length})
          </button>
          <button
            onClick={() => setTab('inspections')}
            className={`px-4 py-2 rounded-lg text-sm font-bold ${tab === 'inspections' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
          >
            Inspections ({inspections.length})
          </button>
        </div>

          { tab === 'leases' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-4">Lease #</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Rent</th>
                    <th className="p-4">Deposit</th>
                    <th className="p-4">Term</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {leases.map((lease) => (
                    <tr key={lease.id}>
                      <td className="p-4 font-bold">{lease.leaseNumber}</td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
                          {lease.status}
                        </span>
                      </td>
                      <td className="p-4 font-semibold">
                        {lease.currency || currency} {Number(lease.rentAmount).toLocaleString()}
                      </td>
                      <td className="p-4">
                        {lease.currency || currency} {Number(lease.depositAmount || 0).toLocaleString()}
                      </td>
                      <td className="p-4 text-xs text-slate-500">
                        {new Date(lease.startDate).toLocaleDateString()} – {new Date(lease.endDate).toLocaleDateString()}
                      </td>
                      <td className="p-4 text-right space-x-2">
                        {lease.status === 'ACTIVE' && (
                          <>
                            <button
                              onClick={() => handleGenerateInvoice(lease.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                            >
                              <BanknotesIcon className="w-3.5 h-3.5" /> Bill Rent
                            </button>
                            <button
                              onClick={() => handleRenewLease(lease.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold"
                            >
                              <ArrowPathIcon className="w-3.5 h-3.5" /> Renew
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                  {leases.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500">
                        No leases recorded yet. Click &ldquo;New Lease&rdquo; to create your first tenancy agreement.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
      )}

        {tab === 'owners' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {owners.map((owner) => (
              <div key={owner.id} className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex justify-between items-start">
                  <h3 className="font-bold text-lg">{owner.name}</h3>
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold">
                    {owner.ownerType}
                  </span>
                </div>
                <p className="text-xs text-slate-500">{owner.email || 'No email'} · {owner.phone || 'No phone'}</p>
                <p className="text-xs font-semibold text-indigo-600">
                  Mgmt Fee: {owner.managementFeePercent}% · Payout: {owner.payoutMethod || 'N/A'}
                </p>
              </div>
            ))}
            {owners.length === 0 && (
              <div className="col-span-full p-8 text-center text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
                No landlords/owners registered yet.
              </div>
            )}
          </div>
        )}

        {tab === 'deposits' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-4">Lease #</th>
                  <th className="p-4">Held</th>
                  <th className="p-4">Deducted</th>
                  <th className="p-4">Refunded</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {deposits.map((d) => (
                  <tr key={d.id}>
                    <td className="p-4 font-bold">{d.lease?.leaseNumber || d.leaseId}</td>
                    <td className="p-4">{d.currency || currency} {Number(d.amountHeld).toLocaleString()}</td>
                    <td className="p-4">{d.currency || currency} {Number(d.amountDeducted || 0).toLocaleString()}</td>
                    <td className="p-4">{d.currency || currency} {Number(d.amountRefunded || 0).toLocaleString()}</td>
                    <td className="p-4 font-bold">{d.status}</td>
                    <td className="p-4 text-right">
                      {d.status === 'HELD' && (
                        <button
                          onClick={async () => {
                            const res = await fetch(`/api/admin/property/deposits?companyId=${encodeURIComponent(companyId)}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ id: d.id, amountDeducted: 0, amountRefunded: d.amountHeld }),
                            });
                            const json = await res.json();
                            if (res.ok && json.success) {
                              setDeposits(deposits.map((x) => (x.id === d.id ? json.data : x)));
                              toast.success('Deposit refunded!');
                            } else {
                              toast.error(json.message || 'Settlement failed');
                            }
                          }}
                          className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                        >
                          Refund Full
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {deposits.length === 0 && (
                  <tr><td colSpan={6} className="p-8 text-center text-slate-500">No deposits recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'expenses' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-4">Category</th>
                  <th className="p-4">Description</th>
                  <th className="p-4">Amount</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="p-4 font-bold">{ex.category}</td>
                    <td className="p-4">{ex.description}</td>
                    <td className="p-4 font-semibold">{ex.currency || currency} {Number(ex.amount).toLocaleString()}</td>
                    <td className="p-4 font-bold">{ex.status}</td>
                    <td className="p-4 text-right">
                      {ex.status === 'PENDING' && (
                        <button
                          onClick={async () => {
                            const res = await fetch(`/api/admin/property/expenses?companyId=${encodeURIComponent(companyId)}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ id: ex.id, status: 'APPROVED' }),
                            });
                            const json = await res.json();
                            if (res.ok && json.success) {
                              setExpenses(expenses.map((x) => (x.id === ex.id ? json.data : x)));
                              toast.success('Expense approved!');
                            }
                          }}
                          className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                        >
                          Approve
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {expenses.length === 0 && (
                  <tr><td colSpan={5} className="p-8 text-center text-slate-500">No expenses recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'inspections' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-4">Type</th>
                  <th className="p-4">Inspector</th>
                  <th className="p-4">Scheduled</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {inspections.map((insp) => (
                  <tr key={insp.id}>
                    <td className="p-4 font-bold">{insp.type}</td>
                    <td className="p-4">{insp.inspectorName || 'Unassigned'}</td>
                    <td className="p-4 text-xs">{new Date(insp.scheduledDate).toLocaleDateString()}</td>
                    <td className="p-4 font-bold">{insp.status}</td>
                    <td className="p-4 text-right">
                      {insp.status === 'SCHEDULED' && (
                        <button
                          onClick={async () => {
                            const res = await fetch(`/api/admin/property/inspections?companyId=${encodeURIComponent(companyId)}`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ id: insp.id, status: 'COMPLETED' }),
                            });
                            const json = await res.json();
                            if (res.ok && json.success) {
                              setInspections(inspections.map((x) => (x.id === insp.id ? json.data : x)));
                              toast.success('Inspection marked completed!');
                            }
                          }}
                          className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                        >
                          Mark Completed
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {inspections.length === 0 && (
                  <tr><td colSpan={5} className="p-8 text-center text-slate-500">No inspections scheduled yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {showLeaseModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <form onSubmit={handleCreateLease} className="bg-white dark:bg-slate-900 p-6 rounded-2xl max-w-md w-full space-y-4">
              <h2 className="text-xl font-bold">Create Tenancy Lease</h2>
              <div>
                <label className="text-xs font-bold block mb-1">Unit / Room</label>
                <select
                  value={leaseForm.roomId}
                  onChange={(e) => setLeaseForm({ ...leaseForm, roomId: e.target.value })}
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
                  required
                >
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.block?.name} — {r.roomNumber}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold block mb-1">Tenant / Resident</label>
                <select
                  value={leaseForm.hostelMemberId}
                  onChange={(e) => setLeaseForm({ ...leaseForm, hostelMemberId: e.target.value })}
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
                  required
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.consumer?.name || (m.student ? `${m.student.firstName} ${m.student.lastName}` : m.memberId)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold block mb-1">Start Date</label>
                  <input
                    type="date"
                    value={leaseForm.startDate}
                    onChange={(e) => setLeaseForm({ ...leaseForm, startDate: e.target.value })}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-bold block mb-1">End Date</label>
                  <input
                    type="date"
                    value={leaseForm.endDate}
                    onChange={(e) => setLeaseForm({ ...leaseForm, endDate: e.target.value })}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold block mb-1">Monthly Rent ({currency})</label>
                  <input
                    type="number"
                    value={leaseForm.rentAmount}
                    onChange={(e) => setLeaseForm({ ...leaseForm, rentAmount: e.target.value })}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-bold block mb-1">Security Deposit ({currency})</label>
                  <input
                    type="number"
                    value={leaseForm.depositAmount}
                    onChange={(e) => setLeaseForm({ ...leaseForm, depositAmount: e.target.value })}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowLeaseModal(false)} className="px-4 py-2 rounded-xl border text-sm font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold">
                  Create Lease
                </button>
              </div>
            </form>
          </div>
        )}

        {showOwnerModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <form onSubmit={handleCreateOwner} className="bg-white dark:bg-slate-900 p-6 rounded-2xl max-w-md w-full space-y-4">
              <h2 className="text-xl font-bold">Register Landlord / Owner</h2>
              <input
                type="text"
                placeholder="Full Name or Company"
                value={ownerForm.name}
                onChange={(e) => setOwnerForm({ ...ownerForm, name: e.target.value })}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="email"
                  placeholder="Email"
                  value={ownerForm.email}
                  onChange={(e) => setOwnerForm({ ...ownerForm, email: e.target.value })}
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
                />
                <input
                  type="text"
                  placeholder="Phone"
                  value={ownerForm.phone}
                  onChange={(e) => setOwnerForm({ ...ownerForm, phone: e.target.value })}
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  placeholder="Mgmt Fee %"
                  value={ownerForm.managementFeePercent}
                  onChange={(e) => setOwnerForm({ ...ownerForm, managementFeePercent: e.target.value })}
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
                />
                <input
                  type="text"
                  placeholder="Payout Account / M-Pesa"
                  value={ownerForm.payoutAccount}
                  onChange={(e) => setOwnerForm({ ...ownerForm, payoutAccount: e.target.value })}
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowOwnerModal(false)} className="px-4 py-2 rounded-xl border text-sm font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold">
                  Save Landlord
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
      );
}
