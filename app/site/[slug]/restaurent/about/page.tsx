"use client";

import React from "react";
import Link from "next/link";
import { useStoreContext } from "@/contexts/StoreContext";
import { useRestaurantInfo } from "@/components/site/restaurant/useRestaurant";

/** Only what the restaurant has written about itself. */
export default function RestaurantAboutPage() {
  const { storeFormData: s } = useStoreContext() as any;
  const info = useRestaurantInfo();
  const image = s?.aboutImageUrl || s?.bannerUrl;
  return (
    <main className="min-h-screen bg-white px-6 pb-24 pt-36 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="mx-auto grid max-w-5xl gap-12 md:grid-cols-2">
        <div>
          <h1 className="text-4xl font-bold">{s?.name}</h1>
          {s?.tagline && <p className="mt-2 text-lg text-zinc-600 dark:text-zinc-300">{s.tagline}</p>}
          {s?.description && <p className="mt-6 whitespace-pre-line leading-relaxed text-zinc-700 dark:text-zinc-300">{s.description}</p>}
          {s?.founderQuote && (
            <blockquote className="mt-8 border-l-2 border-orange-600 pl-4 italic text-zinc-700 dark:text-zinc-300">
              {s.founderQuote}
              {s.founderName && <footer className="mt-2 text-sm not-italic text-zinc-500">{s.founderName}</footer>}
            </blockquote>
          )}
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/restaurent/products" className="rounded-xl bg-orange-600 px-6 py-3 font-semibold text-white hover:bg-orange-700">See the menu</Link>
            <Link href="/restaurent/reservations" className="rounded-xl border border-zinc-300 px-6 py-3 font-semibold dark:border-zinc-700">Book a table</Link>
          </div>
        </div>
        <div className="space-y-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {image && <img src={image} alt="" className="w-full rounded-2xl object-cover" />}
          {info?.openingHours && (
            <section>
              <h2 className="font-semibold">Opening hours</h2>
              <ul className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <li key={d} className="flex justify-between border-b border-zinc-100 py-1.5 dark:border-zinc-800">
                    <span>{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]}</span>
                    <span>{info.openingHours![d] ? `${info.openingHours![d]!.open} - ${info.openingHours![d]!.close}` : "Closed"}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(info?.address || info?.contactPhone) && (
            <section className="text-sm text-zinc-600 dark:text-zinc-300">
              <h2 className="font-semibold text-zinc-900 dark:text-zinc-100">Find us</h2>
              {info.address && <p className="mt-2">{info.address}</p>}
              {info.contactPhone && <a href={`tel:${info.contactPhone}`} className="mt-1 block underline">{info.contactPhone}</a>}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
