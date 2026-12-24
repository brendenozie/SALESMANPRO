'use client';

import React, { useEffect, useState } from 'react';
import type { StaffBooking } from '@/lib/travel/adminBookings';
import { calculateTravelBookingPrice } from '@/lib/travel/travelPricing';
import { Abilities, api, day, Field, INPUT, money, PRIMARY, Sheet, Team } from './kit';

const TYPES = { TOUR_PACKAGE_BOOKING: 'Tour package', CUSTOM_TRIP_BOOKING: 'Custom trip', ACCOMMODATION_BOOKING: 'Accommodation', FLIGHT_BOOKING: 'Flight', OTHER_TRAVEL_SERVICE: 'Other' };

/** Adds a booking taken by phone or at the desk, or changes one. */
export default function TravelBookingModal({ booking: b, companyId, may, team, onClose, onSaved }: {
  booking: StaffBooking | null; companyId: string; may: Abilities; team: Team; onClose: () => void; onSaved: (b: StaffBooking) => void;
}) {
  const [f, setF] = useState({
    title: b?.title || '', bookingType: b?.bookingType || 'TOUR_PACKAGE_BOOKING', tourPackageId: b?.tourPackageId || '', departureId: b?.departureId || '', destinationId: b?.destinationId || '',
    startDate: b?.startDate || '', endDate: b?.endDate || '', adultsCount: String(b?.adultsCount ?? 1), childrenCount: String(b?.childrenCount ?? 0), totalPrice: b ? String(b.totalPrice) : '',
    clientId: b?.clientId || '', contactName: b?.customerName || '', contactEmail: b?.customerEmail || '', contactPhone: b?.customerPhone || '', specialRequests: b?.specialRequests || '', notes: b?.notes || '',
    assignedToId: b?.assignedToId || '', status: 'CONFIRMED', amountPaid: '', paymentMethod: 'CASH', paymentReference: '',
  });
  const [names, setNames] = useState((b?.travelers || []).map((t: any) => `${t.fullName}${t.type === 'CHILD' ? ' (child)' : ''}${t.dietaryOrAccessibility ? `: ${t.dietaryOrAccessibility}` : ''}`).join('\n'));
  const [lists, setLists] = useState<{ packages: any[]; clients: any[]; destinations: any[] }>({ packages: [], clients: [], destinations: [] });
  const [priced, setPriced] = useState(!b);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const load = (path: string) => api<any>(path, companyId).then((r) => (Array.isArray(r.data) ? r.data : r.data?.data || []), () => []);
    Promise.all([load('travel-packages'), load('travel-users'), load('destinations')]).then(([packages, clients, destinations]) => setLists({ packages, clients, destinations }));
  }, [companyId]);

  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((old) => ({ ...old, [key]: e.target.value }));
  const pkg = lists.packages.find((p) => p.id === f.tourPackageId);
  const departures = (pkg?.departures || []).filter((d: any) => d.id === b?.departureId || (['OPEN', 'CLOSED'].includes(d.status) && new Date(d.departureDate) >= new Date(new Date().toDateString())));
  const departure = departures.find((d: any) => d.id === f.departureId);
  const suggested = pkg ? calculateTravelBookingPrice({
    baseAdultPrice: pkg.price, baseChildPrice: pkg.childPrice, departurePriceOverride: departure?.priceOverride, seasonalPricing: pkg.seasonalPricing, groupDiscounts: pkg.groupDiscounts,
    adultsCount: Number(f.adultsCount), childrenCount: Number(f.childrenCount), travelDate: departure?.departureDate || f.startDate || null,
  }).totalPrice : null;
  // Until someone types a price, it follows the package.
  const price = priced && suggested !== null ? String(suggested) : f.totalPrice;
  const pickDeparture = (id: string) => {
    const d = departures.find((x: any) => x.id === id);
    setF((old) => ({ ...old, departureId: id, ...(d ? { startDate: d.departureDate.slice(0, 10), endDate: (d.returnDate || d.departureDate).slice(0, 10) } : {}) }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { status, amountPaid, paymentMethod, paymentReference, clientId, ...details } = f;
    const travelers = names.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
      const [who, ...needs] = line.split(':');
      return { fullName: who.replace(/\(child\)/i, '').trim(), type: /\(child\)/i.test(who) ? 'CHILD' : 'ADULT', dietaryOrAccessibility: needs.join(':').trim() || null };
    });
    const body = { ...details, clientId: clientId || null, totalPrice: Number(price), adultsCount: Number(f.adultsCount), childrenCount: Number(f.childrenCount), travelers };
    try {
      const { data } = b
        ? await api<StaffBooking>(`travel-bookings/${b.id}`, companyId, 'PUT', body)
        : await api<StaffBooking>('travel-bookings', companyId, 'POST', { ...body, status, ...(Number(amountPaid) > 0 ? { amountPaid: Number(amountPaid), paymentMethod, paymentReference: paymentReference || null } : {}) });
      onSaved(data);
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Sheet wide title={b ? `Change ${b.bookingRef}` : 'New booking'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Kind of booking"><select value={f.bookingType} onChange={set('bookingType')} className={INPUT}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Package"><select value={f.tourPackageId} onChange={(e) => { const p = lists.packages.find((x) => x.id === e.target.value); setF((old) => ({ ...old, tourPackageId: e.target.value, departureId: '', title: p && (!old.title || lists.packages.some((x) => x.name === old.title)) ? p.name : old.title })); }} className={INPUT}><option value="">No package</option>{b?.tourPackageId && !pkg && <option value={b.tourPackageId}>{b.tourPackageName}</option>}{lists.packages.filter((p) => p.status !== 'ARCHIVED' || p.id === f.tourPackageId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field wide label="Title"><input required value={f.title} onChange={set('title')} className={INPUT} /></Field>
        {f.tourPackageId && <Field wide label="Departure"><select value={f.departureId} onChange={(e) => pickDeparture(e.target.value)} className={INPUT}><option value="">Own dates</option>{departures.map((d: any) => <option key={d.id} value={d.id}>{day(d.departureDate)}, {Math.max(0, d.totalCapacity - d.bookedSeats)} places left</option>)}</select></Field>}
        <Field label="Leaves"><input required type="date" disabled={Boolean(f.departureId)} value={f.startDate} onChange={set('startDate')} className={INPUT} /></Field>
        <Field label="Returns"><input required type="date" min={f.startDate} disabled={Boolean(f.departureId)} value={f.endDate} onChange={set('endDate')} className={INPUT} /></Field>
        <Field label="Adults"><input required type="number" min={1} value={f.adultsCount} onChange={set('adultsCount')} className={INPUT} /></Field>
        <Field label="Children"><input required type="number" min={0} value={f.childrenCount} onChange={set('childrenCount')} className={INPUT} /></Field>
        <Field label="Price for everyone"><input required type="number" min={0} step="0.01" value={price} onChange={(e) => { setPriced(false); setF({ ...f, totalPrice: e.target.value }); }} className={INPUT} />{suggested !== null && Number(price) !== suggested && <button type="button" onClick={() => setPriced(true)} className="mt-1 text-sm text-indigo-600 hover:underline dark:text-indigo-400">Use the package price, {money(pkg.currency || 'KES', suggested)}</button>}</Field>
        <Field label="Destination"><select value={f.destinationId} onChange={set('destinationId')} className={INPUT}><option value="">Not set</option>{lists.destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
        <Field wide label="Customer account (optional)"><select value={f.clientId} onChange={(e) => { const c = lists.clients.find((x) => x.id === e.target.value); setF((old) => ({ ...old, clientId: e.target.value, ...(c ? { contactName: c.name, contactEmail: c.email === 'N/A' ? '' : c.email, contactPhone: c.phone === 'N/A' ? '' : c.phone } : {}) })); }} className={INPUT}><option value="">No account</option>{lists.clients.map((c) => <option key={c.id} value={c.id}>{c.name}, {c.email}</option>)}</select></Field>
        <Field label="Customer name"><input required value={f.contactName} onChange={set('contactName')} className={INPUT} /></Field>
        <Field label="Phone"><input type="tel" value={f.contactPhone} onChange={set('contactPhone')} className={INPUT} /></Field>
        <Field wide label="Email, for confirmations and reminders"><input type="email" value={f.contactEmail} onChange={set('contactEmail')} className={INPUT} /></Field>
        <Field wide label="Travellers, one per line. Add (child), and needs after a colon"><textarea rows={4} value={names} onChange={(e) => setNames(e.target.value)} placeholder={'Ann Wanjiru: vegetarian\nBen Otieno (child)'} className={INPUT} /></Field>
        <Field wide label="Customer's requests"><textarea rows={2} value={f.specialRequests} onChange={set('specialRequests')} className={INPUT} /></Field>
        <Field wide label="Internal notes"><textarea rows={2} value={f.notes} onChange={set('notes')} className={INPUT} /></Field>
        {!b && <>
          <Field label="Status"><select value={f.status} onChange={set('status')} className={INPUT}><option value="CONFIRMED">Confirmed</option><option value="PENDING">To confirm</option></select></Field>
          <Field label="Handled by"><select value={f.assignedToId} onChange={set('assignedToId')} className={INPUT}><option value="">Nobody yet</option>{team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
          {may.takePayment && <>
            <Field label="Already paid (optional)"><input type="number" min={0} step="0.01" value={f.amountPaid} onChange={set('amountPaid')} className={INPUT} /></Field>
            <Field label="How"><select value={f.paymentMethod} onChange={set('paymentMethod')} className={INPUT}><option value="CASH">Cash</option><option value="MPESA">M-Pesa</option><option value="BANK_TRANSFER">Bank transfer</option><option value="CARD">Card</option></select></Field>
            <Field wide label="Transaction code (optional)"><input value={f.paymentReference} onChange={set('paymentReference')} className={INPUT} /></Field>
          </>}
        </>}
        {error && <p role="alert" className="rounded-lg bg-rose-100 px-3 py-2 text-sm text-rose-900 dark:bg-rose-950 dark:text-rose-100 sm:col-span-2">{error}</p>}
        <div className="sm:col-span-2"><button type="submit" disabled={busy} className={PRIMARY}>{busy ? 'Saving…' : b ? 'Save changes' : 'Add booking'}</button></div>
      </form>
    </Sheet>
  );
}
