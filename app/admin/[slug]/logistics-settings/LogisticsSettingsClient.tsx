'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { calculateDeliveryQuote, type LogisticsRates } from '@/lib/logistics-pricing';
import { isMovingService, type LogisticsSettings } from '@/lib/logistics/settings';
import { money } from '@/lib/logistics/shipmentView';

const field = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white';
const label = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300';
const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6';

const RATE_GROUPS: Array<{ title: string; note?: string; rates: Array<[keyof LogisticsRates, string]> }> = [
  { title: 'Parcels', note: 'The distance and weight rates apply beyond what the base charge includes.', rates: [['baseFee', 'Base charge'], ['documentFee', 'Documents, at most'], ['includedKm', 'Kilometres included'], ['perKmRate', 'Each extra kilometre'], ['includedKg', 'Kilograms included'], ['perKgRate', 'Each extra kilogram']] },
  { title: 'Larger vehicles', note: 'Used when the size or weight needs one.', rates: [['vanBaseFee', 'Van, base charge'], ['vanPerKm', 'Van, each kilometre'], ['truckBaseFee', 'Truck, base charge'], ['truckPerKm', 'Truck, each kilometre'], ['heavyBaseFee', 'Heavy truck, base charge'], ['heavyPerKm', 'Heavy truck, each kilometre']] },
  { title: 'Extras', rates: [['fragileFee', 'Fragile handling'], ['coldChainFee', 'Cold chain'], ['insurancePercent', 'Insurance, % of declared value'], ['insuranceMinimum', 'Insurance, at least']] },
  { title: 'Moving', rates: [['movingBaseFee', 'Base charge, truck'], ['movingHeavyBaseFee', 'Base charge, heavy truck'], ['movingPerRoom', 'Each room'], ['movingCrewMember', 'Each crew member'], ['packingPerRoom', 'Packing, each room'], ['assemblyFee', 'Furniture assembly'], ['stairsPerFloor', 'Each floor without a lift'], ['heavyItemFee', 'Each heavy item'], ['storagePerDay', 'Storage, each day']] },
];

export default function LogisticsSettingsClient({ slug, canManage }: { slug: string; canManage: boolean }) {
  const [s, setS] = useState<LogisticsSettings | null>(null);
  const [meta, setMeta] = useState<{ saved: boolean; currency: string; online: string[] }>({ saved: true, currency: 'KES', online: [] });
  const [areas, setAreas] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [trial, setTrial] = useState({ km: '10', kg: '5', service: 'STANDARD' });

  const apply = (data: any) => {
    setS(data.settings);
    setAreas(Object.fromEntries(data.settings.zones.map((z: any) => [z.id, z.areas.join(', ')])));
    setMeta({ saved: data.saved, currency: data.currency, online: data.online });
    setDirty(false);
  };
  useEffect(() => {
    fetch('/api/admin/logistics-settings', { cache: 'no-store' }).then((r) => r.json()).then((j) => (j.success ? apply(j.data) : setError(j.message || 'These settings could not be loaded'))).catch(() => setError('These settings could not be loaded. Check your connection.'));
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = (next: Partial<LogisticsSettings>) => { setS((x) => (x ? { ...x, ...next } : x)); setDirty(true); setNotice(null); };
  const example = useMemo(() => {
    if (!s) return null;
    const service = s.services.find((x) => x.id === trial.service) || s.services[0];
    return calculateDeliveryQuote({ pickupAddress: 'A', deliveryAddress: 'B', distanceKm: Number(trial.km) || 1, weightKg: Number(trial.kg) || 1, serviceType: service.id, currency: meta.currency, configOverride: { ...s.rates, serviceMultiplier: service.multiplier } });
  }, [s, trial, meta.currency]);

  const save = async () => {
    if (!s) return;
    setSaving(true); setError(null); setNotice(null);
    try {
      const body = { ...s, zones: s.zones.map((z) => ({ ...z, areas: (areas[z.id] || '').split(/[,\n]/).map((a) => a.trim()).filter(Boolean) })) };
      const res = await fetch('/api/admin/logistics-settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.message || json.error || 'Your changes could not be saved');
      apply(json.data);
      setNotice(json.message);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (!s) return <div className="min-h-screen bg-slate-50 p-8 text-sm text-slate-600 dark:bg-slate-950 dark:text-slate-300">{error || 'Loading…'}</div>;
  const service = (i: number, next: object) => change({ services: s.services.map((x, n) => (n === i ? { ...x, ...next } : x)) });
  const zone = (id: string, next: object) => change({ zones: s.zones.map((z) => (z.id === id ? { ...z, ...next } : z)) });
  const num = (v: string) => (v === '' ? ('' as unknown as number) : Number(v));

  return (
    <div className="min-h-screen bg-slate-50 p-4 pb-28 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:p-6 sm:pb-28 lg:p-8 lg:pb-28">
      <fieldset disabled={!canManage} className="mx-auto max-w-5xl space-y-6">
        <header>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Services and rates</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">What customers can book on your website, and what they are charged. Bookings already made keep their price. <Link href={`/admin/${slug}/logistics-shipments`} className="font-semibold text-sky-700 underline dark:text-sky-400">See shipments</Link></p>
        </header>
        {!meta.saved && <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">You are using starting prices. Check them and save, because your website charges them now.</p>}

        <section className={card}>
          <h2 className="text-lg font-bold">Services</h2>
          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {s.services.map((x, i) => (
              <div key={x.id} className="py-4">
                <label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={x.enabled} onChange={(e) => service(i, { enabled: e.target.checked })} className="h-4 w-4 rounded border-slate-400 text-sky-600" />{x.name || x.id}</label>
                {x.enabled && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-4">
                    <div><label className={label} htmlFor={`n-${x.id}`}>Name</label><input id={`n-${x.id}`} value={x.name} maxLength={80} onChange={(e) => service(i, { name: e.target.value })} className={field} /></div>
                    <div><label className={label} htmlFor={`t-${x.id}`}>Timing shown</label><input id={`t-${x.id}`} value={x.timing} maxLength={80} placeholder="Next day" onChange={(e) => service(i, { timing: e.target.value })} className={field} /></div>
                    <div><label className={label} htmlFor={`m-${x.id}`}>Price multiplier</label><input id={`m-${x.id}`} type="number" min="0.1" step="0.05" value={x.multiplier} onChange={(e) => service(i, { multiplier: num(e.target.value) })} className={field} /></div>
                    <div className="sm:col-span-4"><label className={label} htmlFor={`d-${x.id}`}>Description</label><input id={`d-${x.id}`} value={x.description} maxLength={400} onChange={(e) => service(i, { description: e.target.value })} className={field} /></div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className={card}>
          <h2 className="text-lg font-bold">Zones</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Places you deliver to, shown on your website. A zone with a price replaces the base and distance charges for deliveries into it.</p>
          <div className="mt-4 space-y-4">
            {s.zones.map((z) => (
              <div key={z.id} className="grid gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800 sm:grid-cols-[1fr_1fr_1fr_auto]">
                <div><label className={label} htmlFor={`zn-${z.id}`}>Name</label><input id={`zn-${z.id}`} value={z.name} onChange={(e) => zone(z.id, { name: e.target.value })} className={field} /></div>
                <div><label className={label} htmlFor={`zf-${z.id}`}>Price ({meta.currency}), optional</label><input id={`zf-${z.id}`} type="number" min="0" step="any" value={z.fee ?? ''} placeholder="Use distance rates" onChange={(e) => zone(z.id, { fee: e.target.value === '' ? null : Number(e.target.value) })} className={field} /></div>
                <div><label className={label} htmlFor={`zt-${z.id}`}>Timing shown</label><input id={`zt-${z.id}`} value={z.timing} placeholder="Same day" onChange={(e) => zone(z.id, { timing: e.target.value })} className={field} /></div>
                <button type="button" aria-label={`Remove ${z.name || 'zone'}`} onClick={() => change({ zones: s.zones.filter((x) => x.id !== z.id) })} className="self-end rounded-xl p-2.5 text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"><TrashIcon className="h-5 w-5" /></button>
                <div className="sm:col-span-4"><label className={label} htmlFor={`za-${z.id}`}>Areas, separated by commas</label><textarea id={`za-${z.id}`} rows={2} value={areas[z.id] || ''} placeholder="Westlands, Kilimani, Upper Hill" onChange={(e) => { setAreas({ ...areas, [z.id]: e.target.value }); setDirty(true); }} className={field} /></div>
              </div>
            ))}
            <button type="button" onClick={() => change({ zones: [...s.zones, { id: `zone-${Date.now().toString(36)}`, name: '', areas: [], fee: null, timing: '' }] })} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><PlusIcon className="h-4 w-4" /> Add a zone</button>
          </div>
        </section>

        <section className={card}>
          <h2 className="text-lg font-bold">Rates in {meta.currency}</h2>
          {RATE_GROUPS.map((g) => (
            <div key={g.title} className="mt-5">
              <h3 className="text-sm font-semibold">{g.title}</h3>
              {g.note && <p className="text-xs text-slate-600 dark:text-slate-300">{g.note}</p>}
              <div className="mt-2 grid gap-3 sm:grid-cols-3">
                {g.rates.map(([key, name]) => <div key={key}><label className={label} htmlFor={`r-${key}`}>{name}</label><input id={`r-${key}`} type="number" min="0" step="any" value={s.rates[key]} onChange={(e) => change({ rates: { ...s.rates, [key]: num(e.target.value) } })} className={field} /></div>)}
              </div>
            </div>
          ))}
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div><label className={label} htmlFor="r-tax">Tax, %</label><input id="r-tax" type="number" min="0" max="100" step="any" value={Math.round(Number(s.rates.taxRate) * 10000) / 100} onChange={(e) => change({ rates: { ...s.rates, taxRate: Number(e.target.value) / 100 } })} className={field} /></div>
            <div><label className={label} htmlFor="r-max">Longest trip priced automatically, km</label><input id="r-max" type="number" min="0" value={s.maxDistanceKm} onChange={(e) => change({ maxDistanceKm: num(e.target.value) })} className={field} /><p className="mt-1 text-xs text-slate-600 dark:text-slate-300">0 means no limit. Longer trips come to you for a price.</p></div>
          </div>
          {example && (
            <div className="mt-6 rounded-xl bg-slate-100 p-4 dark:bg-slate-800">
              <p className="text-sm font-semibold">Try your rates</p>
              <div className="mt-2 flex flex-wrap items-end gap-3">
                <div className="w-24"><label className={label} htmlFor="try-km">Km</label><input id="try-km" type="number" min="1" value={trial.km} onChange={(e) => setTrial({ ...trial, km: e.target.value })} className={field} /></div>
                <div className="w-24"><label className={label} htmlFor="try-kg">Kg</label><input id="try-kg" type="number" min="1" value={trial.kg} onChange={(e) => setTrial({ ...trial, kg: e.target.value })} className={field} /></div>
                <div className="w-48"><label className={label} htmlFor="try-s">Service</label><select id="try-s" value={trial.service} onChange={(e) => setTrial({ ...trial, service: e.target.value })} className={field}>{s.services.filter((x) => x.enabled && !isMovingService(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
                <p className="pb-1.5 text-lg font-bold tabular-nums">{money(example.total, meta.currency)}<span className="ml-2 text-xs font-normal text-slate-600 dark:text-slate-300">tax included</span></p>
              </div>
            </div>
          )}
        </section>

        <section className={card}>
          <h2 className="text-lg font-bold">Booking and payment</h2>
          <div className="mt-4 space-y-3 text-sm">
            {([['autoConfirm', 'Confirm a booking at once when it has a price', 'When off, you approve each booking first.'], ['acceptPayOnDelivery', 'Customers may pay on delivery', 'The driver records what they receive.'], ['acceptOnlinePayment', 'Customers may pay online', meta.online.length ? `Ready: ${meta.online.map((m) => (m === 'MPESA' ? 'M-Pesa' : 'card')).join(' and ')}.` : 'No online payment account is ready yet. Set one up in payment settings.']] as const).map(([key, name, note]) => (
              <label key={key} className="flex items-start gap-3"><input type="checkbox" checked={s[key]} onChange={(e) => change({ [key]: e.target.checked })} className="mt-0.5 h-4 w-4 rounded border-slate-400 text-sky-600" /><span><span className="font-semibold">{name}</span><span className="block text-slate-600 dark:text-slate-300">{note}</span></span></label>
            ))}
          </div>
        </section>

        {canManage && (
          <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-700 dark:bg-slate-900">
            <p aria-live="polite" className={`text-sm ${error ? 'text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-slate-300'}`}>{error || notice || (dirty ? 'You have unsaved changes.' : 'Everything is saved.')}</p>
            <button type="button" onClick={save} disabled={saving || (!dirty && meta.saved)} className="rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
          </div>
        )}
      </fieldset>
    </div>
  );
}
