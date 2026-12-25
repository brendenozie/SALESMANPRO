'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { ArrowLeftIcon, ArrowRightIcon, CheckCircleIcon } from '@heroicons/react/24/outline';
import AddressInput, { type PickedAddress } from '@/components/site/shared/AddressInput';
import { useLogisticsInfo } from '@/components/site/layouts/DeliveryLayout/logisticsSite';
import { useStoreUrl } from '@/components/site/services/useServiceBooking';
import { card, field, label, LogisticsPage, Problem, quiet, solid, useBrand, Words } from '@/components/site/logistics/ui';
import { money } from '@/lib/logistics/shipmentView';

type Price = { quote: any | null; currency: string; lines: Array<{ label: string; amount: number }>; message: string | null; zone: { name: string; timing: string } | null };
const STEPS = ['Addresses', 'What you send', 'Your details'];
const PACKAGES = [['document', 'Documents'], ['small', 'Small parcel'], ['medium', 'Medium parcel'], ['large', 'Large parcel (needs a van)'], ['bulk', 'Bulk goods (needs a truck)']] as const;

function BookingPage() {
  const { slug, primary, store } = useBrand();
  const storeUrl = useStoreUrl();
  const query = useSearchParams();
  const { data: session } = useSession();
  const info = useLogisticsInfo();
  const top = useRef<HTMLDivElement>(null);

  const [step, setStep] = useState(1);
  const [from, setFrom] = useState<PickedAddress>({ address: '', placeKey: '' });
  const [to, setTo] = useState<PickedAddress>({ address: '', placeKey: '' });
  const [service, setService] = useState((query.get('service') || '').toUpperCase());
  const [f, setF] = useState<Record<string, string>>({ weightKg: '', packageType: 'medium', quantity: '1' });
  const [flags, setFlags] = useState({ isFragile: false, requiresColdChain: false, isInsured: false });
  const [move, setMove] = useState({ propertyType: 'APARTMENT', roomsCount: '2', crewSize: '3', originFloor: '0', destinationFloor: '0', originHasElevator: false, destinationHasElevator: false, packingService: false, assemblyService: false, heavyItemsCount: '0', storageDays: '0', accessNotes: '', list: '' });
  const [pay, setPay] = useState<'CASH_ON_DELIVERY' | 'ONLINE' | ''>('');
  const [price, setPrice] = useState<Price | null>(null);
  const [pricing, setPricing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<any | null>(null);
  const [key] = useState(() => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Math.random()).slice(2)));
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    try {
      const draft = JSON.parse(sessionStorage.getItem('logistics-draft') || 'null');
      if (draft?.from) { setFrom(draft.from); setTo(draft.to); setF((x) => ({ ...x, weightKg: String(draft.weightKg || '') })); }
      sessionStorage.removeItem('logistics-draft');
    } catch { /* Start with an empty form. */ }
    // Older links carry the addresses.
    if (query.get('pickup')) setFrom({ address: query.get('pickup')!, placeKey: '' });
    if (query.get('dropoff')) setTo({ address: query.get('dropoff')!, placeKey: '' });
    if (query.get('weight')) setF((x) => ({ ...x, weightKg: query.get('weight')! }));
  }, [query]);
  useEffect(() => { if (session?.user) setF((x) => ({ ...x, name: x.name ?? session.user?.name ?? '', email: x.email ?? session.user?.email ?? '' })); }, [session]);
  useEffect(() => {
    if (!info) return;
    if (!info.services.some((s) => s.id === service)) setService(info.services[0]?.id || '');
    setPay((p) => p || (info.payment.onDelivery ? 'CASH_ON_DELIVERY' : info.payment.online.length ? 'ONLINE' : ''));
  }, [info, service]);

  const [saved, setSaved] = useState<Array<{ id: string; name: string; address: string }>>([]);
  useEffect(() => {
    if (!session?.user) return;
    fetch('/api/site/addresses').then((r) => (r.ok ? r.json() : [])).then((rows) => setSaved((Array.isArray(rows) ? rows : []).map((a: any) => ({ id: a.id, name: a.label || a.name || 'Saved', address: a.address || [a.street, a.city].filter(Boolean).join(', ') })).filter((a: any) => a.address).slice(0, 6))).catch(() => {});
  }, [session]);
  const pickSaved = (use: (a: PickedAddress) => void) => saved.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{saved.map((a) => <button key={a.id} type="button" title={a.address} onClick={() => use({ address: a.address, placeKey: '' })} className="rounded-full border border-slate-300 px-3 py-1 text-xs font-bold dark:border-slate-700">{a.name}</button>)}</div>;

  const chosen = info?.services.find((s) => s.id === service);
  const moving = Boolean(chosen?.moving);
  const body = () => ({
    companySlug: slug, serviceType: service, paymentMethod: pay || 'CASH_ON_DELIVERY', idempotencyKey: key,
    customer: { name: f.name, phone: f.phone, email: f.email },
    pickup: { ...from, contactName: f.senderName, contactPhone: f.senderPhone, notes: f.pickupNotes },
    dropoff: { ...to, contactName: f.recipientName, contactPhone: f.recipientPhone, notes: f.instructions, scheduledAt: f.date },
    packageInfo: { description: f.description, packageType: f.packageType, weightKg: moving ? 1 : Number(f.weightKg), quantity: Number(f.quantity) || 1, dimensionsCm: f.dimensions, declaredValue: Number(f.value) || 0, notes: f.notes, ...flags },
    movingDetails: moving ? { ...move, inventory: move.list.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = /^(\d+)\s*[x×]?\s*(.+)$/i.exec(l); return { item: m ? m[2] : l, qty: m ? Number(m[1]) : 1, room: '' }; }) } : undefined,
  });

  // Counted up to ask for the price again after a lost connection.
  const [tries, setTries] = useState(0);
  const [noPrice, setNoPrice] = useState(false);
  const ready = Boolean(from.address.trim() && to.address.trim() && service && (moving || Number(f.weightKg) > 0));
  useEffect(() => {
    if (!ready || !slug || done) return;
    setPricing(true); setNoPrice(false);
    let current = true;
    const t = setTimeout(async () => {
      try {
        const res = await fetch('/api/logistics/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body()) });
        const json = await res.json();
        if (!current) return;
        if (!res.ok) { setPrice(null); setError(json.error || null); } else { setPrice(json); setError(null); }
      } catch { if (current) { setPrice(null); setNoPrice(true); } } finally { if (current) setPricing(false); }
    }, 500);
    return () => { current = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, slug, from, to, service, f.weightKg, f.packageType, f.value, flags, move, tries]);

  const go = (n: number) => { setError(null); setStep(n); top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 3) return go(step + 1);
    setSaving(true); setError(null);
    try {
      const res = await fetch('/api/logistics/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body()) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Your booking could not be saved. Please try again.');
      setDone(json);
      top.current?.scrollIntoView({ block: 'start' });
    } catch (err: any) {
      setError(err.message === 'Failed to fetch' ? 'No connection. Nothing was booked. Please try again.' : err.message);
    } finally {
      setSaving(false);
    }
  };

  const text = (k: string, name: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => <div><label className={label} htmlFor={`b-${k}`}>{name}</label><input id={`b-${k}`} value={f[k] || ''} onChange={set(k)} className={field} {...extra} /></div>;
  const tick = (on: boolean, change: (v: boolean) => void, name: string) => <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-300 px-4 py-3 text-sm font-medium dark:border-slate-700"><input type="checkbox" checked={on} onChange={(e) => change(e.target.checked)} className="h-4 w-4 rounded border-slate-400" />{name}</label>;

  if (done) {
    const track = storeUrl('/logistics/trackorder', { tracking: done.trackingNumber, ...(done.trackingToken ? { token: done.trackingToken } : {}) });
    const checkout = storeUrl('/logistics/checkout', { tracking: done.trackingNumber, ...(done.trackingToken ? { token: done.trackingToken } : {}) });
    const mustPay = done.status === 'PENDING_PAYMENT';
    return (
      <LogisticsPage id="booked" title={mustPay ? 'One more step' : done.status === 'REQUESTED' ? 'Request received' : 'Booking confirmed'}>
        <div ref={top} className={`${card} p-6 sm:p-10`}>
          <CheckCircleIcon className="h-12 w-12 text-emerald-600 dark:text-emerald-400" />
          <p className="mt-4 text-base">{mustPay ? `Your booking is saved. Pay ${money(done.total, done.currency)} to confirm it.` : done.needsQuote ? 'We will send you a price. Nothing is charged until you accept it.' : done.status === 'REQUESTED' ? 'We will check your booking and confirm it shortly.' : `We will collect your shipment and keep you informed. You pay ${money(done.total, done.currency)} on delivery.`}</p>
          <p className="mt-6 text-sm text-slate-600 dark:text-slate-300">Your tracking number</p>
          <p className="font-mono text-2xl font-black">{done.trackingNumber}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {mustPay && <Link href={checkout} className={solid} style={{ backgroundColor: primary }}>Pay now</Link>}
            <Link href={track} className={mustPay ? quiet : solid} style={mustPay ? undefined : { backgroundColor: primary }}>Follow this shipment</Link>
          </div>
        </div>
      </LogisticsPage>
    );
  }
  if (info === null) return <LogisticsPage id="book" title="Book a delivery"><Problem>Booking is not available right now. Please try again in a moment, or <Link href={storeUrl('/logistics/contact')} className="font-bold underline">contact us</Link>.</Problem></LogisticsPage>;

  return (
    <LogisticsPage id="book" title="Book a delivery" intro="Tell us what to collect and where it goes. You see the price before you confirm." wide>
      <div ref={top} className="scroll-mt-28" />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <form onSubmit={submit} className={`${card} p-5 sm:p-8`}>
          <ol className="mb-7 flex gap-2 text-sm">
            {STEPS.map((name, i) => <li key={name} aria-current={step === i + 1 ? 'step' : undefined} className={`flex-1 border-t-4 pt-2 font-bold ${step >= i + 1 ? '' : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'}`} style={step >= i + 1 ? { borderColor: primary } : undefined}>{i + 1}. {name}</li>)}
          </ol>

          {step === 1 && (
            <div className="space-y-6">
              <fieldset>
                <legend className={label}>Service</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(info?.services || []).map((s) => (
                    <label key={s.id} className={`cursor-pointer rounded-2xl border-2 p-4 ${service === s.id ? '' : 'border-slate-200 dark:border-slate-700'}`} style={service === s.id ? { borderColor: primary } : undefined}>
                      <input type="radio" name="service" value={s.id} checked={service === s.id} onChange={() => setService(s.id)} className="sr-only" />
                      <span className="block font-bold">{s.name}</span>
                      <span className="block text-sm text-slate-600 dark:text-slate-300">{[s.timing, s.description].filter(Boolean).join('. ')}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div><label className={label} htmlFor="b-from">Pick up from</label><AddressInput id="b-from" slug={slug} value={from} onChange={setFrom} required className={field} placeholder="Building, street, area" />{pickSaved(setFrom)}</div>
              <div className="grid gap-4 sm:grid-cols-2">{text('senderName', 'Who hands it over? (optional)')}{text('senderPhone', 'Their phone (optional)', { type: 'tel' })}</div>
              <div><label className={label} htmlFor="b-to">Deliver to</label><AddressInput id="b-to" slug={slug} value={to} onChange={setTo} required className={field} placeholder="Building, street, area" />{pickSaved(setTo)}</div>
              <div className="grid gap-4 sm:grid-cols-2">{text('recipientName', 'Who receives it?', { required: !moving })}{text('recipientPhone', 'Their phone', { type: 'tel', required: !moving, placeholder: '0712 345 678' })}</div>
              {text('instructions', 'Delivery instructions (optional)', { maxLength: 500, placeholder: 'Gate code, floor, landmark' })}
            </div>
          )}

          {step === 2 && !moving && (
            <div className="space-y-5">
              {text('description', 'What are you sending?', { required: true, maxLength: 300, placeholder: 'Two boxes of books' })}
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className={label} htmlFor="b-size">Size</label><select id="b-size" value={f.packageType} onChange={set('packageType')} className={field}>{PACKAGES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></div>
                {text('weightKg', 'Total weight in kg', { type: 'number', min: 0.1, step: 'any', required: true, inputMode: 'decimal' })}
                {text('quantity', 'Number of pieces', { type: 'number', min: 1 })}
                {text('dimensions', 'Size in cm (optional)', { placeholder: '40 x 30 x 20' })}
              </div>
              {text('value', `Value of the goods in ${info?.currency || ''} (optional)`, { type: 'number', min: 0 })}
              <div className="grid gap-2 sm:grid-cols-3">
                {tick(flags.isFragile, (v) => setFlags({ ...flags, isFragile: v }), 'Fragile')}
                {tick(flags.requiresColdChain, (v) => setFlags({ ...flags, requiresColdChain: v }), 'Keep it cold')}
                {tick(flags.isInsured, (v) => setFlags({ ...flags, isInsured: v }), 'Insure it')}
              </div>
              {flags.isInsured && !(Number(f.value) > 0) && <p className="text-sm text-amber-800 dark:text-amber-300">Enter the value of the goods to insure them.</p>}
              {text('notes', 'Anything else we should know? (optional)', { maxLength: 1000 })}
              {text('date', 'Preferred pickup date (optional)', { type: 'date', min: new Date().toISOString().slice(0, 10) })}
            </div>
          )}
          {step === 2 && moving && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <div><label className={label} htmlFor="b-prop">Property</label><select id="b-prop" value={move.propertyType} onChange={(e) => setMove({ ...move, propertyType: e.target.value })} className={field}><option value="STUDIO">Studio</option><option value="APARTMENT">Apartment</option><option value="HOUSE">House</option><option value="OFFICE">Office</option><option value="WAREHOUSE">Warehouse</option></select></div>
                {([['roomsCount', 'Rooms', 1], ['crewSize', 'Movers', 2], ['originFloor', 'Floor now', 0], ['destinationFloor', 'New floor', 0], ['heavyItemsCount', 'Heavy items', 0], ['storageDays', 'Days in storage', 0]] as const).map(([k, name, min]) => <div key={k}><label className={label} htmlFor={`b-${k}`}>{name}</label><input id={`b-${k}`} type="number" min={min} required value={move[k]} onChange={(e) => setMove({ ...move, [k]: e.target.value })} className={field} /></div>)}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {tick(move.originHasElevator, (v) => setMove({ ...move, originHasElevator: v }), 'Lift where you are now')}
                {tick(move.destinationHasElevator, (v) => setMove({ ...move, destinationHasElevator: v }), 'Lift at the new place')}
                {tick(move.packingService, (v) => setMove({ ...move, packingService: v }), 'Pack for me')}
                {tick(move.assemblyService, (v) => setMove({ ...move, assemblyService: v }), 'Take apart and rebuild furniture')}
              </div>
              <div><label className={label} htmlFor="b-list">What is moving? One item on each line</label><textarea id="b-list" rows={5} value={move.list} onChange={(e) => setMove({ ...move, list: e.target.value })} placeholder={'2 beds\n1 fridge\n12 boxes'} className={field} /></div>
              <div><label className={label} htmlFor="b-access">Parking and access (optional)</label><input id="b-access" maxLength={500} value={move.accessNotes} onChange={(e) => setMove({ ...move, accessNotes: e.target.value })} className={field} /></div>
              {text('date', 'Moving date', { type: 'date', required: true, min: new Date().toISOString().slice(0, 10) })}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                {text('name', 'Your name', { required: true, autoComplete: 'name' })}
                {text('phone', 'Your phone', { type: 'tel', required: true, autoComplete: 'tel', placeholder: '0712 345 678' })}
              </div>
              {text('email', 'Your email (optional)', { type: 'email', autoComplete: 'email' })}
              {price?.quote && info && (
                <fieldset>
                  <legend className={label}>How will you pay?</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {info.payment.onDelivery && <label className={`cursor-pointer rounded-2xl border-2 p-4 ${pay === 'CASH_ON_DELIVERY' ? '' : 'border-slate-200 dark:border-slate-700'}`} style={pay === 'CASH_ON_DELIVERY' ? { borderColor: primary } : undefined}><input type="radio" name="pay" className="sr-only" checked={pay === 'CASH_ON_DELIVERY'} onChange={() => setPay('CASH_ON_DELIVERY')} /><span className="block font-bold">On delivery</span><span className="block text-sm text-slate-600 dark:text-slate-300">Pay the driver at the handover.</span></label>}
                    {info.payment.online.length > 0 && <label className={`cursor-pointer rounded-2xl border-2 p-4 ${pay === 'ONLINE' ? '' : 'border-slate-200 dark:border-slate-700'}`} style={pay === 'ONLINE' ? { borderColor: primary } : undefined}><input type="radio" name="pay" className="sr-only" checked={pay === 'ONLINE'} onChange={() => setPay('ONLINE')} /><span className="block font-bold">Now, online</span><span className="block text-sm text-slate-600 dark:text-slate-300">{info.payment.online.map((m) => (m === 'MPESA' ? 'M-Pesa' : 'card')).join(' or ')}.</span></label>}
                  </div>
                </fieldset>
              )}
              <p className="text-sm text-slate-600 dark:text-slate-300">By booking you accept our <Link href={storeUrl('/logistics/termsofservice')} className="font-bold underline">terms</Link> and <Link href={storeUrl('/logistics/privacypolicy')} className="font-bold underline">privacy policy</Link>.</p>
            </div>
          )}

          <div className="mt-7 space-y-4">
            <Problem>{error}</Problem>
            <div className="flex gap-3">
              {step > 1 && <button type="button" onClick={() => go(step - 1)} className={quiet}><ArrowLeftIcon className="h-4 w-4" /> Back</button>}
              <button disabled={saving || !service || (step === 3 && (pricing || !price || (Boolean(price.quote) && !pay)))} className={`${solid} flex-1`} style={{ backgroundColor: primary }}>
                {saving ? 'Saving…' : step < 3 ? 'Continue' : price && !price.quote ? 'Ask for a price' : pay === 'ONLINE' ? 'Book and pay' : 'Book this delivery'} {step < 3 && <ArrowRightIcon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </form>

        <aside className={`${card} p-5 sm:p-6 lg:sticky lg:top-28`} aria-live="polite">
          <h2 className="font-black uppercase"><Words id="book.priceTitle">Your price</Words></h2>
          {!ready ? <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Add both addresses{moving ? '' : ' and the weight'} to see it.</p> : noPrice ? <div className="mt-3 space-y-3 text-sm"><p className="text-slate-600 dark:text-slate-300">We could not work out the price. Check your connection.</p><button type="button" onClick={() => setTries((n) => n + 1)} className={quiet}>Try again</button></div> : pricing && !price ? <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Working it out…</p> : price?.quote ? (
            <>
              <dl className="mt-4 space-y-2 text-sm">{price.lines.map((l) => <div key={l.label} className="flex justify-between gap-3 text-slate-600 dark:text-slate-300"><dt>{l.label}</dt><dd className="tabular-nums">{money(l.amount, price.currency)}</dd></div>)}</dl>
              <p className="mt-4 flex items-baseline justify-between border-t border-slate-200 pt-4 dark:border-slate-700"><span className="font-bold">Total</span><span className={`text-2xl font-black tabular-nums ${pricing ? 'opacity-50' : ''}`}>{money(price.quote.total, price.currency)}</span></p>
              {price.zone?.timing && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{price.zone.name}: {price.zone.timing}</p>}
            </>
          ) : <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{price?.message}</p>}
          {store.contactPhone && <p className="mt-5 border-t border-slate-200 pt-4 text-sm dark:border-slate-700">Questions? <a href={`tel:${store.contactPhone}`} className="font-bold underline">{store.contactPhone}</a></p>}
        </aside>
      </div>
    </LogisticsPage>
  );
}

export default function Page() {
  return <Suspense fallback={null}><BookingPage /></Suspense>;
}
