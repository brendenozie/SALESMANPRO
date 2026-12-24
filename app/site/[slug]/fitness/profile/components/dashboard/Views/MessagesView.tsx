'use client';

import React, { useState } from 'react';
import { CARD, ERROR, FIELD, formatDate, LABEL, MUTED, PRIMARY, send } from '@/components/site/fitness/ui';

const TOPICS = ['Pause my membership', 'Change my plan', 'Cancel my membership', 'A payment or refund', 'My trainer', 'Something else'];

/** Messages to the gym and its answers. They are the gym's enquiries, so staff reply from there. */
export default function MessagesView({ slug, user, messages, onSent }: { slug: string; user: { name: string; email: string; phone?: string | null }; messages: any[]; onSent: () => void }) {
  const [topic, setTopic] = useState('');
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        setState('sending');
        setError('');
        try {
          await send(`/api/site/${encodeURIComponent(slug)}/fitness/leads`, { name: user.name, email: user.email, phone: user.phone || '', interest: topic, notes: text });
          setText('');
          setState('sent');
          onSent();
        } catch (err: any) { setError(err.message); setState('idle'); }
      }}>
        <h2 className="text-2xl font-black uppercase italic tracking-tight">Write to the gym</h2>
        <label className="block"><span className={LABEL}>About</span><select required value={topic} onChange={(e) => setTopic(e.target.value)} className={FIELD}><option value="">Choose one</option>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label className="block"><span className={LABEL}>Message</span><textarea required rows={5} value={text} onChange={(e) => { setText(e.target.value); setState('idle'); }} className={FIELD} /></label>
        {error && <p role="alert" className={ERROR}>{error}</p>}
        {state === 'sent' && <p role="status" className="font-bold">Sent. The answer comes here and to your email.</p>}
        <button type="submit" disabled={state === 'sending'} className={PRIMARY}>{state === 'sending' ? 'Sending…' : 'Send'}</button>
      </form>
      <section aria-label="Your messages" className="space-y-4">
        {messages.length === 0 && <p className={MUTED}>You have not written to the gym yet.</p>}
        {messages.map((m) => (
          <article key={m.id} className={CARD}>
            {m.about && <h3 className="font-black">{m.about}</h3>}
            <ul className="mt-3 space-y-3">{m.thread.map((t: any, i: number) => <li key={i}><p className={`text-sm font-bold ${MUTED}`}>{t.from === 'ME' ? 'You' : 'The gym'}, {formatDate(t.at)}</p><p className="whitespace-pre-line">{t.text}</p></li>)}</ul>
            {m.thread.length === 1 && <p className={`mt-3 text-sm ${MUTED}`}>Waiting for an answer.</p>}
          </article>
        ))}
      </section>
    </div>
  );
}
