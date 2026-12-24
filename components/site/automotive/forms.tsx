'use client';

import React, { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { CheckCircleIcon } from '@heroicons/react/24/outline';
import { ERROR, FIELD, formatPrice, LABEL, PRIMARY, send } from './ui';
import { useDealership } from './hooks';

export type FormKind = 'ENQUIRY' | 'QUOTE' | 'TEST_DRIVE' | 'RESERVE' | 'RENT' | 'TRADE_IN' | 'FINANCING';
export interface FormVehicle { id: string; name: string; price?: number }

export const FORM_TITLES: Record<FormKind, string> = {
  ENQUIRY: 'Ask a question', QUOTE: 'Request a quote', TEST_DRIVE: 'Book a test drive', RESERVE: 'Reserve this vehicle', RENT: 'Rent this vehicle', TRADE_IN: 'Trade in your vehicle', FINANCING: 'Ask about financing',
};
const HINTS: Record<FormKind, string> = {
  ENQUIRY: '', QUOTE: 'We will send you a written price, including any charges.',
  TEST_DRIVE: 'Choose a time that suits you. It is booked once we confirm it.',
  RESERVE: 'This is a request. Nothing is charged now, and the vehicle is held once we confirm it with you.',
  RENT: 'This is a request. Nothing is charged now. We will confirm that the vehicle is free on those days.',
  TRADE_IN: 'Tell us about the vehicle you have. We will reply with an estimate or arrange an inspection.',
  FINANCING: 'We will discuss your request with our lenders. This is not a credit application, and approval is the lender’s decision.',
};
const BUTTONS: Record<FormKind, string> = { ENQUIRY: 'Send question', QUOTE: 'Request quote', TEST_DRIVE: 'Request test drive', RESERVE: 'Request reservation', RENT: 'Request rental', TRADE_IN: 'Request valuation', FINANCING: 'Send request' };
const DONE: Record<FormKind, string> = {
  ENQUIRY: 'We have your question and will reply shortly.', QUOTE: 'We have your request and will send you a price shortly.', TEST_DRIVE: 'We have your request. Your test drive is not booked yet: we will confirm the time with you.',
  RESERVE: 'We have your request. The vehicle is not held yet: we will contact you to confirm it.', RENT: 'We have your request and will confirm the dates with you.', TRADE_IN: 'We have the details of your vehicle and will contact you with an estimate.', FINANCING: 'We have your request and will contact you about the next steps.',
};
const TIMES = Array.from({ length: 19 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const today = (plus = 0) => { const d = new Date(Date.now() + plus * 86_400_000); return new Date(+d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };
const blank = {
  name: '', email: '', phone: '', message: '', website: '', date: '', time: '10:00', until: '', paymentMethod: '',
  make: '', model: '', year: '', registrationNo: '', mileageKm: '', condition: '', amount: '', deposit: '', months: '36',
};

/** Every request a visitor can make to a dealership. Each is saved, reaches the team, and is answered from the dashboard. */
export default function DealershipForm({ kind, vehicle }: { kind: FormKind; vehicle?: FormVehicle | null }) {
  const { id: companyId, slug, currency } = useDealership();
  const { data: session } = useSession();
  const [form, setForm] = useState({ ...blank, amount: vehicle?.price ? String(vehicle.price) : '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');
  useEffect(() => {
    if (session?.user) setForm((f) => ({ ...f, name: f.name || session.user?.name || '', email: f.email || session.user?.email || '' }));
  }, [session]);
  const bind = (key: keyof typeof blank) => ({ value: form[key], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [key]: e.target.value })) });

  const submit = async () => {
    const { name, email, phone, message, website } = form;
    const customer = { customerName: name, customerEmail: email, customerPhone: phone, notes: message, website };
    const about = vehicle ? { propertyId: vehicle.id } : {};
    const contact = { companyId, clientName: name, clientEmail: email, clientPhone: phone, website };
    const base = `/api/site/${slug}/automotive`;
    switch (kind) {
      case 'ENQUIRY':
      case 'QUOTE': return send('/api/admin/inquiries', { ...contact, ...about, kind, message: message || `Please send me a quote for ${vehicle?.name}.` });
      case 'TEST_DRIVE': return send('/api/admin/showings', { ...contact, ...about, dateTime: new Date(`${form.date}T${form.time}`).toISOString(), notes: message });
      case 'RESERVE': return send(`${base}/reserve`, { ...customer, vehicleId: vehicle?.id, paymentMethod: form.paymentMethod || null });
      case 'RENT': return send(`${base}/rental-booking`, { ...customer, vehicleId: vehicle?.id, pickupDate: form.date, returnDate: form.until });
      case 'TRADE_IN': return send(`${base}/requests`, { type: kind, name, email, phone, website, notes: message, vehicleId: vehicle?.id, make: form.make, model: form.model, year: form.year || null, registrationNo: form.registrationNo, mileageKm: form.mileageKm || null, condition: form.condition || null });
      case 'FINANCING': return send(`${base}/requests`, { type: kind, name, email, phone, website, notes: message, vehicleId: vehicle?.id, amount: form.amount, deposit: form.deposit || 0, months: form.months });
    }
  };

  if (state === 'sent') {
    return (
      <div role="status" className="py-6 text-center">
        <CheckCircleIcon className="mx-auto h-14 w-14 text-emerald-600 dark:text-emerald-400" />
        <h3 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">Request sent</h3>
        {vehicle && <p className="mt-1 font-semibold text-slate-900 dark:text-white">{vehicle.name}</p>}
        <p className="mx-auto mt-2 max-w-sm text-sm text-slate-600 dark:text-slate-300">{DONE[kind]}</p>
        {reference && <p className="mt-3 text-sm text-slate-700 dark:text-slate-200">Your reference: <strong className="font-mono">{reference}</strong></p>}
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">We will write to {form.email}. You can also follow it under <a href="/automotive/profile" className="font-semibold underline">My account</a>.</p>
      </div>
    );
  }
  const optional = kind === 'QUOTE' || kind === 'TEST_DRIVE' || kind === 'RESERVE' || kind === 'RENT' || kind === 'TRADE_IN' || kind === 'FINANCING';
  return (
    <form className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      if (!companyId) return setError('The page is still loading. Please try again in a moment.');
      setState('sending');
      setError('');
      try {
        const answer = await submit();
        setReference(answer.data?.reference || '');
        setState('sent');
      } catch (err: any) {
        setError(err.message);
        setState('idle');
      }
    }}>
      {HINTS[kind] && <p className="text-sm text-slate-600 dark:text-slate-300 sm:col-span-2">{HINTS[kind]}</p>}
      {kind === 'TRADE_IN' && <>
        <label className={LABEL}>Make<input required className={FIELD} placeholder="Toyota" {...bind('make')} /></label>
        <label className={LABEL}>Model<input required className={FIELD} placeholder="Axio" {...bind('model')} /></label>
        <label className={LABEL}>Year<input type="number" inputMode="numeric" min={1950} max={new Date().getFullYear() + 1} className={FIELD} {...bind('year')} /></label>
        <label className={LABEL}>Mileage (km)<input type="number" inputMode="numeric" min={0} className={FIELD} {...bind('mileageKm')} /></label>
        <label className={LABEL}>Registration number<input className={FIELD} {...bind('registrationNo')} /></label>
        <label className={LABEL}>Condition<select className={FIELD} {...bind('condition')}><option value="">Choose</option>{['Excellent', 'Good', 'Fair', 'Poor'].map((c) => <option key={c}>{c}</option>)}</select></label>
      </>}
      {kind === 'FINANCING' && <>
        <label className={LABEL}>Amount to borrow ({currency})<input required type="number" inputMode="numeric" min={1} className={FIELD} {...bind('amount')} /></label>
        <label className={LABEL}>Deposit you can pay ({currency})<input type="number" inputMode="numeric" min={0} className={FIELD} {...bind('deposit')} /></label>
        <label className={`${LABEL} sm:col-span-2`}>Repay over<select className={FIELD} {...bind('months')}>{[12, 24, 36, 48, 60, 72].map((m) => <option key={m} value={m}>{m} months</option>)}</select></label>
      </>}
      {kind === 'TEST_DRIVE' && <>
        <label className={LABEL}>Date<input required type="date" min={today(1)} className={FIELD} {...bind('date')} /></label>
        <label className={LABEL}>Time<select className={FIELD} {...bind('time')}>{TIMES.map((t) => <option key={t}>{t}</option>)}</select></label>
      </>}
      {kind === 'RENT' && <>
        <label className={LABEL}>Pick up<input required type="date" min={today()} className={FIELD} {...bind('date')} /></label>
        <label className={LABEL}>Return<input required type="date" min={form.date || today(1)} className={FIELD} {...bind('until')} /></label>
        {vehicle?.price && form.date && form.until > form.date ? <p className="text-sm font-semibold sm:col-span-2">{formatPrice(vehicle.price * Math.round((+new Date(form.until) - +new Date(form.date)) / 86_400_000), currency)} in total</p> : null}
      </>}
      <label className={LABEL}>Your name<input required autoComplete="name" className={FIELD} {...bind('name')} /></label>
      <label className={LABEL}>Phone<input required type="tel" autoComplete="tel" minLength={7} className={FIELD} {...bind('phone')} /></label>
      <label className={`${LABEL} sm:col-span-2`}>Email<input required type="email" autoComplete="email" className={FIELD} {...bind('email')} /></label>
      {kind === 'RESERVE' && <label className={`${LABEL} sm:col-span-2`}>How would you like to pay the deposit?<select className={FIELD} {...bind('paymentMethod')}><option value="">I will decide later</option><option value="MPESA">M-Pesa</option><option value="BANK_TRANSFER">Bank transfer</option><option value="CARD">Card</option><option value="CASH">Cash at the showroom</option></select></label>}
      <label className={`${LABEL} sm:col-span-2`}>{optional ? 'Anything else? (optional)' : 'Your question'}<textarea required={!optional} rows={3} className={FIELD} {...bind('message')} /></label>
      {/* Only a bot fills this in. */}
      <input tabIndex={-1} aria-hidden="true" autoComplete="off" className="hidden" {...bind('website')} />
      {error && <p role="alert" className={`${ERROR} sm:col-span-2`}>{error}</p>}
      <button type="submit" disabled={state === 'sending'} className={`${PRIMARY} sm:col-span-2`}>{state === 'sending' ? 'Sending…' : BUTTONS[kind]}</button>
    </form>
  );
}
