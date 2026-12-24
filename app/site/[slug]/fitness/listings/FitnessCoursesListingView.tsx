"use client";

import React, { useMemo, useState } from "react";
import type { PublicProgram } from "@/lib/fitness/publicFitness";
import GymPage from "@/components/site/fitness/Page";
import { FIELD, formatMoney, LABEL, MUTED, useStoreHref } from "@/components/site/fitness/ui";

export default function FitnessCoursesListingView({ slug, programs }: { slug: string; programs: PublicProgram[] }) {
  const href = useStoreHref(slug);
  const [search, setSearch] = useState("");
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? programs.filter((p) => `${p.title} ${p.description || ""} ${p.trainer || ""}`.toLowerCase().includes(q)) : programs;
  }, [programs, search]);
  return (
    <GymPage id="programmes" title="Training programmes" intro="Follow a plan at your own pace. Memberships with online programmes open all of them.">
      {programs.length > 6 && <label className="mb-8 block max-w-md"><span className={LABEL}>Search</span><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} className={FIELD} /></label>}
      {shown.length === 0 ? <p className={`text-lg ${MUTED}`}>{programs.length ? "No programmes match your search." : "No programmes are published yet."}</p> : (
        <ul className="grid gap-10 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((p) => (
            <li key={p.id}>
              <a href={href(`/fitness/listings/${p.id}`)} className="group block">
                <div className="aspect-[4/3] overflow-hidden rounded-3xl bg-neutral-200 dark:bg-neutral-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.image && <img src={p.image} alt="" loading="lazy" className="h-full w-full object-cover" />}
                </div>
                <h2 className="mt-5 text-2xl font-black uppercase italic tracking-tight group-hover:underline">{p.title}</h2>
                <p className="text-sm font-semibold">{[p.lessons ? `${p.lessons} lessons` : null, p.minutes ? `${Math.round(p.minutes)} minutes` : null, p.trainer].filter(Boolean).join(", ")}</p>
                {p.description && <p className={`mt-2 line-clamp-3 ${MUTED}`}>{p.description}</p>}
                <p className="mt-2 font-black">{p.price > 0 ? formatMoney(p.currency, p.price) : "Free"}</p>
              </a>
            </li>
          ))}
        </ul>
      )}
    </GymPage>
  );
}
