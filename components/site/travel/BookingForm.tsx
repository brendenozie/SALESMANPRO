'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { formatDay, formatMoney, useStoreHref, type TravelPackage } from '@/components/site/layouts/TravelLayout/shared';
import { ERROR, FIELD, LABEL, PRIMARY, send } from './ui';

interface Quote { currency: string; subtotal: number; groupDiscount: number; promoDiscount: number; total: number; deposit: number; methods: { card: boolean; mpesa: boolean } }
type Traveller = { fullName: string; dietaryOrAccessibility: string };
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

/** Books a package. The server sets the price and checks the places; this form only asks. */
export default function BookingForm({ pkg, slug }: { pkg: TravelPackage; slug: string }) {
  const href = useStoreHref(slug);
  const { data: session } = useSession();
  const api = `/api/site/${encodeURIComponent(slug)}/travel/bookings`;
  const open = useMemo(() => pkg.departures.filter((d: any) => d.remainingSeats > 0), [pkg.departures]);
  const onRequest = pkg.bookingMode === 'REQUEST_TO_BOOK';
  const [departureId, setDepartureId] = useState<string>(open[0]?.id || '');
  const [startDate, setStartDate] = useState('');
  const [adults, setAdults] = useState(Math.max(1, pkg.minParticipants || 1));
  const [children, setChildren] = useState(0);
  const [travellers, setTravellers] = useState<Traveller[]>([]);
  const [contact, setContact] = useState({ contactName: '', contactEmail: '', contactPhone: '' });
  const [requests, setRequests] = useState('');
  const [promo, setPromo] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteProblem, setQuoteProblem] = useState('');
  const [pay, setPay] = useState<'DEPOSIT' | 'FULL' | 'PAY_LATER'>(onRequest ? 'PAY_LATER' : pkg.bookingMode === 'DEPOSIT' ? 'DEPOSIT' : 'FULL');
  const [method, setMethod] = useState<'MPESA' | 'PAYSTACK' | ''>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // One id for one booking, so a double click or a retry never books twice. Changed details make a new one.
  const requestId = useRef('');
  const details = JSON.stringify([departureId, startDate, adults, children, appliedPromo, contact]);
  useEffect(() => { requestId.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`; }, [details]);

  useEffect(() => {
    if (session?.user) setContact((c) => ({ ...c, contactName: c.contactName || session.user?.name || '', contactEmail: c.contactEmail || session.user?.email || '' }));
  }, [session]);
  const party = adults + children;
  useEffect(() => { setTravellers((list) => Array.from({ length: party }, (_, i) => list[i] || { fullName: '', dietaryOrAccessibility: '' })); }, [party]);

  const trip = { tourPackageId: pkg.id, departureId: departureId || null, startDate: departureId ? null : startDate || null, adultsCount: adults, childrenCount: children, promoCode: appliedPromo || null };
  const tripKey = JSON.stringify(trip);
  useEffect(() => {
    if (!departureId && !startDate) return setQuote(null);
    let stale = false;
    const timer = setTimeout(() => {
      send(api, { ...trip, contactName: contact.contactName || 'Guest', contactEmail: /^\S+@\S+\.\S+$/.test(contact.contactEmail) ? contact.contactEmail : 'guest@example.com', contactPhone: '0700000000', quote: true })
        .then((r) => { if (!stale) { setQuote(r.data); setQuoteProblem(''); } })
        .catch((err) => { if (!stale) { setQuote(null); setQuoteProblem(err.message); } });
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripKey]);

  const methods = quote?.methods;
  const mpesaOk = Boolean(methods?.mpesa && quote?.currency === 'KES');
  useEffect(() => { setMethod(mpesaOk ? 'MPESA' : methods?.card ? 'PAYSTACK' : ''); }, [mpesaOk, methods?.card]);
  const online = !onRequest && Boolean(method) && (quote?.total || 0) > 0;
  const choice = online ? (pay === 'DEPOSIT' && !quote?.deposit ? 'FULL' : pay) : 'PAY_LATER';
  const dueNow = choice === 'PAY_LATER' ? 0 : choice === 'DEPOSIT' ? quote!.deposit : quote?.total || 0;

  if (pkg.departures.length > 0 && open.length === 0) return <p className="text-slate-600 dark:text-slate-300">Every departure is fully booked. Send us a question and we will tell you when a place opens.</p>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await send(api, {
        ...trip, ...contact, specialRequests: requests || null, paymentOption: choice, paymentMethod: choice === 'PAY_LATER' ? 'PAY_LATER' : method, requestId: requestId.current,
        travelers: travellers.map((t, i) => ({ fullName: t.fullName.trim() || (i === 0 ? contact.contactName : ''), type: i < adults ? 'ADULT' : 'CHILD', dietaryOrAccessibility: t.dietaryOrAccessibility.trim() || null })).filter((t) => t.fullName),
      });
      const done = `/travel/checkout?token=${encodeURIComponent(data.booking.token)}`;
      window.location.assign(data.payment?.authorizationUrl || href(data.paymentProblem ? `${done}&unpaid=1` : done));
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };
  const setTraveller = (i: number, key: keyof Traveller, value: string) => setTravellers((list) => list.map((t, n) => (n === i ? { ...t, [key]: value } : t)));

  return (
    <form onSubmit={submit} className="space-y-5">
      {open.length > 0 ? (
        <label className="block"><span className={LABEL}>Departure</span>
          <select required value={departureId} onChange={(e) => setDepartureId(e.target.value)} className={FIELD}>
            {open.map((d: any) => <option key={d.id} value={d.id}>{formatDay(d.departureDate)}{d.returnDate ? ` to ${formatDay(d.returnDate)}` : ''}, {d.remainingSeats} left{d.priceOverride ? `, ${formatMoney(pkg.currency, d.priceOverride)}` : ''}</option>)}
          </select>
        </label>
      ) : (
        <label className="block"><span className={LABEL}>When would you like to leave?</span><input required type="date" min={tomorrow()} value={startDate} onChange={(e) => setStartDate(e.target.value)} className={FIELD} /></label>
      )}
      <div className="grid grid-cols-2 gap-4">
        <label><span className={LABEL}>Adults</span><input required type="number" min={1} max={pkg.maxParticipants || 500} value={adults} onChange={(e) => setAdults(Math.max(1, Math.min(500, Number(e.target.value) || 1)))} className={FIELD} /></label>
        <label><span className={LABEL}>Children</span><input required type="number" min={0} max={pkg.maxParticipants || 500} value={children} onChange={(e) => setChildren(Math.max(0, Math.min(500, Number(e.target.value) || 0)))} className={FIELD} /></label>
      </div>
      <label className="block"><span className={LABEL}>Your name</span><input required autoComplete="name" value={contact.contactName} onChange={(e) => setContact({ ...contact, contactName: e.target.value })} className={FIELD} /></label>
      <label className="block"><span className={LABEL}>Email</span><input required type="email" autoComplete="email" value={contact.contactEmail} onChange={(e) => setContact({ ...contact, contactEmail: e.target.value })} className={FIELD} /></label>
      <label className="block"><span className={LABEL}>Phone</span><input required type="tel" autoComplete="tel" minLength={7} value={contact.contactPhone} onChange={(e) => setContact({ ...contact, contactPhone: e.target.value })} placeholder="0712 345 678" className={FIELD} /></label>

      <details className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
        <summary className="cursor-pointer font-semibold text-slate-900 dark:text-white">Names, diets and access needs</summary>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Your guide uses these. You can also send them later.</p>
        {travellers.slice(0, 30).map((t, i) => (
          <fieldset key={i} className="mt-4 space-y-2">
            <legend className="text-sm font-semibold text-slate-700 dark:text-slate-200">{i < adults ? `Adult ${i + 1}` : `Child ${i - adults + 1}`}</legend>
            <input aria-label="Full name" placeholder={i === 0 ? contact.contactName || 'Full name' : 'Full name'} value={t.fullName} onChange={(e) => setTraveller(i, 'fullName', e.target.value)} className={FIELD} />
            <input aria-label="Diet, allergies or access needs" placeholder="Diet, allergies or access needs" value={t.dietaryOrAccessibility} onChange={(e) => setTraveller(i, 'dietaryOrAccessibility', e.target.value)} className={FIELD} />
          </fieldset>
        ))}
      </details>
      <label className="block"><span className={LABEL}>Anything we should know? (optional)</span><textarea rows={2} value={requests} onChange={(e) => setRequests(e.target.value)} className={FIELD} /></label>

      <div>
        <label htmlFor="promo" className={LABEL}>Promo code (optional)</label>
        <div className="flex gap-2">
          <input id="promo" value={promo} onChange={(e) => setPromo(e.target.value)} className={FIELD} />
          <button type="button" onClick={() => setAppliedPromo(appliedPromo && appliedPromo === promo.trim() ? '' : promo.trim())} disabled={!promo.trim()} className="shrink-0 rounded-xl border border-slate-300 px-4 font-semibold text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:text-white">{appliedPromo && appliedPromo === promo.trim() ? 'Remove' : 'Apply'}</button>
        </div>
      </div>

      {online && (
        <fieldset className="space-y-2">
          <legend className={LABEL}>How would you like to pay?</legend>
          {([['DEPOSIT', quote!.deposit ? `Deposit now, ${formatMoney(quote!.currency, quote!.deposit)}` : ''], ['FULL', `All of it now, ${formatMoney(quote!.currency, quote!.total)}`], ['PAY_LATER', 'Later, once the booking is confirmed']] as const).filter(([, label]) => label).map(([value, label]) => (
            <label key={value} className="flex items-center gap-3 text-slate-800 dark:text-slate-100"><input type="radio" name="pay" checked={choice === value} onChange={() => setPay(value)} className="h-4 w-4 accent-indigo-600" />{label}</label>
          ))}
          {choice !== 'PAY_LATER' && mpesaOk && methods?.card && (
            <select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value as any)} className={FIELD}><option value="MPESA">M-Pesa</option><option value="PAYSTACK">Card</option></select>
          )}
          {choice !== 'PAY_LATER' && method === 'MPESA' && <p className="text-sm text-slate-600 dark:text-slate-300">We will send a prompt to the phone number above.</p>}
        </fieldset>
      )}

      {quoteProblem && <p role="alert" className={ERROR}>{quoteProblem}</p>}
      {quote && (
        <dl aria-live="polite" className="space-y-1 rounded-xl bg-slate-50 p-4 text-sm text-slate-700 dark:bg-slate-950 dark:text-slate-200">
          <Line label={`${party} ${party === 1 ? 'traveller' : 'travellers'}`} value={formatMoney(quote.currency, quote.subtotal)} />
          {quote.groupDiscount > 0 && <Line label="Group discount" value={`- ${formatMoney(quote.currency, quote.groupDiscount)}`} />}
          {quote.promoDiscount > 0 && <Line label="Promo code" value={`- ${formatMoney(quote.currency, quote.promoDiscount)}`} />}
          <Line strong label="Total" value={formatMoney(quote.currency, quote.total)} />
          <Line strong label="To pay now" value={formatMoney(quote.currency, dueNow)} />
        </dl>
      )}
      {error && <p role="alert" className={ERROR}>{error}</p>}
      <button type="submit" disabled={busy || !quote} className={`${PRIMARY} w-full text-lg`}>{busy ? 'One moment…' : dueNow > 0 ? 'Book and pay' : onRequest ? 'Ask for this trip' : 'Book'}</button>
      {choice === 'PAY_LATER' && <p className="text-sm text-slate-600 dark:text-slate-300">We check your request and confirm it. You will get a message with a link to your booking.</p>}
    </form>
  );
}

const Line = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={`flex justify-between gap-4 ${strong ? 'text-base font-bold text-slate-900 dark:text-white' : ''}`}><dt>{label}</dt><dd>{value}</dd></div>
);
