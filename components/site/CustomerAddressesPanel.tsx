'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import { MapPinIcon, PlusIcon, TrashIcon, CheckCircleIcon } from '@heroicons/react/24/outline';

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error('Failed to load addresses');
    return r.json();
  });

export default function CustomerAddressesPanel() {
  const { data: addresses, error, isLoading, mutate } = useSWR('/api/site/addresses', fetcher);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    label: 'Home',
    street: '',
    city: '',
    postal: '',
    country: 'Kenya',
    isDefault: false,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.street.trim() || !form.city.trim()) {
      setFormError('Street and city are required.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const res = await fetch('/api/site/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: form.label.trim() || 'Home',
          street: form.street.trim(),
          city: form.city.trim(),
          postal: form.postal.trim(),
          country: form.country.trim() || 'Kenya',
          isDefault: form.isDefault,
        }),
      });
      if (!res.ok) throw new Error('Could not save address');
      setForm({ label: 'Home', street: '', city: '', postal: '', country: 'Kenya', isDefault: false });
      setShowForm(false);
      await mutate();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save address.');
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (addr: any) => {
    await fetch('/api/site/addresses', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...addr, isDefault: true }),
    });
    await mutate();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/site/addresses?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await mutate();
  };

  const list = Array.isArray(addresses) ? addresses : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Your Delivery Addresses</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage your saved delivery locations ({list.length} saved).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 transition"
        >
          <PlusIcon className="w-4 h-4" />
          {showForm ? 'Cancel' : 'Add New Address'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="p-6 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4 shadow-sm"
        >
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">New Delivery Address</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Label</label>
              <input
                type="text"
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="Home, Office..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Street / Estate *</label>
              <input
                type="text"
                required
                value={form.street}
                onChange={(e) => setForm({ ...form, street: e.target.value })}
                placeholder="e.g. Kilimani Road, Apt 4B"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">City / Town *</label>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="e.g. Nairobi"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Postal Code</label>
              <input
                type="text"
                value={form.postal}
                onChange={(e) => setForm({ ...form, postal: e.target.value })}
                placeholder="00100"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              className="rounded border-slate-300"
            />
            Set as default delivery address
          </label>
          {formError && <p className="text-sm text-rose-600">{formError}</p>}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Address'}
            </button>
          </div>
        </form>
      )}

      {isLoading && <p className="text-slate-500">Loading addresses...</p>}
      {error && <p className="text-sm text-slate-500">Sign in to manage your saved delivery addresses.</p>}
      {!isLoading && !error && list.length === 0 && (
        <p className="text-slate-600 dark:text-slate-400 p-8 bg-white dark:bg-slate-800 rounded-xl shadow-sm">
          You haven&apos;t added any addresses yet.
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {list.map((addr: any) => (
          <div
            key={addr.id}
            className={`p-6 rounded-2xl border-2 transition-all relative ${
              addr.isDefault
                ? 'border-indigo-500 bg-indigo-50/10 dark:bg-indigo-950/20'
                : 'border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800'
            }`}
          >
            {addr.isDefault && (
              <span className="absolute top-4 right-4 text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-700 px-2 py-1 rounded-full inline-flex items-center gap-1">
                <CheckCircleIcon className="w-3.5 h-3.5" /> Default
              </span>
            )}
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-slate-100 dark:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300">
                <MapPinIcon className="w-5 h-5" />
              </div>
              <span className="font-bold text-slate-800 dark:text-white">{addr.label || 'Address'}</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed mb-5">
              {addr.street}
              <br />
              {addr.city}
              {addr.postal ? `, ${addr.postal}` : ''}
              {addr.country ? ` — ${addr.country}` : ''}
            </p>
            <div className="flex gap-4">
              {!addr.isDefault && (
                <>
                  <button
                    type="button"
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                    onClick={() => handleSetDefault(addr)}
                  >
                    Set Default
                  </button>
                  <button
                    type="button"
                    className="text-xs font-semibold text-rose-600 hover:underline inline-flex items-center gap-1"
                    onClick={() => handleDelete(addr.id)}
                  >
                    <TrashIcon className="w-3.5 h-3.5" /> Remove
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
