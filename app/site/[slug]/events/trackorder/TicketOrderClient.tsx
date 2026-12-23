"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowPathIcon, CheckCircleIcon, ExclamationTriangleIcon, PrinterIcon, VideoCameraIcon } from "@heroicons/react/24/outline";
import TicketPass, { TICKET_PRINT_CSS, type TicketPassData } from "@/components/site/events/TicketPass";
import { eventPeriod, eventTime, money } from "@/lib/events/format";

interface Order {
  reference: string; status: string; needsHelp: boolean; paymentMethod: string | null; currency: string; total: number; buyerName: string;
  refundRequestedAt: string | null; canRequestRefund: boolean;
  event: {
    id: string; title: string; startDateTime: string; endDateTime: string | null; location: string | null; status: string;
    refundPolicy: string | null; contactEmail: string | null; contactPhone: string | null; onlineMeetingLink: string | null;
  };
  items: Array<{ name: string; quantity: number; total: number }>;
  tickets: TicketPassData[];
}

const CHECK_EVERY_MS = 5000;
const STOP_CHECKING_AFTER_MS = 5 * 60_000;
const CARD = "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6";

export default function TicketOrderClient() {
  const token = useSearchParams()?.get("token") || "";
  const slug = useParams()?.slug as string;
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const since = useRef(Date.now());

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/events/orders?token=${encodeURIComponent(token)}`, { cache: "no-store" });
      const json = await res.json();
      if (res.ok) {
        setOrder(json.data);
        setError(null);
      } else if (res.status !== 429) setError(json?.message || "We could not open this order.");
    } catch {
      setError("You seem to be offline. We will try again.");
    }
  }, [token]);

  useEffect(() => {
    if (!token) return setError("Open your tickets from the link we sent you, or sign in to see them under My Tickets.");
    load();
  }, [token, load]);

  // The payment is confirmed by the gateway, usually within seconds.
  const waiting = order?.status === "PENDING" && !order.needsHelp && !["cod", "pickupatshop"].includes(order.paymentMethod || "");
  useEffect(() => {
    if (!waiting || stopped) return;
    const timer = setInterval(() => {
      if (Date.now() - since.current > STOP_CHECKING_AFTER_MS) setStopped(true);
      else if (document.visibilityState === "visible") load();
    }, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [waiting, stopped, load]);

  const requestRefund = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/events/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, action: "requestRefund", reason }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message);
      setOrder(json.data);
      setAsking(false);
      setError(null);
    } catch (err: any) {
      setError(err.message || "Your request could not be sent. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!order) {
    return (
      <div className="py-24 text-center space-y-4">
        {error ? (
          <>
            <p role="alert" className="text-lg font-semibold">{error}</p>
            <Link href={`/site/${slug}/events/profile`} className="inline-block font-semibold underline underline-offset-4">My Tickets</Link>
          </>
        ) : (
          <p role="status"><ArrowPathIcon className="w-8 h-8 animate-spin mx-auto mb-3" />Opening your order...</p>
        )}
      </div>
    );
  }

  const { event } = order;
  const when = eventPeriod(event.startDateTime, event.endDateTime);
  const where = event.location || (event.onlineMeetingLink ? "Online" : "Venue to be announced");
  const paid = order.status === "PAID";
  const notice = order.needsHelp
    ? { tone: "amber", title: "The organiser is looking at this order", text: "There is a question about your payment. You do not need to pay again. They will contact you." }
    : event.status === "CANCELLED"
      ? { tone: "amber", title: "This event has been cancelled", text: paid && order.total > 0 ? "You can ask for a refund below." : "" }
      : paid
        ? { tone: "green", title: "Your tickets are ready", text: "Show the QR codes at the entrance, on your phone or printed." }
        : order.status === "PENDING"
          ? waiting
            ? stopped
              ? { tone: "amber", title: "We have not received your payment yet", text: "If you have paid, your tickets will still arrive by message." }
              : { tone: "blue", title: "Waiting for your payment", text: order.paymentMethod === "mpesa" ? "Check your phone and enter your M-Pesa PIN. This page updates by itself." : "This page updates by itself once the payment is confirmed." }
            : { tone: "blue", title: "Your tickets are reserved", text: "They become valid when the organiser receives your payment." }
          : order.status === "REFUNDED"
            ? { tone: "zinc", title: "This order has been refunded", text: "Its tickets are no longer valid." }
            : { tone: "zinc", title: "This order was not completed", text: "No payment was received and the tickets were released." };
  const tone = {
    green: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800",
    amber: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800",
    blue: "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800",
    zinc: "bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800",
  }[notice.tone];

  return (
    <div className="space-y-6">
      <style>{TICKET_PRINT_CSS}</style>
      <header>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{event.title}</h1>
        <p className="text-zinc-600 dark:text-zinc-400 mt-1">{when} · {where}</p>
        {event.status === "POSTPONED" && <p className="mt-2 font-semibold text-amber-700 dark:text-amber-400">Postponed. Your tickets stay valid for the new date.</p>}
      </header>

      <div role="status" className={`flex gap-3 p-4 rounded-2xl border ${tone}`}>
        {paid && !order.needsHelp && event.status !== "CANCELLED" ? <CheckCircleIcon className="w-6 h-6 shrink-0" />
          : waiting && !stopped ? <ArrowPathIcon className="w-6 h-6 shrink-0 animate-spin" />
          : <ExclamationTriangleIcon className="w-6 h-6 shrink-0" />}
        <div>
          <p className="font-bold">{notice.title}</p>
          {notice.text && <p className="text-sm">{notice.text}</p>}
          {stopped && waiting && <button type="button" onClick={() => { since.current = Date.now(); setStopped(false); load(); }} className="mt-2 text-sm font-semibold underline">Check again</button>}
          {(order.status === "CANCELLED" || order.status === "FAILED") && !order.needsHelp && event.status !== "CANCELLED" && (
            <Link href={`/site/${slug}/events/products/${event.id}`} className="inline-block mt-2 text-sm font-semibold underline">Order again</Link>
          )}
        </div>
      </div>
      {error && <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}

      {order.tickets.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">{order.tickets.length === 1 ? "Your ticket" : `Your ${order.tickets.length} tickets`}</h2>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm font-semibold">
              <PrinterIcon className="w-4 h-4" /> Print or save
            </button>
          </div>
          {event.onlineMeetingLink && /^https?:\/\//.test(event.onlineMeetingLink) && (
            <a href={event.onlineMeetingLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 font-semibold text-sm">
              <VideoCameraIcon className="w-5 h-5" /> Join online
            </a>
          )}
          <div className="ticket-print grid gap-4">
            {order.tickets.map((t) => <TicketPass key={t.id} ticket={t} title={event.title} when={when} where={where} />)}
          </div>
        </section>
      )}

      <section className={CARD}>
        <h2 className="text-lg font-bold mb-3">Order {order.reference}</h2>
        <ul className="space-y-1.5 text-sm">
          {order.items.map((item) => (
            <li key={item.name} className="flex justify-between gap-3"><span>{item.quantity} x {item.name}</span><span>{money(item.total, order.currency)}</span></li>
          ))}
          <li className="flex justify-between gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800 font-bold"><span>Total</span><span>{money(order.total, order.currency)}</span></li>
        </ul>
        {(event.contactEmail || event.contactPhone) && (
          <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">
            Questions? {event.contactEmail && <a className="underline" href={`mailto:${event.contactEmail}`}>{event.contactEmail}</a>} {event.contactPhone && <a className="underline" href={`tel:${event.contactPhone}`}>{event.contactPhone}</a>}
          </p>
        )}
      </section>

      {(order.canRequestRefund || (order.refundRequestedAt && paid)) && (
        <section className={CARD}>
          <h2 className="text-lg font-bold mb-2">Refund</h2>
          {order.refundRequestedAt ? (
            <p className="text-sm">You asked for a refund on {eventTime(order.refundRequestedAt)}. The organiser will decide and we will let you know.</p>
          ) : asking ? (
            <div className="space-y-3">
              {event.refundPolicy && <p className="text-sm whitespace-pre-line text-zinc-600 dark:text-zinc-400">{event.refundPolicy}</p>}
              <label className="block text-sm font-semibold" htmlFor="refund-reason">Why would you like a refund? (optional)</label>
              <textarea id="refund-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="w-full p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm" />
              <div className="flex gap-3">
                <button type="button" disabled={busy} onClick={requestRefund} className="px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-sm font-semibold disabled:opacity-50">{busy ? "Sending..." : "Send request"}</button>
                <button type="button" onClick={() => setAsking(false)} className="px-4 py-2.5 text-sm font-semibold">Keep my tickets</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setAsking(true)} className="text-sm font-semibold underline underline-offset-4">Ask for a refund</button>
          )}
        </section>
      )}
    </div>
  );
}
