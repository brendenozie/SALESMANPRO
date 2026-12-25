'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowTopRightOnSquareIcon, CheckIcon, PrinterIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { bucketOf } from '@/lib/logistics/deliveryStatusGroups';
import { priceLines } from '@/lib/logistics/settings';
import { FAILURE_REASONS, money, NO_PIN, statusLabel, statusTone, type ShipmentMessage } from '@/lib/logistics/shipmentView';

interface Props {
  /** Null closes the panel. */
  shipmentId: string | null;
  currency?: string;
  canManage: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

const field = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white';
const button = 'inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50';
const primary = `${button} bg-sky-600 text-white hover:bg-sky-700`;
const quiet = `${button} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700`;
const label = 'mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300';
const when = (v?: string | null) => (v ? new Date(v).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

/** The steps staff may record themselves, when a driver has no phone or signal. */
const STAFF_STEPS: Record<string, string[]> = {
  DRIVER_ASSIGNED: ['PICKED_UP', 'FAILED_PICKUP'],
  ASSIGNED: ['PICKED_UP', 'FAILED_PICKUP'],
  DRIVER_EN_ROUTE_TO_PICKUP: ['PICKED_UP', 'FAILED_PICKUP'],
  ARRIVED_AT_PICKUP: ['PICKED_UP', 'FAILED_PICKUP'],
  PICKED_UP: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'FAILED_DELIVERY', 'RETURNED', 'ON_HOLD'],
  IN_TRANSIT: ['ARRIVED_AT_DESTINATION', 'OUT_FOR_DELIVERY', 'FAILED_DELIVERY', 'RETURNED', 'ON_HOLD'],
  INPROGRESS: ['OUT_FOR_DELIVERY', 'FAILED_DELIVERY', 'RETURNED'],
  ARRIVED_AT_DESTINATION: ['OUT_FOR_DELIVERY', 'FAILED_DELIVERY'],
  OUT_FOR_DELIVERY: ['FAILED_DELIVERY', 'RETURNED'],
  FAILED_DELIVERY: ['RETURNED'],
  CONFIRMED: ['ON_HOLD'],
  ON_HOLD: ['CONFIRMED', 'IN_TRANSIT'],
  DELIVERED: ['COMPLETED'],
};
const ASSIGNABLE = ['PENDING', 'CONFIRMED', 'SCHEDULED', 'RESCHEDULED', 'ON_HOLD', 'DRIVER_ASSIGNED'];
const HAND_OVER = ['IN_TRANSIT', 'INPROGRESS', 'OUT_FOR_DELIVERY', 'ARRIVED_AT_DESTINATION', 'ARRIVED_AT_DROPOFF', 'ORDER_COLLECTED'];

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="border-t border-slate-200 py-5 dark:border-slate-800">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}
const Fact = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-xs text-slate-500 dark:text-slate-400">{name}</dt>
    <dd className="mt-0.5 whitespace-pre-line break-words text-sm text-slate-900 dark:text-slate-100">{children || '—'}</dd>
  </div>
);

export default function ShipmentPanel({ shipmentId, currency = 'KES', canManage, onClose, onChanged }: Props) {
  const [d, setD] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [form, setForm] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<'cancel' | 'date' | 'pay' | 'refund' | 'step' | 'handover' | null>(null);
  const [showPin, setShowPin] = useState(false);
  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const load = useCallback(async (id: string) => {
    const res = await fetch(`/api/admin/deliveries/${id}`, { cache: 'no-store' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) throw new Error(json.message || 'This shipment could not be loaded');
    setD(json.data);
    setForm((f) => ({ ...f, driverId: json.data.driverProfileId || '', vehicleId: json.data.vehicleId || '' }));
  }, []);

  useEffect(() => {
    setD(null); setError(null); setNotice(null); setForm({}); setOpen(null); setShowPin(false);
    if (!shipmentId) return;
    load(shipmentId).catch((e) => setError(e.message));
  }, [shipmentId, load]);

  useEffect(() => {
    if (!shipmentId || !canManage) return;
    const list = (url: string) => fetch(url).then((r) => r.json()).then((j) => (Array.isArray(j?.data) ? j.data : [])).catch(() => []);
    list('/api/admin/transport/store-drivers').then((rows) => setDrivers(rows.filter((x: any) => String(x.status).toUpperCase() === 'ACTIVE')));
    list('/api/admin/transport/vehicles?status=ACTIVE').then(setVehicles);
  }, [shipmentId, canManage]);

  useEffect(() => {
    if (!shipmentId) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shipmentId, onClose]);

  if (!shipmentId) return null;

  const send = async (path: string, body: Record<string, unknown>, clear: string[] = []) => {
    setBusy(true); setError(null); setNotice(null);
    try {
      const res = await fetch(`/api/admin/deliveries/${shipmentId}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.message || 'That did not work. Please try again.');
      setNotice(json.message || 'Saved');
      setForm((f) => Object.fromEntries(Object.entries(f).filter(([k]) => !clear.includes(k))));
      setOpen(null);
      await load(shipmentId);
      onChanged?.();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const act = (action: string, body: Record<string, unknown> = {}, clear?: string[]) => send('shipment', { action, ...body }, clear);

  const order = d?.CustomerOrders?.[0];
  const isPaid = order?.paymentStatus === 'COMPLETED';
  const bucket = d ? bucketOf(d.status) : null;
  const closed = bucket === 'cancelled' || bucket === 'returned' || bucket === 'delivered';
  const messages: ShipmentMessage[] = Array.isArray(d?.messages) ? d.messages : [];
  const updates: any[] = Array.isArray(d?.customerUpdates) ? [...d.customerUpdates].reverse() : [];
  let moving: any = null;
  if (d?.packageType === 'moving') { try { moving = JSON.parse(d.notes || '{}').movingDetails; } catch { moving = null; } }
  const map = (address?: string | null) => address && (
    <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer" className="ml-1 inline-flex align-middle text-sky-700 dark:text-sky-400" aria-label="Open in maps"><ArrowTopRightOnSquareIcon className="h-4 w-4" /></a>
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 print:static print:bg-white" role="dialog" aria-modal="true" aria-label="Shipment details" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl dark:bg-slate-900 print:max-w-none print:shadow-none">
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 p-5 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="truncate font-mono text-lg font-bold text-slate-900 dark:text-white">{d?.trackingNumber || 'Shipment'}</h2>
            {d && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                <span className={`rounded-full border px-2.5 py-0.5 font-semibold ${statusTone(d.status)}`}>{statusLabel(d.status)}</span>
                {d.totalAmount !== null && <span className="text-slate-600 dark:text-slate-300">{money(d.totalAmount, currency)} · {isPaid ? 'Paid' : order?.paymentStatus === 'REFUNDED' ? 'Refunded' : order?.paymentOption === 'CASH_ON_DELIVERY' ? 'Pay on delivery' : 'Not paid'}</span>}
              </div>
            )}
          </div>
          <div className="flex gap-1 print:hidden">
            <button type="button" onClick={() => window.print()} aria-label="Print waybill" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"><PrinterIcon className="h-5 w-5" /></button>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"><XMarkIcon className="h-5 w-5" /></button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-5 pb-8">
          <div aria-live="polite">
            {error && <p className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{error}</p>}
            {notice && <p className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">{notice}</p>}
          </div>
          {!d && !error && <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">Loading…</p>}

          {d && (
            <>
              {/* What has to happen next comes first. */}
              {canManage && (d.status === 'REQUESTED' || d.status === 'QUOTED' || d.status === 'PENDING') && (
                <div className="mt-5 space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10 print:hidden">
                  <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                    {d.status === 'QUOTED' ? `Waiting for the customer to accept ${money(d.totalAmount, currency)}.` : d.totalAmount === null ? 'The customer is waiting for a price.' : 'This booking needs your approval.'}
                  </p>
                  {!isPaid && (
                    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); act('QUOTE', { amount: form.amount, note: form.quoteNote }, ['amount', 'quoteNote']); }}>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input required type="number" min="1" step="any" inputMode="decimal" aria-label={`Price in ${currency}, tax included`} placeholder={`Price in ${currency}, tax included`} value={form.amount || ''} onChange={set('amount')} className={field} />
                        <button disabled={busy} className={`${primary} shrink-0`}>{d.status === 'QUOTED' ? 'Send new price' : 'Send price'}</button>
                      </div>
                      <input aria-label="Note for the customer" placeholder="Note for the customer (optional)" maxLength={500} value={form.quoteNote || ''} onChange={set('quoteNote')} className={field} />
                    </form>
                  )}
                  {d.totalAmount !== null && <button type="button" disabled={busy} onClick={() => act('CONFIRM')} className={quiet}><CheckIcon className="h-4 w-4" /> Approve at {money(d.totalAmount, currency)}</button>}
                </div>
              )}

              {canManage && ASSIGNABLE.includes(d.status) && (
                <Section title={d.riderId ? 'Driver and vehicle' : 'Assign a driver'}>
                  <form className="grid gap-3 print:hidden sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); send('assign', { driverProfileId: form.driverId || null, vehicleId: form.vehicleId || null }); }}>
                    <div>
                      <label className={label} htmlFor="sp-driver">Driver</label>
                      <select id="sp-driver" required value={form.driverId || ''} onChange={set('driverId')} className={field}>
                        <option value="">Choose a driver</option>
                        {drivers.map((x) => <option key={x.id} value={x.id}>{x.name}{x.phoneNumber ? ` · ${x.phoneNumber}` : ''}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className={label} htmlFor="sp-vehicle">Vehicle</label>
                      <select id="sp-vehicle" value={form.vehicleId || ''} onChange={set('vehicleId')} className={field}>
                        <option value="">No vehicle</option>
                        {vehicles.map((x) => <option key={x.id} value={x.id}>{x.registration} · {x.make} {x.model}</option>)}
                      </select>
                    </div>
                    <button disabled={busy || !form.driverId} className={`${primary} sm:col-span-2`}>{d.riderId ? 'Save assignment' : 'Assign'}</button>
                    {drivers.length === 0 && <p className="text-xs text-slate-600 dark:text-slate-300 sm:col-span-2">No active drivers yet. Add them under Transport, Drivers.</p>}
                  </form>
                </Section>
              )}

              <Section title="Route">
                <dl className="grid gap-4 sm:grid-cols-2">
                  <Fact name="Pick up from">{d.pickupAddress}{map(d.pickupAddress)}{(d.senderName || d.senderPhone) && `\n${[d.senderName, d.senderPhone].filter(Boolean).join(', ')}`}</Fact>
                  <Fact name="Deliver to">{d.deliveryAddress}{map(d.deliveryAddress)}{(d.recipientName || d.recipientPhone) && `\n${[d.recipientName, d.recipientPhone].filter(Boolean).join(', ')}`}</Fact>
                  <Fact name="Booked by">{[d.customerName, d.customerContact, d.customerEmail].filter(Boolean).join('\n')}</Fact>
                  <Fact name="Planned for">{when(d.scheduledFor)}</Fact>
                  <Fact name="Driver">{d.riderName}{d.rider?.phone ? `, ${d.rider.phone}` : ''}</Fact>
                  <Fact name="Vehicle">{d.vehicle ? `${d.vehicle.registration} ${d.vehicle.model || ''}` : ''}</Fact>
                </dl>
                {d.deliveryInstructions && <p className="mt-4 whitespace-pre-line rounded-xl bg-slate-100 p-3 text-sm text-slate-800 dark:bg-slate-800 dark:text-slate-100"><span className="font-semibold">Instructions: </span>{d.deliveryInstructions}</p>}
              </Section>

              <Section title="Goods">
                <dl className="grid grid-cols-2 gap-4">
                  <Fact name="Description">{d.packageDescription}</Fact>
                  <Fact name="Weight and pieces">{`${d.packageWeightKg || d.weightKg || '—'} kg, ${d.packageQuantity || 1}`}</Fact>
                  {d.packageDimensions && <Fact name="Size">{d.packageDimensions}</Fact>}
                  {d.packageValue > 0 && <Fact name="Declared value">{money(d.packageValue, currency)}</Fact>}
                  {!moving && d.notes && <Fact name="Notes">{d.notes}</Fact>}
                </dl>
                {moving && (
                  <div className="mt-4 text-sm text-slate-800 dark:text-slate-200">
                    <p>{moving.roomsCount} rooms, crew of {moving.crewSize}. From floor {moving.originFloor} to floor {moving.destinationFloor}.{moving.packingService ? ' Packing.' : ''}{moving.assemblyService ? ' Assembly.' : ''}{moving.storageDays ? ` Storage for ${moving.storageDays} days.` : ''}</p>
                    {moving.inventory?.length > 0 && <ul className="mt-2 list-inside list-disc text-slate-600 dark:text-slate-300">{moving.inventory.map((i: any, n: number) => <li key={n}>{i.qty} × {i.item}{i.room ? ` (${i.room})` : ''}</li>)}</ul>}
                  </div>
                )}
              </Section>

              <Section title="Price and payment">
                {d.totalAmount === null ? <p className="text-sm text-slate-600 dark:text-slate-300">No price yet.</p> : (
                  <dl className="space-y-1.5 text-sm">
                    {priceLines(d.priceBreakdown?.agreed ? null : d.priceBreakdown).map((l) => <div key={l.label} className="flex justify-between text-slate-600 dark:text-slate-300"><dt>{l.label}</dt><dd className="tabular-nums">{money(l.amount, currency)}</dd></div>)}
                    <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-slate-900 dark:border-slate-700 dark:text-white"><dt>Total</dt><dd className="tabular-nums">{money(d.totalAmount, currency)}</dd></div>
                  </dl>
                )}
                {isPaid && order?.Payment?.filter((p: any) => p.status === 'COMPLETED').map((p: any) => <p key={p.id} className="mt-2 text-xs text-slate-600 dark:text-slate-300">Paid {when(p.paidAt || p.createdAt)} · {p.metadata?.method || p.provider}{p.metadata?.recordedBy ? `, recorded by ${p.metadata.recordedBy}` : ''}</p>)}
                {canManage && order && (
                  <div className="mt-3 print:hidden">
                    {!isPaid && order.paymentStatus !== 'REFUNDED' && d.totalAmount > 0 && !['REQUESTED', 'QUOTED', 'CANCELLED'].includes(d.status) && <button type="button" onClick={() => setOpen(open === 'pay' ? null : 'pay')} className={quiet}>Record payment</button>}
                    {isPaid && ['cancelled', 'returned', 'failed'].includes(bucket!) && <button type="button" onClick={() => setOpen(open === 'refund' ? null : 'refund')} className={quiet}>Record refund</button>}
                    {open === 'pay' && (
                      <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); act('RECORD_PAYMENT', { method: form.method || 'CASH', reference: form.reference }, ['reference']); }}>
                        <select aria-label="Paid by" value={form.method || 'CASH'} onChange={set('method')} className={field}><option value="CASH">Cash</option><option value="MPESA">M-Pesa to your own number</option><option value="CARD">Card machine</option><option value="BANK">Bank transfer</option></select>
                        <input aria-label="Reference" placeholder="Reference (optional)" value={form.reference || ''} onChange={set('reference')} className={field} />
                        <button disabled={busy} className={`${primary} sm:col-span-2`}>{money(d.totalAmount, currency)} received</button>
                      </form>
                    )}
                    {open === 'refund' && (
                      <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); act('RECORD_REFUND', { reference: form.reference }, ['reference']); }}>
                        <p className="text-sm text-slate-600 dark:text-slate-300">Send the money back first. This records it and tells the customer.</p>
                        <input aria-label="Refund reference" placeholder="Refund reference" value={form.reference || ''} onChange={set('reference')} className={field} />
                        <button disabled={busy} className={primary}>I have refunded the customer</button>
                      </form>
                    )}
                  </div>
                )}
              </Section>

              {/* Handover */}
              {(d.proof || d.hasPin) && bucket !== 'cancelled' && (
                <Section title="Handover">
                  {d.proof && bucket === 'delivered' ? (
                    <div className="text-sm text-slate-800 dark:text-slate-200">
                      <p>Received by {d.proof.recipientName || 'the recipient'}, {when(d.proof.createdAt)}.{d.proof.notes === 'VERIFIED_HANDOVER' ? ' Confirmed with the PIN.' : d.proof.notes?.startsWith(NO_PIN) ? ` ${d.proof.notes}` : ''}</p>
                      <div className="mt-3 flex gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {d.proof.signatureUrl && <a href={d.proof.signatureUrl} target="_blank" rel="noreferrer"><img src={d.proof.signatureUrl} alt="Signature" className="h-24 rounded-lg border border-slate-200 bg-white object-contain p-1 dark:border-slate-700" /></a>}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {d.proof.imageUrl && <a href={d.proof.imageUrl} target="_blank" rel="noreferrer"><img src={d.proof.imageUrl} alt="Delivery" className="h-24 rounded-lg border border-slate-200 object-cover dark:border-slate-700" /></a>}
                      </div>
                    </div>
                  ) : !closed && (
                    <div className="space-y-3 print:hidden">
                      <p className="text-sm text-slate-600 dark:text-slate-300">The customer has a PIN and gives it to the driver when the parcel arrives.</p>
                      {canManage && (
                        <div className="flex flex-wrap items-center gap-2">
                          {d.handoverOtp && <button type="button" onClick={() => setShowPin(!showPin)} className={quiet}>{showPin ? <span className="font-mono tracking-widest">{d.handoverOtp}</span> : 'Show PIN'}</button>}
                          <button type="button" disabled={busy} onClick={() => act('NEW_PIN')} className={quiet}>Send a new PIN</button>
                          {HAND_OVER.includes(d.status) && <button type="button" onClick={() => setOpen(open === 'handover' ? null : 'handover')} className={quiet}>Complete delivery</button>}
                        </div>
                      )}
                      {open === 'handover' && (
                        <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); send('verify-handover', { recipientName: form.receiver || d.recipientName || d.customerName, otpCode: form.pin || undefined, overrideReason: form.pin ? undefined : form.override }, ['pin', 'override']); }}>
                          <input aria-label="Received by" placeholder={`Received by: ${d.recipientName || d.customerName || ''}`} value={form.receiver || ''} onChange={set('receiver')} className={field} />
                          <input aria-label="Handover PIN" placeholder="PIN" inputMode="numeric" maxLength={6} value={form.pin || ''} onChange={set('pin')} className={field} />
                          {!form.pin && <input required aria-label="Reason for no PIN" placeholder="No PIN? Say how you confirmed it" value={form.override || ''} onChange={set('override')} className={`${field} sm:col-span-2`} />}
                          <button disabled={busy} className={`${primary} sm:col-span-2`}>Mark as delivered</button>
                        </form>
                      )}
                    </div>
                  )}
                </Section>
              )}

              {canManage && (STAFF_STEPS[d.status] || !closed) && (
                <Section title="Change this shipment">
                  <div className="flex flex-wrap gap-2 print:hidden">
                    {STAFF_STEPS[d.status] && <button type="button" onClick={() => setOpen(open === 'step' ? null : 'step')} className={quiet}>Update status</button>}
                    {!closed && !['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'INPROGRESS', 'ARRIVED_AT_DESTINATION'].includes(d.status) && <button type="button" onClick={() => setOpen(open === 'date' ? null : 'date')} className={quiet}>{bucket === 'failed' ? 'Plan a new attempt' : 'Change date'}</button>}
                    {!closed && !['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'INPROGRESS', 'ARRIVED_AT_DESTINATION'].includes(d.status) && <button type="button" onClick={() => setOpen(open === 'cancel' ? null : 'cancel')} className={`${quiet} !text-rose-700 dark:!text-rose-300`}>Cancel shipment</button>}
                  </div>
                  {open === 'step' && (
                    <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); const status = form.status || STAFF_STEPS[d.status][0]; const failed = status.startsWith('FAILED'); send('status', { status, note: form.stepNote || undefined, failureReason: failed ? form.why || 'RECIPIENT_UNAVAILABLE' : undefined }, ['status', 'stepNote', 'why']); }}>
                      <select aria-label="New status" value={form.status || STAFF_STEPS[d.status][0]} onChange={set('status')} className={field}>{STAFF_STEPS[d.status].map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select>
                      {(form.status || STAFF_STEPS[d.status][0]).startsWith('FAILED') && <select aria-label="Reason" value={form.why || 'RECIPIENT_UNAVAILABLE'} onChange={set('why')} className={field}>{Object.entries(FAILURE_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}
                      <input aria-label="Note" placeholder="Note for the history (the customer can read it)" maxLength={500} value={form.stepNote || ''} onChange={set('stepNote')} className={field} />
                      <button disabled={busy} className={primary}>Save status</button>
                    </form>
                  )}
                  {open === 'date' && (
                    <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); act('RESCHEDULE', { date: form.date }, ['date']); }}>
                      <input required type="date" aria-label="New date" min={new Date().toISOString().slice(0, 10)} value={form.date || ''} onChange={set('date')} className={field} />
                      <button disabled={busy} className={`${primary} shrink-0`}>Save date</button>
                    </form>
                  )}
                  {open === 'cancel' && (
                    <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); act('CANCEL', { reason: form.reason }, ['reason']); }}>
                      <input required aria-label="Reason" placeholder="Reason. The customer will see it." maxLength={300} value={form.reason || ''} onChange={set('reason')} className={field} />
                      <button disabled={busy} className={`${button} bg-rose-600 text-white hover:bg-rose-700`}>Cancel this shipment</button>
                    </form>
                  )}
                </Section>
              )}

              <Section title="Messages">
                {messages.length === 0 && <p className="text-sm text-slate-600 dark:text-slate-300">No messages yet.</p>}
                <ul className="space-y-3">
                  {messages.map((m) => (
                    <li key={m.id} className={`rounded-xl p-3 text-sm ${m.from === 'TEAM' ? 'ml-6 bg-sky-50 dark:bg-sky-500/10' : 'mr-6 bg-slate-100 dark:bg-slate-800'}`}>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{m.from === 'TEAM' ? `${m.name} to the ${m.to === 'DRIVER' ? 'driver' : 'customer'}` : `${m.name} (${m.from === 'DRIVER' ? 'driver' : 'customer'})`}{m.kind && m.kind !== 'MESSAGE' ? ` · ${m.kind === 'COMPLAINT' ? 'Complaint' : 'Instruction'}` : ''} · {when(m.at)}</p>
                      <p className="mt-1 whitespace-pre-line text-slate-900 dark:text-slate-100">{m.text}</p>
                      {m.seen ? <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">Seen by {m.seen.name}</p> : canManage && m.to === 'TEAM' && <button type="button" disabled={busy} onClick={() => act('SEEN', { messageId: m.id })} className="mt-1 text-xs font-semibold text-sky-700 underline dark:text-sky-400 print:hidden">Mark as seen</button>}
                    </li>
                  ))}
                </ul>
                {canManage && (
                  <form className="mt-4 space-y-2 print:hidden" onSubmit={(e) => { e.preventDefault(); act('MESSAGE', { text: form.text, to: form.to || 'CUSTOMER' }, ['text']); }}>
                    <textarea required rows={2} maxLength={1000} aria-label="Message" placeholder="Write a message" value={form.text || ''} onChange={set('text')} className={field} />
                    <div className="flex gap-2">
                      <select aria-label="Send to" value={form.to || 'CUSTOMER'} onChange={set('to')} className={field}><option value="CUSTOMER">To the customer</option>{d.riderId && <option value="DRIVER">To the driver</option>}</select>
                      <button disabled={busy} className={`${primary} shrink-0`}>Send</button>
                    </div>
                  </form>
                )}
              </Section>

              <Section title="History">
                <ol className="space-y-3 border-l border-slate-200 pl-4 dark:border-slate-700">
                  {(d.tracking || []).map((t: any) => (
                    <li key={t.id} className="text-sm">
                      <p className="font-medium text-slate-900 dark:text-white">{t.status ? statusLabel(t.status) : 'Update'} <span className="font-normal text-slate-500 dark:text-slate-400">· {when(t.recordedAt)}</span></p>
                      {t.note && <p className="text-slate-600 dark:text-slate-300">{t.note}</p>}
                    </li>
                  ))}
                </ol>
              </Section>

              {updates.length > 0 && (
                <Section title="Sent to the customer">
                  <ul className="space-y-2 text-sm print:hidden">
                    {updates.map((u) => (
                      <li key={u.id} className="flex items-start justify-between gap-3">
                        <span className="text-slate-700 dark:text-slate-200">{u.event === 'MESSAGE' ? 'Message' : u.event === 'PIN' ? 'New PIN' : u.event === 'MOVED' ? 'New date' : u.event === 'INSTRUCTION_SEEN' ? 'Instruction seen' : u.event === 'PAYMENT_RECEIVED' ? 'Payment received' : u.event === 'PAYMENT_REFUNDED' ? 'Refund' : statusLabel(u.event)}{u.to === 'RECIPIENT' ? ' (recipient)' : ''}<span className="block text-xs text-slate-500 dark:text-slate-400">{when(u.sentAt || u.at)}</span></span>
                        <span title={u.error || ''} className={`shrink-0 text-xs font-semibold ${u.status === 'SENT' ? 'text-emerald-700 dark:text-emerald-400' : u.status === 'PENDING' ? 'text-slate-500 dark:text-slate-400' : 'text-rose-700 dark:text-rose-400'}`}>{u.status === 'SENT' ? `Sent by ${u.channel === 'WHATSAPP' ? 'WhatsApp' : u.channel === 'EMAIL' ? 'email' : u.channel}` : u.status === 'PENDING' ? 'Sending' : u.status === 'NO_CHANNEL' ? 'No way to reach them' : 'Not delivered'}</span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
