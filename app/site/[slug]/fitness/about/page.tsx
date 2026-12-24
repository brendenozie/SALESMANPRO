"use client";

import React, { useState } from "react";
import { useStoreContext } from "@/contexts/StoreContext";
import { EditableElement } from "@/contexts/EditableContentContext";
import GymPage from "@/components/site/fitness/Page";
import TrainerCards from "@/components/site/fitness/TrainerCards";
import { CARD, LABEL, MUTED, PRIMARY, SECONDARY, useGym, useStoreHref } from "@/components/site/fitness/ui";

/** The gym in its own words. Nothing is claimed for it. */
export default function AboutPage() {
  const store = (useStoreContext().storeFormData || {}) as any;
  const href = useStoreHref(store.slug);
  const { gym } = useGym(store.slug);
  const values = ((store.CoreValues || []) as any[]).filter((v) => v?.title || v?.name);
  return (
    <GymPage id="about" title={`About ${store.name || "us"}`}>
      <EditableElement targetId="fitness.about.story" label="Your story" type="textarea" defaultValue={store.description || ""}>
        {(val) => (val ? <p className="max-w-3xl whitespace-pre-line text-xl leading-relaxed">{val}</p> : null)}
      </EditableElement>
      {values.length > 0 && <ul className="mt-12 grid gap-6 md:grid-cols-3">{values.map((v, i) => <li key={v.id || i} className={CARD}><h2 className="text-xl font-black">{v.title || v.name}</h2>{v.description && <p className={`mt-2 ${MUTED}`}>{v.description}</p>}</li>)}</ul>}
      <div className="mt-10 flex flex-wrap gap-4"><a href={href("/fitness/memberships")} className={PRIMARY}>See memberships</a><a href={href("/fitness/contact")} className={SECONDARY}>Contact us</a></div>
      {gym && gym.trainers.length > 0 && <section className="mt-20"><h2 className="mb-8 text-3xl font-black uppercase italic tracking-tight">The people who train you</h2><TrainerCards slug={store.slug} trainers={gym.trainers.slice(0, 6)} branches={gym.branches} /></section>}
      <OneRepMax />
    </GymPage>
  );
}

/** The Epley formula: weight times one plus a thirtieth of the repetitions. */
function OneRepMax() {
  const [weight, setWeight] = useState(100);
  const [reps, setReps] = useState(5);
  const max = reps <= 1 ? weight : weight * (1 + reps / 30);
  return (
    <section className={`mt-20 ${CARD}`}>
      <h2 className="text-2xl font-black uppercase italic tracking-tight">How much can you lift once?</h2>
      <p className={`mt-2 max-w-2xl ${MUTED}`}>An estimate from a set you have done. Do not try it without someone to help you.</p>
      <div className="mt-6 grid items-center gap-8 md:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <label className="block"><span className={LABEL}>Weight: {weight} kg</span><input type="range" min={20} max={400} step={2.5} value={weight} onChange={(e) => setWeight(Number(e.target.value))} className="w-full accent-[var(--gym)]" /></label>
          <label className="block"><span className={LABEL}>Repetitions: {reps}</span><input type="range" min={1} max={12} value={reps} onChange={(e) => setReps(Number(e.target.value))} className="w-full accent-[var(--gym)]" /></label>
        </div>
        <p role="status" className="text-center"><span className="text-6xl font-black tabular-nums">{Math.round(max)}</span> <span className="text-xl font-bold">kg</span></p>
      </div>
    </section>
  );
}
