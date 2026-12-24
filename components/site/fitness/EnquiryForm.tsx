'use client';

import React, { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useStoreContext } from '@/contexts/StoreContext';
import { ERROR, FIELD, LABEL, MUTED, PRIMARY, send } from './ui';

/** A question to the gym. It is saved as an enquiry, and the team is told. */
export default function EnquiryForm({ interest, buttonLabel = 'Send message' }: { interest?: string; buttonLabel?: React.ReactNode }) {
  const slug = (useStoreContext()?.storeFormData as any)?.slug;
  const { data: session } = useSession();
  const [form, setForm] = useState({ name: '', email: '', phone: '', interest: interest || '', notes: '', website: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  useEffect(() => { if (session?.user) setForm((f) => ({ ...f, name: f.name || session.user?.name || '', email: f.email || session.user?.email || '' })); }, [session]);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<any>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  if (state === 'sent') return <div role="status"><h3 className="text-2xl font-black">Your message is with us</h3><p className={`mt-2 ${MUTED}`}>We will reply to {form.phone || form.email}.</p></div>;
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      if (!slug) return setError('The page is still loading. Please try again in a moment.');
      setState('sending');
      setError('');
      try { await send(`/api/site/${encodeURIComponent(slug)}/fitness/leads`, form); setState('sent'); } catch (err: any) { setError(err.message); setState('idle'); }
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className={LABEL}>Your name</span><input required autoComplete="name" value={form.name} onChange={set('name')} className={FIELD} /></label>
        <label><span className={LABEL}>Phone</span><input type="tel" required={!form.email} autoComplete="tel" value={form.phone} onChange={set('phone')} className={FIELD} /></label>
      </div>
      <label className="block"><span className={LABEL}>Email</span><input type="email" required={!form.phone} autoComplete="email" value={form.email} onChange={set('email')} className={FIELD} /></label>
      <label className="block"><span className={LABEL}>What are you interested in?</span><select value={form.interest} onChange={set('interest')} className={FIELD}><option value="">Choose one (optional)</option>{[...new Set([interest, 'Membership', 'Classes', 'Personal training', 'A first visit', 'Something else'].filter(Boolean))].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
      <label className="block"><span className={LABEL}>Your message</span><textarea required rows={4} value={form.notes} onChange={set('notes')} className={FIELD} /></label>
      {/* Only a bot fills this in. */}
      <input tabIndex={-1} aria-hidden="true" autoComplete="off" value={form.website} onChange={set('website')} className="hidden" />
      {error && <p role="alert" className={ERROR}>{error}</p>}
      <button type="submit" disabled={state === 'sending'} className={`${PRIMARY} w-full`}>{state === 'sending' ? 'Sending…' : buttonLabel}</button>
    </form>
  );
}
