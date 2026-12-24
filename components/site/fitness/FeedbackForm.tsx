'use client';

import React, { useState } from 'react';
import { CARD, ERROR, FIELD, LABEL, MUTED, SECONDARY, send } from './ui';

/** From someone who has been. The gym reads it before anyone else does. */
export default function FeedbackForm({ slug }: { slug: string }) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  if (state === 'sent') return <p role="status" className={`${CARD} font-bold`}>Thank you. The gym has your feedback.</p>;
  return (
    <form className={`${CARD} space-y-4`} onSubmit={async (e) => {
      e.preventDefault();
      if (!rating) return setError('Choose a number from 1 to 5.');
      setState('sending');
      setError('');
      try { await send(`/api/site/${encodeURIComponent(slug)}/fitness/reviews`, { rating, body }); setState('sent'); } catch (err: any) { setError(err.message); setState('idle'); }
    }}>
      <h2 className="text-2xl font-black uppercase italic tracking-tight">How is it going?</h2>
      <fieldset><legend className={LABEL}>From 1 (poor) to 5 (great)</legend><div className="flex gap-2">{[1, 2, 3, 4, 5].map((n) => <label key={n} className={`flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border font-black focus-within:ring-2 focus-within:ring-[var(--gym)] ${rating === n ? 'border-[var(--gym)] bg-[var(--gym)] text-[color:var(--gym-ink)]' : 'border-neutral-300 dark:border-neutral-700'}`}><input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />{n}</label>)}</div></fieldset>
      <label className="block"><span className={LABEL}>What went well, or what should change?</span><textarea required minLength={5} rows={3} value={body} onChange={(e) => setBody(e.target.value)} className={FIELD} /></label>
      <p className={`text-sm ${MUTED}`}>The gym may show it on this website with your name.</p>
      {error && <p role="alert" className={ERROR}>{error}</p>}
      <button type="submit" disabled={state === 'sending'} className={SECONDARY}>{state === 'sending' ? 'Sending…' : 'Send feedback'}</button>
    </form>
  );
}
