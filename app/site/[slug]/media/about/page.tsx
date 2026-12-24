"use client";

import React from "react";
import { useStoreContext } from "@/contexts/StoreContext";
import { EditableElement } from "@/components/site/EditableElement";
import { useMediaHref, usePrimaryColor } from "@/components/site/layouts/MediaLayout/shared";

/** The business in its own words. Every line can be edited in the website builder. */
export default function MediaAboutPage() {
  const { storeFormData } = useStoreContext();
  const store = (storeFormData || {}) as any;
  const href = useMediaHref();
  const primary = usePrimaryColor();
  const heading = `About ${store.name || "us"}`;
  const story = store.about || store.aboutUs || store.description || "";
  const mission = store.mission || "";
  return (
    <main className="min-h-screen bg-white pb-16 pt-28 text-slate-900 dark:bg-slate-950 dark:text-white">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <EditableElement targetId="about.title" componentKey="MediaAbout" elementKey="title" label="About title" defaultValue={heading}>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{heading}</h1>
        </EditableElement>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {store.bannerUrl && <img src={store.bannerUrl} alt="" className="mt-8 aspect-[2/1] w-full rounded-xl object-cover" />}
        <EditableElement targetId="about.story" componentKey="MediaAbout" elementKey="story" label="About text" type="textarea" defaultValue={story}>
          <p className="mt-8 whitespace-pre-line text-lg leading-relaxed text-slate-700 dark:text-slate-300">{story}</p>
        </EditableElement>
        {mission && <p className="mt-6 whitespace-pre-line text-lg leading-relaxed text-slate-700 dark:text-slate-300">{mission}</p>}
        <div className="mt-10 flex flex-wrap gap-3">
          <a href={href("/media/products")} className="rounded-lg px-6 py-3 font-semibold text-white hover:brightness-110" style={{ backgroundColor: primary }}>See our work</a>
          <a href={href("/media/contact")} className="rounded-lg border border-slate-300 px-6 py-3 font-semibold hover:border-slate-500 dark:border-slate-700">Contact us</a>
        </div>
      </div>
    </main>
  );
}
