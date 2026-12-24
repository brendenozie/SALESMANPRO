"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BanknotesIcon, PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import LeadHistory, { type LeadActivity } from "@/components/admin/property/LeadHistory";
import type { Option, VehicleOption } from "@/lib/automotive/adminPages";

type Status = "Pending" | "Accepted" | "Rejected" | "Closed";
interface Payment { id: string; kind: "DEPOSIT" | "BALANCE" | "REFUND"; amount: number; method: string; reference?: string | null; at: string; by?: string | null }
export interface Deal {
  id: string; propertyId: string; propertyName: string; clientName: string; clientEmail?: string | null; clientPhone?: string | null; agentId: string; agentName: string;
  offerAmount: number; tradeInValue?: number | null; tradeInSummary?: string | null; depositAmount?: number | null; payments?: Payment[]; financingStatus?: string | null; lenderName?: string | null;
  logbookStatus?: string | null; status: Status; offerDate: string; closureDate?: string | null; kind?: string | null; reference?: string | null; notes?: string | null; handoverChecklist?: Record<string, boolean> | null; activity?: LeadActivity[];
}
interface TradeIn { id: string; clientName: string; clientPhone?: string | null; clientEmail?: string | null; vehicleMake: string; vehicleModel: string; vehicleYear?: number | null; registrationNo?: string | null; mileageKm?: number | null; condition?: string | null; appraisedValue: number; status: string; notes?: string | null; createdAt: string }
interface Financing { id: string; applicantName: string; applicantPhone?: string | null; applicantEmail?: string | null; lenderName?: string | null; requestedAmount: number; depositAmount: number; tenureMonths?: number | null; status: string; notes?: string | null; createdAt: string }
type Tab = "DEALS" | "TRADE_INS" | "FINANCING";
interface Draft { propertyId: string; clientName: string; clientEmail: string; clientPhone: string }

const STATUS: Record<Status, { label: string; tone: string }> = {
  Pending: { label: "To confirm", tone: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  Accepted: { label: "Reserved", tone: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300" },
  Closed: { label: "Sold", tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" },
  Rejected: { label: "Cancelled", tone: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
};
const METHODS = [["MPESA", "M-Pesa"], ["BANK_TRANSFER", "Bank transfer"], ["CASH", "Cash"], ["CARD", "Card"], ["CHEQUE", "Cheque"], ["FINANCE", "Paid by the lender"]] as const;
const CHECKLIST = [["logbookVerified", "Logbook transfer started or complete"], ["buyerIdVerified", "Buyer's ID checked"], ["insuranceConfirmed", "Insurance in place"], ["pdiInspectionPassed", "Final inspection done"], ["spareKeyAndManual", "Keys, manual and tools handed over"]] as const;
const FINANCING = [["CASH", "Not financed"], ["PENDING_APPROVAL", "Waiting for the lender"], ["APPROVED", "Approved by the lender"], ["DECLINED", "Declined"]] as const;
const LOGBOOK = [["PENDING", "Not started"], ["IN_PROGRESS", "In progress"], ["COMPLETED", "Transferred"]] as const;

const input = "w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60";
const primary = "inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50";
const quiet = "inline-flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50";
const card = "rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900";

const money = (deal: Deal) => {
  const payments = deal.payments || [];
  const paid = payments.length ? payments.reduce((sum, p) => sum + (p.kind === "REFUND" ? -p.amount : p.amount), 0) : Number(deal.depositAmount || 0);
  return { payments, paid, balance: Math.max(0, deal.offerAmount - Number(deal.tradeInValue || 0) - paid) };
};
async function send(path: string, method: string, body?: unknown) {
  const res = await fetch(`/api/admin/${path}`, { method, credentials: "include", headers: { "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.success === false) throw Object.assign(new Error(json?.message || "That did not work. Please try again."), { status: res.status });
  return json;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">{label}<span className="mt-1 block font-normal">{children}</span></label>;
}
function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="h-full w-full max-w-xl overflow-y-auto bg-white dark:bg-slate-900 p-5 sm:p-6 text-slate-900 dark:text-slate-100 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><XMarkIcon className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function DealDesk({ companyId, currency, initialDeals, vehicles, team, canAssign, initialTab, draft }: {
  companyId: string; currency: string; initialDeals: Deal[]; vehicles: VehicleOption[]; team: Option[]; canAssign: boolean; initialTab: Tab; draft: Draft | null;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [deals, setDeals] = useState(initialDeals);
  const [tradeIns, setTradeIns] = useState<TradeIn[]>([]);
  const [financing, setFinancing] = useState<Financing[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [starting, setStarting] = useState<Draft | null>(draft);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status | "ALL">("ALL");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const price = useCallback((n: number) => `${currency} ${Math.round(n).toLocaleString("en-US")}`, [currency]);

  const reload = useCallback(async () => {
    const [d, t, f] = await Promise.all([send(`offers?companyId=${companyId}`, "GET"), send("automotive/trade-ins", "GET"), send("automotive/financing", "GET")]);
    setDeals(d.data.results);
    setTradeIns(t.data.results);
    setFinancing(f.data.results);
  }, [companyId]);
  useEffect(() => { reload().catch((e) => setMessage({ text: e.message, bad: true })); }, [reload]);

  /** Runs a change, shows what happened, and reloads so that every figure on the page agrees. */
  const act = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await work();
      await reload();
      setMessage({ text: done });
      return true;
    } catch (e: any) {
      setMessage({ text: e.message, bad: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const shown = useMemo(() => {
    const words = search.toLowerCase().trim();
    return deals.filter((d) => (status === "ALL" || d.status === status) && (!words || `${d.propertyName} ${d.clientName} ${d.agentName} ${d.reference || ""}`.toLowerCase().includes(words)));
  }, [deals, search, status]);
  const open = deals.find((d) => d.id === openId) || null;
  const waiting = { deals: deals.filter((d) => d.status === "Pending").length, tradeIns: tradeIns.filter((t) => t.status === "PENDING").length, financing: financing.filter((f) => f.status === "SUBMITTED").length };
  const notice = message && (
    <p role="status" className={`rounded-xl px-4 py-3 text-sm font-medium ${message.bad ? "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200" : "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200"}`}>{message.text}</p>
  );

  return (
    <div className="min-h-screen space-y-6 bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8 text-slate-900 dark:text-slate-100">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-2xl sm:text-3xl font-extrabold tracking-tight"><BanknotesIcon className="h-8 w-8 text-indigo-600 dark:text-indigo-400" /> Deals</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">Reservations, offers and sales. Confirming a deal or recording a payment holds the vehicle; completing it marks the vehicle as sold.</p>
        </div>
        <button type="button" className={primary} onClick={() => setStarting({ propertyId: "", clientName: "", clientEmail: "", clientPhone: "" })}><PlusIcon className="h-4 w-4" /> New deal</button>
      </header>

      <div className="flex flex-wrap gap-2" role="tablist">
        {([["DEALS", "Deals", waiting.deals], ["TRADE_INS", "Trade-ins", waiting.tradeIns], ["FINANCING", "Financing", waiting.financing]] as const).map(([key, label, count]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === key ? "bg-indigo-600 text-white" : `${card} hover:bg-slate-100 dark:hover:bg-slate-800`}`}>
            {label}{count > 0 && <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${tab === key ? "bg-white/20" : "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"}`}>{count} new</span>}
          </button>
        ))}
      </div>
      {!open && !starting && notice}

      {tab === "DEALS" && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input className={input} aria-label="Search deals" placeholder="Search by vehicle, customer, agent or reference" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select className={`${input} sm:w-52`} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as Status | "ALL")}>
              <option value="ALL">All deals</option>
              {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
            </select>
          </div>
          {shown.length === 0 ? <p className={`${card} p-10 text-center text-sm text-slate-500 dark:text-slate-400`}>{deals.length ? "No deals match." : "No deals yet. Reservation requests from your website appear here."}</p> : (
            <ul className="grid gap-3">
              {shown.map((d) => {
                const { paid, balance } = money(d);
                return (
                  <li key={d.id}>
                    <button type="button" onClick={() => { setMessage(null); setOpenId(d.id); }} className={`${card} grid w-full gap-3 p-4 text-left hover:border-indigo-400 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-6`}>
                      <span>
                        <span className="block font-bold">{d.propertyName}</span>
                        <span className="block text-sm text-slate-600 dark:text-slate-400">{d.clientName} · {d.agentName}{d.reference ? ` · ${d.reference}` : ""}</span>
                      </span>
                      <span className="text-sm sm:text-right">
                        <span className="block font-bold">{price(d.offerAmount)}</span>
                        <span className="block text-slate-600 dark:text-slate-400">{d.status === "Rejected" && !paid ? "" : `Paid ${price(paid)}${balance ? `, owes ${price(balance)}` : ""}`}</span>
                      </span>
                      <span className={`w-fit rounded-full px-3 py-1 text-xs font-bold ${STATUS[d.status].tone}`}>{STATUS[d.status].label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {tab === "TRADE_INS" && (
        <Queue empty="No trade-in requests yet." rows={tradeIns.map((t) => (
          <TradeInRow key={t.id} row={t} busy={busy} currency={currency} onSave={(change) => act(() => send("automotive/trade-ins", "PATCH", { id: t.id, ...change }), "Saved. The customer is being told.")} />
        ))} />
      )}
      {tab === "FINANCING" && (
        <Queue empty="No financing requests yet." rows={financing.map((f) => (
          <FinancingRow key={f.id} row={f} busy={busy} price={price} onSave={(change) => act(() => send("automotive/financing", "PATCH", { id: f.id, ...change }), "Saved. The customer is being told.")} />
        ))} />
      )}

      {open && (
        <Panel title={open.propertyName} onClose={() => setOpenId(null)}>
          <DealDetails key={open.id} deal={open} team={team} canAssign={canAssign} busy={busy} price={price} notice={notice} act={act} />
        </Panel>
      )}
      {starting && (
        <Panel title="New deal" onClose={() => setStarting(null)}>
          {notice}
          <NewDeal draft={starting} vehicles={vehicles} team={team} busy={busy} currency={currency} onCreate={async (body) => {
            if (await act(() => send("offers", "POST", { ...body, companyId }), "Deal created")) setStarting(null);
          }} />
        </Panel>
      )}
    </div>
  );
}

const Queue = ({ rows, empty }: { rows: React.ReactNode[]; empty: string }) =>
  rows.length ? <ul className="grid gap-3">{rows}</ul> : <p className={`${card} p-10 text-center text-sm text-slate-500 dark:text-slate-400`}>{empty}</p>;

type Act = (work: () => Promise<unknown>, done: string) => Promise<boolean>;
function DealDetails({ deal, team, canAssign, busy, price, notice, act }: { deal: Deal; team: Option[]; canAssign: boolean; busy: boolean; price: (n: number) => string; notice: React.ReactNode; act: Act }) {
  const { payments, paid, balance } = money(deal);
  const patch = (body: unknown, done: string) => act(() => send(`offers/${deal.id}`, "PATCH", body), done);
  const ended = deal.status === "Closed" || deal.status === "Rejected";
  const [pay, setPay] = useState({ kind: (paid ? "BALANCE" : "DEPOSIT") as Payment["kind"], amount: "", method: "MPESA", reference: "" });
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [terms, setTerms] = useState({ offerAmount: String(deal.offerAmount), tradeInValue: String(deal.tradeInValue || ""), tradeInSummary: deal.tradeInSummary || "", financingStatus: deal.financingStatus || "CASH", lenderName: deal.lenderName || "", logbookStatus: deal.logbookStatus || "PENDING" });
  const [checks, setChecks] = useState<Record<string, boolean>>(deal.handoverChecklist || {});
  const [handing, setHanding] = useState(false);
  const [owing, setOwing] = useState(false);

  return (
    <div className="space-y-6 text-sm">
      {notice}
      <div className="flex flex-wrap items-center gap-3">
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS[deal.status].tone}`}>{STATUS[deal.status].label}</span>
        <span className="text-slate-600 dark:text-slate-400">{deal.kind === "RESERVATION" ? "Reservation request" : "Offer"}{deal.reference ? ` · ${deal.reference}` : ""} · {new Date(deal.offerDate).toLocaleDateString()}</span>
      </div>
      <div>
        <p className="text-base font-bold">{deal.clientName}</p>
        <p className="text-slate-600 dark:text-slate-400">
          {deal.clientPhone && <a className="underline" href={`tel:${deal.clientPhone}`}>{deal.clientPhone}</a>}{deal.clientPhone && deal.clientEmail && " · "}
          {deal.clientEmail && <a className="underline" href={`mailto:${deal.clientEmail}`}>{deal.clientEmail}</a>}
        </p>
        {deal.notes && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-100 dark:bg-slate-950 p-3">{deal.notes}</p>}
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-800 sm:grid-cols-4">
        {[["Price", deal.offerAmount], ["Trade-in", deal.tradeInValue || 0], ["Paid", paid], ["Owed", deal.status === "Rejected" ? 0 : balance]].map(([label, value]) => (
          <div key={label as string} className="bg-white dark:bg-slate-900 p-3"><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt><dd className="font-bold">{price(value as number)}</dd></div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-2">
        {deal.status === "Pending" && <button type="button" disabled={busy} className={primary} onClick={() => patch({ status: "Accepted" }, "Confirmed. The vehicle is held and the customer is being told.")}>Confirm and hold the vehicle</button>}
        {!ended && <button type="button" disabled={busy} className={deal.status === "Pending" ? quiet : primary} onClick={() => setHanding(!handing)}>Hand over the vehicle</button>}
        {!ended && <button type="button" disabled={busy} className={quiet} onClick={() => window.confirm("Cancel this deal? The customer is told, and the vehicle goes back on sale.") && patch({ status: "Rejected" }, "Cancelled. The customer is being told.")}>Cancel deal</button>}
        {deal.status === "Rejected" && <button type="button" disabled={busy} className={quiet} onClick={() => patch({ status: "Pending" }, "Reopened")}>Reopen</button>}
      </div>

      {handing && !ended && (
        <section className="space-y-3 rounded-xl border border-emerald-300 dark:border-emerald-500/40 p-4">
          <h3 className="font-bold">Handover</h3>
          {CHECKLIST.map(([key, label]) => (
            <label key={key} className="flex items-center gap-3"><input type="checkbox" className="h-4 w-4" checked={Boolean(checks[key])} onChange={(e) => setChecks({ ...checks, [key]: e.target.checked })} /> {label}</label>
          ))}
          {balance > 0 && deal.financingStatus !== "APPROVED" && (
            <label className="flex items-start gap-3 rounded-lg bg-amber-50 dark:bg-amber-500/10 p-3 text-amber-900 dark:text-amber-200"><input type="checkbox" className="mt-0.5 h-4 w-4" checked={owing} onChange={(e) => setOwing(e.target.checked)} /> {price(balance)} is still owed. Hand over the vehicle anyway</label>
          )}
          <button type="button" disabled={busy || (balance > 0 && deal.financingStatus !== "APPROVED" && !owing)} className={primary}
            onClick={async () => { if (await patch({ status: "Closed", handoverChecklist: checks, allowOutstanding: owing }, "Sold. The vehicle is off the website.")) setHanding(false); }}>Complete the sale</button>
        </section>
      )}

      <section className="space-y-3">
        <h3 className="font-bold">Payments</h3>
        {payments.length > 0 && (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
            {payments.map((p) => (
              <li key={p.id} className="flex justify-between gap-4 p-3">
                <span>{{ DEPOSIT: "Deposit", BALANCE: "Payment", REFUND: "Refund" }[p.kind]} · {METHODS.find(([m]) => m === p.method)?.[1] || p.method}{p.reference ? ` · ${p.reference}` : ""}<span className="block text-xs text-slate-500 dark:text-slate-400">{new Date(p.at).toLocaleString()}{p.by ? ` · ${p.by}` : ""}</span></span>
                <strong className={p.kind === "REFUND" ? "text-rose-600 dark:text-rose-400" : ""}>{p.kind === "REFUND" ? "-" : ""}{price(p.amount)}</strong>
              </li>
            ))}
          </ul>
        )}
        {(balance > 0 && deal.status !== "Rejected") || paid > 0 ? (
          <form className="grid grid-cols-2 gap-3" onSubmit={async (e) => {
            e.preventDefault();
            if (await act(() => send(`automotive/deals/${deal.id}/payments`, "POST", { ...pay, amount: Number(pay.amount), requestId }), pay.kind === "REFUND" ? "Refund recorded" : "Payment recorded. The customer is being told.")) {
              setPay({ ...pay, kind: "BALANCE", amount: "", reference: "" });
              setRequestId(crypto.randomUUID());
            }
          }}>
            <Field label="Type"><select className={input} value={pay.kind} onChange={(e) => setPay({ ...pay, kind: e.target.value as Payment["kind"] })}>{deal.status !== "Rejected" && balance > 0 && <><option value="DEPOSIT">Deposit</option><option value="BALANCE">Payment</option></>}{paid > 0 && <option value="REFUND">Refund to customer</option>}</select></Field>
            <Field label="Amount"><input className={input} type="number" min="1" step="any" required value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
            <Field label="Method"><select className={input} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{METHODS.map(([m, label]) => <option key={m} value={m}>{label}</option>)}</select></Field>
            <Field label="Reference (optional)"><input className={input} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></Field>
            <p className="col-span-2 text-xs text-slate-500 dark:text-slate-400">This records money you received or returned yourself. Nothing is charged.{deal.status === "Pending" ? " A payment also confirms the deal and holds the vehicle." : ""}</p>
            <button type="submit" disabled={busy || !pay.amount} className={`${quiet} col-span-2`}>Record</button>
          </form>
        ) : null}
      </section>

      <section className="space-y-3">
        <h3 className="font-bold">Terms</h3>
        <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); void patch({ ...terms, offerAmount: Number(terms.offerAmount), tradeInValue: Number(terms.tradeInValue || 0) }, "Saved"); }}>
          <Field label="Agreed price"><input className={input} type="number" min="1" step="any" required disabled={deal.status === "Closed"} value={terms.offerAmount} onChange={(e) => setTerms({ ...terms, offerAmount: e.target.value })} /></Field>
          <Field label="Trade-in value"><input className={input} type="number" min="0" step="any" disabled={deal.status === "Closed"} value={terms.tradeInValue} onChange={(e) => setTerms({ ...terms, tradeInValue: e.target.value })} /></Field>
          <Field label="Trade-in vehicle"><input className={input} value={terms.tradeInSummary} onChange={(e) => setTerms({ ...terms, tradeInSummary: e.target.value })} /></Field>
          <Field label="Logbook"><select className={input} value={terms.logbookStatus} onChange={(e) => setTerms({ ...terms, logbookStatus: e.target.value })}>{LOGBOOK.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Field>
          <Field label="Financing"><select className={input} value={terms.financingStatus} onChange={(e) => setTerms({ ...terms, financingStatus: e.target.value })}>{FINANCING.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Field>
          <Field label="Lender"><input className={input} value={terms.lenderName} onChange={(e) => setTerms({ ...terms, lenderName: e.target.value })} /></Field>
          <button type="submit" disabled={busy} className={`${quiet} col-span-2`}>Save terms</button>
        </form>
        <Field label="Handled by">
          <select className={input} disabled={!canAssign || busy} value={deal.agentId} onChange={(e) => patch({ agentId: e.target.value }, "Assigned. They have been told.")}>
            {!team.some((t) => t.id === deal.agentId) && <option value={deal.agentId}>{deal.agentName}</option>}
            {team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
      </section>
      <section><h3 className="mb-2 font-bold">History</h3><LeadHistory activity={deal.activity} /></section>
    </div>
  );
}

function NewDeal({ draft, vehicles, team, busy, currency, onCreate }: { draft: Draft; vehicles: VehicleOption[]; team: Option[]; busy: boolean; currency: string; onCreate: (body: Record<string, unknown>) => void }) {
  const priceOf = (id: string) => vehicles.find((v) => v.id === id)?.price || 0;
  const [form, setForm] = useState({ ...draft, agentId: "", offerAmount: String(priceOf(draft.propertyId) || ""), tradeInValue: "", notes: "" });
  const set = (change: Partial<typeof form>) => setForm({ ...form, ...change });
  return (
    <form className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault();
      onCreate({ ...form, agentId: form.agentId || undefined, offerAmount: Number(form.offerAmount), tradeInValue: Number(form.tradeInValue || 0), offerDate: new Date().toISOString() });
    }}>
      <div className="sm:col-span-2">
        <Field label="Vehicle">
          <select className={input} required value={form.propertyId} onChange={(e) => set({ propertyId: e.target.value, offerAmount: String(priceOf(e.target.value) || "") })}>
            <option value="">Choose a vehicle</option>
            {vehicles.map((v) => <option key={v.id} value={v.id} disabled={v.stage !== "AVAILABLE"}>{v.name}{v.stage === "AVAILABLE" ? "" : ` (${v.stage.toLowerCase().replace("_", " ")})`}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Customer"><input className={input} required value={form.clientName} onChange={(e) => set({ clientName: e.target.value })} /></Field>
      <Field label="Phone"><input className={input} type="tel" value={form.clientPhone} onChange={(e) => set({ clientPhone: e.target.value })} /></Field>
      <Field label="Email"><input className={input} type="email" required value={form.clientEmail} onChange={(e) => set({ clientEmail: e.target.value })} /></Field>
      <Field label="Handled by"><select className={input} value={form.agentId} onChange={(e) => set({ agentId: e.target.value })}><option value="">The agent on the vehicle</option>{team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
      <Field label={`Agreed price (${currency})`}><input className={input} type="number" min="1" step="any" required value={form.offerAmount} onChange={(e) => set({ offerAmount: e.target.value })} /></Field>
      <Field label={`Trade-in value (${currency})`}><input className={input} type="number" min="0" step="any" value={form.tradeInValue} onChange={(e) => set({ tradeInValue: e.target.value })} /></Field>
      <div className="sm:col-span-2"><Field label="Notes"><textarea className={input} rows={3} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></Field></div>
      <button type="submit" disabled={busy} className={`${primary} sm:col-span-2`}>Create deal</button>
    </form>
  );
}

const Contact = ({ name, phone, email, at }: { name: string; phone?: string | null; email?: string | null; at: string }) => (
  <p className="text-sm text-slate-600 dark:text-slate-400"><strong className="text-slate-900 dark:text-white">{name}</strong>{phone && <> · <a className="underline" href={`tel:${phone}`}>{phone}</a></>}{email && <> · <a className="underline" href={`mailto:${email}`}>{email}</a></>} · {new Date(at).toLocaleDateString()}</p>
);
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace("_", " ");

function TradeInRow({ row, busy, currency, onSave }: { row: TradeIn; busy: boolean; currency: string; onSave: (change: Record<string, unknown>) => void }) {
  const [value, setValue] = useState(row.appraisedValue ? String(row.appraisedValue) : "");
  const facts = [row.registrationNo, row.mileageKm ? `${row.mileageKm.toLocaleString("en-US")} km` : null, row.condition].filter(Boolean).join(" · ");
  return (
    <li className={`${card} space-y-3 p-4`}>
      <div className="flex flex-wrap justify-between gap-2"><p className="font-bold">{[row.vehicleYear, row.vehicleMake, row.vehicleModel].filter(Boolean).join(" ")}</p><span className="text-xs font-bold">{label(row.status)}</span></div>
      {facts && <p className="text-sm">{facts}</p>}
      <Contact name={row.clientName} phone={row.clientPhone} email={row.clientEmail} at={row.createdAt} />
      {row.notes && <p className="whitespace-pre-wrap text-sm">{row.notes}</p>}
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-44"><Field label={`Value (${currency})`}><input className={input} type="number" min="0" value={value} onChange={(e) => setValue(e.target.value)} /></Field></div>
        <button type="button" className={quiet} disabled={busy || !Number(value)} onClick={() => onSave({ appraisedValue: Number(value) })}>Send estimate</button>
        <button type="button" className={primary} disabled={busy || !Number(value) || row.status === "APPROVED"} onClick={() => onSave({ appraisedValue: Number(value), status: "APPROVED" })}>Approve</button>
        <button type="button" className={quiet} disabled={busy || row.status === "DECLINED"} onClick={() => onSave({ status: "DECLINED" })}>Decline</button>
      </div>
    </li>
  );
}

function FinancingRow({ row, busy, price, onSave }: { row: Financing; busy: boolean; price: (n: number) => string; onSave: (change: Record<string, unknown>) => void }) {
  const [lender, setLender] = useState(row.lenderName || "");
  return (
    <li className={`${card} space-y-3 p-4`}>
      <div className="flex flex-wrap justify-between gap-2"><p className="font-bold">{price(row.requestedAmount)} over {row.tenureMonths || 36} months</p><span className="text-xs font-bold">{label(row.status)}</span></div>
      <p className="text-sm">Deposit {price(row.depositAmount)}</p>
      <Contact name={row.applicantName} phone={row.applicantPhone} email={row.applicantEmail} at={row.createdAt} />
      {row.notes && <p className="whitespace-pre-wrap text-sm">{row.notes}</p>}
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-52"><Field label="Lender"><input className={input} value={lender} onChange={(e) => setLender(e.target.value)} /></Field></div>
        {(["UNDER_REVIEW", "APPROVED", "DECLINED"] as const).map((s) => (
          <button key={s} type="button" className={s === "APPROVED" ? primary : quiet} disabled={busy || row.status === s} onClick={() => onSave({ status: s, lenderName: lender || null })}>{{ UNDER_REVIEW: "Sent to lender", APPROVED: "Approve", DECLINED: "Decline" }[s]}</button>
        ))}
      </div>
    </li>
  );
}
