'use client';

import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Abilities, api, Badge, BUTTON, DANGER, day, Field, INPUT, money, PANEL, PRIMARY, Sheet, Team } from './kit';

interface Departure {
  id: string; tourPackageId: string; departureDate: string; returnDate: string | null; cutoffDate: string | null; totalCapacity: number; bookedSeats: number; priceOverride: number | null;
  status: string; guideId: string | null; guideName: string | null; notes: string | null; tourPackage: { id: string; name: string; price: number; currency: string | null };
}
const dateOnly = (v?: string | null) => (v ? v.slice(0, 10) : '');

/** Scheduled trips: who leads them, who is on them, and how they are going. */
export default function Departures({ companyId, packageId, openId }: { companyId: string; packageId?: string; openId?: string | null }) {
  const [when, setWhen] = useState<'upcoming' | 'past'>('upcoming');
  const [rows, setRows] = useState<Departure[] | null>(null);
  const [may, setMay] = useState<Abilities>({ manage: false, operate: false, takePayment: false, refund: false });
  const [team, setTeam] = useState<Team>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Departure | 'new' | null>(null);
  const [opened, setOpened] = useState<string | null>(openId || null);
  const load = useCallback(() => {
    setError('');
    return api(`travel-departures?when=${when}${packageId ? `&tourPackageId=${packageId}` : ''}`, companyId)
      .then(({ data }) => { setRows(data.departures); setMay(data.abilities); setTeam(data.team); })
      .catch((err) => setError(err.message));
  }, [companyId, when, packageId]);
  useEffect(() => { load(); }, [load]);
  const current = rows?.find((d) => d.id === opened);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select aria-label="Which departures" value={when} onChange={(e) => { setRows(null); setWhen(e.target.value as any); }} className={`${INPUT} w-auto`}><option value="upcoming">Coming up and on the road</option><option value="past">Past</option></select>
        {may.manage && <button type="button" onClick={() => setEditing('new')} className={PRIMARY}>Add departure</button>}
      </div>
      {error ? <p role="alert" className="rounded-lg bg-rose-100 p-4 text-rose-900 dark:bg-rose-950 dark:text-rose-100">{error} <button type="button" onClick={load} className="underline">Try again</button></p>
        : !rows ? <p>Loading…</p>
          : rows.length === 0 ? <p className={`${PANEL} p-8 text-center`}>{when === 'past' ? 'No past departures.' : may.manage ? 'No departures are planned. Add one, so customers can book places on fixed dates.' : 'You are not leading any departures.'}</p>
            : (
              <ul className="space-y-3">
                {rows.map((d) => (
                  <li key={d.id} className={`${PANEL} flex flex-wrap items-center justify-between gap-3 p-4`}>
                    <div>
                      <p className="font-semibold">{d.tourPackage?.name}</p>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{day(d.departureDate)}{d.returnDate ? ` to ${day(d.returnDate)}` : ''}. {d.bookedSeats} of {d.totalCapacity} booked. {d.guideName ? `Led by ${d.guideName}` : 'No guide yet'}</p>
                    </div>
                    <div className="flex items-center gap-2"><Badge status={d.status} /><button type="button" onClick={() => setOpened(d.id)} className={BUTTON}>View</button></div>
                  </li>
                ))}
              </ul>
            )}
      {current && !editing && <DepartureDetails departure={current} companyId={companyId} may={may} onClose={() => setOpened(null)} onEdit={() => setEditing(current)} onChanged={load} />}
      {editing && <DepartureForm departure={editing === 'new' ? null : editing} companyId={companyId} packageId={packageId} team={team} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}

function DepartureForm({ departure: d, companyId, packageId, team, onClose, onSaved }: { departure: Departure | null; companyId: string; packageId?: string; team: Team; onClose: () => void; onSaved: () => void }) {
  const [packages, setPackages] = useState<any[]>([]);
  const [f, setF] = useState({
    tourPackageId: d?.tourPackageId || packageId || '', departureDate: dateOnly(d?.departureDate), returnDate: dateOnly(d?.returnDate), cutoffDate: dateOnly(d?.cutoffDate), totalCapacity: String(d?.totalCapacity ?? 12),
    priceOverride: d?.priceOverride ? String(d.priceOverride) : '', guideId: d?.guideId || '', guideName: d && !d.guideId ? d.guideName || '' : '', notes: d?.notes || '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (!d) api('travel-packages', companyId).then((r) => setPackages(r.data)).catch((err) => setError(err.message)); }, [companyId, d]);
  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [key]: e.target.value });
  return (
    <Sheet title={d ? 'Change departure' : 'Add departure'} onClose={onClose}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        const { tourPackageId, guideName, ...rest } = f;
        try {
          const { message } = await api(d ? `travel-departures/${d.id}` : 'travel-departures', companyId, d ? 'PUT' : 'POST', { ...rest, ...(f.guideId ? {} : { guideName: guideName || null }), ...(d ? {} : { tourPackageId }) });
          toast.success(message || 'Saved');
          onSaved();
        } catch (err: any) {
          setError(err.message);
          setBusy(false);
        }
      }}>
        {!d && !packageId && <Field wide label="Package"><select required value={f.tourPackageId} onChange={set('tourPackageId')} className={INPUT}><option value="">Choose a package</option>{packages.filter((p) => p.status !== 'ARCHIVED').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
        <Field label="Leaves"><input required type="date" value={f.departureDate} onChange={set('departureDate')} className={INPUT} /></Field>
        <Field label="Returns"><input type="date" min={f.departureDate} value={f.returnDate} onChange={set('returnDate')} className={INPUT} /></Field>
        <Field label="Last day to book"><input type="date" max={f.departureDate} value={f.cutoffDate} onChange={set('cutoffDate')} className={INPUT} /></Field>
        <Field label="Places"><input required type="number" min={Math.max(1, d?.bookedSeats || 1)} value={f.totalCapacity} onChange={set('totalCapacity')} className={INPUT} /></Field>
        <Field label="Adult price, if different"><input type="number" min={0} step="0.01" value={f.priceOverride} onChange={set('priceOverride')} className={INPUT} /></Field>
        <Field label="Led by"><select value={f.guideId} onChange={set('guideId')} className={INPUT}><option value="">Someone not on the team list</option>{d?.guideId && !team.some((t) => t.id === d.guideId) && <option value={d.guideId}>{d.guideName}</option>}{team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
        {!f.guideId && <Field wide label="Guide's name (optional)"><input value={f.guideName} onChange={set('guideName')} className={INPUT} /></Field>}
        <Field wide label="Notes for the team: vehicle, driver, rooms"><textarea rows={3} value={f.notes} onChange={set('notes')} className={INPUT} /></Field>
        {d && d.bookedSeats > 0 && <p className="text-sm sm:col-span-2">If you change the dates, everyone booked is moved and told.</p>}
        {error && <p role="alert" className="rounded-lg bg-rose-100 px-3 py-2 text-sm text-rose-900 dark:bg-rose-950 dark:text-rose-100 sm:col-span-2">{error}</p>}
        <div className="sm:col-span-2"><button type="submit" disabled={busy} className={PRIMARY}>{busy ? 'Saving…' : 'Save'}</button></div>
      </form>
    </Sheet>
  );
}

function DepartureDetails({ departure: d, companyId, may, onClose, onEdit, onChanged }: { departure: Departure; companyId: string; may: Abilities; onClose: () => void; onEdit: () => void; onChanged: () => void }) {
  const [manifest, setManifest] = useState<any[] | null>(null);
  const [task, setTask] = useState<'' | 'message' | 'problem' | 'cancel'>('');
  const [text, setText] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api(`travel-departures/${d.id}/manifest`, companyId).then((r) => setManifest(r.data.bookings)).catch((err) => { toast.error(err.message); setManifest([]); }); }, [companyId, d]);
  const save = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const { message } = await api(`travel-departures/${d.id}`, companyId, 'PUT', body);
      toast.success(message || 'Saved');
      setTask('');
      setText('');
      onChanged();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const today = new Date().toISOString().slice(0, 10);
  const left = dateOnly(d.departureDate) <= today;
  const live = ['OPEN', 'FULL', 'CLOSED'].includes(d.status);
  return (
    <Sheet wide title={d.tourPackage?.name || 'Departure'} onClose={onClose}>
      <div className="space-y-5">
        <section className={`${PANEL} p-5 text-sm`}>
          <Badge status={d.status} />
          <p className="mt-3">{day(d.departureDate)}{d.returnDate ? ` to ${day(d.returnDate)}` : ''}</p>
          <p>{d.bookedSeats} of {d.totalCapacity} places booked{d.cutoffDate ? `. Booking closes ${day(d.cutoffDate)}` : ''}</p>
          <p>{d.guideName ? `Led by ${d.guideName}` : 'No guide yet'}</p>
          {d.notes && <p className="mt-2 whitespace-pre-line">{d.notes}</p>}
        </section>
        <section className={`${PANEL} space-y-4 p-5 print:hidden`}>
          <div className="flex flex-wrap gap-2">
            {may.operate && live && left && <button type="button" disabled={busy} onClick={() => save({ status: 'IN_PROGRESS' })} className={PRIMARY}>We have left</button>}
            {may.operate && (d.status === 'IN_PROGRESS' || (live && left)) && <button type="button" disabled={busy} onClick={() => window.confirm('Mark the trip as finished? All confirmed bookings on it become completed, and travellers are invited to review it.') && save({ status: 'COMPLETED' })} className={d.status === 'IN_PROGRESS' ? PRIMARY : BUTTON}>Trip finished</button>}
            {may.operate && (live || d.status === 'IN_PROGRESS') && <button type="button" onClick={() => setTask(task === 'message' ? '' : 'message')} className={BUTTON}>Write to all travellers</button>}
            {may.operate && <button type="button" onClick={() => setTask(task === 'problem' ? '' : 'problem')} className={BUTTON}>Report a problem</button>}
            <button type="button" onClick={() => window.print()} className={BUTTON}>Print the list</button>
            {may.manage && live && <button type="button" onClick={onEdit} className={BUTTON}>Change</button>}
            {may.manage && live && <button type="button" disabled={busy} onClick={() => save({ status: d.status === 'CLOSED' ? 'OPEN' : 'CLOSED' })} className={BUTTON}>{d.status === 'CLOSED' ? 'Open for booking' : 'Close booking'}</button>}
            {may.manage && live && <button type="button" onClick={() => setTask(task === 'cancel' ? '' : 'cancel')} className={DANGER}>Cancel departure</button>}
            {may.manage && manifest?.length === 0 && d.bookedSeats === 0 && live && <button type="button" className={DANGER} onClick={async () => { if (!window.confirm('Delete this departure? It cannot be undone.')) return; try { await api(`travel-departures/${d.id}`, companyId, 'DELETE'); toast.success('Departure deleted'); onClose(); onChanged(); } catch (err: any) { toast.error(err.message); } }}>Delete</button>}
          </div>
          {task && (
            <form className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800" onSubmit={(e) => { e.preventDefault(); save(task === 'message' ? { messageToTravellers: text } : task === 'problem' ? { problem: { text, urgent } } : { status: 'CANCELLED', reason: text || null }); }}>
              <Field label={task === 'message' ? 'Message to everyone booked' : task === 'problem' ? 'What is wrong?' : 'Reason, told to everyone booked'}><textarea rows={3} required={task !== 'cancel'} minLength={3} value={text} onChange={(e) => setText(e.target.value)} className={INPUT} /></Field>
              {task === 'problem' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />Urgent</label>}
              {task === 'cancel' && <p className="text-sm">All {manifest?.length || 0} bookings on this departure are cancelled and their customers told. Refunds are recorded on each booking. This cannot be undone.</p>}
              <button type="submit" disabled={busy} className={task === 'cancel' ? DANGER : PRIMARY}>{busy ? 'Saving…' : task === 'cancel' ? 'Cancel this departure' : 'Send'}</button>
            </form>
          )}
        </section>
        <section className={`${PANEL} p-5`}>
          <h3 className="font-semibold">Travellers</h3>
          {!manifest ? <p className="mt-3 text-sm">Loading…</p> : manifest.length === 0 ? <p className="mt-3 text-sm">Nobody is booked yet.</p> : (
            <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm">
              <thead><tr className="border-b border-slate-200 dark:border-slate-700"><th className="py-2 pr-3">Name</th><th className="py-2 pr-3">Phone</th><th className="py-2 pr-3">Needs</th><th className="py-2 pr-3">Booking</th><th className="py-2">Due</th></tr></thead>
              <tbody>
                {manifest.flatMap((b) => {
                  const people = b.travelers.length;
                  const unnamed = b.adultsCount + b.childrenCount - people;
                  return [...b.travelers.map((t: any, i: number) => (
                    <tr key={`${b.id}-${i}`} className="border-b border-slate-100 align-top dark:border-slate-800"><td className="py-2 pr-3">{t.fullName}{t.type === 'CHILD' ? ' (child)' : ''}</td><td className="py-2 pr-3">{i === 0 ? b.leadPhone : ''}</td><td className="py-2 pr-3">{[t.dietaryOrAccessibility, i === 0 ? b.specialRequests : ''].filter((v, n, all) => v && all.indexOf(v) === n).join('. ')}</td><td className="py-2 pr-3">{i === 0 ? <>{b.bookingRef}{b.status !== 'CONFIRMED' ? <><br /><Badge status={b.status} /></> : null}</> : ''}</td><td className="py-2">{i === 0 && b.balanceDue > 0 ? money(d.tourPackage?.currency || 'KES', b.balanceDue) : ''}</td></tr>
                  )), ...(unnamed > 0 ? [<tr key={`${b.id}-more`} className="border-b border-slate-100 dark:border-slate-800"><td colSpan={5} className="py-2 text-slate-600 dark:text-slate-300">and {unnamed} more with {b.leadName}, names not given</td></tr>] : [])];
                })}
              </tbody>
            </table></div>
          )}
        </section>
      </div>
    </Sheet>
  );
}
