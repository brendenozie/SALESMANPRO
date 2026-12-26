'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { ArrowLeftIcon, CheckCircleIcon, ClockIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { useStoreContext } from '@/contexts/StoreContext';
import ReturnPicker from './ReturnPicker';
import SlotPicker from './SlotPicker';
import { useServiceLook } from './look';
import { apiError, formatDay, formatMinutes, formatMoney, localDate, useServiceQuote, useStoreUrl, bookingRefused, newAttemptKey, readBasket, UNSURE, writeBasket } from './useServiceBooking';

interface PaymentMethod {
  id: string;
  label: string;
}

const STEPS = ['Time', 'Your details', 'Payment'] as const;
const PAY_LATER: PaymentMethod = { id: 'cod', label: 'Pay at the appointment' };
const PLACES = [
  ['ON_SITE', 'At the business', 'I will drop off at the shop'],
  ['CUSTOMER_LOCATION', 'At my address', 'Collect from my address'],
  ['REMOTE', 'Online or by phone', ''],
] as const;
const HINTS: Record<string, string> = {
  cod: 'Nothing to pay now. Pay the business when you meet.',
  mpesa: 'You will get a prompt on your phone. Enter your PIN to pay.',
};

/** 0712..., 712... and +254712... all mean the same number. */
const kenyanPhone = (raw: string) => {
  const d = raw.replace(/\D/g, '');
  return /^0[17]\d{8}$/.test(d) ? `254${d.slice(1)}` : /^[17]\d{8}$/.test(d) ? `254${d}` : d;
};
const startOf = (slot: string) => /^\s*(\d{1,2}:\d{2})/.exec(slot)?.[1]?.padStart(5, '0') || '';

export default function ServiceCheckout({ paymentMethods = [] }: { paymentMethods: PaymentMethod[] }) {
  const { data: session } = useSession();
  const params = useSearchParams();
  const { storeFormData } = useStoreContext();
  const storeUrl = useStoreUrl();
  const companyId = storeFormData?.id;
  const look = useServiceLook();
  const primary = look.primary;

  // A dry cleaning order is a basket of garments. Elsewhere one service is booked at a time, unless the link carries more.
  const garments = (storeFormData as any)?.templateId === 'drycleaning@v1';
  const linked = (params.get('listingId') || params.get('serviceId') || '').trim();
  const [basket, setBasket] = useState<Record<string, number>>(() => readBasket(params.get('items') || (garments && linked ? `${linked}:1` : '')));
  const items = writeBasket(basket);
  const serviceId = items.split(':')[0] || linked;
  const [tierId, setTierId] = useState(params.get('tierId') || '');
  const [addons, setAddons] = useState<string[]>((params.get('addons') || '').split(',').filter(Boolean));
  const [promoDraft, setPromoDraft] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [place, setPlace] = useState<'ON_SITE' | 'CUSTOMER_LOCATION' | 'REMOTE'>(params.get('place') === 'CUSTOMER_LOCATION' ? 'CUSTOMER_LOCATION' : 'ON_SITE');
  const [area, setArea] = useState('');
  const usedArea = place === 'CUSTOMER_LOCATION' ? area : '';
  const [back, setBack] = useState({ date: '', time: '' });
  const { quote, loading: quoting, error: quoteError } = useServiceQuote({ companyId, serviceId, tierId, addons, promoCode, items, area: usedArea });

  const [step, setStep] = useState(0);
  const [slot, setSlot] = useState({
    date: (params.get('date') || params.get('enrollmentDate') || '') >= localDate() ? (params.get('date') || params.get('enrollmentDate'))! : localDate(),
    time: startOf(params.get('timeSlot') || ''),
    staffId: params.get('staffId') || '',
  });
  const [details, setDetails] = useState({ name: '', email: '', phone: '', address: '', notes: params.get('notes') || '' });
  const [method, setMethod] = useState('');
  const [mpesaPhone, setMpesaPhone] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const [sending, setSending] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [result, setResult] = useState<{ booking: any; token: string | null; method: string } | null>(null);
  const attempt = useRef(newAttemptKey());

  useEffect(() => {
    const u = session?.user as any;
    if (u) setDetails((d) => ({ ...d, name: d.name || u.name || '', email: d.email || u.email || '', phone: d.phone || u.phone || '' }));
  }, [session]);

  useEffect(() => {
    const how = String(quote?.deliveryMethod || '').toLowerCase();
    if (/remote|virtual|online/.test(how)) setPlace('REMOTE');
    else if (/mobile|customer|home|client/.test(how)) setPlace('CUSTOMER_LOCATION');
  }, [quote?.deliveryMethod]);
  const offered = quote?.terms.places || ['ON_SITE'];
  const areas = quote?.terms.areas || [];
  const places = PLACES.filter(([id]) => offered.includes(id) && !(garments && id === 'REMOTE')).map(([id, label, forGarments]) => [id, garments ? forGarments : label] as const);
  useEffect(() => {
    if (quote && places.length && !places.some(([id]) => id === place)) setPlace(places[0][0]);
  });

  const methods = [...(quote?.terms.allowPayOnSite ? [PAY_LATER] : []), ...paymentMethods.map((m) => ({ id: m.id, label: m.label }))];
  const chosen = methods.some((m) => m.id === method) ? method : methods[0]?.id || '';
  const online = chosen !== 'cod';

  const servicesLink = storeUrl(`${look.base}/products`);
  if (!serviceId || (quoteError && !quote && !items)) {
    return (
      <Notice title="This service cannot be booked" text={quoteError || 'Choose a service first, then pick a time.'}>
        <Link href={servicesLink} className="rounded-xl px-5 py-3 font-semibold text-white" style={{ backgroundColor: primary, color: look.ink }}>
          See all services
        </Link>
      </Notice>
    );
  }
  if (result) return <Confirmation result={result} companyName={storeFormData?.name || ''} primary={primary} storeUrl={storeUrl} />;

  const validate = (at: number): Record<string, string> => {
    const e: Record<string, string> = {};
    if (at === 0) {
      if (!slot.date) e.time = 'Choose a date.';
      else if (!slot.time) e.time = 'Choose a time.';
      if (garments && place === 'CUSTOMER_LOCATION' && areas.length && !area) e.area = 'Choose your area.';
      if (garments && !back.time) e.back = 'Choose when you get your clothes back.';
    }
    if (at === 1) {
      if (details.name.trim().length < 2) e.name = 'Enter your name.';
      if (details.phone.replace(/\D/g, '').length < 9) e.phone = 'Enter a phone number we can reach you on.';
      if (!/^\S+@\S+\.\S+$/.test(details.email.trim())) e.email = 'Enter a valid email address.';
      if (place === 'CUSTOMER_LOCATION' && details.address.trim().length < 4) e.address = 'Enter the address we should come to.';
      if (!garments && place === 'CUSTOMER_LOCATION' && areas.length && !area) e.area = 'Choose your area.';
    }
    if (at === 2) {
      if (!chosen) e.method = 'Choose how to pay.';
      if (chosen === 'mpesa' && !/^254[17]\d{8}$/.test(kenyanPhone(mpesaPhone || details.phone))) e.mpesaPhone = 'Enter the M-Pesa number, for example 0712345678.';
    }
    return e;
  };
  const go = (to: number) => {
    if (to > step) {
      const e = validate(step);
      setErrors(e);
      if (Object.keys(e).length) return;
    }
    setErrors({});
    setFailure('');
    setStep(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async () => {
    for (let i = 0; i < STEPS.length; i++) {
      const e = validate(i);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(i);
        return;
      }
    }
    setSending(true);
    setFailure('');
    try {
      const res = await fetch('/api/shop/serviceOrders', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId,
          listingId: serviceId,
          ...(items ? { items: Object.entries(basket).map(([listingId, quantity], i) => ({ listingId, quantity, ...(i ? {} : { selectedAddons: addons.map((addonId) => ({ addonId })) }) })) } : {}),
          productType: params.get('productType') || 'service',
          tierId: tierId || undefined,
          selectedAddons: addons.map((addonId) => ({ addonId })),
          promoCode: quote?.promoApplied ? promoCode : undefined,
          billing: { name: details.name.trim(), email: details.email.trim(), phone: details.phone.trim() },
          customerInstructions: details.notes.trim() || undefined,
          appointment: { date: slot.date, timeSlot: slot.time, staffId: slot.staffId || undefined, locationType: place, address: place === 'CUSTOMER_LOCATION' ? details.address.trim() : undefined, area: usedArea || undefined, ...(garments ? { returnDate: back.date, returnTime: back.time } : {}) },
          paymentOption: chosen,
          mpesaPhone: chosen === 'mpesa' ? kenyanPhone(mpesaPhone || details.phone) : undefined,
          consumerId: (session?.user as any)?.id,
          idempotencyKey: attempt.current,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        if (bookingRefused(res.status, body)) attempt.current = newAttemptKey(); // The next try is a new order.
        if (res.status === 409) {
          setSlot((s) => ({ ...s, time: '' }));
          setRefreshKey((n) => n + 1);
          setStep(0);
        }
        throw new Error(bookingRefused(res.status, body) ? apiError(body, 'We could not make this booking. Please try again.') : UNSURE);
      }
      const payUrl = body.data?.payment?.authorizationUrl || body.data?.payment?.approveLink || body.data?.payment?.checkoutUrl;
      if (payUrl) {
        window.location.href = payUrl;
        return;
      }
      setResult({ booking: body.data.serviceBooking, token: body.data.trackingToken, method: chosen });
      window.scrollTo({ top: 0 });
    } catch (err: any) {
      setFailure(err?.message || 'We could not make this booking. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const money = (n: number) => formatMoney(n, quote?.currency);
  const field = 'w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3.5 py-3 text-base text-gray-900 dark:text-gray-100 outline-none focus:ring-2 focus:ring-offset-1';
  const input = (key: keyof typeof details, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      <input {...props} value={details[key]} onChange={(e) => setDetails((d) => ({ ...d, [key]: e.target.value }))} aria-invalid={Boolean(errors[key])} className={field} />
      {errors[key] && <span className="mt-1 block text-sm text-red-600 dark:text-red-400">{errors[key]}</span>}
    </label>
  );
  const choice = (active: boolean) =>
    `flex w-full items-start gap-3 rounded-xl border p-3.5 text-left ${active ? 'border-2' : 'border-gray-200 dark:border-gray-700'}`;

  const areaChoice = place === 'CUSTOMER_LOCATION' && areas.length > 0 && (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{garments ? 'Your area (collection and return)' : 'Your area'}</span>
      <select value={area} onChange={(e) => { setArea(e.target.value); setErrors((x) => ({ ...x, area: '' })); }} aria-invalid={Boolean(errors.area)} className={field}>
        <option value="">Choose your area</option>
        {areas.map((a) => <option key={a.name} value={a.name}>{a.name}, {a.fee ? money(a.fee) : 'free'}</option>)}
      </select>
      {quote!.terms.freeAreaFeeOver > 0 && <span className="mt-1 block text-sm text-gray-600 dark:text-gray-400">Free from {money(quote!.terms.freeAreaFeeOver)}.</span>}
      {errors.area && <span className="mt-1 block text-sm text-red-600 dark:text-red-400">{errors.area}</span>}
    </label>
  );
  const placeChoice = (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{garments ? 'How do we get your clothes?' : 'Where should it take place?'}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {places.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={place === id} onClick={() => setPlace(id)} className={`${choice(place === id)} text-sm font-medium`} style={place === id ? { borderColor: primary } : undefined}>
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 text-gray-900 dark:text-gray-100 sm:px-6">
      <h1 className={`text-2xl sm:text-3xl ${look.heading}`}>{garments ? 'Your cleaning order' : `Book ${quote?.name || 'your service'}`}</h1>
      <ol className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} className={i === step ? 'font-bold' : 'text-gray-500 dark:text-gray-400'}>
            {i + 1}. {garments && i === 0 ? 'Garments and time' : label}
          </li>
        ))}
      </ol>

      {failure && (
        <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {failure}
        </p>
      )}

      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[1fr_340px]">
        <div className={`min-w-0 p-5 sm:p-7 ${look.card}`}>
          {step === 0 && (
            <div className="space-y-6">
              {items && <Basket quote={quote} basket={basket} onChange={setBasket} services={(storeFormData?.marketplaceListings || []) as any[]} garments={garments} />}
              {quoteError && items && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{quoteError}</p>}
              {garments && places.length > 1 && placeChoice}
              {garments && areaChoice}
              {quote && !items && quote.packages.length > 0 && (
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">Package</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {[{ id: '', name: 'Standard', price: quote.price, description: '', features: [] as string[] }, ...quote.packages].map((p) => (
                      <button key={p.id} type="button" aria-pressed={tierId === p.id} onClick={() => setTierId(p.id)} className={choice(tierId === p.id)} style={tierId === p.id ? { borderColor: primary } : undefined}>
                        <span className="flex-1">
                          <span className="block font-semibold">{p.name}</span>
                          {p.description && <span className="block text-sm text-gray-600 dark:text-gray-400">{p.description}</span>}
                        </span>
                        <span className="shrink-0 font-semibold">{money(p.price)}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
              {quote && quote.addons.length > 0 && (
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">Extras (optional)</legend>
                  <div className="space-y-2">
                    {quote.addons.map((a) => (
                      <label key={a.id} className={`${choice(false)} cursor-pointer`}>
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4"
                          checked={addons.includes(a.id)}
                          onChange={(e) => {
                            setAddons((list) => (e.target.checked ? [...list, a.id] : list.filter((x) => x !== a.id)));
                            setSlot((s) => ({ ...s, time: '' })); // More time may not fit the chosen slot.
                          }}
                        />
                        <span className="flex-1">
                          <span className="block font-medium">{a.name}</span>
                          <span className="block text-sm text-gray-600 dark:text-gray-400">
                            {[a.description, a.durationMinutes ? `adds ${formatMinutes(a.durationMinutes)}` : ''].filter(Boolean).join(' - ')}
                          </span>
                        </span>
                        <span className="shrink-0 font-semibold">+{money(a.price)}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {quote && (
                <SlotPicker
                  companyId={companyId}
                  serviceId={serviceId}
                  durationMinutes={quote.durationMinutes}
                  date={slot.date}
                  time={slot.time}
                  staffId={slot.staffId}
                  allowStaff={!garments}
                  dateLabel={garments ? (place === 'CUSTOMER_LOCATION' ? 'Collection day' : 'Drop-off day') : undefined}
                  primaryColor={primary}
                  refreshKey={refreshKey}
                  onChange={(next) => setSlot((s) => ({ ...s, ...next }))}
                />
              )}
              {errors.time && <p className="text-sm text-red-600 dark:text-red-400">{errors.time}</p>}
              {garments && quote && <ReturnPicker companyId={companyId} serviceId={serviceId} from={slot.date} days={quote.daysToReady} deliver={place === 'CUSTOMER_LOCATION'} value={back} onChange={setBack} field={field} />}
              {errors.back && <p className="text-sm text-red-600 dark:text-red-400">{errors.back}</p>}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                {input('name', 'Full name', { autoComplete: 'name' })}
                {input('phone', 'Phone', { type: 'tel', autoComplete: 'tel', placeholder: '0712 345 678' })}
                <div className="sm:col-span-2">{input('email', 'Email', { type: 'email', autoComplete: 'email' })}</div>
              </div>
              {!garments && places.length > 1 && placeChoice}
              {!garments && areaChoice}
              {place === 'CUSTOMER_LOCATION' && input('address', garments ? 'Collection address' : 'Address', { autoComplete: 'street-address', placeholder: 'Estate, building, house number' })}
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">{garments ? 'Stains, delicate fabrics or special care (optional)' : 'Anything we should know? (optional)'}</span>
                <textarea rows={3} maxLength={1000} value={details.notes} onChange={(e) => setDetails((d) => ({ ...d, notes: e.target.value }))} placeholder={quote?.requiredClientInfo.length ? `Please tell us: ${quote.requiredClientInfo.join(', ')}` : ''} className={field} />
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              {methods.length === 0 && !quoting && (
                <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                  Online payment is not set up yet. Please contact {storeFormData?.name || 'the business'} to book
                  {storeFormData?.contactPhone ? ` on ${storeFormData.contactPhone}` : ''}.
                </p>
              )}
              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-semibold">How would you like to pay?</legend>
                {methods.map((m) => (
                  <label key={m.id} className={`${choice(chosen === m.id)} cursor-pointer`} style={chosen === m.id ? { borderColor: primary } : undefined}>
                    <input type="radio" name="method" className="mt-1 h-4 w-4" checked={chosen === m.id} onChange={() => setMethod(m.id)} />
                    <span>
                      <span className="block font-medium">{m.label}</span>
                      <span className="block text-sm text-gray-600 dark:text-gray-400">{HINTS[m.id] || 'You will finish the payment on a secure page.'}</span>
                    </span>
                  </label>
                ))}
                {errors.method && <p className="text-sm text-red-600">{errors.method}</p>}
              </fieldset>
              {chosen === 'mpesa' && (
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold">M-Pesa number</span>
                  <input type="tel" value={mpesaPhone || details.phone} onChange={(e) => setMpesaPhone(e.target.value)} className={field} />
                  {errors.mpesaPhone && <span className="mt-1 block text-sm text-red-600 dark:text-red-400">{errors.mpesaPhone}</span>}
                </label>
              )}
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setPromoCode(promoDraft.trim()); }}>
                <label className="flex-1">
                  <span className="sr-only">Promo code</span>
                  <input value={promoDraft} onChange={(e) => setPromoDraft(e.target.value)} placeholder="Promo code" className={field} />
                </label>
                <button type="submit" className="rounded-xl border border-gray-300 px-4 font-semibold dark:border-gray-600">Apply</button>
              </form>
              {promoCode && !quoting && (
                <p className={`text-sm ${quote?.promoApplied ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                  {quote?.promoApplied ? `${promoCode} applied: ${money(quote.discount)} off.` : `${promoCode} is not valid for this service.`}
                </p>
              )}
            </div>
          )}

          <div className="mt-8 flex items-center justify-between gap-3 border-t border-gray-100 pt-5 dark:border-gray-800">
            {step > 0 ? (
              <button type="button" onClick={() => go(step - 1)} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-3 font-semibold">
                <ArrowLeftIcon className="h-4 w-4" aria-hidden /> Back
              </button>
            ) : (
              <span />
            )}
            {step < 2 ? (
              <button type="button" onClick={() => go(step + 1)} disabled={!quote} className={`px-6 py-3 font-semibold text-white disabled:opacity-50 ${look.button}`} style={{ backgroundColor: primary, color: look.ink }}>
                Continue
              </button>
            ) : (
              <button type="button" onClick={submit} disabled={sending || quoting || methods.length === 0} className={`px-6 py-3 font-semibold text-white disabled:opacity-50 ${look.button}`} style={{ backgroundColor: primary, color: look.ink }}>
                {sending ? 'Booking…' : online ? `Book and pay ${money(quote?.total || 0)}` : quote?.terms.approvalNeeded ? 'Request booking' : 'Confirm booking'}
              </button>
            )}
          </div>
        </div>

        <aside className={`p-5 lg:sticky lg:top-28 ${look.card}`}>
          <h2 className="font-bold">{garments ? 'Your order' : 'Your booking'}</h2>
          {quote ? (
            <dl className="mt-3 space-y-2 text-sm">
              {items ? quote.items.map((i) => <Row key={i.id} label={`${i.quantity} x ${i.name}`} value={money(i.price * i.quantity)} />) : <Row label="Service" value={`${quote.name}${tierId ? ` (${tierId})` : ''}`} />}
              <Row label={quote.turnaround ? 'Ready in' : 'Takes about'} value={quote.turnaround ? quote.turnaround : formatMinutes(quote.durationMinutes)} />
              {slot.time && <Row label={garments ? (place === 'CUSTOMER_LOCATION' ? 'Collection' : 'Drop-off') : 'When'} value={`${formatDay(slot.date)}, ${slot.time}`} />}
              {garments && back.time && <Row label={place === 'CUSTOMER_LOCATION' ? 'Return' : 'Pick up'} value={`${formatDay(back.date)}, ${back.time}`} />}
              {usedArea && <Row label={`${garments ? 'Collection and return' : 'Travel'}, ${usedArea}`} value={quote.areaFee ? money(quote.areaFee) : 'Free'} />}
              {quote.discount > 0 && <Row label="Discount" value={`- ${money(quote.discount)}`} />}
              {quote.tax > 0 && <Row label="Tax" value={money(quote.tax)} />}
              <div className="flex justify-between border-t border-gray-100 pt-3 text-base font-bold dark:border-gray-800">
                <dt>Total</dt>
                <dd className={quoting ? 'opacity-50' : ''}>{quoting ? '…' : money(quote.total)}</dd>
              </div>
            </dl>
          ) : (
            <div className="mt-3 h-24 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
          )}
          {quote && (
            <p className="mt-4 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
              {quote.terms.approvalNeeded ? 'The business approves each booking and will let you know. ' : ''}
              {quote.terms.allowCustomerCancel || quote.terms.allowCustomerReschedule
                ? `You can ${[quote.terms.allowCustomerReschedule && 'move', quote.terms.allowCustomerCancel && 'cancel'].filter(Boolean).join(' or ')} your booking online${quote.terms.changeCutoffHours ? ` up to ${quote.terms.changeCutoffHours} hours before` : ''}.`
                : 'To change a booking, contact the business.'}
            </p>
          )}
          {quoteError && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{quoteError}</p>}
        </aside>
      </div>
    </div>
  );
}

/** What is in the order, and what could still be added. */
function Basket({ quote, basket, onChange, services, garments }: { quote: any; basket: Record<string, number>; onChange: (b: Record<string, number>) => void; services: any[]; garments: boolean }) {
  const set = (id: string, n: number) => {
    const next = { ...basket, [id]: Math.min(99, n) };
    if (n < 1) delete next[id];
    if (Object.keys(next).length) onChange(next);
  };
  const name = (id: string) => services.find((s) => s.id === id)?.name || quote?.items.find((i: any) => i.id === id)?.name || 'Service';
  const more = services.filter((s) => s.isAvailable !== false && !basket[s.id]);
  const ids = Object.keys(basket);
  const step = 'h-11 w-11 rounded-full border border-gray-300 text-xl leading-none disabled:opacity-40 dark:border-gray-600';
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{garments ? 'What are we cleaning?' : 'Services'}</legend>
      <ul className="divide-y divide-gray-200 dark:divide-gray-700">
        {ids.map((id) => (
          <li key={id} className="flex items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1 font-medium">{name(id)}</span>
            <button type="button" className={step} onClick={() => set(id, basket[id] - 1)} disabled={ids.length === 1 && basket[id] === 1} aria-label={`One less ${name(id)}`}>−</button>
            <span className="w-7 text-center font-bold tabular-nums" aria-live="polite">{basket[id]}</span>
            <button type="button" className={step} onClick={() => set(id, basket[id] + 1)} aria-label={`One more ${name(id)}`}>+</button>
          </li>
        ))}
      </ul>
      {more.length > 0 && (
        <label className="mt-3 block">
          <span className="sr-only">Add another</span>
          <select value="" onChange={(e) => e.target.value && set(e.target.value, 1)} className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-3 text-base dark:border-gray-600 dark:bg-gray-900">
            <option value="">{garments ? 'Add another garment' : 'Add another service'}</option>
            {more.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      )}
    </fieldset>
  );
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-4">
    <dt className="text-gray-600 dark:text-gray-400">{label}</dt>
    <dd className="text-right font-medium">{value}</dd>
  </div>
);

function Notice({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center text-gray-900 dark:text-gray-100">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mb-6 mt-2 text-gray-600 dark:text-gray-400">{text}</p>
      {children}
    </div>
  );
}

/** Says what is true now. An online payment is only "confirmed" once the server says so. */
function Confirmation({ result, companyName, primary, storeUrl }: { result: { booking: any; token: string | null; method: string }; companyName: string; primary: string; storeUrl: (path: string, query?: any) => string }) {
  const { booking, token } = result;
  const look = useServiceLook();
  const [status, setStatus] = useState<string>(booking?.status || 'RECEIVED');
  const [checks, setChecks] = useState(0);
  const waiting = status === 'AWAITING_DEPOSIT';

  useEffect(() => {
    if (!waiting || !token || checks >= 30) return;
    const t = setTimeout(async () => {
      const res = await fetch(`/api/services/bookings/public?token=${encodeURIComponent(token)}`).catch(() => null);
      const body = await res?.json().catch(() => null);
      if (body?.data?.booking?.status) setStatus(body.data.booking.status);
      setChecks((n) => n + 1);
    }, 4000);
    return () => clearTimeout(t);
  }, [waiting, token, checks]);

  const view =
    status === 'CONFIRMED'
      ? { icon: CheckCircleIcon, tone: 'text-green-600', title: 'Your booking is confirmed', text: `${companyName} is expecting you.` }
      : waiting
        ? {
            icon: ClockIcon,
            tone: 'text-amber-600',
            title: checks >= 30 ? 'We have not received the payment yet' : 'Waiting for your payment',
            text:
              checks >= 30
                ? 'If you have paid, your booking confirms itself as soon as the payment reaches us. If not, open your booking to pay before the hold runs out.'
                : 'Check your phone and enter your M-Pesa PIN. We are holding your time for 30 minutes.',
          }
        : status === 'EXPIRED' || status === 'CANCELLED'
          ? { icon: ExclamationTriangleIcon, tone: 'text-red-600', title: 'This booking did not go through', text: 'The payment was not completed, so the time was released. You can book again.' }
          : { icon: ClockIcon, tone: 'text-amber-600', title: 'We have received your request', text: `${companyName} will check it and let you know. Your time is held until then.` };
  const Icon = view.icon;

  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center text-gray-900 dark:text-gray-100" aria-live="polite">
      <Icon className={`mx-auto h-16 w-16 ${view.tone}`} aria-hidden />
      <h1 className={`mt-4 text-2xl sm:text-3xl ${look.heading}`}>{view.title}</h1>
      <p className="mt-2 text-gray-600 dark:text-gray-400">{view.text}</p>
      {booking && (
        <dl className="mt-6 space-y-2 rounded-2xl border border-gray-200 p-5 text-sm dark:border-gray-800">
          <Row label="Reference" value={booking.bookingReference} />
          <Row label="When" value={`${formatDay(String(booking.bookingDate).slice(0, 10))}, ${booking.startTime}`} />
          {booking.returnVisit && <Row label={booking.returnVisit.method === 'DELIVER' ? 'We bring them back' : 'Pick up from'} value={`${formatDay(booking.returnVisit.date)}, ${booking.returnVisit.startTime}`} />}
          <Row label="Total" value={formatMoney(booking.totalAmount)} />
        </dl>
      )}
      <div className="mt-6 grid gap-3">
        {token && (
          <Link href={storeUrl(`${look.base}/trackorder`, { token })} className={`py-3 font-semibold text-white ${look.button}`} style={{ backgroundColor: primary, color: look.ink }}>
            View or change my booking
          </Link>
        )}
        <Link href={storeUrl('/')} className="rounded-xl py-3 font-semibold text-gray-700 dark:text-gray-200">
          Back to {companyName || 'the store'}
        </Link>
      </div>
    </div>
  );
}
