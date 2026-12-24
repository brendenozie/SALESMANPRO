"use client";

import React, { useEffect, useState } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";

export const INPUT = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";
export const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300";
export const PRIMARY = "inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50";
export const SECONDARY = "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
export const DANGER = "inline-flex items-center justify-center gap-2 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950";
export const ZONE = "Africa/Nairobi";

/** Calls the gym's admin API. Throws an error worth showing. */
export async function api<T = any>(path: string, companyId: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<{ data: T; message?: string; meta?: any }> {
  const base = process.env.NEXT_PUBLIC_API_URL || "/api";
  const res = await fetch(`${base}/admin/${path}${path.includes("?") ? "&" : "?"}companyId=${encodeURIComponent(companyId)}`, {
    method, credentials: "include", ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  }).catch(() => { throw new Error("The server could not be reached. Check the connection and try again."); });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new Error(json?.message || "Something went wrong. Please try again.");
  return json;
}

export const money = (currency: string | null | undefined, n: number) => `${currency || "KES"} ${Number(n || 0).toLocaleString("en-US")}`;
export const when = (d: string | Date) => new Date(d).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: ZONE });
/** The same text on the server and in every browser. */
export const day = (d: string | Date) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: ZONE });
/** The gym's clock, for a datetime-local field, and back. The computer may be set to another zone. */
export const toField = (d: string | Date) => new Date(new Date(d).getTime() + 3 * 3_600_000).toISOString().slice(0, 16);
export const fromField = (value: string) => new Date(`${value}:00+03:00`).toISOString();

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`max-h-[90vh] w-full ${wide ? "max-w-2xl" : "max-w-md"} overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100`}>
        <div className="mb-4 flex items-start justify-between gap-3"><h2 className="text-lg font-bold">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-zinc-800"><XMarkIcon className="h-5 w-5" /></button></div>
        {children}
      </div>
    </div>
  );
}

export interface PickedMember { id: string; name: string; email?: string; phone?: string; membershipType?: string; membershipStatus?: string }
/** Finds a member by name, email, phone or entry code, however many there are. */
export function MemberPicker({ companyId, value, onPick }: { companyId: string; value: PickedMember | null; onPick: (m: PickedMember | null) => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<PickedMember[]>([]);
  const [state, setState] = useState("");
  useEffect(() => {
    if (value) return;
    let live = true;
    const timer = setTimeout(() => {
      setState("Searching…");
      api<any[]>(`fitness-clients${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`, companyId).then(
        (r) => { if (live) { const members = r.data.filter((m) => m.consumerId).slice(0, 8); setFound(members); setState(members.length ? "" : "Nobody found. Add them under Clients & Members first."); } },
        (e) => live && setState(e.message));
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [q, companyId, value]);
  if (value) return <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2.5 text-sm dark:border-zinc-700"><span><span className="font-semibold">{value.name}</span>{value.membershipType ? `, ${value.membershipType}` : ""}</span><button type="button" onClick={() => onPick(null)} className="font-semibold underline">Change</button></div>;
  return (
    <div>
      <label className={LABEL} htmlFor="member-search">Member</label>
      <input id="member-search" type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email, phone or entry code" className={INPUT} />
      <ul className="mt-2 max-h-48 divide-y divide-slate-100 overflow-y-auto dark:divide-zinc-800">
        {found.map((m) => <li key={m.id}><button type="button" onClick={() => onPick(m)} className="w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-zinc-800"><span className="font-semibold">{m.name}</span> <span className="text-slate-500 dark:text-zinc-400">{[m.phone, m.membershipType].filter((v) => v && v !== "N/A").join(", ")}</span></button></li>)}
      </ul>
      {state && <p role="status" className="mt-1 text-xs text-slate-500 dark:text-zinc-400">{state}</p>}
    </div>
  );
}

/** Records money the gym took or gave back itself. */
export function MoneyDialog({ companyId, path, title, due, paid, currency, canRefund, canPay, onClose, onDone }: { companyId: string; path: string; title: string; due: number; paid: number; currency: string; canRefund: boolean; canPay: boolean; onClose: () => void; onDone: (message: string) => void }) {
  const [type, setType] = useState<"PAYMENT" | "REFUND">(due > 0 && canPay ? "PAYMENT" : "REFUND");
  const [form, setForm] = useState({ amount: String((due > 0 && canPay ? due : paid) || ""), method: "CASH", reference: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal title={title} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try { const r = await api(path, companyId, { type, ...form }); onDone(r.message || "Saved"); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
      }}>
        <p className="text-sm">{money(currency, paid)} received, {money(currency, due)} still due.</p>
        {canPay && canRefund && due > 0 && paid > 0 && <div><label className={LABEL} htmlFor="money-type">What happened</label><select id="money-type" value={type} onChange={(e) => setType(e.target.value as any)} className={INPUT}><option value="PAYMENT">We received a payment</option><option value="REFUND">We returned money</option></select></div>}
        {type === "REFUND" && <p className="text-sm text-slate-600 dark:text-zinc-300">Record money you have already returned. Nothing is sent from here.</p>}
        <div className="grid grid-cols-2 gap-3">
          <label><span className={LABEL}>Amount ({currency})</span><input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={INPUT} /></label>
          <label><span className={LABEL}>How</span><select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} className={INPUT}><option value="CASH">Cash</option><option value="MPESA">M-Pesa to our till</option><option value="CARD">Card machine</option><option value="BANK">Bank transfer</option></select></label>
        </div>
        <label className="block"><span className={LABEL}>Reference{form.method === "MPESA" ? " (M-Pesa code)" : " (optional)"}</span><input required={form.method === "MPESA" && type === "PAYMENT"} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} className={INPUT} /></label>
        {error && <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>}
        <button type="submit" disabled={busy} className={`${PRIMARY} w-full`}>{busy ? "Saving…" : type === "REFUND" ? "Record refund" : "Record payment"}</button>
      </form>
    </Modal>
  );
}
