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
  const [endTarget, setEndTarget] = useState<any>(null);
  const [endReason, setEndReason] = useState('');
  const nameOf = (m: any) => m?.consumer?.name || (m?.student ? `${m.student.firstName} ${m.student.lastName}` : m?.memberId) || 'Tenant';
  const tenantOf = (lease: any) => nameOf(members.find((m) => m.id === lease.hostelMemberId));
  const unitOf = (lease: any) => {
    const r = rooms.find((x) => x.id === lease.roomId);
    return r ? `${r.block?.name ? `${r.block.name} · ` : ''}${r.roomNumber}` : 'Unit';
  };
  const isLive = (lease: any) => lease.status === 'ACTIVE' || lease.status === 'EXPIRING_SOON';
  const heldFor = (leaseId: string) => deposits.filter((d) => d.leaseId === leaseId).reduce((sum, d) => sum + Number(d.amountHeld || 0), 0);
  const vacant = rooms.filter((r) => r.isAvailable !== false && !leases.some((l) => l.roomId === r.id && isLive(l)));
  const [statementData, setStatementData] = useState<any>(null);
  const [loadingStatement, setLoadingStatement] = useState(false);
  const [settleTarget, setSettleTarget] = useState<any>(null);
  const [settleForm, setSettleForm] = useState({
    amountDeducted: '0',
    amountRefunded: '0',
    deductionReason: '',
    refundReference: '',
  });
  const [inspectTarget, setInspectTarget] = useState<any>(null);
  const [defectItems, setDefectItems] = useState<{ item: string; cost: string }[]>([]);
  const [inspectNotes, setInspectNotes] = useState('');

  const openInspectionModal = (insp: any) => {
    setInspectTarget(insp);
    const existingDefects = Array.isArray(insp.defects) ? insp.defects : [];
    setDefectItems(
      existingDefects.length > 0
        ? existingDefects.map((d: any) => ({ item: String(d.item || ''), cost: String(d.cost || 0) }))
        : [{ item: '', cost: '0' }]
    );
    setInspectNotes(insp.notes || '');
  };

  const handleSaveInspectionDefects = async (markCompleted = false) => {
    if (!inspectTarget) return;
    const cleanDefects = defectItems
      .filter((d) => d.item.trim())
      .map((d) => ({ item: d.item.trim(), cost: Number(d.cost) || 0 }));
    const toastId = toast.loading('Saving inspection defects...');
    try {
      const res = await fetch(`/api/admin/property/inspections?companyId=${encodeURIComponent(companyId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: inspectTarget.id,
          defects: cleanDefects,
          notes: inspectNotes,
          ...(markCompleted ? { status: 'COMPLETED' } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to save inspection');
      setInspections(inspections.map((x) => (x.id === inspectTarget.id ? json.data : x)));
      setInspectTarget(json.data);
      toast.success('Inspection saved!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    }
  };

  const handleSettleDepositFromInspection = (insp: any, overrideDefects?: { item: string; cost: number }[]) => {
    const linkedDeposit = deposits.find((d) => d.leaseId === insp.leaseId && (d.status === 'HELD' || d.status === 'PARTIALLY_REFUNDED'));
    if (!linkedDeposit) {
      toast.error('No held security deposit found for this lease.');
      return;
    }
    const list = overrideDefects ?? (Array.isArray(insp.defects) ? insp.defects : []);
    const totalDeduction = list.reduce((s: number, d: any) => s + (Number(d.cost) || 0), 0);
    const held = Number(linkedDeposit.amountHeld || 0);
    const cappedDeduction = Math.min(totalDeduction, held);
    const remainingRefund = Math.max(0, held - cappedDeduction);
    const reason = list
      .filter((d: any) => d.item)
      .map((d: any) => `${d.item} (${currency} ${Number(d.cost || 0).toLocaleString()})`)
      .join(', ');

    setInspectTarget(null);
    setSettleTarget(linkedDeposit);
    setSettleForm({
      amountDeducted: String(cappedDeduction),
      amountRefunded: String(remainingRefund),
      deductionReason: reason || `Move-out inspection (${insp.type})`,
      refundReference: '',
    });
  };

  const handleViewStatement = async (ownerId: string, month?: string) => {
    setLoadingStatement(true);
    const toastId = toast.loading('Generating owner statement...');
    try {
      const mQuery = month ? `&month=${encodeURIComponent(month)}` : '';
      const res = await fetch(
        `/api/admin/property/owners/${encodeURIComponent(ownerId)}/statement?companyId=${encodeURIComponent(companyId)}${mQuery}`
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to load statement');
      setStatementData(json.data);
      toast.dismiss(toastId);
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    } finally {
      setLoadingStatement(false);
    }
  };

  const handleSettleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;
    const toastId = toast.loading('Settling security deposit...');
    try {
      const res = await fetch(`/api/admin/property/deposits?companyId=${encodeURIComponent(companyId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: settleTarget.id,
          amountDeducted: Number(settleForm.amountDeducted) || 0,
          amountRefunded: Number(settleForm.amountRefunded) || 0,
          deductionReason: settleForm.deductionReason || null,
          refundReference: settleForm.refundReference || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Settlement failed');
      setDeposits(deposits.map((x) => (x.id === settleTarget.id ? json.data : x)));
      setSettleTarget(null);
      toast.success('Deposit settled!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    }
  };

  const [leaseForm, setLeaseForm] = useState({
    roomId: '',
    hostelMemberId: '',
    ownerId: '',
    startDate: new Date().toISOString().split('T')[0],
    endDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0],
    rentAmount: '',
    depositAmount: '',
    paymentFrequency: 'MONTHLY',
    dueDay: '5',
    depositReceived: false,
    terms: '',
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
      if (leaseForm.depositReceived && Number(leaseForm.depositAmount) > 0) await refreshDeposits();
      setShowLeaseModal(false);
      toast.success('Lease created!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    }
  };

  const refreshDeposits = async () => {
    const json = await fetch(`/api/admin/property/deposits?companyId=${encodeURIComponent(companyId)}`).then((r) => r.json()).catch(() => null);
    if (json?.success) setDeposits(json.data);
  };

  const handleDepositReceived = async (lease: any) => {
    const toastId = toast.loading('Recording deposit...');
    try {
      const res = await fetch(`/api/admin/property/deposits?companyId=${encodeURIComponent(companyId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leaseId: lease.id, amount: Number(lease.depositAmount) - heldFor(lease.id) }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'The deposit could not be recorded');
      await refreshDeposits();
      toast.success('Deposit recorded as held', { id: toastId });
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    }
  };

  const handleEndLease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!endTarget) return;
    const toastId = toast.loading('Ending lease...');
    try {
      const res = await fetch(`/api/admin/property/leases/${encodeURIComponent(endTarget.id)}?companyId=${encodeURIComponent(companyId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'TERMINATED', terminationReason: endReason || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'The lease could not be ended');
      setLeases(leases.map((l) => (l.id === endTarget.id ? { ...l, ...json.data } : l)));
      setEndTarget(null);
      setEndReason('');
      toast.success('Lease ended. The unit is vacant again', { id: toastId });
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
                      <td className="p-4">
                        <p className="font-bold">{lease.leaseNumber}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{tenantOf(lease)} · {unitOf(lease)}</p>
                      </td>
                      <td className="p-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap ${isLive(lease) ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                          {String(lease.status).replace(/_/g, ' ')}
                        </span>
                        {isLive(lease) && lease.noticeMoveOutDate && (
                          <p className="mt-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">Leaving {new Date(lease.noticeMoveOutDate).toLocaleDateString()}</p>
                        )}
                      </td>
                      <td className="p-4 font-semibold">
                        {lease.currency || currency} {Number(lease.rentAmount).toLocaleString()}
                      </td>
                      <td className="p-4">
                        {lease.currency || currency} {Number(lease.depositAmount || 0).toLocaleString()}
                        {Number(lease.depositAmount) > 0 && (
                          <p className={`text-xs font-semibold ${heldFor(lease.id) >= Number(lease.depositAmount) ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                            {heldFor(lease.id) >= Number(lease.depositAmount) ? 'Received' : 'Not received'}
                          </p>
                        )}
                      </td>
                      <td className="p-4 text-xs text-slate-500">
                        {new Date(lease.startDate).toLocaleDateString()} – {new Date(lease.endDate).toLocaleDateString()}
                      </td>
                      <td className="p-4 text-right space-x-2">
                        {isLive(lease) && (
                          <div className="inline-flex flex-wrap justify-end gap-2">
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
                            {heldFor(lease.id) < Number(lease.depositAmount || 0) && (
                              <button onClick={() => handleDepositReceived(lease)} className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold">
                                Deposit Received
                              </button>
                            )}
                            <button onClick={() => setEndTarget(lease)} className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40">
                              End Lease
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {leases.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500">
                        No leases yet. Create one here, or start a tenancy from an accepted application.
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
                <div className="pt-2 flex justify-end">
                  <button
                    onClick={() => handleViewStatement(owner.id)}
                    disabled={loadingStatement}
                    className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition"
                  >
                    Generate Statement (PDF)
                  </button>
                </div>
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
                      {(d.status === 'HELD' || d.status === 'PARTIALLY_REFUNDED') && (
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => {
                              const remaining = Math.max(0, Number(d.amountHeld) - Number(d.amountDeducted || 0) - Number(d.amountRefunded || 0));
                              setSettleTarget(d);
                              setSettleForm({
                                amountDeducted: String(d.amountDeducted || 0),
                                amountRefunded: String(remaining),
                                deductionReason: d.deductionReason || '',
                                refundReference: d.refundReference || '',
                              });
                            }}
                            className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                          >
                            Settle / Deduct
                          </button>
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
                        </div>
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
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => openInspectionModal(insp)}
                          className="px-3 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold"
                        >
                          Checklist / Defects
                        </button>
                        {insp.leaseId && deposits.some((d) => d.leaseId === insp.leaseId && d.status === 'HELD') && (
                          <button
                            onClick={() => handleSettleDepositFromInspection(insp)}
                            className="px-3 py-1 rounded-lg bg-amber-600 text-white text-xs font-bold"
                          >
                            Settle Deposit
                          </button>
                        )}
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
                      </div>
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

        {endTarget && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <form onSubmit={handleEndLease} className="bg-white dark:bg-slate-900 p-6 rounded-2xl max-w-md w-full space-y-4">
              <h2 className="text-xl font-bold">End lease {endTarget.leaseNumber}?</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {tenantOf(endTarget)} will be checked out of {unitOf(endTarget)}, rent stops being billed, and the unit goes back on the website if it was listed. Settle the deposit under Deposits.
              </p>
              <input type="text" value={endReason} onChange={(e) => setEndReason(e.target.value)} placeholder="Reason (optional)" className="w-full p-2.5 rounded-xl border dark:border-slate-700 dark:bg-slate-800 text-sm" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEndTarget(null)} className="px-4 py-2 rounded-xl border dark:border-slate-700 text-sm font-bold">Keep Lease</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold">End Lease</button>
              </div>
            </form>
          </div>
        )}

        {showLeaseModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <form onSubmit={handleCreateLease} className="bg-white dark:bg-slate-900 p-6 rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto space-y-4">
              <h2 className="text-xl font-bold">Create Tenancy Lease</h2>
              <div>
                <label className="text-xs font-bold block mb-1">Unit / Room</label>
                <select
                  value={leaseForm.roomId}
                  onChange={(e) => {
                    const unit = rooms.find((r) => r.id === e.target.value);
                    setLeaseForm({ ...leaseForm, roomId: e.target.value, ...(unit?.rentPerMonth > 0 ? { rentAmount: String(unit.rentPerMonth) } : {}) });
                  }}
                  className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
                  required
                >
                  <option value="">{vacant.length ? 'Choose a vacant unit' : 'No vacant units'}</option>
                  {vacant.map((r) => (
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
                  <option value="">Choose the tenant</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {nameOf(m)}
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
                  <label className="text-xs font-bold block mb-1">Rent per period ({currency})</label>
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
              {Number(leaseForm.depositAmount) > 0 && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={leaseForm.depositReceived} onChange={(e) => setLeaseForm({ ...leaseForm, depositReceived: e.target.checked })} />
                  The deposit has been received
                </label>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold block mb-1">Rent is billed</label>
                  <select value={leaseForm.paymentFrequency} onChange={(e) => setLeaseForm({ ...leaseForm, paymentFrequency: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm">
                    <option value="MONTHLY">Monthly</option>
                    <option value="QUARTERLY">Quarterly</option>
                    <option value="ANNUALLY">Yearly</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold block mb-1">Due on day</label>
                  <input type="number" min={1} max={28} value={leaseForm.dueDay} onChange={(e) => setLeaseForm({ ...leaseForm, dueDay: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm" />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold block mb-1">Landlord (optional)</label>
                <select value={leaseForm.ownerId} onChange={(e) => setLeaseForm({ ...leaseForm, ownerId: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm">
                  <option value="">Not set</option>
                  {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold block mb-1">Terms the tenant sees (optional)</label>
                <textarea rows={3} value={leaseForm.terms} onChange={(e) => setLeaseForm({ ...leaseForm, terms: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm resize-none" />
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

        {/* Owner Monthly Statement Printable Modal */}
        {statementData && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 space-y-5 border border-slate-200 dark:border-slate-800 shadow-2xl">
              <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">{statementData.companyName}</p>
                  <h2 className="text-xl font-extrabold">Owner Income Statement · {statementData.periodLabel}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {statementData.owner.name} ({statementData.owner.ownerType}) · Payout: {statementData.owner.payoutMethod || 'N/A'} {statementData.owner.payoutAccount || ''}
                  </p>
                </div>
                <div className="flex gap-2 print:hidden">
                  <button
                    onClick={() => window.print()}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                  >
                    Print / Save PDF
                  </button>
                  <button
                    onClick={() => setStatementData(null)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Gross Collected</p>
                  <p className="font-bold">{statementData.currency} {statementData.summary.grossCollected.toLocaleString()}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Mgmt Fee ({statementData.owner.managementFeePercent}%)</p>
                  <p className="font-bold text-rose-600">-{statementData.currency} {statementData.summary.managementFeeAmount.toLocaleString()}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <p className="text-xs text-slate-500">Approved Expenses</p>
                  <p className="font-bold text-rose-600">-{statementData.currency} {statementData.summary.totalExpenses.toLocaleString()}</p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold">Net Payout Due</p>
                  <p className="font-extrabold text-emerald-700 dark:text-emerald-300">{statementData.currency} {statementData.summary.netPayoutDue.toLocaleString()}</p>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase text-slate-500">Rent Collections ({statementData.rentLines.length})</h3>
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 dark:bg-slate-800/50">
                      <tr><th className="p-2.5">Invoice</th><th className="p-2.5">Unit</th><th className="p-2.5">Invoiced</th><th className="p-2.5">Collected</th><th className="p-2.5">Status</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {statementData.rentLines.map((l: any) => (
                        <tr key={l.id}><td className="p-2.5 font-semibold">{l.invoiceNumber}</td><td className="p-2.5">{l.unit}</td><td className="p-2.5">{statementData.currency} {l.invoiced.toLocaleString()}</td><td className="p-2.5 font-bold">{statementData.currency} {l.collected.toLocaleString()}</td><td className="p-2.5">{l.status}</td></tr>
                      ))}
                      {statementData.rentLines.length === 0 && (
                        <tr><td colSpan={5} className="p-3 text-center text-slate-400">No rent invoices in this period.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {statementData.expenseLines.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase text-slate-500">Deducted Expenses ({statementData.expenseLines.length})</h3>
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800/50">
                        <tr><th className="p-2.5">Category</th><th className="p-2.5">Description</th><th className="p-2.5 text-right">Amount</th></tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {statementData.expenseLines.map((e: any) => (
                          <tr key={e.id}><td className="p-2.5 font-semibold">{e.category}</td><td className="p-2.5">{e.description}</td><td className="p-2.5 text-right font-bold">{statementData.currency} {e.amount.toLocaleString()}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Inspection Defect & Cost Checklist Modal */}
        {inspectTarget && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800 shadow-2xl">
              <h2 className="text-lg font-bold">
                Inspection Checklist &amp; Defects ({inspectTarget.type})
              </h2>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {defectItems.map((d, idx) => (
                  <div key={idx} className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Defect / Repair item"
                      value={d.item}
                      onChange={(e) => {
                        const next = [...defectItems];
                        next[idx] = { ...next[idx], item: e.target.value };
                        setDefectItems(next);
                      }}
                      className="col-span-2 p-2 rounded-xl border dark:bg-slate-800 text-sm"
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="Cost"
                      value={d.cost}
                      onChange={(e) => {
                        const next = [...defectItems];
                        next[idx] = { ...next[idx], cost: e.target.value };
                        setDefectItems(next);
                      }}
                      className="p-2 rounded-xl border dark:bg-slate-800 text-sm"
                    />
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setDefectItems([...defectItems, { item: '', cost: '0' }])}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                + Add Defect Item
              </button>
              <textarea
                rows={2}
                placeholder="Inspector notes..."
                value={inspectNotes}
                onChange={(e) => setInspectNotes(e.target.value)}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
              />
              <div className="flex flex-wrap justify-between items-center gap-2 pt-2">
                {inspectTarget.leaseId ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleSettleDepositFromInspection(
                        inspectTarget,
                        defectItems
                          .filter((x) => x.item.trim())
                          .map((x) => ({ item: x.item.trim(), cost: Number(x.cost) || 0 }))
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold"
                  >
                    Settle Deposit from Inspection
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setInspectTarget(null)}
                    className="px-4 py-2 rounded-xl border text-xs font-bold"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveInspectionDefects(true)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                  >
                    Save &amp; Complete
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Deposit Settlement / Deduction Modal */}
        {settleTarget && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <form onSubmit={handleSettleDepositSubmit} className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800">
              <h2 className="text-lg font-bold">Settle Security Deposit ({settleTarget.lease?.leaseNumber || 'Lease'})</h2>
              <p className="text-xs text-slate-500">Amount Held: {settleTarget.currency || currency} {Number(settleTarget.amountHeld).toLocaleString()}</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-500">Deducted (Damages/Arrears)</label>
                  <input
                    type="number"
                    min="0"
                    value={settleForm.amountDeducted}
                    onChange={(e) => setSettleForm({ ...settleForm, amountDeducted: e.target.value })}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500">Refunded to Tenant</label>
                  <input
                    type="number"
                    min="0"
                    value={settleForm.amountRefunded}
                    onChange={(e) => setSettleForm({ ...settleForm, amountRefunded: e.target.value })}
                    className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm mt-1"
                  />
                </div>
              </div>
              <input
                type="text"
                placeholder="Deduction reason (e.g., Move-out inspection repairs)"
                value={settleForm.deductionReason}
                onChange={(e) => setSettleForm({ ...settleForm, deductionReason: e.target.value })}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                placeholder="Refund reference (e.g., M-Pesa / Bank ref)"
                value={settleForm.refundReference}
                onChange={(e) => setSettleForm({ ...settleForm, refundReference: e.target.value })}
                className="w-full p-2.5 rounded-xl border dark:bg-slate-800 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSettleTarget(null)} className="px-4 py-2 rounded-xl border text-sm font-bold">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold">Confirm Settlement</button>
              </div>
            </form>
          </div>
        )}
      </div>
      );
}
