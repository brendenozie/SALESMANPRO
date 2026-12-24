'use client';

import React, { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useStoreContext } from '@/contexts/StoreContext';
import { ERROR, FIELD, LABEL, PRIMARY, send } from './ui';

/** A question to the business. It is saved as an enquiry, and the team is told. */
export default function EnquiryForm({ about, aboutId, buttonLabel = 'Send message' }: { about?: string; aboutId?: string; buttonLabel?: React.ReactNode }) {
  const { storeFormData } = useStoreContext();
  const { data: session } = useSession();
  const [form, setForm] = useState({ clientName: '', clientEmail: '', clientPhone: '', interest: '', message: '', website: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  useEffect(() => {
    if (session?.user) setForm((f) => ({ ...f, clientName: f.clientName || session.user?.name || '', clientEmail: f.clientEmail || session.user?.email || '' }));
  }, [session]);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  if (state === 'sent') {
    return (
      <div role="status" className="py-8 text-center">
        <h3 className="font-serif text-2xl font-bold text-slate-900 dark:text-white">Your message is with us</h3>
        <p className="mt-2 text-slate-600 dark:text-slate-300">We will reply to {form.clientEmail}{form.clientPhone ? ` or ${form.clientPhone}` : ''}.</p>
        <button type="button" onClick={() => { setForm((f) => ({ ...f, message: '' })); setState('idle'); }} className="mt-4 font-semibold text-indigo-600 hover:underline dark:text-indigo-400">Send another message</button>
      </div>
    );
  }
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const companyId = (storeFormData as any)?.id || (storeFormData as any)?.slug;
        if (!companyId) return setError('The page is still loading. Please try again in a moment.');
        setState('sending');
        setError('');
        const { interest, ...details } = form;
        try {
          await send('/api/admin/inquiries', { ...details, companyId, propertyId: aboutId, propertyName: about || interest || undefined });
          setState('sent');
        } catch (err: any) {
          setError(err.message);
          setState('idle');
        }
      }}
    >
      {about && <p className="font-semibold text-slate-900 dark:text-white">About: {about}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className={LABEL}>Your name</span><input required autoComplete="name" value={form.clientName} onChange={set('clientName')} className={FIELD} /></label>
        <label><span className={LABEL}>Phone (optional)</span><input type="tel" autoComplete="tel" value={form.clientPhone} onChange={set('clientPhone')} className={FIELD} /></label>
      </div>
      <label className="block"><span className={LABEL}>Email</span><input required type="email" autoComplete="email" value={form.clientEmail} onChange={set('clientEmail')} className={FIELD} /></label>
      {!about && <label className="block"><span className={LABEL}>Where would you like to go? (optional)</span><input value={form.interest} onChange={set('interest')} className={FIELD} /></label>}
      <label className="block"><span className={LABEL}>Your message</span><textarea required rows={4} value={form.message} onChange={set('message')} className={FIELD} /></label>
      {/* Only a bot fills this in. */}
      <input tabIndex={-1} aria-hidden="true" autoComplete="off" value={form.website} onChange={set('website')} className="hidden" />
      {error && <p role="alert" className={ERROR}>{error}</p>}
      <button type="submit" disabled={state === 'sending'} className={`${PRIMARY} w-full`}>{state === 'sending' ? 'Sending…' : buttonLabel}</button>
    </form>
  );
}
