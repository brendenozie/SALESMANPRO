'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useStoreContext } from '@/contexts/StoreContext';

interface Props {
  bookingId: string;
  companyId: string;
  staffList: { id: string; name: string; jobTitle?: string | null }[];
  onChanged: (booking: { status: string; bookingDate: string; startTime: string; balance?: { paid: number; due: number } }) => void;
}

const FINAL = ['COMPLETED', 'CANCELLED', 'REJECTED', 'NO_SHOW', 'EXPIRED'];
const PLACE: Record<string, string> = { ON_SITE: 'At the business', CUSTOMER_LOCATION: "At the customer's address", REMOTE: 'Online or by phone' };
const words = (s?: string) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : '');
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

/** Everything about one booking, live from the booking API: who, where, money, messages and history. */
export default function BookingDetailPanel({ bookingId, companyId, staffList, onChanged }: Props) {
  const slug = String(useParams()?.slug || '');
  const currency = useStoreContext()?.storeFormData?.currency || 'KES';
  const [teamNote, setTeamNote] = useState('');
  const [b, setB] = useState<any>(null);
  const [access, setAccess] = useState({ schedule: false, payments: false });
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [reply, setReply] = useState('');
  const [method, setMethod] = useState('CASH');
  const [move, setMove] = useState<{ date: string; time: string } | null>(null);
  const [back, setBack] = useState<{ date: string; time: string } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/services/bookings?companyId=${companyId}&id=${bookingId}`);
    const body = await res.json().catch(() => null);
    const row = body?.data?.[0];
    setMissing(!row);
    if (body?.access) setAccess(body.access);
    if (row) setB(row);
    return row;
  }, [bookingId, companyId]);

  useEffect(() => {
    setB(null);
    setNote(null);
    setMove(null);
    setBack(null);
    setReply('');
    setTeamNote('');
    load().catch(() => setMissing(true));
  }, [load]);

  const act = async (name: string, change: Record<string, any>, done: string) => {
    setBusy(name);
    setNote(null);
    try {
      const res = await fetch('/api/services/bookings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId, id: bookingId, ...change }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) throw new Error((typeof body?.error === 'string' && body.error) || body?.message || 'That did not work. Please try again.');
      setNote({ ok: true, text: done });
      const row = await load();
      if (row) onChanged(row);
      return true;
    } catch (err: any) {
      setNote({ ok: false, text: String(err?.message).replace(/^Slot conflict: /, '') });
      return false;
    } finally {
      setBusy('');
    }
  };

  // Older appointment types have no booking record behind them.
  if (missing) return null;
  if (!b) return <div className="h-40 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" aria-label="Loading booking" />;

  const { balance } = b;
  const open = !FINAL.includes(b.status);
  const money = (n: number) => `${currency} ${Number(n || 0).toLocaleString()}`;
  const messages = Array.isArray(b.messages) ? b.messages : [];
  const updates = Array.isArray(b.customerUpdates) ? b.customerUpdates : [];
  const history = Array.isArray(b.auditHistory) ? b.auditHistory : [];
  const teamNotes = Array.isArray(b.propertyDetails?.teamNotes) ? b.propertyDetails.teamNotes : [];
  const failed = updates.filter((u: any) => u.status === 'FAILED' || u.status === 'NO_CHANNEL');
  const field = 'rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100';
  const button = 'rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-semibold text-slate-800 dark:text-slate-100 disabled:opacity-50';
  const Title = ({ children }: { children: React.ReactNode }) => <h4 className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{children}</h4>;

  return (
    <div className="space-y-6 text-sm text-slate-700 dark:text-slate-300">
      {note && (
        <p role="status" className={`rounded-lg p-3 ${note.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200'}`}>{note.text}</p>
      )}

      {b.status === 'RESCHEDULE_REQUESTED' && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950">
          <Title>The customer asked for a new time</Title>
          <p>
            {b.propertyDetails?.previousSlot ? `From ${b.propertyDetails.previousSlot.date} ${b.propertyDetails.previousSlot.startTime} to ` : ''}
            {String(b.bookingDate).slice(0, 10)} {b.startTime}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => act('accept', { status: 'CONFIRMED' }, 'New time accepted. The customer has been told.')}>Accept new time</button>
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => act('decline', { action: 'DECLINE_RESCHEDULE' }, 'Original time kept. The customer has been told.')}>Keep original time</button>
          </div>
        </section>
      )}

      <section>
        <Title>Customer</Title>
        <p className="font-medium text-slate-900 dark:text-slate-100">{b.customerName}</p>
        <p><a className="underline" href={`tel:${b.customerPhone}`}>{b.customerPhone}</a>{b.customerEmail ? ` - ${b.customerEmail}` : ''}</p>
        <p className="mt-2">{PLACE[b.serviceLocationType] || words(b.serviceLocationType)}{b.serviceAddress ? `: ${b.serviceAddress}` : ''}{b.propertyDetails?.serviceArea ? ` (${b.propertyDetails.serviceArea})` : ''}</p>
        {b.customerInstructions && <p className="mt-2 whitespace-pre-line rounded-lg bg-slate-50 p-3 dark:bg-slate-900">{b.customerInstructions}</p>}
        <p className="mt-2 text-slate-500 dark:text-slate-400">Reference {b.bookingReference}, via {words(b.channel)}{b.propertyDetails?.packageName ? `, ${b.propertyDetails.packageName} package` : ''}</p>
      </section>

      <section>
        <Title>Who and when</Title>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Assigned to"
            className={field}
            value={b.assignedStaffId || ''}
            disabled={!open || !access.schedule || Boolean(busy)}
            onChange={(e) => act('assign', { assignedStaffId: e.target.value }, e.target.value ? 'Assigned. They have been notified.' : 'No one is assigned now.')}
          >
            <option value="">Not assigned</option>
            {b.assignedStaff && !staffList.some((s) => s.id === b.assignedStaffId) && <option value={b.assignedStaffId}>{b.assignedStaff.user?.name || b.assignedStaff.jobTitle}</option>}
            {staffList.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {open && access.schedule && !move && <button type="button" className={button} onClick={() => setMove({ date: String(b.bookingDate).slice(0, 10), time: b.startTime })}>Move</button>}
        </div>
        {move && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input aria-label="New date" type="date" className={field} value={move.date} onChange={(e) => setMove({ ...move, date: e.target.value })} />
            <input aria-label="New time" type="time" className={field} value={move.time} onChange={(e) => setMove({ ...move, time: e.target.value })} />
            <button type="button" className={button} disabled={Boolean(busy)} onClick={async () => { if (await act('move', { newDate: move.date, newStartTime: move.time }, 'Moved. The customer has been told.')) setMove(null); }}>Save</button>
            <button type="button" className="px-2 text-sm underline" onClick={() => setMove(null)}>Cancel</button>
          </div>
        )}
        {(b.propertyDetails?.returnVisit || b.vertical === 'DRYCLEANING_LAUNDRY') && (
          <div className="mt-3">
            <p>
              {b.propertyDetails?.returnVisit ? `${b.propertyDetails.returnVisit.method === 'DELIVER' ? 'Bring clothes back' : 'Customer picks up'}: ${b.propertyDetails.returnVisit.date} ${b.propertyDetails.returnVisit.startTime}` : 'No return time agreed'}
              {open && access.schedule && !back && <button type="button" className={`ml-2 ${button}`} onClick={() => setBack({ date: b.propertyDetails?.returnVisit?.date || String(b.bookingDate).slice(0, 10), time: b.propertyDetails?.returnVisit?.startTime || b.startTime })}>Change return</button>}
            </p>
            {back && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input aria-label="Return date" type="date" className={field} value={back.date} onChange={(e) => setBack({ ...back, date: e.target.value })} />
                <input aria-label="Return time" type="time" className={field} value={back.time} onChange={(e) => setBack({ ...back, time: e.target.value })} />
                <button type="button" className={button} disabled={Boolean(busy)} onClick={async () => { if (await act('return', { action: 'SET_RETURN', returnDate: back.date, returnTime: back.time }, 'Return time saved. The customer will be sent a message.')) setBack(null); }}>Save</button>
                <button type="button" className="px-2 text-sm underline" onClick={() => setBack(null)}>Cancel</button>
              </div>
            )}
          </div>
        )}
        {b.jobCards?.length > 0 && (
          <p className="mt-3">
            Job card{' '}
            {b.jobCards.map((j: any) => <Link key={j.id} className="mr-2 underline" href={`/admin/${slug}/job-cards?jobId=${j.id}`}>{j.jobNumber} ({words(j.stage)})</Link>)}
          </p>
        )}
      </section>

      <section>
        <Title>Payment</Title>
        <dl className="space-y-1">
          <div className="flex justify-between"><dt>Total</dt><dd>{money(balance.total)}</dd></div>
          <div className="flex justify-between"><dt>Received</dt><dd>{money(balance.paid)}</dd></div>
          <div className="flex justify-between font-semibold text-slate-900 dark:text-slate-100"><dt>Still to pay</dt><dd>{money(balance.due)}</dd></div>
        </dl>
        {/REFUNDED/.test(b.paymentStatus) && <p className="mt-1">{words(b.paymentStatus)}</p>}
        {access.payments && balance.due > 0 && !['CANCELLED', 'REJECTED', 'EXPIRED'].includes(b.status) && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select aria-label="Paid by" className={field} value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="CASH">Cash</option>
              <option value="MPESA">M-Pesa to our till</option>
              <option value="CARD">Card</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
            </select>
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => act('pay', { paymentStatus: 'COMPLETED', paymentMethod: method }, 'Payment recorded.')}>Record {money(balance.due)} received</button>
          </div>
        )}
      </section>

      <section>
        <Title>Team notes</Title>
        <p className="mb-2 text-slate-500 dark:text-slate-400">Only your team sees these.</p>
        {b.notes && b.notes !== b.marketplaceListing?.name && <p className="mb-2 whitespace-pre-line rounded-lg bg-slate-50 p-3 dark:bg-slate-900">{b.notes}</p>}
        {teamNotes.length > 0 && (
          <ul className="mb-3 space-y-2">
            {teamNotes.map((n: any, i: number) => (
              <li key={i} className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
                <p className="whitespace-pre-line">{n.text}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{n.by}, {when(n.at)}</p>
              </li>
            ))}
          </ul>
        )}
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (teamNote.trim() && (await act('note', { action: 'NOTE', note: teamNote.trim() }, 'Note saved.'))) setTeamNote(''); }}>
          <input aria-label="Note for the team" maxLength={1000} className={`${field} min-w-0 flex-1`} value={teamNote} onChange={(e) => setTeamNote(e.target.value)} placeholder="Add a note for the team" />
          <button type="submit" className={button} disabled={!teamNote.trim() || Boolean(busy)}>Add</button>
        </form>
      </section>

      <section>
        <Title>Messages with the customer</Title>
        {messages.length > 0 && (
          <ul className="mb-3 space-y-2">
            {messages.map((m: any) => (
              <li key={m.id} className={`rounded-lg p-3 ${m.from === 'CUSTOMER' ? 'bg-slate-100 dark:bg-slate-800' : 'ml-6 bg-indigo-50 dark:bg-indigo-950'}`}>
                <p className="whitespace-pre-line">{m.text}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{m.name}, {when(m.at)}</p>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={async (e) => { e.preventDefault(); if (reply.trim() && (await act('message', { action: 'MESSAGE', message: reply.trim() }, 'Message added. The customer will be sent a copy.'))) setReply(''); }}>
          <textarea aria-label="Message to the customer" rows={2} maxLength={1000} className={`${field} w-full`} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={`Write to ${b.customerName}`} />
          <div className="mt-2 flex gap-2">
            <button type="submit" className={button} disabled={!reply.trim() || Boolean(busy)}>Send</button>
            {b.status === 'CONFIRMED' && <button type="button" className={button} disabled={Boolean(busy)} onClick={() => act('remind', { action: 'SEND_REMINDER' }, 'Reminder sent.')}>Send a reminder</button>}
          </div>
        </form>
        {failed.length > 0 && (
          <p className="mt-3 rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            {failed.length} update{failed.length === 1 ? ' has' : 's have'} not reached the customer. {failed.some((u: any) => u.status === 'NO_CHANNEL') ? 'Connect WhatsApp, SMS or email, or call them.' : 'We keep trying. Call them if it is urgent.'}
          </p>
        )}
      </section>

      {b.reviewRating && (
        <section>
          <Title>Review</Title>
          <p>{b.reviewRating} out of 5{b.reviewComment ? `: ${b.reviewComment}` : ''}</p>
        </section>
      )}

      <details>
        <summary className="cursor-pointer font-semibold text-slate-900 dark:text-slate-100">History</summary>
        <ul className="mt-2 space-y-1.5">
          {[...history].reverse().map((h: any, i) => <li key={i}>{when(h.timestamp)}: {h.reason || words(h.toStatus)}</li>)}
          {updates.map((u: any) => <li key={u.id}>{when(u.at)}: customer update &quot;{words(u.event)}&quot; {u.status === 'SENT' ? `sent by ${words(u.channel)}` : words(u.status)}</li>)}
        </ul>
      </details>
    </div>
  );
}
