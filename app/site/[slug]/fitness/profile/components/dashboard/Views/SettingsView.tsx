'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { UserIcon, CreditCardIcon } from '@heroicons/react/24/outline';

interface SettingsViewProps {
  user?: { id: string; name: string | null; email: string; avatar: string | null } | null;
  slug?: string;
  memberships?: any[];
  onSaved?: () => void;
}

export default function SettingsView({ user, slug = 'fitness', memberships = [], onSaved }: SettingsViewProps) {
  const [section, setSection] = useState<'profile' | 'billing'>('profile');
  const [name, setName] = useState(user?.name || '');
  const [email] = useState(user?.email || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/site/${slug}/me/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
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
      <div className="pt-10 px-8 mb-8 max-w-7xl mx-auto">
        <h1 className="text-4xl font-extrabold text-gray-900 tracking-tight">Settings</h1>
        <p className="text-gray-500 mt-2 font-medium">Manage your account preferences and membership billing.</p>
      </div>

      <div className="max-w-7xl mx-auto px-8 grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-3 space-y-2">
          <button
            onClick={() => setSection('profile')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold transition-all ${
              section === 'profile' ? 'bg-white shadow-sm border border-gray-100 text-emerald-600' : 'text-gray-500 hover:bg-gray-100'
            }`}
          >
            <UserIcon className="w-5 h-5" />
            Profile
          </button>
          <button
            onClick={() => setSection('billing')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold transition-all ${
              section === 'billing' ? 'bg-white shadow-sm border border-gray-100 text-emerald-600' : 'text-gray-500 hover:bg-gray-100'
            }`}
          >
            <CreditCardIcon className="w-5 h-5" />
            Memberships & Billing
          </button>
        </div>

        <div className="md:col-span-9 space-y-6">
          {section === 'profile' ? (
            <form onSubmit={handleSave} className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
              <h3 className="text-2xl font-bold text-gray-900 mb-6">Profile Information</h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2 md:col-span-2">
                  <label className="text-sm font-bold text-gray-700">Full Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all outline-none"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <label className="text-sm font-bold text-gray-700">Email Address</label>
                  <input
                    type="email"
                    value={email}
                    disabled
                    className="w-full bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium text-gray-500"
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
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100 space-y-4">
              <h3 className="text-2xl font-bold text-gray-900">Membership History</h3>
              {memberships.length === 0 ? (
                <p className="text-sm text-gray-500">No memberships found for your account.</p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {memberships.map((m) => (
                    <div key={m.id} className="py-4 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-gray-900">{m.plan?.name || 'Membership'}</p>
                        <p className="text-xs text-gray-500">
                          {new Date(m.startDate).toLocaleDateString()} → {new Date(m.endDate).toLocaleDateString()}
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">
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
