'use client';

import React, { useEffect, useState } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import AddressInput, { type PickedAddress } from '@/components/site/shared/AddressInput';
import { money } from '@/lib/logistics/shipmentView';

const field = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white';
const label = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300';

/** A booking taken by phone or at the counter. Uses the website's rates, or a price agreed with the customer. */
export default function NewShipmentForm({ slug, currency, services, onClose, onCreated }: {
  slug: string; currency: string; services: Array<{ id: string; name: string }>; onClose: () => void; onCreated: (id: string) => void;
}) {
  const [from, setFrom] = useState<PickedAddress>({ address: '', placeKey: '' });
  const [to, setTo] = useState<PickedAddress>({ address: '', placeKey: '' });
  const [f, setF] = useState<Record<string, string>>({ serviceType: services[0]?.id || 'STANDARD', weightKg: '1', paymentMethod: 'CASH_ON_DELIVERY' });
  const [price, setPrice] = useState<{ total: number | null; message: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const body = () => ({
    serviceType: f.serviceType, paymentMethod: f.paymentMethod, idempotencyKey: key, agreedPrice: f.agreedPrice || undefined,
    customer: { name: f.name, phone: f.phone, email: f.email },
    pickup: { ...from, contactName: f.senderName, contactPhone: f.senderPhone },
    dropoff: { ...to, contactName: f.recipientName, contactPhone: f.recipientPhone, notes: f.instructions, scheduledAt: f.date },
    packageInfo: { description: f.description, weightKg: Number(f.weightKg), declaredValue: Number(f.value) || 0, quantity: Number(f.quantity) || 1 },
  });

  useEffect(() => {
    if (!from.address || !to.address) { setPrice(null); return; }
    const t = setTimeout(async () => {
      const res = await fetch('/api/logistics/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body(), companySlug: slug }) }).catch(() => null);
      const json = await res?.json().catch(() => null);
      setPrice(json?.success ? { total: json.quote?.total ?? null, message: json.quote ? null : 'Choose both addresses from the suggestions, or enter the price you agreed.' } : { total: null, message: json?.error || null });
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, f.weightKg, f.serviceType, f.value]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError(null);
    try {
      const res = await fetch('/api/admin/shipments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body()) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.message || 'The shipment could not be saved');
      onCreated(json.data.id);
    } catch (err: any) {
      setError(err.message); setSaving(false);
    }
  };
  const input = (k: string, name: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><label className={label} htmlFor={`ns-${k}`}>{name}</label><input id={`ns-${k}`} value={f[k] || ''} onChange={set(k)} className={field} {...extra} /></div>
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50" role="dialog" aria-modal="true" aria-label="New shipment">
      <form onSubmit={submit} className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl dark:bg-slate-900">
        <header className="flex items-center justify-between border-b border-slate-200 p-5 dark:border-slate-800">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">New shipment</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"><XMarkIcon className="h-5 w-5" /></button>
        </header>
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {input('name', 'Customer name', { required: true })}
            {input('phone', 'Customer phone', { type: 'tel', placeholder: '0712 345 678' })}
            <div className="sm:col-span-2">{input('email', 'Customer email', { type: 'email' })}</div>
          </div>
          <div className="grid gap-3 border-t border-slate-200 pt-5 dark:border-slate-800 sm:grid-cols-2">
            <div className="sm:col-span-2"><label className={label} htmlFor="ns-from">Pick up from</label><AddressInput id="ns-from" slug={slug} value={from} onChange={setFrom} required className={field} placeholder="Building, street, area" /></div>
            {input('senderName', 'Contact at pickup')}{input('senderPhone', 'Phone at pickup', { type: 'tel' })}
            <div className="sm:col-span-2"><label className={label} htmlFor="ns-to">Deliver to</label><AddressInput id="ns-to" slug={slug} value={to} onChange={setTo} required className={field} placeholder="Building, street, area" /></div>
            {input('recipientName', 'Recipient')}{input('recipientPhone', 'Recipient phone', { type: 'tel' })}
            <div className="sm:col-span-2">{input('instructions', 'Delivery instructions')}</div>
          </div>
          <div className="grid gap-3 border-t border-slate-200 pt-5 dark:border-slate-800 sm:grid-cols-2">
            <div><label className={label} htmlFor="ns-service">Service</label><select id="ns-service" value={f.serviceType} onChange={set('serviceType')} className={field}>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            {input('date', 'Planned date', { type: 'date', min: new Date().toISOString().slice(0, 10) })}
            {input('description', 'What is it?')}{input('weightKg', 'Weight in kg', { type: 'number', min: 0.1, step: 'any', required: true })}
            {input('quantity', 'Pieces', { type: 'number', min: 1 })}{input('value', `Value of the goods (${currency})`, { type: 'number', min: 0 })}
          </div>
          <div className="grid gap-3 border-t border-slate-200 pt-5 dark:border-slate-800 sm:grid-cols-2">
            {input('agreedPrice', `Agreed price in ${currency} (optional)`, { type: 'number', min: 0, step: 'any' })}
            <div><label className={label} htmlFor="ns-pay">Payment</label><select id="ns-pay" value={f.paymentMethod} onChange={set('paymentMethod')} className={field}><option value="CASH_ON_DELIVERY">On delivery</option><option value="ONLINE">Before delivery, online</option></select></div>
            <p className="text-sm text-slate-700 dark:text-slate-200 sm:col-span-2" aria-live="polite">{f.agreedPrice ? `Price: ${money(f.agreedPrice, currency)}` : price?.total != null ? `Price from your rates: ${money(price.total, currency)}` : price?.message || ''}</p>
          </div>
        </div>
        <footer className="border-t border-slate-200 p-5 dark:border-slate-800">
          {error && <p role="alert" className="mb-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
          <button disabled={saving} className="w-full rounded-xl bg-sky-600 py-3 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50">{saving ? 'Saving…' : 'Save shipment'}</button>
        </footer>
      </form>
    </div>
  );
}
