"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { TicketIcon } from "@heroicons/react/24/outline";
import CustomerDownloadsPanel from "@/components/site/shared/CustomerDownloadsPanel";
import TicketPass from "@/components/site/events/TicketPass";
import { eventPeriod } from "@/lib/events/format";

interface Item {
  id: string; eventId: string; title: string; startDate: string; endDate?: string; location: string; eventStatus: string;
  ticketName: string; attendeeName: string; checkInStatus: string; ticketCode: string | null; qrCodeUrl: string | null;
  paymentStatus: string; refundRequestedAt: string | null; checkoutReference: string | null; orderToken: string | null;
}

const PAYMENT: Record<string, string> = { PENDING: "Awaiting payment", FAILED: "Payment failed", REFUNDED: "Refunded", CANCELLED: "Not completed" };

export default function MyTicketsPage() {
  const { data: session, status } = useSession();
  const { slug } = useParams() as { slug: string };
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    fetch(`/api/site/${slug}/me/events`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setItems(data.items || []))
      .catch(() => setFailed(true));
  }, [status, slug]);

  const shell = (children: React.ReactNode) => (
    <main className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 pt-28 pb-16 px-4">
      <div className="max-w-4xl mx-auto space-y-8">{children}</div>
    </main>
  );

  if (status === "unauthenticated") {
    return shell(
      <div className="text-center py-20 space-y-4">
        <TicketIcon className="w-12 h-12 mx-auto text-zinc-400" />
        <h1 className="text-2xl font-bold">Sign in to see your tickets</h1>
        <p className="text-zinc-600 dark:text-zinc-400">Bought as a guest? Open the link in the message we sent you.</p>
        <Link href={`/signin?callbackUrl=${encodeURIComponent(`/site/${slug}/events/profile`)}`} className="inline-block px-6 py-3 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 font-semibold">Sign in</Link>
      </div>,
    );
  }
  if (failed) return shell(<p role="alert" className="py-20 text-center font-semibold">Your tickets could not be loaded. Please refresh the page.</p>);
  if (!items) return shell(<p role="status" className="py-20 text-center">Loading your tickets...</p>);

  // One card per order, with every ticket this person may see.
  const orders = new Map<string, Item[]>();
  for (const item of items) {
    const key = item.checkoutReference || item.id;
    orders.set(key, [...(orders.get(key) || []), item]);
  }
  const isPast = (i: Item) => new Date(i.endDate || new Date(i.startDate).getTime() + 12 * 3600_000) < new Date();
  const groups = [...orders.entries()].filter(([, group]) => isPast(group[0]) === (tab === "past"));
  groups.sort(([, a], [, b]) => (tab === "past" ? -1 : 1) * a[0].startDate.localeCompare(b[0].startDate));

  return shell(
    <>
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">My Tickets</h1>
        <p className="text-zinc-600 dark:text-zinc-400">{session?.user?.email}</p>
      </header>
      <div role="tablist" className="flex gap-6 border-b border-zinc-200 dark:border-zinc-800">
        {(["upcoming", "past"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`pb-3 text-sm font-semibold border-b-2 -mb-px ${tab === t ? "border-zinc-900 dark:border-white" : "border-transparent text-zinc-500"}`}>
            {t === "upcoming" ? "Upcoming" : "Past"}
          </button>
        ))}
      </div>

      {groups.length === 0 && (
        <div className="py-16 text-center border border-dashed border-zinc-300 dark:border-zinc-700 rounded-2xl">
          <p className="font-semibold">{tab === "upcoming" ? "You have no upcoming events." : "No past events."}</p>
          <Link href={`/site/${slug}/events/products`} className="inline-block mt-3 text-sm font-semibold underline underline-offset-4">Find an event</Link>
        </div>
      )}
      {groups.map(([key, group]) => {
        const first = group[0];
        const when = eventPeriod(first.startDate, first.endDate);
        const passes = group.filter((i) => i.ticketCode && i.qrCodeUrl);
        const note = first.eventStatus === "CANCELLED" ? "Event cancelled"
          : first.eventStatus === "POSTPONED" ? "Postponed"
          : first.refundRequestedAt && first.paymentStatus === "PAID" ? "Refund requested"
          : PAYMENT[first.paymentStatus];
        return (
          <section key={key} className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{first.title}</h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{when} · {first.location}</p>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{group.length} {group.length === 1 ? "ticket" : "tickets"}{first.checkoutReference ? ` · ${first.checkoutReference}` : ""}</p>
              </div>
              {note && <span className="self-start px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300">{note}</span>}
            </div>
            <div className="flex flex-wrap gap-3 text-sm font-semibold">
              {passes.length > 0 && (
                <button type="button" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)} className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900">
                  {open === key ? "Hide QR codes" : "Show QR codes"}
                </button>
              )}
              {first.orderToken && (
                <Link href={`/site/${slug}/events/trackorder?token=${encodeURIComponent(first.orderToken)}`} className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700">
                  Order, print or refund
                </Link>
              )}
            </div>
            {open === key && passes.map((i) => (
              <TicketPass key={i.id} ticket={{ id: i.id, name: i.attendeeName, ticketName: i.ticketName, code: i.ticketCode!, qrCodeUrl: i.qrCodeUrl!, status: i.checkInStatus }} title={i.title} when={when} where={i.location} />
            ))}
          </section>
        );
      })}
      <CustomerDownloadsPanel slug={slug} />
    </>,
  );
}
