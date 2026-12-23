"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CalendarIcon, CheckIcon, EnvelopeIcon, ExclamationTriangleIcon, MapPinIcon, PhoneIcon, ShareIcon, UserIcon, VideoCameraIcon,
} from "@heroicons/react/24/outline";
import EventCard from "@/components/site/layouts/EventsLayout/body/components/EventCard";
import type { EventCardData } from "@/lib/events/eventCard";
import type { TicketState } from "@/lib/events/publicEvents";
import { eventPeriod, eventTime, money } from "@/lib/events/format";

export interface EventDetail {
  id: string;
  title: string;
  summary: string | null;
  description: string | null;
  startDateTime: string;
  endDateTime: string | null;
  location: string | null;
  isOnline: boolean;
  imageUrl: string | null;
  videoUrl: string | null;
  eventStatus: string;
  eventType: string;
  organizerName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  terms: string | null;
  refundPolicy: string | null;
  schedule: Array<{ time: string; title: string; speaker?: string }>;
  problem: string | null;
  tickets: Array<{
    id: string; name: string; description: string | null; price: number; originalPrice: number | null; currency: string;
    perks: string[]; left: number; state: TicketState; salesStartDate: string | null;
  }>;
}

const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1600&q=75";

export default function EventDetailClient({
  slug, event, related, store,
}: {
  slug: string;
  event: EventDetail;
  related: EventCardData[];
  store: { name: string; phone: string | null; primaryColor: string };
}) {
  const [copied, setCopied] = useState(false);
  const canBuy = !event.problem && event.tickets.some((t) => t.state === "ON_SALE");
  const isFree = event.tickets.every((t) => t.price === 0);
  const place = event.location || (event.isOnline ? "Online" : "Venue to be announced");
  const checkoutUrl = `/site/${slug}/events/checkout/${event.id}`;
  const email = event.contactEmail;
  const phone = event.contactPhone || store.phone;

  const share = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: event.title, url });
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return;
      }
    }
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const cta = canBuy ? (
    <Link href={checkoutUrl} className="w-full h-12 rounded-xl text-white font-bold flex items-center justify-center" style={{ backgroundColor: store.primaryColor }}>
      {isFree ? "Register" : "Get tickets"}
    </Link>
  ) : (
    <p className="w-full min-h-12 px-4 py-3 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-semibold flex items-center justify-center text-center text-sm">
      {event.problem ||
        (event.tickets.length === 0
          ? "Tickets are not on sale yet"
          : event.tickets.every((t) => t.state === "SOLD_OUT")
            ? "Sold out"
            : event.tickets.some((t) => t.state === "NOT_STARTED")
              ? "Ticket sales have not started"
              : "Ticket sales have closed")}
    </p>
  );

  return (
    <div className="min-h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50 pt-20 pb-44 lg:pb-16">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <section className="relative min-h-[45vh] rounded-3xl overflow-hidden bg-zinc-900 flex items-end">
          <img src={event.imageUrl || FALLBACK_IMAGE} alt="" className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/10" />
          <div className="relative p-6 sm:p-10 text-white max-w-4xl space-y-4">
            {event.eventStatus !== "SCHEDULED" && (
              <span className="inline-block px-3 py-1 text-xs font-bold rounded-full bg-amber-400 text-zinc-950">
                {{ CANCELLED: "Cancelled", POSTPONED: "Postponed", COMPLETED: "Ended" }[event.eventStatus]}
              </span>
            )}
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight">{event.title}</h1>
            <div className="flex flex-col sm:flex-row gap-2 sm:gap-6 text-sm font-medium text-zinc-200">
              <span className="flex items-center gap-2"><CalendarIcon className="w-5 h-5 shrink-0" />{eventPeriod(event.startDateTime, event.endDateTime)}</span>
              <span className="flex items-center gap-2"><MapPinIcon className="w-5 h-5 shrink-0" />{place}</span>
            </div>
          </div>
        </section>

        {(event.eventStatus === "CANCELLED" || event.eventStatus === "POSTPONED") && (
          <div role="alert" className="mt-6 flex gap-3 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-sm">
            <ExclamationTriangleIcon className="w-5 h-5 shrink-0" />
            {event.eventStatus === "CANCELLED"
              ? "This event has been cancelled. If you have tickets, the organiser will contact you about your payment."
              : "This event has been postponed. Tickets already bought stay valid for the new date."}
          </div>
        )}

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8 space-y-10">
            {(event.summary || event.description) && (
              <Block title="About this event">
                {event.summary && <p className="font-medium mb-3">{event.summary}</p>}
                {event.description && <p className="whitespace-pre-line text-zinc-600 dark:text-zinc-300">{event.description}</p>}
              </Block>
            )}
            {event.schedule.length > 0 && (
              <Block title="Programme">
                <ol className="divide-y divide-zinc-200 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800">
                  {event.schedule.map((row, i) => (
                    <li key={i} className="py-3 flex gap-4 text-sm">
                      <span className="w-20 shrink-0 font-semibold tabular-nums">{row.time}</span>
                      <span>
                        <span className="font-semibold">{row.title}</span>
                        {row.speaker && <span className="block text-zinc-500 dark:text-zinc-400">{row.speaker}</span>}
                      </span>
                    </li>
                  ))}
                </ol>
              </Block>
            )}
            <Block title="Where">
              <p className="text-zinc-600 dark:text-zinc-300">{place}</p>
              {event.isOnline && (
                <p className="mt-2 flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
                  <VideoCameraIcon className="w-5 h-5" /> The joining link is on your ticket.
                </p>
              )}
              {event.location && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`}
                  target="_blank" rel="noopener noreferrer"
                  className="inline-block mt-3 text-sm font-semibold underline underline-offset-4"
                >
                  Open in Maps
                </a>
              )}
            </Block>
            {event.videoUrl && /^https?:\/\//.test(event.videoUrl) && (
              <Block title="Video">
                <a href={event.videoUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline underline-offset-4">Watch the video</a>
              </Block>
            )}
            {event.refundPolicy && <Block title="Refunds and cancellation"><p className="whitespace-pre-line text-zinc-600 dark:text-zinc-300 text-sm">{event.refundPolicy}</p></Block>}
            {event.terms && <Block title="Terms"><p className="whitespace-pre-line text-zinc-600 dark:text-zinc-300 text-sm">{event.terms}</p></Block>}
            <Block title="Organiser">
              <ul className="space-y-2 text-sm text-zinc-600 dark:text-zinc-300">
                <li className="flex items-center gap-2"><UserIcon className="w-5 h-5" />{event.organizerName}</li>
                {email && <li><a className="flex items-center gap-2 hover:underline" href={`mailto:${email}`}><EnvelopeIcon className="w-5 h-5" />{email}</a></li>}
                {phone && <li><a className="flex items-center gap-2 hover:underline" href={`tel:${phone}`}><PhoneIcon className="w-5 h-5" />{phone}</a></li>}
              </ul>
            </Block>
          </div>

          <aside className="lg:col-span-4">
            <div className="lg:sticky lg:top-28 p-6 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 space-y-4">
              <h2 className="text-lg font-bold">Tickets</h2>
              {event.tickets.map((t) => (
                <div key={t.id} className={`p-4 bg-white dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 ${t.state === "ON_SALE" ? "" : "opacity-60"}`}>
                  <div className="flex justify-between gap-3">
                    <p className="font-semibold">{t.name}</p>
                    <p className="font-bold whitespace-nowrap">
                      {t.originalPrice && t.originalPrice > t.price ? <s className="mr-2 text-xs font-normal text-zinc-400">{t.originalPrice.toLocaleString()}</s> : null}
                      {money(t.price, t.currency)}
                    </p>
                  </div>
                  {t.description && <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">{t.description}</p>}
                  {t.perks.length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm text-zinc-600 dark:text-zinc-300">
                      {t.perks.map((perk) => <li key={perk} className="flex gap-2"><CheckIcon className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />{perk}</li>)}
                    </ul>
                  )}
                  <p className="text-xs font-medium mt-2 text-zinc-500 dark:text-zinc-400">
                    {{
                      ON_SALE: t.left <= 15 ? `Only ${t.left} left` : "Available",
                      SOLD_OUT: "Sold out",
                      NOT_STARTED: t.salesStartDate ? `On sale from ${eventTime(t.salesStartDate)}` : "Not on sale yet",
                      ENDED: "Sales have closed",
                    }[t.state]}
                  </p>
                </div>
              ))}
              <div className="hidden lg:block">{cta}</div>
              <button type="button" onClick={share} className="w-full h-11 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm font-semibold flex items-center justify-center gap-2">
                <ShareIcon className="w-4 h-4" /> <span role="status">{copied ? "Link copied" : "Share"}</span>
              </button>
            </div>
          </aside>
        </div>

        {related.length > 0 && (
          <section className="mt-16">
            <h2 className="text-2xl font-bold mb-6">More events</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {related.map((e, i) => <EventCard key={e.id} event={e} index={i} />)}
            </div>
          </section>
        )}
      </div>

      {/* The next step is always within reach. On a phone it sits above the store's own navigation. */}
      <div className="lg:hidden fixed inset-x-0 bottom-24 md:bottom-0 z-40 px-4 md:py-4 md:bg-white/95 md:dark:bg-zinc-950/95 md:border-t border-zinc-200 dark:border-zinc-800">{cta}</div>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-bold mb-3">{title}</h2>
      {children}
    </section>
  );
}
