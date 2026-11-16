'use client';

import React, { useState } from 'react';
import { Cog6ToothIcon, BellIcon, CurrencyDollarIcon, ClockIcon } from '@heroicons/react/24/outline';
import toast, { Toaster } from 'react-hot-toast';

interface PropertySettings {
  checkInTime: string;
  checkOutTime: string;
  cleaningFeePercent: number;
  holdTimeoutMinutes: number;
  currency: string;
  depositRule: string;
  enforceZeroDoubleBooking: boolean;
  autoNotifyAgent: boolean;
}

interface Props {
  companyId: string;
  initialSettings: PropertySettings;
}

export default function PropertiesSettingsClient({ companyId, initialSettings }: Props) {
  const [settings, setSettings] = useState<PropertySettings>(initialSettings);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const toastId = toast.loading('Saving settings...');
    try {
      const res = await fetch(`/api/admin/properties-settings?companyId=${encodeURIComponent(companyId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settings, companyId }),
      });
      const json = await res.json();
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || 'Failed to save settings');
      }
      toast.success('Settings saved successfully!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message || 'Error saving settings', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-8 bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-100 font-sans">
      <Toaster position="top-right" />

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <h1 className="text-3xl font-black flex items-center gap-3">
            <Cog6ToothIcon className="w-8 h-8 text-indigo-600" /> Real Estate & Property Operations Settings
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Configure default lease terms, showing durations, security deposit defaults, and short-term stay hospitality policies.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="max-w-4xl space-y-6">
        <div className="bg-white dark:bg-slate-900 p-6 md:p-8 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <ClockIcon className="w-6 h-6 text-indigo-600" />
            <div>
              <h3 className="font-bold text-lg text-slate-900 dark:text-white">Short-Term Stay Times & Policies</h3>
              <p className="text-xs text-slate-400">Manage check-in and checkout rules enforcing adjacent date protection.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">Standard Check-in Time</label>
              <input
                type="time"
                value={settings.checkInTime}
                onChange={(e) => setSettings({ ...settings, checkInTime: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">Standard Checkout Time</label>
              <input
                type="time"
                value={settings.checkOutTime}
                onChange={(e) => setSettings({ ...settings, checkOutTime: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">Default Cleaning Fee Ratio (%)</label>
              <input
                type="number"
                value={settings.cleaningFeePercent}
                onChange={(e) => setSettings({ ...settings, cleaningFeePercent: Number(e.target.value) })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">Hold Expiration Timeout (Minutes)</label>
              <input
                type="number"
                value={settings.holdTimeoutMinutes}
                onChange={(e) => setSettings({ ...settings, holdTimeoutMinutes: Number(e.target.value) })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-sm"
              />
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 md:p-8 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <CurrencyDollarIcon className="w-6 h-6 text-emerald-600" />
            <div>
              <h3 className="font-bold text-lg text-slate-900 dark:text-white">Lease Agreements & Deposits</h3>
              <p className="text-xs text-slate-400">Security deposit and rent invoicing cadence.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">Operating Currency</label>
              <select
                value={settings.currency}
                onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-sm"
              >
                <option value="KES">Kenyan Shilling (KES)</option>
                <option value="USD">US Dollar (USD)</option>
                <option value="EUR">Euro (EUR)</option>
                <option value="GBP">British Pound (GBP)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">Security Deposit Rule</label>
              <select
                value={settings.depositRule}
                onChange={(e) => setSettings({ ...settings, depositRule: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-sm"
              >
                <option value="1month">1 Month Rent</option>
                <option value="2months">2 Months Rent</option>
                <option value="fixed">Fixed Deposit Fee</option>
              </select>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 md:p-8 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <BellIcon className="w-6 h-6 text-amber-500" />
            <div>
              <h3 className="font-bold text-lg text-slate-900 dark:text-white">Showing & Inquiries Workflow</h3>
              <p className="text-xs text-slate-400">Tour time slots and agent assignment automation.</p>
            </div>
          </div>

          <div className="space-y-4">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enforceZeroDoubleBooking}
                onChange={(e) => setSettings({ ...settings, enforceZeroDoubleBooking: e.target.checked })}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
                Enforce Zero-Double-Booking Protection for Agent Showing Calendars
              </span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoNotifyAgent}
                onChange={(e) => setSettings({ ...settings, autoNotifyAgent: e.target.checked })}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
                Automatically notify assigned agent via WhatsApp and email on new showing request
              </span>
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-sm shadow-sm transition-colors"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
