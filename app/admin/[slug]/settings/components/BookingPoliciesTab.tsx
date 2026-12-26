'use client';

import React, { useEffect, useState } from 'react';
import { CalendarDaysIcon, CheckCircleIcon, ArrowPathIcon } from '@heroicons/react/24/outline';

interface BookingPolicies {
  confirmationMode: 'AUTO' | 'MANUAL';
  minNoticeMinutes: number;
  slotIntervalMinutes: number;
  defaultBufferMinutes: number;
  openTime: string;
  closeTime: string;
  allowCustomerReschedule: boolean;
  allowCustomerCancel: boolean;
  changeCutoffHours: number;
  closedDays: number[];
  closedDates: string[];
  allowPayOnSite: boolean;
  depositPercent: number;
  autoAssignStaff: boolean;
  servicePlaces: string[];
  serviceAreas: { name: string; fee: number }[];
  freeAreaFeeOver: number;
}

const DEFAULT_STATE: BookingPolicies = {
  confirmationMode: 'AUTO',
  minNoticeMinutes: 60,
  slotIntervalMinutes: 30,
  defaultBufferMinutes: 0,
  openTime: '09:00',
  closeTime: '18:00',
  allowCustomerReschedule: true,
  allowCustomerCancel: true,
  changeCutoffHours: 0,
  closedDays: [],
  closedDates: [],
  allowPayOnSite: true,
  depositPercent: 50,
  autoAssignStaff: false,
  servicePlaces: ['ON_SITE', 'CUSTOMER_LOCATION', 'REMOTE'],
  serviceAreas: [],
  freeAreaFeeOver: 0,
};

const PLACES = [
  ['ON_SITE', 'At our premises'],
  ['CUSTOMER_LOCATION', 'At the customer (visits, collection)'],
  ['REMOTE', 'Online or by phone'],
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function BookingPoliciesTab({
  companyId,
  showStatus,
}: {
  companyId: string;
  showStatus: (type: 'success' | 'error', message: string) => void;
}) {
  const [policies, setPolicies] = useState<BookingPolicies>(DEFAULT_STATE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/services/policies?companyId=${encodeURIComponent(companyId)}`);
        const json = await res.json();
        if (active && res.ok && json.success && json.data) {
          setPolicies({ ...DEFAULT_STATE, ...json.data });
        }
      } catch (err) {
        console.error('Failed to load booking policies:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    if (companyId) load();
    return () => {
      active = false;
    };
  }, [companyId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/services/policies?companyId=${encodeURIComponent(companyId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(policies),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to save booking policies');
      }
      setPolicies({ ...DEFAULT_STATE, ...json.data });
      showStatus('success', 'Service booking policies updated successfully.');
    } catch (err: any) {
      showStatus('error', err?.message || 'Could not update booking policies.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-sm text-gray-500 gap-2 dark:text-gray-400">
        <ArrowPathIcon className="w-5 h-5 animate-spin" />
        Loading booking policies...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex items-start justify-between border-b border-gray-100 pb-4 dark:border-gray-800">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2 dark:text-gray-100">
            <CalendarDaysIcon className="w-6 h-6 text-[var(--primary-color)]" />
            Service Booking Policies
          </h2>
          <p className="text-sm text-gray-500 mt-1 dark:text-gray-400">
            Control confirmation rules, notice windows, slot intervals, and customer self-service permissions.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5 dark:text-gray-300">
            Confirmation Mode
          </label>
          <select
            value={policies.confirmationMode}
            onChange={(e) =>
              setPolicies((p) => ({
                ...p,
                confirmationMode: e.target.value === 'MANUAL' ? 'MANUAL' : 'AUTO',
              }))
            }
            className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] dark:border-gray-700 dark:bg-gray-900"
          >
            <option value="AUTO">Auto-Confirm Available Slots</option>
            <option value="MANUAL">Require Staff Approval (Manual)</option>
          </select>
          <p className="text-xs text-gray-500 mt-1 dark:text-gray-400">
            Walk-in POS bookings are automatically confirmed regardless of this setting.
          </p>
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5 dark:text-gray-300">
            Minimum Advance Notice (Minutes)
          </label>
          <input
            type="number"
            min={0}
            max={10080}
            step={15}
            value={policies.minNoticeMinutes}
            onChange={(e) =>
              setPolicies((p) => ({ ...p, minNoticeMinutes: Math.max(0, Number(e.target.value) || 0) }))
            }
            className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] dark:border-gray-700 dark:bg-gray-900"
          />
          <p className="text-xs text-gray-500 mt-1 dark:text-gray-400">
            Prevents last-minute online bookings inside this window (e.g. 60 = 1 hour).
          </p>
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5 dark:text-gray-300">
            Slot Interval (Minutes)
          </label>
          <select
            value={policies.slotIntervalMinutes}
            onChange={(e) =>
              setPolicies((p) => ({ ...p, slotIntervalMinutes: Number(e.target.value) || 30 }))
            }
            className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] dark:border-gray-700 dark:bg-gray-900"
          >
            {[15, 20, 30, 45, 60, 90, 120].map((mins) => (
              <option key={mins} value={mins}>
                Every {mins} minutes
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5 dark:text-gray-300">
            Default Buffer Between Appointments (Minutes)
          </label>
          <input
            type="number"
            min={0}
            max={180}
            step={5}
            value={policies.defaultBufferMinutes}
            onChange={(e) =>
              setPolicies((p) => ({ ...p, defaultBufferMinutes: Math.max(0, Number(e.target.value) || 0) }))
            }
            className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] dark:border-gray-700 dark:bg-gray-900"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5 dark:text-gray-300">
            Default Opening Time
          </label>
          <input
            type="time"
            value={policies.openTime}
            onChange={(e) => setPolicies((p) => ({ ...p, openTime: e.target.value }))}
            className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] dark:border-gray-700 dark:bg-gray-900"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5 dark:text-gray-300">
            Default Closing Time
          </label>
          <input
            type="time"
            value={policies.closeTime}
            onChange={(e) => setPolicies((p) => ({ ...p, closeTime: e.target.value }))}
            className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] dark:border-gray-700 dark:bg-gray-900"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <fieldset>
          <legend className="block text-sm font-semibold text-gray-700 mb-1.5 dark:text-gray-300">Closed every week on</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((name, day) => {
              const closed = policies.closedDays.includes(day);
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={closed}
                  onClick={() =>
                    setPolicies((p) => ({ ...p, closedDays: closed ? p.closedDays.filter((d) => d !== day) : [...p.closedDays, day] }))
                  }
                  className={`rounded-lg border px-3 py-2 text-sm font-medium ${closed ? 'bg-[var(--primary-color)] text-white border-transparent' : 'border-gray-200 text-gray-700 dark:border-gray-700 dark:text-gray-300'}`}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div>
          <label htmlFor="closed-date" className="block text-sm font-semibold text-gray-700 mb-1.5 dark:text-gray-300">Holidays and other closed dates</label>
          <input
            id="closed-date"
            type="date"
            value=""
            onChange={(e) => {
              const date = e.target.value;
              if (date) setPolicies((p) => ({ ...p, closedDates: [...new Set([...p.closedDates, date])].sort() }));
            }}
            className="w-full rounded-xl border border-gray-200 dark:border-gray-700 px-3.5 py-2.5 text-sm bg-white dark:bg-gray-900 dark:text-gray-100 dark:[color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {policies.closedDates.map((date) => (
              <button key={date} type="button" aria-label={`Open on ${date}`} onClick={() => setPolicies((p) => ({ ...p, closedDates: p.closedDates.filter((d) => d !== date) }))} className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                {date} ×
              </button>
            ))}
          </div>
        </div>
        <fieldset>
          <legend className="block text-sm font-semibold text-gray-700 mb-1.5 dark:text-gray-300">Where customers can be served</legend>
          <div className="space-y-2">
            {PLACES.map(([id, label]) => {
              const on = policies.servicePlaces.includes(id);
              return (
                <label key={id} className="flex items-center gap-2.5 text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={on && policies.servicePlaces.length === 1}
                    onChange={() => setPolicies((p) => ({ ...p, servicePlaces: on ? p.servicePlaces.filter((x) => x !== id) : [...p.servicePlaces, id] }))}
                    className="h-4 w-4 rounded accent-[var(--primary-color)]"
                  />
                  {label}
                </label>
              );
            })}
          </div>
          <p className="text-xs text-gray-500 mt-1 dark:text-gray-400">Your website and checkout offer only these.</p>
        </fieldset>
        {policies.servicePlaces.includes('CUSTOMER_LOCATION') && (
          <fieldset>
            <legend className="block text-sm font-semibold text-gray-700 mb-1.5 dark:text-gray-300">Areas you travel to, and the fee</legend>
            <div className="space-y-2">
              {policies.serviceAreas.map((a, i) => {
                const set = (change: Partial<typeof a>) => setPolicies((p) => ({ ...p, serviceAreas: p.serviceAreas.map((x, n) => (n === i ? { ...x, ...change } : x)) }));
                const box = 'rounded-xl border border-gray-200 dark:border-gray-700 px-3 py-2 text-sm bg-white dark:bg-gray-900 dark:text-gray-100';
                return (
                  <div key={i} className="flex gap-2">
                    <input aria-label={`Area ${i + 1}`} value={a.name} maxLength={60} placeholder="e.g. Kilimani" onChange={(e) => set({ name: e.target.value })} className={`min-w-0 flex-1 ${box}`} />
                    <input aria-label={`Fee for area ${i + 1}`} type="number" min={0} value={a.fee} onChange={(e) => set({ fee: Math.max(0, Number(e.target.value) || 0) })} className={`w-24 ${box}`} />
                    <button type="button" aria-label={`Remove ${a.name || `area ${i + 1}`}`} onClick={() => setPolicies((p) => ({ ...p, serviceAreas: p.serviceAreas.filter((_, n) => n !== i) }))} className="px-2 text-gray-500">×</button>
                  </div>
                );
              })}
              <button type="button" onClick={() => setPolicies((p) => ({ ...p, serviceAreas: [...p.serviceAreas, { name: '', fee: 0 }] }))} className="text-sm font-semibold underline text-gray-700 dark:text-gray-300">Add an area</button>
            </div>
            <p className="text-xs text-gray-500 mt-1 dark:text-gray-400">Customers must choose one. With no areas, you go anywhere for free. For laundry, the fee covers collection and return.</p>
            {policies.serviceAreas.length > 0 && (
              <label className="mt-3 block text-sm text-gray-700 dark:text-gray-300">No fee for orders of at least (0 = always charge)
                <input type="number" min={0} value={policies.freeAreaFeeOver} onChange={(e) => setPolicies((p) => ({ ...p, freeAreaFeeOver: Math.max(0, Number(e.target.value) || 0) }))} className="mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-700 px-3 py-2 text-sm bg-white dark:bg-gray-900 dark:text-gray-100" />
              </label>
            )}
          </fieldset>
        )}
        <div>
          <label htmlFor="change-cutoff" className="block text-sm font-semibold text-gray-700 mb-1.5 dark:text-gray-300">Customers can change a booking until (hours before)</label>
          <input id="change-cutoff" type="number" min={0} max={720} value={policies.changeCutoffHours} onChange={(e) => setPolicies((p) => ({ ...p, changeCutoffHours: Math.max(0, Number(e.target.value) || 0) }))} className="w-full rounded-xl border border-gray-200 dark:border-gray-700 px-3.5 py-2.5 text-sm bg-white dark:bg-gray-900 dark:text-gray-100 dark:[color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]" />
          <p className="text-xs text-gray-500 mt-1 dark:text-gray-400">0 lets them change it any time before it starts.</p>
        </div>
        <div>
          <label htmlFor="deposit" className="block text-sm font-semibold text-gray-700 mb-1.5 dark:text-gray-300">Deposit after a missed appointment (%)</label>
          <input id="deposit" type="number" min={1} max={100} value={policies.depositPercent} onChange={(e) => setPolicies((p) => ({ ...p, depositPercent: Math.min(100, Math.max(1, Number(e.target.value) || 1)) }))} className="w-full rounded-xl border border-gray-200 dark:border-gray-700 px-3.5 py-2.5 text-sm bg-white dark:bg-gray-900 dark:text-gray-100 dark:[color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]" />
          <p className="text-xs text-gray-500 mt-1 dark:text-gray-400">Customers who missed a visit before pay this share to book again.</p>
        </div>
      </div>

      <div className="bg-gray-50 rounded-xl p-4 space-y-3 border border-gray-100 dark:bg-gray-800/50 dark:border-gray-800">
        <label className="flex items-center justify-between cursor-pointer pb-2 border-b border-gray-200/70 dark:border-gray-700">
          <div>
            <span className="text-sm font-semibold text-gray-800 block dark:text-gray-100">Let customers pay at the appointment</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">Turn off to take payment when they book online.</span>
          </div>
          <input type="checkbox" checked={policies.allowPayOnSite} onChange={(e) => setPolicies((p) => ({ ...p, allowPayOnSite: e.target.checked }))} className="h-4 w-4 rounded accent-[var(--primary-color)]" />
        </label>

        <label className="flex items-center justify-between cursor-pointer pb-2 border-b border-gray-200/70 dark:border-gray-700">
          <div>
            <span className="text-sm font-semibold text-gray-800 block dark:text-gray-100">Assign staff automatically</span>
            <span className="text-xs text-gray-500 dark:text-gray-400">When a customer does not choose anyone, the free person with the least work that day gets the booking and is told at once.</span>
          </div>
          <input type="checkbox" checked={policies.autoAssignStaff} onChange={(e) => setPolicies((p) => ({ ...p, autoAssignStaff: e.target.checked }))} className="h-4 w-4 rounded accent-[var(--primary-color)]" />
        </label>

        <label className="flex items-center justify-between cursor-pointer">
          <div>
            <span className="text-sm font-semibold text-gray-800 block dark:text-gray-100">
              Allow Customer Self-Service Rescheduling
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Customers can pick a new open slot using their booking reference.
            </span>
          </div>
          <input
            type="checkbox"
            checked={policies.allowCustomerReschedule}
            onChange={(e) =>
              setPolicies((p) => ({ ...p, allowCustomerReschedule: e.target.checked }))
            }
            className="h-4 w-4 rounded accent-[var(--primary-color)]"
          />
        </label>

        <label className="flex items-center justify-between cursor-pointer pt-2 border-t border-gray-200/70 dark:border-gray-700">
          <div>
            <span className="text-sm font-semibold text-gray-800 block dark:text-gray-100">
              Allow Customer Self-Service Cancellation
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Customers can cancel upcoming bookings before service starts.
            </span>
          </div>
          <input
            type="checkbox"
            checked={policies.allowCustomerCancel}
            onChange={(e) =>
              setPolicies((p) => ({ ...p, allowCustomerCancel: e.target.checked }))
            }
            className="h-4 w-4 rounded accent-[var(--primary-color)]"
          />
        </label>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--primary-color)] text-white text-sm font-semibold shadow-sm hover:opacity-95 disabled:opacity-60"
        >
          {saving ? <ArrowPathIcon className="w-4 h-4 animate-spin" /> : <CheckCircleIcon className="w-4 h-4" />}
          {saving ? 'Saving...' : 'Save Booking Policies'}
        </button>
      </div>
    </form>
  );
}

