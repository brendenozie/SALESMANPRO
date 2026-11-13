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
};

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
      <div className="flex items-center justify-center py-16 text-sm text-gray-500 gap-2">
        <ArrowPathIcon className="w-5 h-5 animate-spin" />
        Loading booking policies...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex items-start justify-between border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <CalendarDaysIcon className="w-6 h-6 text-[var(--primary-color)]" />
            Service Booking Policies
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Control confirmation rules, notice windows, slot intervals, and customer self-service permissions.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">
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
            className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          >
            <option value="AUTO">Auto-Confirm Available Slots</option>
            <option value="MANUAL">Require Staff Approval (Manual)</option>
          </select>
          <p className="text-xs text-gray-500 mt-1">
            Walk-in POS bookings are automatically confirmed regardless of this setting.
          </p>
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">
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
            className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          />
          <p className="text-xs text-gray-500 mt-1">
            Prevents last-minute online bookings inside this window (e.g. 60 = 1 hour).
          </p>
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">
            Slot Interval (Minutes)
          </label>
          <select
            value={policies.slotIntervalMinutes}
            onChange={(e) =>
              setPolicies((p) => ({ ...p, slotIntervalMinutes: Number(e.target.value) || 30 }))
            }
            className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          >
            {[15, 20, 30, 45, 60, 90, 120].map((mins) => (
              <option key={mins} value={mins}>
                Every {mins} minutes
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">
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
            className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">
            Default Opening Time
          </label>
          <input
            type="time"
            value={policies.openTime}
            onChange={(e) => setPolicies((p) => ({ ...p, openTime: e.target.value }))}
            className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">
            Default Closing Time
          </label>
          <input
            type="time"
            value={policies.closeTime}
            onChange={(e) => setPolicies((p) => ({ ...p, closeTime: e.target.value }))}
            className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          />
        </div>
      </div>

      <div className="bg-gray-50 rounded-xl p-4 space-y-3 border border-gray-100">
        <label className="flex items-center justify-between cursor-pointer">
          <div>
            <span className="text-sm font-semibold text-gray-800 block">
              Allow Customer Self-Service Rescheduling
            </span>
            <span className="text-xs text-gray-500">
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

        <label className="flex items-center justify-between cursor-pointer pt-2 border-t border-gray-200/70">
          <div>
            <span className="text-sm font-semibold text-gray-800 block">
              Allow Customer Self-Service Cancellation
            </span>
            <span className="text-xs text-gray-500">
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

