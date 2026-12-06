'use client';

import React, { useEffect, useState } from 'react';
import {
  XMarkIcon,
  TruckIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline';

export interface QuickActionTarget {
  id: string;
  trackingNumber: string;
  customerName: string | null;
  status: string;
  deliveryAddress?: string | null;
  riderName?: string | null;
  mode: 'assign' | 'resolve';
  reason?: string;
}

interface DriverOption {
  id: string;
  name: string;
  status: string;
  source?: string;
}

interface VehicleOption {
  id: string;
  plateNumber?: string;
  registration?: string;
  make?: string;
  model?: string;
  status?: string;
}

export default function QuickActionDrawer({
  target,
  onClose,
  onCompleted,
}: {
  target: QuickActionTarget | null;
  onClose: () => void;
  onCompleted: () => void;
}) {
  const [tab, setTab] = useState<'assign' | 'status'>('assign');
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);

  const [driverId, setDriverId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [nextStatus, setNextStatus] = useState('RESCHEDULED');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setTab(target.mode === 'resolve' ? 'status' : 'assign');
    setDriverId('');
    setVehicleId('');
    setScheduledFor('');
    setNote('');
    setError(null);
    setNextStatus(
      target.reason === 'overdue_dispatch'
        ? 'IN_TRANSIT'
        : target.status === 'ON_HOLD'
          ? 'CONFIRMED'
          : 'RESCHEDULED'
    );

    let cancelled = false;
    setLoadingOptions(true);
    Promise.all([
      fetch('/api/admin/drivers', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : { drivers: [] }))
        .catch(() => ({ drivers: [] })),
      fetch('/api/admin/delivery-vehicles', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
    ])
      .then(([dJson, vJson]) => {
        if (cancelled) return;
        const dList: DriverOption[] = Array.isArray(dJson?.drivers)
          ? dJson.drivers.filter((d: any) => d.source === 'transportDriver')
          : [];
        const vList: VehicleOption[] = Array.isArray(vJson?.data) ? vJson.data : [];
        setDrivers(dList);
        setVehicles(vList);
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false);
      });

    return () => {
      cancelled = true;
    };
  }, [target]);

  if (!target) return null;

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverId && !vehicleId) {
      setError('Select at least a driver or a vehicle to assign.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/deliveries/${target.id}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          driverProfileId: driverId || null,
          vehicleId: vehicleId || null,
          scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : null,
          note: note.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || `Assignment failed (${res.status})`);
      }
      onCompleted();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to assign delivery');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/deliveries/${target.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          status: nextStatus,
          note: note.trim() || `Updated from Control Centre (${nextStatus})`,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || `Status update failed (${res.status})`);
      }
      onCompleted();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to update status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Quick dispatch and exception resolution"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 p-5 dark:border-slate-800">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              {target.mode === 'assign' ? 'Quick Dispatch' : 'Resolve Exception'}
            </p>
            <h3 className="mt-1 font-mono text-lg font-extrabold text-slate-900 dark:text-white">
              {target.trackingNumber}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {target.customerName || 'Customer'} • Current status: {target.status}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 border-b border-slate-200 text-xs font-semibold dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setTab('assign');
              setError(null);
            }}
            className={`py-3 text-center transition-colors ${
              tab === 'assign'
                ? 'border-b-2 border-sky-600 text-sky-600 dark:text-sky-400'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Assign Driver / Fleet
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('status');
              setError(null);
            }}
            className={`py-3 text-center transition-colors ${
              tab === 'status'
                ? 'border-b-2 border-sky-600 text-sky-600 dark:text-sky-400'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Update / Resolve Status
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {tab === 'assign' ? (
            <form onSubmit={handleAssign} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Fleet Driver
                </label>
                <select
                  value={driverId}
                  onChange={(e) => setDriverId(e.target.value)}
                  disabled={loadingOptions}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">
                    {loadingOptions ? 'Loading drivers…' : 'Select a driver'}
                  </option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Vehicle (optional)
                </label>
                <select
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  disabled={loadingOptions}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">
                    {loadingOptions ? 'Loading vehicles…' : 'No vehicle selected'}
                  </option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plateNumber || v.registration || v.id} — {v.make || ''} {v.model || ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Scheduled Pickup / Dispatch Time (optional)
                </label>
                <input
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Dispatch Note
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Instructions for driver…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
              >
                {submitting ? (
                  <ArrowPathIcon className="h-4 w-4 animate-spin" />
                ) : (
                  <TruckIcon className="h-4 w-4" />
                )}
                {submitting ? 'Assigning…' : 'Assign & Dispatch'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleStatusUpdate} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Target Status
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="CONFIRMED">Confirmed (Clear Hold)</option>
                  <option value="RESCHEDULED">Rescheduled</option>
                  <option value="IN_TRANSIT">In Transit</option>
                  <option value="OUT_FOR_DELIVERY">Out For Delivery</option>
                  <option value="ON_HOLD">On Hold</option>
                  <option value="RETURNED">Returned</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Resolution / Audit Note
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Reason for status change…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {submitting ? (
                  <ArrowPathIcon className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircleIcon className="h-4 w-4" />
                )}
                {submitting ? 'Updating…' : 'Apply Status Update'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
