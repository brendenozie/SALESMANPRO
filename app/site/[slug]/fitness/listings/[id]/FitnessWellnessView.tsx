"use client";

import React, { useState } from "react";
import useSWR from "swr";
import type { PublicProgramDetail } from "@/lib/fitness/publicFitness";
import GymPage from "@/components/site/fitness/Page";
import { CARD, formatMoney, MUTED, PRIMARY, send, useStoreHref } from "@/components/site/fitness/ui";
import CourseCheckoutView from "./CourseCheckoutView";

const embed = (url: string) => {
  const yt = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(url)?.[1];
  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url)?.[1];
  return yt ? `https://www.youtube-nocookie.com/embed/${yt}` : vimeo ? `https://player.vimeo.com/video/${vimeo}` : null;
};
type Lesson = { id: string; text: string | null; video: string | null; files: Array<{ id: string; title: string; url: string }> };

/**
 * A programme and, for members and buyers, its lessons. Whether someone may open them is decided by the server with the
 * same rule as /api/fitness/entitlements/verify; without access their contents are never sent.
 */
export default function FitnessWellnessView({ slug, companyId, program }: { slug: string; companyId: string; program: PublicProgramDetail }) {
  const href = useStoreHref(slug);
  const [buying, setBuying] = useState(false);
  const { data, mutate } = useSWR(`/api/site/${encodeURIComponent(slug)}/fitness/programs/${program.id}`, (url: string) => send(url));
  const open = new Map<string, Lesson>(((data?.data?.lessons || []) as Lesson[]).map((l) => [l.id, l]));
  const mine = Boolean(data?.data?.hasAccess);
  const count = program.modules.reduce((n, m) => n + m.lessons.length, 0);
  return (
    <GymPage id={`programme.${program.id}`} title={program.title}>
      <div className="grid gap-12 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {program.image && <img src={program.image} alt="" className="aspect-video w-full rounded-3xl object-cover" />}
          {program.description && <p className="whitespace-pre-line text-lg leading-relaxed">{program.description}</p>}
          <section>
            <h2 className="mb-4 text-3xl font-black uppercase italic tracking-tight">What is in it</h2>
            {program.modules.length === 0 && <p className={MUTED}>The lessons are being prepared.</p>}
            {program.modules.map((m, i) => (
              <details key={m.id} open={i === 0} className="border-t border-neutral-200 py-5 last:border-b dark:border-neutral-800">
                <summary className="cursor-pointer text-xl font-bold">{m.title}</summary>
                {m.description && <p className={`mt-2 ${MUTED}`}>{m.description}</p>}
                <ul className="mt-4 space-y-4">
                  {m.lessons.map((l) => {
                    const inside = open.get(l.id);
                    const frame = inside?.video ? embed(inside.video) : null;
                    return (
                      <li key={l.id} className={CARD}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-lg font-bold">{l.title}</h3><span className={`text-sm ${MUTED}`}>{[l.minutes ? `${Math.round(l.minutes)} min` : null, inside ? (mine ? null : "Free preview") : "For members and buyers"].filter(Boolean).join(", ")}</span></div>
                        {l.description && <p className={`mt-1 ${MUTED}`}>{l.description}</p>}
                        {inside?.video && <div className="mt-4 aspect-video overflow-hidden rounded-2xl bg-black">{frame ? <iframe src={frame} title={l.title} loading="lazy" allowFullScreen className="h-full w-full" /> : <video controls preload="none" src={inside.video} className="h-full w-full" />}</div>}
                        {inside?.text && <p className="mt-4 whitespace-pre-line">{inside.text.replace(/<[^>]+>/g, " ")}</p>}
                        {inside ? inside.files.length > 0 && <ul className="mt-4 flex flex-wrap gap-3">{inside.files.map((f) => <li key={f.id}><a href={f.url} target="_blank" rel="noopener noreferrer" className="font-bold underline underline-offset-4">{f.title}</a></li>)}</ul>
                          : l.files.length > 0 && <p className={`mt-3 text-sm ${MUTED}`}>With {l.files.join(", ")}</p>}
                      </li>
                    );
                  })}
                </ul>
              </details>
            ))}
          </section>
        </div>
        <aside className={`${CARD} h-fit lg:sticky lg:top-28`}>
          <p className="text-3xl font-black">{program.price > 0 ? formatMoney(program.currency, program.price) : "Free"}</p>
          <p className={`mt-1 ${MUTED}`}>{count} {count === 1 ? "lesson" : "lessons"}</p>
          {program.trainers.length > 0 && <p className="mt-4">With {program.trainers.map((t) => t.name).join(", ")}</p>}
          <div className="mt-6">
            {mine ? <p role="status" className="font-bold">You can open every lesson.</p>
              : buying ? <CourseCheckoutView slug={slug} companyId={companyId} course={program} onOpened={() => void mutate()} />
                : <><button type="button" onClick={() => setBuying(true)} className={`${PRIMARY} w-full`}>{program.price > 0 ? "Buy this programme" : "Start"}</button><p className={`mt-4 text-sm ${MUTED}`}>Or join with a <a className="underline" href={href("/fitness/memberships")}>membership that includes online programmes</a>.</p></>}
          </div>
        </aside>
      </div>
    </GymPage>
  );
}
