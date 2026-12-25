"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import toast from "react-hot-toast";
import type { LeadActivity } from "./LeadHistory";

export interface Application {
  id: string;
  status: string;
  rental?: boolean;
  leaseId?: string | null;
  documents?: { id: string; name: string; at: string }[];
  activity?: LeadActivity[];
}
interface Unit { id: string; name: string; type: string; rent: number; ofThisProperty: boolean }

const FIELD = "w-full px-3 py-2.5 rounded-xl border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500";
const LABEL = "block mb-1 text-xs font-semibold text-gray-600 dark:text-slate-400";
const today = () => new Date().toISOString().slice(0, 10);
const plusYear = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  if (isNaN(d.getTime())) return "";
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
};

async function send(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new Error(json?.message || "It could not be saved. Please try again");
  return json;
}

/** What staff do with an application besides deciding on it: ask for more, open its files, and move the tenant in. */
export default function ApplicationActions({ offer, onChanged }: { offer: Application; onChanged: (change: Partial<Application>) => void }) {
  const slug = String(useParams()?.slug || "");
  const base = `/api/admin/offers/${offer.id}`;
  const open = ["Pending", "Accepted"].includes(offer.status);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [moving, setMoving] = useState(false);
  const [units, setUnits] = useState<Unit[] | null>(null);
  const [form, setForm] = useState({ roomId: "", startDate: today(), endDate: plusYear(today()), rentAmount: "", depositAmount: "", depositReceived: false, dueDay: "5" });
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));

  useEffect(() => {
    if (!moving || units) return;
    fetch(`${base}/tenancy`).then((r) => r.json()).then((json) => {
      if (!json?.success) throw new Error(json?.message);
      const list: Unit[] = json.data.units;
      setUnits(list);
      const start = json.data.moveIn && json.data.moveIn.slice(0, 10) > today() ? json.data.moveIn.slice(0, 10) : today();
      const first = list.find((u) => u.ofThisProperty);
      set({ rentAmount: String(json.data.rent || first?.rent || ""), startDate: start, endDate: plusYear(start), roomId: first?.id || "" });
    }).catch((error) => {
      toast.error(error?.message || "The vacant units could not be loaded");
      setMoving(false);
    });
  }, [moving, units, base]);

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const json = await send(`${base}/request-info`, { message: question });
      if (json.data.delivery === "SENT") toast.success(json.message);
      else toast(json.message, { duration: 7000 });
      setQuestion("");
      onChanged({ activity: json.data.activity });
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const json = await send(`${base}/tenancy`, { ...form, rentAmount: Number(form.rentAmount), depositAmount: Number(form.depositAmount) || 0, dueDay: Number(form.dueDay) });
      toast.success(`Tenancy started under lease ${json.data.lease.leaseNumber}. The tenant has been told`);
      setMoving(false);
      onChanged({ leaseId: json.data.lease.id, status: "Closed", ...(json.data.activity ? { activity: json.data.activity } : {}) });
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 border-t border-gray-100 dark:border-slate-800 pt-4">
      <div>
        <h4 className="mb-2 font-semibold">Documents</h4>
        {offer.documents?.length ? (
          <ul className="space-y-1.5">
            {offer.documents.map((d) => (
              <li key={d.id}>
                <a href={`${base}/documents/${d.id}`} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline break-all">{d.name}</a>
                <span className="ml-2 text-xs text-gray-500 dark:text-slate-400">{new Date(d.at).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-gray-500 dark:text-slate-400">None received.</p>}
      </div>

      {open && (
        <form onSubmit={ask} className="space-y-2">
          <label className={LABEL} htmlFor="request-info">Ask the applicant for something</label>
          <textarea id="request-info" rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="For example: please send a copy of your ID and your last three payslips" className={`${FIELD} resize-none`} />
          <button disabled={busy || question.trim().length < 3} className="px-4 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 disabled:opacity-50">Send Request</button>
        </form>
      )}

      {offer.rental && offer.leaseId && (
        <Link href={`/admin/${slug}/property-leases`} className="inline-block text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">This application became a tenancy. Open leases</Link>
      )}
      {offer.rental && !offer.leaseId && offer.status === "Accepted" && !moving && (
        <button onClick={() => setMoving(true)} className="w-full px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold">Start Tenancy</button>
      )}
      {moving && (
        <form onSubmit={start} className="space-y-3 rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-4">
          <h4 className="font-semibold">Start tenancy</h4>
          {!units ? <p className="text-sm text-gray-500 dark:text-slate-400">Loading vacant units...</p> : units.length === 0 ? (
            <p className="text-sm text-gray-600 dark:text-slate-400">There are no vacant units. <Link href={`/admin/${slug}/property-rooms`} className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">Add the unit</Link> first.</p>
          ) : (
            <>
              <div>
                <label className={LABEL} htmlFor="tenancy-unit">Unit</label>
                <select id="tenancy-unit" required value={form.roomId} onChange={(e) => set({ roomId: e.target.value })} className={FIELD}>
                  <option value="">Choose a vacant unit</option>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name}, {u.type}{u.ofThisProperty ? " (this property)" : ""}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={LABEL} htmlFor="tenancy-start">Moves in</label><input id="tenancy-start" type="date" required value={form.startDate} onChange={(e) => set({ startDate: e.target.value, endDate: plusYear(e.target.value) })} className={FIELD} /></div>
                <div><label className={LABEL} htmlFor="tenancy-end">Lease ends</label><input id="tenancy-end" type="date" required min={form.startDate} value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} className={FIELD} /></div>
                <div><label className={LABEL} htmlFor="tenancy-rent">Monthly rent</label><input id="tenancy-rent" type="number" required min={1} value={form.rentAmount} onChange={(e) => set({ rentAmount: e.target.value })} className={FIELD} /></div>
                <div><label className={LABEL} htmlFor="tenancy-due">Rent due on day</label><input id="tenancy-due" type="number" required min={1} max={28} value={form.dueDay} onChange={(e) => set({ dueDay: e.target.value })} className={FIELD} /></div>
                <div className="col-span-2"><label className={LABEL} htmlFor="tenancy-deposit">Deposit agreed</label><input id="tenancy-deposit" type="number" min={0} value={form.depositAmount} onChange={(e) => set({ depositAmount: e.target.value })} className={FIELD} /></div>
              </div>
              {Number(form.depositAmount) > 0 && (
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.depositReceived} onChange={(e) => set({ depositReceived: e.target.checked })} /> The deposit has been received</label>
              )}
            </>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => setMoving(false)} className="px-4 py-2 rounded-xl border border-gray-300 dark:border-slate-700 text-sm font-semibold">Cancel</button>
            {Boolean(units?.length) && <button disabled={busy} className="flex-1 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50">{busy ? "Starting..." : "Start Tenancy"}</button>}
          </div>
        </form>
      )}
    </div>
  );
}
