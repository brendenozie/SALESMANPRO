"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

type Stage = "PENDING_PAYMENT" | "PENDING" | "CONFIRMED" | "PREPARING" | "READY" | "DISPATCHED" | "DELIVERY_FAILED" | "COMPLETED" | "REJECTED" | "CANCELLED";
interface Card {
  id: string; reference: string; stage: Stage; actions: string[]; customerName: string | null; customerPhone: string | null; serviceMode: string; tableNumber: string | null; channel: string;
  paid: boolean; paymentStatus: string; paymentOption: string | null; total: number; address: string | null; deliveryInstructions: string | null; notes: string | null; pickupTime: string | null; reason: string | null;
  createdAt: string; expectedAt: string | null; rider: { id: string; name: string; phone: string | null; status: string } | null;
  items: Array<{ id: string; name: string; quantity: number; total: number; options: string[]; notes: string | null }>;
  history: Array<{ at: string; by: string; from: string; to: string; what: string }>;
  messages: Array<{ at: string; event: string; status: string; channel?: string }>;
}
interface Rider { id: string; name: string; phone: string | null }

const STAGES: Record<Stage, { label: string; tone: string }> = {
  PENDING_PAYMENT: { label: "Waiting for payment", tone: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100" },
  PENDING: { label: "New", tone: "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100" },
  CONFIRMED: { label: "Accepted", tone: "bg-sky-100 text-sky-900 dark:bg-sky-900/50 dark:text-sky-100" },
  PREPARING: { label: "In the kitchen", tone: "bg-orange-100 text-orange-900 dark:bg-orange-900/50 dark:text-orange-100" },
  READY: { label: "Ready", tone: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100" },
  DISPATCHED: { label: "On the way", tone: "bg-indigo-100 text-indigo-900 dark:bg-indigo-900/50 dark:text-indigo-100" },
  DELIVERY_FAILED: { label: "Not delivered", tone: "bg-rose-100 text-rose-900 dark:bg-rose-900/50 dark:text-rose-100" },
  COMPLETED: { label: "Completed", tone: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200" },
  REJECTED: { label: "Declined", tone: "bg-rose-100 text-rose-900 dark:bg-rose-900/50 dark:text-rose-100" },
  CANCELLED: { label: "Cancelled", tone: "bg-rose-100 text-rose-900 dark:bg-rose-900/50 dark:text-rose-100" },
};
const ORDER: Stage[] = ["PENDING", "CONFIRMED", "PREPARING", "READY", "DISPATCHED", "DELIVERY_FAILED", "PENDING_PAYMENT"];
const MODE: Record<string, string> = { DELIVERY: "Delivery", TAKEAWAY: "Takeaway", DINE_IN: "Dine in", COUNTER: "Counter" };

const actionLabel = (a: string, c: Card) =>
  ({
    ACCEPT: "Accept", REJECT: "Decline", START: c.stage === "READY" ? "Back to kitchen" : "Start cooking", READY: "Mark ready", DISPATCH: "Send out",
    COMPLETE: c.serviceMode === "DELIVERY" ? "Delivered" : c.serviceMode === "DINE_IN" ? "Served and done" : "Collected",
    FAIL_DELIVERY: "Could not deliver", CANCEL: "Cancel order", ASSIGN_RIDER: c.rider ? "Change rider" : "Assign rider", TAKE_PAYMENT: "Record cash",
  } as Record<string, string>)[a] || a;
const DANGER = new Set(["REJECT", "CANCEL", "FAIL_DELIVERY"]);
const NEEDS_FORM = (a: string, c: Card) => DANGER.has(a) || a === "ACCEPT" || a === "ASSIGN_RIDER" || a === "TAKE_PAYMENT" || (a === "COMPLETE" && (!c.paid || Boolean(c.rider)));

const input = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";
const button = "rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50";

/** Live restaurant orders. The server decides which buttons each person sees. `orderId` shows one order in full. */
export default function RestaurantOrdersBoard({ companyId, slug, currency = "KES", orderId }: { companyId: string; slug: string; currency?: string; orderId?: string }) {
  const [view, setView] = useState<"open" | "closed">("open");
  const [orders, setOrders] = useState<Card[] | null>(null);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [form, setForm] = useState<{ id: string; action: string } | null>(null);
  const [values, setValues] = useState({ reason: "", prepMinutes: "", riderId: "", handoverCode: "", recipientName: "", cash: false });
  const latest = useRef(0);
  const money = (n: number) => `${currency} ${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

  const load = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const q = new URLSearchParams({ companyId, riders: "true", ...(orderId ? { orderId } : { view }) });
      const [res, all] = await Promise.all([
        fetch(`/api/pos/restaurant/orders?${q}`, { cache: "no-store" }),
        orderId ? fetch(`/api/pos/restaurant/orders?${new URLSearchParams({ companyId, riders: "true" })}`, { cache: "no-store" }) : null,
      ]);
      const json = await res.json();
      if (turn !== latest.current) return;
      if (!res.ok || !json.success) throw new Error(json.message || "Orders could not be loaded.");
      setOrders(orderId ? [json.data] : json.data.orders);
      const more = all ? await all.json().catch(() => null) : json;
      if (more?.data?.riders) setRiders(more.data.riders);
      setError("");
    } catch (e: any) {
      if (turn === latest.current) setError(e.message);
    }
  }, [companyId, view, orderId]);
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 10_000);
    return () => clearInterval(t);
  }, [load]);

  const send = async (card: Card, action: string) => {
    setBusy(card.id);
    setError("");
    try {
      const body: any = { companyId, orderId: card.id, action };
      if (DANGER.has(action)) body.reason = values.reason;
      if (action === "ACCEPT" && values.prepMinutes) body.prepMinutes = Number(values.prepMinutes);
      if (action === "ASSIGN_RIDER") body.riderId = values.riderId;
      if (action === "TAKE_PAYMENT") body.method = "cash";
      if (action === "COMPLETE") Object.assign(body, { cashReceived: !card.paid && values.cash, handoverCode: values.handoverCode || undefined, recipientName: values.recipientName || undefined });
      const res = await fetch("/api/pos/restaurant/orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "That did not work. Please try again.");
      setForm(null);
      setOrders((list) => (list || []).map((c) => (c.id === card.id ? json.data : c)));
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };
  const open = (card: Card, action: string) => {
    if (!NEEDS_FORM(action, card)) return send(card, action);
    setValues({ reason: "", prepMinutes: "", riderId: card.rider?.id || "", handoverCode: "", recipientName: "", cash: false });
    setForm({ id: card.id, action });
  };

  const renderCard = (c: Card) => {
    const active = form?.id === c.id ? form.action : null;
    const minutes = Math.max(0, Math.round((Date.now() - new Date(c.createdAt).getTime()) / 60_000));
    return (
      <article key={c.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-2">
          <div>
            <Link href={`/admin/${slug}/orders/${c.id}`} className="font-mono text-sm font-semibold hover:underline">{c.reference}</Link>
            <p className="text-sm text-slate-600 dark:text-slate-300">{c.customerName || "Guest"}{c.customerPhone && !/^0+$/.test(c.customerPhone) && <> · <a className="underline" href={`tel:${c.customerPhone}`}>{c.customerPhone}</a></>}</p>
          </div>
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${STAGES[c.stage].tone}`}>{STAGES[c.stage].label}</span>
        </div>
        <p className="mt-2 text-sm font-medium">{MODE[c.serviceMode] || c.serviceMode}{c.tableNumber ? ` · Table ${c.tableNumber}` : ""}{c.pickupTime ? ` · for ${c.pickupTime}` : ""} <span className="font-normal text-slate-500 dark:text-slate-400">· {minutes < 120 ? `${minutes} min ago` : new Date(c.createdAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</span></p>
        <ul className="mt-3 space-y-1 text-sm">
          {c.items.map((i) => (
            <li key={i.id}><span className="font-semibold tabular-nums">{i.quantity} x</span> {i.name}{i.options.length > 0 && <span className="text-slate-500 dark:text-slate-400"> ({i.options.join(", ")})</span>}{i.notes && <span className="block pl-6 text-amber-700 dark:text-amber-300">{i.notes}</span>}</li>
          ))}
        </ul>
        {c.notes && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{c.notes}</p>}
        {c.serviceMode === "DELIVERY" && c.address && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{c.address}{c.deliveryInstructions && ` (${c.deliveryInstructions})`}</p>}
        {c.rider && <p className="mt-1 text-sm">Rider: <strong>{c.rider.name}</strong>{c.rider.phone && ` · ${c.rider.phone}`}</p>}
        {c.reason && <p className="mt-1 text-sm text-rose-700 dark:text-rose-300">{c.reason}</p>}
        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
          <span className="font-semibold tabular-nums">{money(c.total)}</span>
          <span className={c.paid ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-slate-600 dark:text-slate-300"}>{c.paid ? "Paid" : c.stage === "PENDING_PAYMENT" ? "Not paid" : `To pay: ${c.serviceMode === "DELIVERY" ? "cash on delivery" : "at the restaurant"}`}</span>
        </div>

        {active ? (
          <form className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-950/60" onSubmit={(e) => { e.preventDefault(); send(c, active); }}>
            {DANGER.has(active) && <label className="block text-sm">Reason, shown to the customer<input autoFocus required maxLength={300} className={input} value={values.reason} onChange={(e) => setValues({ ...values, reason: e.target.value })} /></label>}
            {DANGER.has(active) && active !== "FAIL_DELIVERY" && c.paid && <p className="text-sm text-amber-700 dark:text-amber-300">This customer has paid {money(c.total)}. Cancelling does not send the money back: refund it from Payments.</p>}
            {active === "ACCEPT" && <label className="block text-sm">Ready in how many minutes? (optional)<input autoFocus type="number" min={1} max={600} className={input} value={values.prepMinutes} onChange={(e) => setValues({ ...values, prepMinutes: e.target.value })} /></label>}
            {active === "ASSIGN_RIDER" && (riders.length ? (
              <label className="block text-sm">Rider<select autoFocus required className={input} value={values.riderId} onChange={(e) => setValues({ ...values, riderId: e.target.value })}><option value="">Choose a rider</option>{riders.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
            ) : <p className="text-sm">No riders yet. <Link className="underline" href={`/admin/${slug}/staff-members`}>Add a staff member</Link> with the Delivery Rider role.</p>)}
            {active === "TAKE_PAYMENT" && <p className="text-sm">Record {money(c.total)} received in cash?</p>}
            {active === "COMPLETE" && c.rider && <label className="block text-sm">Customer&apos;s handover code<input autoFocus inputMode="numeric" maxLength={4} className={input} value={values.handoverCode} onChange={(e) => setValues({ ...values, handoverCode: e.target.value })} /></label>}
            {active === "COMPLETE" && c.rider && c.actions.includes("TAKE_PAYMENT") && <label className="block text-sm">No code? Who received it<input className={input} value={values.recipientName} onChange={(e) => setValues({ ...values, recipientName: e.target.value })} /></label>}
            {active === "COMPLETE" && !c.paid && <label className="flex items-center gap-2 text-sm"><input type="checkbox" required checked={values.cash} onChange={(e) => setValues({ ...values, cash: e.target.checked })} /> {money(c.total)} collected in cash</label>}
            <div className="flex gap-2">
              {!(active === "ASSIGN_RIDER" && !riders.length) && <button disabled={busy === c.id} className={`${button} ${DANGER.has(active) ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"}`}>{busy === c.id ? "Saving..." : actionLabel(active, c)}</button>}
              <button type="button" className={`${button} border border-slate-300 dark:border-slate-700`} onClick={() => setForm(null)}>Back</button>
            </div>
          </form>
        ) : c.actions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {[...c.actions].sort((a, b) => Number(DANGER.has(a)) - Number(DANGER.has(b))).map((a, i) => (
              <button key={a} disabled={busy === c.id} onClick={() => open(c, a)} className={`${button} ${DANGER.has(a) ? "text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40" : i === 0 ? "bg-emerald-600 text-white hover:bg-emerald-700" : "border border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"}`}>{actionLabel(a, c)}</button>
            ))}
          </div>
        )}

        {orderId && (
          <div className="mt-6 grid gap-6 border-t border-slate-200 pt-4 text-sm dark:border-slate-800 md:grid-cols-2">
            <section><h2 className="mb-2 font-semibold">History</h2>
              {c.history.length === 0 ? <p className="text-slate-500">Nothing recorded yet.</p> : <ol className="space-y-1.5">{c.history.map((h, i) => <li key={i}><span className="text-slate-500 dark:text-slate-400">{new Date(h.at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</span> {h.what} <span className="text-slate-500 dark:text-slate-400">by {h.by || "System"}</span></li>)}</ol>}
            </section>
            <section><h2 className="mb-2 font-semibold">Messages to the customer</h2>
              {c.messages.length === 0 ? <p className="text-slate-500">None sent.</p> : <ul className="space-y-1.5">{c.messages.map((m, i) => <li key={i}>{m.event.toLowerCase().replace(/_/g, " ")}: {m.status === "SENT" ? `sent by ${m.channel?.toLowerCase()}` : m.status === "NO_CHANNEL" ? "not sent, no message channel is set up" : m.status === "FAILED" ? "failed, will retry" : "waiting to send"}</li>)}</ul>}
            </section>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100 lg:p-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{orderId ? "Order" : "Orders"}</h1>
          {orderId ? <Link href={`/admin/${slug}/orders`} className={`${button} border border-slate-300 dark:border-slate-700`}>All orders</Link> : (
            <div className="flex gap-2" role="tablist">
              {(["open", "closed"] as const).map((v) => <button key={v} role="tab" aria-selected={view === v} onClick={() => { setOrders(null); setView(v); }} className={`${button} ${view === v ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900" : "border border-slate-300 dark:border-slate-700"}`}>{v === "open" ? "In progress" : "Finished today"}</button>)}
              <Link href={`/admin/${slug}/pos/kds`} className={`${button} border border-slate-300 dark:border-slate-700`}>Kitchen display</Link>
            </div>
          )}
        </header>
        {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">{error}</p>}
        {orders === null ? !error && <p className="text-slate-500">Loading orders...</p>
          : orders.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-slate-600 dark:border-slate-700 dark:text-slate-300">{view === "open" ? "No orders in progress. New ones appear here by themselves." : "Nothing finished in the last day."}</p>
          : orderId ? renderCard(orders[0])
          : view === "closed" ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{orders.map(renderCard)}</div>
          : ORDER.filter((s) => orders.some((o) => o.stage === s)).map((s) => (
            <section key={s} className="mb-8">
              <h2 className="mb-3 font-semibold">{STAGES[s].label} <span className="text-slate-500">({orders.filter((o) => o.stage === s).length})</span></h2>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{orders.filter((o) => o.stage === s).map(renderCard)}</div>
            </section>
          ))}
      </div>
    </div>
  );
}
