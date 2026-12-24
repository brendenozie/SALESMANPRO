'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import type { StaffBooking } from '@/lib/travel/adminBookings';
import { partyText } from '@/lib/travel/bookingRules';
import { Abilities, api, Badge, BUTTON, DANGER, day, Field, INPUT, moment, money, PANEL, PRIMARY, Sheet, STATUS_WORDS, Team } from './kit';

const EVENTS: Record<string, string> = {
  REQUESTED: 'Request received', CONFIRMED: 'Confirmation', PAYMENT_RECEIVED: 'Payment received', CHANGED: 'Change', CANCELLED: 'Cancellation', HOLD_EXPIRED: 'Places released',
  REFUNDED: 'Refund', PAID_NEEDS_HELP: 'Paid, needs help', TRIP_UPDATED: 'Trip news', STORE_MESSAGE: 'Your message', BALANCE_REMINDER: 'Balance reminder', PRE_DEPARTURE: 'Departure reminder', FEEDBACK: 'Review invitation',
};
const DELIVERY: Record<string, string> = { SENT: 'sent', PENDING: 'waiting to be sent', FAILED: 'not delivered yet, will be retried', NO_CHANNEL: 'not sent: no working email or phone channel' };
const ACTIONS: Record<string, string> = {
  BOOKED_ONLINE: 'Booked on the website', BOOKED_BY_STAFF: 'Booked by staff', STATUS_CHANGED: 'Status', DETAILS_CHANGED: 'Details changed', ASSIGNED: 'Assigned', PAYMENT_VERIFIED: 'Online payment confirmed',
  PAYMENT_RECORDED: 'Payment recorded', REFUND_RECORDED: 'Refund recorded', MESSAGE_TO_CUSTOMER: 'Wrote to the customer', MESSAGE_FROM_CUSTOMER: 'Message from the customer', PROBLEM_REPORTED: 'Problem reported',
};
type Task = '' | 'pay' | 'refund' | 'cancel' | 'message' | 'problem';

export default function BookingDetails({ booking: b, companyId, may, team, onClose, onEdit, onSaved, onDeleted }: {
  booking: StaffBooking; companyId: string; may: Abilities; team: Team; onClose: () => void; onEdit: () => void; onSaved: (b: StaffBooking) => void; onDeleted: (id: string) => void;
}) {
  const [task, setTask] = useState<Task>('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ amount: '', method: 'MPESA', reference: '', note: '', urgent: false });
  const cur = b.currency;
  const started = b.startDate && b.startDate <= new Date().toISOString().slice(0, 10);

  const save = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    try {
      const { data } = await api<StaffBooking>(`travel-bookings/${b.id}`, companyId, 'PUT', body);
      onSaved(data);
      setTask('');
      toast.success(done);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const open = (next: Task) => {
    setForm({ amount: next === 'pay' ? String(b.balanceDue) : next === 'refund' ? String(b.amountPaid - b.refundAmount) : '', method: 'MPESA', reference: '', note: '', urgent: false });
    setTask(task === next ? '' : next);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (task === 'pay') save({ recordPaymentAmount: Number(form.amount), paymentMethod: form.method, paymentReference: form.reference || null }, 'Payment recorded');
    if (task === 'refund') save({ refundAmount: Number(form.amount), refundReference: form.reference || null, refundNote: form.note || null }, 'Refund recorded');
    if (task === 'cancel') save({ status: 'CANCELLED', cancellationReason: form.note || null }, 'Booking cancelled');
    if (task === 'message') save({ messageToCustomer: form.note }, 'Message sent to the customer');
    if (task === 'problem') save({ problem: { text: form.note, urgent: form.urgent } }, 'The managers have been told');
  };
  const paid = b.payments.filter((p) => p.status !== 'PENDING' || Date.now() - new Date(p.at).getTime() < 3600_000);

  return (
    <Sheet wide title={b.title} onClose={onClose}>
      <div className="space-y-5">
        <section className={`${PANEL} p-5`}>
          <div className="flex flex-wrap items-center gap-3">
            <Badge status={b.status} label={b.awaitingPayment ? 'Customer is paying' : undefined} />
            <span className="font-mono text-sm">{b.bookingRef}</span>
          </div>
          {b.refundPending > 0 && <p className="mt-3 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">You still hold {money(cur, b.refundPending)} for this cancelled trip. Return what is owed, then record the refund.</p>}
          {b.cancellationReason && <p className="mt-3 text-sm">Reason: {b.cancellationReason}</p>}
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
            <Fact label="Customer">{b.customerName}<br />{b.customerEmail && <a className="text-indigo-600 hover:underline dark:text-indigo-400" href={`mailto:${b.customerEmail}`}>{b.customerEmail}</a>}<br />{b.customerPhone && <a className="text-indigo-600 hover:underline dark:text-indigo-400" href={`tel:${b.customerPhone}`}>{b.customerPhone}</a>}</Fact>
            <Fact label="Trip">{day(b.startDate)} to {day(b.endDate)}<br />{partyText(b.adultsCount, b.childrenCount)}{b.departure?.guideName ? <><br />Guide: {b.departure.guideName}</> : null}</Fact>
            <Fact label="Price">{money(cur, b.totalPrice)}{b.discountAmount > 0 ? `, after ${money(cur, b.discountAmount)} off` : ''}</Fact>
            <Fact label="Money">{money(cur, b.amountPaid)} received{b.refundAmount > 0 ? `, ${money(cur, b.refundAmount)} returned` : ''}<br />{b.balanceDue > 0 ? <strong>{money(cur, b.balanceDue)} due</strong> : 'Nothing due'}</Fact>
          </dl>
          {b.specialRequests && <p className="mt-4 whitespace-pre-line text-sm"><strong>Requests:</strong> {b.specialRequests}</p>}
          {b.travelers.length > 0 && <div className="mt-4 text-sm"><strong>Travellers</strong><ul className="mt-1 list-disc pl-5">{b.travelers.map((t: any, i: number) => <li key={i}>{t.fullName}{t.type === 'CHILD' ? ' (child)' : ''}{t.dietaryOrAccessibility ? `: ${t.dietaryOrAccessibility}` : ''}</li>)}</ul></div>}
          {b.notes && <p className="mt-4 whitespace-pre-line text-sm"><strong>Internal notes:</strong> {b.notes}</p>}
        </section>

        <section className={`${PANEL} space-y-4 p-5 print:hidden`}>
          {may.manage && (
            <Field label="Handled by">
              <select value={b.assignedToId || ''} disabled={busy} onChange={(e) => save({ assignedToId: e.target.value }, e.target.value ? 'Assigned. They have been told.' : 'No longer assigned')} className={INPUT}>
                <option value="">Nobody yet</option>
                {b.assignedToId && !team.some((t) => t.id === b.assignedToId) && <option value={b.assignedToId}>{b.assignedToName}</option>}
                {team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            {may.manage && b.status === 'PENDING' && <button type="button" disabled={busy} onClick={() => save({ status: 'CONFIRMED' }, 'Confirmed. The customer has been told.')} className={PRIMARY}>Confirm</button>}
            {may.operate && b.status === 'CONFIRMED' && started && <button type="button" disabled={busy} onClick={() => save({ status: 'COMPLETED' }, 'Marked as completed')} className={PRIMARY}>Trip completed</button>}
            {may.operate && b.status === 'CONFIRMED' && started && <button type="button" disabled={busy} onClick={() => save({ status: 'NO_SHOW' }, 'Marked as a no-show')} className={BUTTON}>Did not come</button>}
            {may.takePayment && b.balanceDue > 0 && b.status !== 'CANCELLED' && <button type="button" onClick={() => open('pay')} className={BUTTON}>Record payment</button>}
            {may.refund && b.amountPaid > b.refundAmount && <button type="button" onClick={() => open('refund')} className={BUTTON}>Record refund</button>}
            {may.operate && <button type="button" onClick={() => open('message')} className={BUTTON}>Write to customer</button>}
            {may.operate && <button type="button" onClick={() => open('problem')} className={BUTTON}>Report a problem</button>}
            {may.manage && <button type="button" onClick={onEdit} className={BUTTON}>Change details</button>}
            {may.manage && b.status === 'CANCELLED' && <button type="button" disabled={busy} onClick={() => save({ status: b.amountPaid > b.refundAmount ? 'CONFIRMED' : 'PENDING' }, 'Restored')} className={BUTTON}>Restore</button>}
            <button type="button" onClick={() => window.print()} className={BUTTON}>Print</button>
            {may.manage && ['PENDING', 'CONFIRMED'].includes(b.status) && <button type="button" onClick={() => open('cancel')} className={DANGER}>Cancel booking</button>}
            {may.manage && b.amountPaid === 0 && b.status !== 'COMPLETED' && (
              <button type="button" disabled={busy} className={DANGER} onClick={async () => {
                if (!window.confirm(`Delete ${b.bookingRef}? Use this only for a booking entered by mistake. It cannot be undone.`)) return;
                try { await api(`travel-bookings/${b.id}`, companyId, 'DELETE'); toast.success('Booking deleted'); onDeleted(b.id); } catch (err: any) { toast.error(err.message); }
              }}>Delete</button>
            )}
          </div>
          {task && (
            <form onSubmit={submit} className="grid gap-4 border-t border-slate-200 pt-4 dark:border-slate-800 sm:grid-cols-2">
              {(task === 'pay' || task === 'refund') && <>
                <Field label={`Amount (${cur})`}><input required type="number" step="0.01" min="0.01" max={task === 'pay' ? b.balanceDue : b.amountPaid - b.refundAmount} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={INPUT} /></Field>
                {task === 'pay' && <Field label="How it was paid"><select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} className={INPUT}><option value="MPESA">M-Pesa</option><option value="BANK_TRANSFER">Bank transfer</option><option value="CASH">Cash</option><option value="CARD">Card</option></select></Field>}
                <Field label="Transaction code (optional)"><input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} className={INPUT} /></Field>
                {task === 'refund' && <p className="text-sm sm:col-span-2">This records money you have already returned. It does not send any. The booking stays as it is unless you cancel it.</p>}
              </>}
              {task !== 'pay' && <Field wide label={{ refund: 'Note (optional)', cancel: 'Reason, told to the customer (optional)', message: 'Message', problem: 'What is wrong?' }[task as 'refund']}><textarea rows={3} required={task === 'message' || task === 'problem'} minLength={3} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={INPUT} /></Field>}
              {task === 'problem' && <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={form.urgent} onChange={(e) => setForm({ ...form, urgent: e.target.checked })} />Urgent</label>}
              <div className="sm:col-span-2"><button type="submit" disabled={busy} className={PRIMARY}>{busy ? 'Saving…' : { pay: 'Record payment', refund: 'Record refund', cancel: 'Cancel this booking', message: 'Send', problem: 'Report' }[task]}</button></div>
            </form>
          )}
        </section>

        {paid.length > 0 && (
          <section className={`${PANEL} p-5`}>
            <h3 className="font-semibold">Payments and refunds</h3>
            <ul className="mt-3 space-y-2 text-sm">{paid.map((p, i) => <li key={i} className="flex flex-wrap justify-between gap-2"><span>{p.type === 'REFUND' ? 'Refund' : p.collectedBy === 'STAFF' ? `Recorded by ${p.by}` : 'Online'}, {p.method === 'PAYSTACK' ? 'card' : p.method.toLowerCase().replace('_', ' ')}{p.receipt ? `, ${p.receipt}` : ''}<br /><span className="text-slate-500 dark:text-slate-400">{moment(p.settledAt || p.at)}{p.status === 'FAILED' ? `. Did not go through${p.reason ? `: ${p.reason}` : ''}` : p.status === 'PENDING' ? '. Waiting for the customer' : ''}</span></span><strong className={p.status === 'PAID' ? '' : 'font-normal line-through opacity-60'}>{p.type === 'REFUND' ? '- ' : ''}{money(cur, p.amount)}</strong></li>)}</ul>
          </section>
        )}

        {b.updates.length > 0 && (
          <section className={`${PANEL} p-5 print:hidden`}>
            <h3 className="font-semibold">Messages to the customer</h3>
            <ul className="mt-3 space-y-3 text-sm">{[...b.updates].reverse().map((u, i) => <li key={i}><p><strong>{EVENTS[u.event] || u.event}</strong>, {DELIVERY[u.status]}{u.status === 'SENT' && u.channel ? ` by ${u.channel.toLowerCase()}` : ''}. {moment(u.at)}</p><p className="whitespace-pre-line text-slate-600 dark:text-slate-300">{u.message}</p></li>)}</ul>
          </section>
        )}
        <section className={`${PANEL} p-5 print:hidden`}>
          <h3 className="font-semibold">History</h3>
          <ul className="mt-3 space-y-2 text-sm">{[...(b.auditLog as any[])].reverse().map((e, i) => <li key={i}><strong>{ACTIONS[e.action] || String(e.action || '').toLowerCase().replace(/_/g, ' ')}</strong>{e.action === 'STATUS_CHANGED' ? `: ${STATUS_WORDS[e.toStatus] || e.toStatus}` : ''}{e.note ? `. ${e.note}` : ''}<br /><span className="text-slate-500 dark:text-slate-400">{e.actorName}, {moment(e.timestamp)}</span></li>)}</ul>
        </section>
      </div>
    </Sheet>
  );
}
const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => <div><dt className="text-slate-500 dark:text-slate-400">{label}</dt><dd className="mt-0.5">{children}</dd></div>;
