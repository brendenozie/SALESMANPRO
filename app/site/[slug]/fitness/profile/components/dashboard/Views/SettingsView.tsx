'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { formatDate } from '@/components/site/fitness/ui';
import { UserIcon, CreditCardIcon } from '@heroicons/react/24/outline';

interface SettingsViewProps {
  user?: { id: string; name: string | null; email: string; avatar: string | null; phone?: string | null } | null;
  slug?: string;
  memberships?: any[];
  onSaved?: () => void;
}

export default function SettingsView({ user, slug = 'fitness', memberships = [], onSaved }: SettingsViewProps) {
  const [section, setSection] = useState<'profile' | 'billing'>('profile');
  const [name, setName] = useState(user?.name || '');
  const [email] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/site/${slug}/me/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || err.message || 'Failed to update profile');
        return;
      }
      toast.success('Profile updated');
      onSaved?.();
    } catch {
      toast.error('Network error saving profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pb-10">
      <div className="px-8 mb-8 max-w-7xl mx-auto">
        <h1 className="text-2xl font-black uppercase italic text-gray-900 dark:text-white tracking-tight">Settings</h1>
        <p className="text-gray-500 dark:text-neutral-300 mt-2 font-medium">Manage your account preferences and membership billing.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-3 space-y-2">
          <button
            onClick={() => setSection('profile')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold transition-all ${
              section === 'profile' ? 'bg-white dark:bg-neutral-900 shadow-sm border border-gray-100 dark:border-neutral-800 text-emerald-600 dark:text-emerald-300' : 'text-gray-500 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-neutral-800'
            }`}
          >
            <UserIcon className="w-5 h-5" />
            Profile
          </button>
          <button
            onClick={() => setSection('billing')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold transition-all ${
              section === 'billing' ? 'bg-white dark:bg-neutral-900 shadow-sm border border-gray-100 dark:border-neutral-800 text-emerald-600 dark:text-emerald-300' : 'text-gray-500 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-neutral-800'
            }`}
          >
            <CreditCardIcon className="w-5 h-5" />
            Memberships & Billing
          </button>
        </div>

        <div className="md:col-span-9 space-y-6">
          {section === 'profile' ? (
            <form onSubmit={handleSave} className="bg-white dark:bg-neutral-900 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-neutral-800">
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">Profile Information</h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2 md:col-span-2">
                  <label className="text-sm font-bold text-gray-700 dark:text-neutral-200">Full Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full bg-gray-50 dark:bg-neutral-950 border border-gray-200 dark:border-neutral-700 rounded-xl px-4 py-3 text-sm font-medium focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all outline-none"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label htmlFor="member-phone" className="text-sm font-bold">Phone, for messages and M-Pesa renewals</label>
                  <input id="member-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-medium outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-950" />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="text-sm font-bold text-gray-700 dark:text-neutral-200">Email Address</label>
                  <input
                    type="email"
                    value={email}
                    disabled
                    className="w-full bg-gray-100 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 rounded-xl px-4 py-3 text-sm font-medium text-gray-500 dark:text-neutral-300"
                  />
                </div>
              </div>

              <div className="mt-8 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-emerald-600 text-white px-8 py-3 rounded-xl font-bold text-sm hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-500/30"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-white dark:bg-neutral-900 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-neutral-800 space-y-4">
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white">Membership History</h3>
              {memberships.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-neutral-300">No memberships found for your account.</p>
              ) : (
                <div className="divide-y divide-gray-100 dark:divide-neutral-800">
                  {memberships.map((m) => (
                    <div key={m.id} className="py-4 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-gray-900 dark:text-white">{m.plan?.name || 'Membership'}</p>
                        <p className="text-xs text-gray-500 dark:text-neutral-300">
                          {formatDate(m.startDate)} → {formatDate(m.endDate)}
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-200">
                        {m.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
