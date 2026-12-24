'use client';

import React, { useState } from 'react';
import { CheckCircleIcon } from '@heroicons/react/24/outline';
import { useDealership } from '@/components/site/automotive/hooks';
import { CARD, ERROR, FIELD, LABEL, PAGE, PRIMARY, send, WIDTH } from '@/components/site/automotive/ui';

const blank = { customerName: '', customerPhone: '', customerEmail: '', bookingDate: '', startTime: '09:00', serviceType: 'Routine service', vehicleMake: '', vehicleModel: '', vehicleYear: '', vehiclePlate: '', mileage: '', notes: '', website: '' };
const KINDS = ['Routine service', 'Brakes and suspension', 'Engine diagnosis', 'Inspection before buying', 'Bodywork and cleaning', 'Something else'];

/** Books a visit to the workshop. */
export default function WorkshopPage() {
  const { slug } = useDealership();
  const [form, setForm] = useState(blank);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const bind = (key: keyof typeof blank) => ({ value: form[key], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value }) });
  return (
    <div className={PAGE}>
      <div className={`${WIDTH} max-w-3xl py-10`}>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Book a service</h1>
        <div className={`${CARD} mt-8 p-5 sm:p-8`}>
          {state === 'sent' ? (
            <div role="status" className="py-6 text-center">
              <CheckCircleIcon className="mx-auto h-14 w-14 text-emerald-600 dark:text-emerald-400" />
              <h2 className="mt-3 text-xl font-bold">{result?.status === 'CONFIRMED' ? 'Your visit is booked' : 'We have your request'}</h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{form.bookingDate} at {form.startTime}.{result?.status === 'CONFIRMED' ? '' : ' We will confirm it with you.'}</p>
              {result?.bookingReference && <p className="mt-3 text-sm">Your reference: <strong className="font-mono">{result.bookingReference}</strong></p>}
            </div>
          ) : (
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
              e.preventDefault();
              setState('sending'); setError('');
              try { setResult((await send(`/api/site/${slug}/automotive/service-booking`, form)).data); setState('sent'); }
              catch (err: any) { setError(err.message); setState('idle'); }
            }}>
              <label className={`${LABEL} sm:col-span-2`}>What do you need?<select className={FIELD} {...bind('serviceType')}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
              <label className={LABEL}>Date<input required type="date" min={new Date().toISOString().slice(0, 10)} className={FIELD} {...bind('bookingDate')} /></label>
              <label className={LABEL}>Time<input required type="time" className={FIELD} {...bind('startTime')} /></label>
              <label className={LABEL}>Make<input className={FIELD} {...bind('vehicleMake')} /></label>
              <label className={LABEL}>Model<input className={FIELD} {...bind('vehicleModel')} /></label>
              <label className={LABEL}>Registration number<input className={FIELD} {...bind('vehiclePlate')} /></label>
              <label className={LABEL}>Mileage (km)<input type="number" min={0} inputMode="numeric" className={FIELD} {...bind('mileage')} /></label>
              <label className={LABEL}>Your name<input required autoComplete="name" className={FIELD} {...bind('customerName')} /></label>
              <label className={LABEL}>Phone<input required type="tel" minLength={7} autoComplete="tel" className={FIELD} {...bind('customerPhone')} /></label>
              <label className={`${LABEL} sm:col-span-2`}>Email (optional)<input type="email" autoComplete="email" className={FIELD} {...bind('customerEmail')} /></label>
              <label className={`${LABEL} sm:col-span-2`}>What should we know? (optional)<textarea rows={3} className={FIELD} {...bind('notes')} /></label>
              <input tabIndex={-1} aria-hidden="true" autoComplete="off" className="hidden" {...bind('website')} />
              {error && <p role="alert" className={`${ERROR} sm:col-span-2`}>{error}</p>}
              <button type="submit" disabled={state === 'sending'} className={`${PRIMARY} sm:col-span-2`}>{state === 'sending' ? 'Sending…' : 'Book'}</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
