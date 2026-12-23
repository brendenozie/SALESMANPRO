"use client";

import React, { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AdjustmentsHorizontalIcon, CalendarIcon, XMarkIcon } from "@heroicons/react/24/outline";
import EventCard from "@/components/site/layouts/EventsLayout/body/components/EventCard";
import type { EventCardData } from "@/lib/events/eventCard";
import FilterSidebar from "../FilterSidebar/FilterSidebar";

interface Props {
  events: EventCardData[];
  total: number;
  page: number;
  pages: number;
  categories: { id: string; name: string }[];
}

export default function EventListWrapper({ events, total, page, pages, categories }: Props) {
  const [showFilters, setShowFilters] = useState(false);
  const [pending, startTransition] = useTransition();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  // The address holds the filters, so a filtered list can be shared and the back button works.
  const change = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params?.toString());
    if (!("page" in changes)) next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    startTransition(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: "page" in changes }));
  };
  const filters = Object.fromEntries(params?.entries() ?? []) as Record<string, string>;
  const active = Object.keys(filters).some((key) => key !== "page" && key !== "sort");

  useEffect(() => {
    document.body.style.overflow = showFilters ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [showFilters]);

  const sidebar = <FilterSidebar filters={filters} onChange={change} onReset={() => router.replace(pathname || "?")} categories={categories} />;

  return (
    <div className="max-w-7xl mx-auto w-full py-8 flex flex-col lg:flex-row gap-8">
      <aside className="hidden lg:block w-72 shrink-0 sticky top-28 h-fit bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6">
        {sidebar}
      </aside>

      <main className="flex-1 min-w-0 space-y-8" aria-busy={pending}>
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          <div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-white">Events</h1>
            <p className="text-zinc-500 dark:text-zinc-400 mt-1" role="status">
              {total === 1 ? "1 event" : `${total} events`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFilters(true)}
            className="lg:hidden inline-flex items-center justify-center gap-2 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 py-3 px-5 rounded-xl font-semibold text-sm"
          >
            <AdjustmentsHorizontalIcon className="w-5 h-5" /> Filter
          </button>
        </header>

        {events.length > 0 ? (
          <section className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 transition-opacity ${pending ? "opacity-50" : ""}`}>
            {events.map((event, index) => <EventCard key={event.id} event={event} index={index} />)}
          </section>
        ) : (
          <div className="py-20 text-center border border-dashed border-zinc-300 dark:border-zinc-700 rounded-2xl">
            <CalendarIcon className="w-10 h-10 mx-auto text-zinc-400 mb-3" />
            <p className="font-semibold text-zinc-700 dark:text-zinc-200">
              {active ? "No events match these filters." : "No upcoming events right now."}
            </p>
            <button
              type="button"
              onClick={() => (active ? router.replace(pathname || "?") : change({ status: "past" }))}
              className="mt-3 text-sm font-semibold underline underline-offset-4"
            >
              {active ? "Clear filters" : "See past events"}
            </button>
          </div>
        )}

        {pages > 1 && (
          <nav className="flex items-center justify-center gap-4" aria-label="Pages">
            <button type="button" disabled={page <= 1} onClick={() => change({ page: String(page - 1) })} className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm font-semibold disabled:opacity-40">
              Previous
            </button>
            <span className="text-sm text-zinc-500 dark:text-zinc-400">Page {page} of {pages}</span>
            <button type="button" disabled={page >= pages} onClick={() => change({ page: String(page + 1) })} className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm font-semibold disabled:opacity-40">
              Next
            </button>
          </nav>
        )}
      </main>

      {showFilters && (
        <div className="fixed inset-0 z-[110] lg:hidden" role="dialog" aria-modal="true" aria-label="Filter events">
          <button type="button" aria-label="Close filters" className="absolute inset-0 bg-black/60" onClick={() => setShowFilters(false)} />
          <div className="absolute inset-x-0 bottom-0 bg-white dark:bg-zinc-950 rounded-t-3xl p-6 max-h-[85vh] overflow-y-auto">
            <button type="button" onClick={() => setShowFilters(false)} className="ml-auto mb-2 flex items-center gap-1 text-sm font-semibold">
              <XMarkIcon className="w-5 h-5" /> Show {total} {total === 1 ? "event" : "events"}
            </button>
            {sidebar}
          </div>
        </div>
      )}
    </div>
  );
}
