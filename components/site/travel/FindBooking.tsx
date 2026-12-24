'use client';

import React, { useState } from 'react';
import { CARD, ERROR, FIELD, LABEL, PRIMARY, send } from './ui';

/** Opens a booking without signing in: its reference, and the email or phone it was made with. */
export default function FindBooking({ slug, onFound }: { slug: string; onFound: (token: string) => void }) {
  const [form, setForm] = useState({ reference: '', contact: '' });
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  return (
    <form
      className={`${CARD} space-y-4`}
      onSubmit={async (e) => {
        e.preventDefault();
        setState({ busy: true });
        try {
          const r = await send(`/api/site/${encodeURIComponent(slug)}/travel/bookings/manage`, { action: 'FIND', ...form });
          onFound(r.data.token);
        } catch (err: any) {
          setState({ error: err.message });
        }
      }}
    >
      <label className="block"><span className={LABEL}>Booking reference</span><input required value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="TRV-20260101-AB12CD34" className={FIELD} /></label>
      <label className="block"><span className={LABEL}>Email or phone you booked with</span><input required value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} className={FIELD} /></label>
      {state.error && <p role="alert" className={ERROR}>{state.error}</p>}
      <button type="submit" disabled={state.busy} className={PRIMARY}>{state.busy ? 'Looking…' : 'Find my booking'}</button>
    </form>
  );
}
