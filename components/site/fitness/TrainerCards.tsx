'use client';

import React, { useState } from 'react';
import { useSession } from 'next-auth/react';
import type { PublicTrainer } from '@/lib/fitness/publicFitness';
import { Dialog, ERROR, FIELD, goToSignIn, LABEL, MUTED, PRIMARY, send } from './ui';

function SessionDialog({ slug, trainer, branches, onClose }: { slug: string; trainer: PublicTrainer; branches: Array<{ id: string; name: string }>; onClose: () => void }) {
  const { status } = useSession();
  const [form, setForm] = useState({ date: '', time: '09:00', minutes: '60', locationId: branches[0]?.id || '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<any>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Dialog title={`Train with ${trainer.name}`} onClose={onClose}>
      {sent ? <p role="status" className="text-lg font-bold">{sent}</p> : status !== 'authenticated' ? (
        <div className="space-y-4"><p>Sign in so we can confirm your session with you.</p><button type="button" onClick={() => goToSignIn()} className={PRIMARY}>Sign in</button></div>
      ) : (
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            // The gym's own clock, whatever the visitor's computer is set to.
            const r = await send(`/api/site/${encodeURIComponent(slug)}/fitness/bookings`, { educatorId: trainer.id, locationId: form.locationId || null, startTime: `${form.date}T${form.time}:00+03:00`, minutes: Number(form.minutes), notes: form.notes || null });
            setSent(r.message);
          } catch (err: any) {
            if (err.status === 401) return goToSignIn();
            setError(err.message);
          } finally { setBusy(false); }
        }}>
          <p className={MUTED}>Choose a time that suits you. The gym confirms it and tells you the price before you pay.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className={LABEL}>Day</span><input required type="date" min={today} value={form.date} onChange={set('date')} className={FIELD} /></label>
            <label><span className={LABEL}>Start</span><input required type="time" value={form.time} onChange={set('time')} className={FIELD} /></label>
            <label><span className={LABEL}>Length</span><select value={form.minutes} onChange={set('minutes')} className={FIELD}><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">1 hour</option><option value="90">1 hour 30</option></select></label>
            {branches.length > 0 && <label><span className={LABEL}>Branch</span><select value={form.locationId} onChange={set('locationId')} className={FIELD}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
          </div>
          <label className="block"><span className={LABEL}>Goals, injuries or anything we should know (optional)</span><textarea rows={3} value={form.notes} onChange={set('notes')} className={FIELD} /></label>
          {error && <p role="alert" className={ERROR}>{error}</p>}
          <button type="submit" disabled={busy} className={`${PRIMARY} w-full`}>{busy ? 'Sending…' : 'Ask for this session'}</button>
        </form>
      )}
    </Dialog>
  );
}

export default function TrainerCards({ slug, trainers, branches }: { slug: string; trainers: PublicTrainer[]; branches: Array<{ id: string; name: string }> }) {
  const [chosen, setChosen] = useState<PublicTrainer | null>(null);
  return (
    <>
      <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {trainers.map((t) => (
          <li key={t.id} className="flex flex-col">
            <div className="aspect-[4/5] overflow-hidden rounded-3xl bg-neutral-200 dark:bg-neutral-800">
              {t.photo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={t.photo} alt={t.name} loading="lazy" className="h-full w-full object-cover" />
                : <div aria-hidden className="flex h-full items-center justify-center text-7xl font-black italic text-neutral-400 dark:text-neutral-600">{t.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}</div>}
            </div>
            <h3 className="mt-5 text-2xl font-black uppercase italic tracking-tight">{t.name}</h3>
            {t.specialty && <p className="font-semibold">{t.specialty}</p>}
            {t.bio && <p className={`mt-2 line-clamp-4 ${MUTED}`}>{t.bio}</p>}
            {t.certifications.length > 0 && <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">{t.certifications.join(', ')}</p>}
            <div className="mt-4 flex flex-1 items-end"><button type="button" onClick={() => setChosen(t)} className={PRIMARY}>Book a session</button></div>
          </li>
        ))}
      </ul>
      {chosen && <SessionDialog slug={slug} trainer={chosen} branches={branches} onClose={() => setChosen(null)} />}
    </>
  );
}
