'use client';

import React, { useEffect, useState } from 'react';
import { MagnifyingGlassIcon } from '@heroicons/react/24/solid';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import { formatDay, formatTime } from '@/components/site/fitness/ui';
import { PRIMARY, useStoreHref, type GymData } from '../../../shared';

/** Addresses the starter website used to link to, and where they lead on a gym's site. */
const MOVED: Record<string, string> = {
  '/free-pass': '/fitness/contact', '/membership': '/fitness/memberships', '/memberships': '/fitness/memberships', '/classes': '/fitness/classes', '/trainers': '/fitness/trainers', '/locations': '/#locations', '/products': '/fitness/memberships', '/contact': '/fitness/contact',
};
const PAUSE = 9000;

/** The gym's own slides. Without any, its name and banner; no stock photos and no invented promises. */
export default function HeroSection({ store, gym, onSearch }: { store?: any; gym?: GymData | null; onSearch: (text: string) => void }) {
  const { isEditorMode } = useEditableContent();
  const href = useStoreHref(store?.slug);
  const own = ((store?.heroSlides || []) as any[]).filter((s) => s?.headline || s?.imageUrl || s?.productImageUrl);
  const slides = own.length ? own : [{ headline: store?.name || 'Welcome', subline: store?.tagline || store?.description || '', imageUrl: store?.bannerUrl || '' }];
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [text, setText] = useState('');
  const at = Math.min(current, slides.length - 1);
  const slide = slides[at];
  // The first slide keeps the addresses that sites saved before.
  const target = (key: string) => (at === 0 ? `fitness.home.hero.${key}` : `fitness.home.hero.slide${at}.${key}`);
  const nextClass = gym?.classes.find((c) => !c.isFull);
  const link = MOVED[slide.ctaLink] || slide.ctaLink || (gym?.plans.length ? '#membership-plans' : '/fitness/contact');
  const button = slide.ctaText || slide.buttonText || store?.buttonText || (gym?.plans.length ? 'Join now' : 'Contact us');

  useEffect(() => {
    if (isEditorMode || paused || slides.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setCurrent((c) => (c + 1) % slides.length), PAUSE);
    return () => clearInterval(timer);
  }, [isEditorMode, paused, slides.length]);

  return (
    <section aria-label="Welcome" onFocus={() => setPaused(true)} className="relative flex min-h-[92svh] items-end overflow-hidden bg-neutral-950 text-white">
      <EditableElement targetId={target('imageUrl')} label={`Slide ${at + 1} picture`} type="image" defaultValue={slide.productImageUrl || slide.imageUrl || ''} className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {(val) => (val ? <img key={val} src={val} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" /> : null)}
      </EditableElement>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/30" />

      <div className="relative mx-auto w-full max-w-7xl px-4 pb-14 pt-40 sm:px-6 sm:pb-20">
        {(slide.badgeText || isEditorMode) && (
          <EditableElement targetId={target('badgeText')} label={`Slide ${at + 1} badge`} defaultValue={slide.badgeText || ''} inline>{(val) => (val ? <p className="mb-4 text-lg font-bold">{val}</p> : null)}</EditableElement>
        )}
        <EditableElement targetId={target('headline')} label={`Slide ${at + 1} headline`} defaultValue={slide.headline || store?.name || ''}>
          {(val) => <h1 className="max-w-5xl whitespace-pre-line break-words text-5xl font-black uppercase italic leading-[0.9] tracking-tighter sm:text-7xl lg:text-8xl">{val}</h1>}
        </EditableElement>
        <EditableElement targetId={target('subline')} label={`Slide ${at + 1} text`} type="textarea" defaultValue={slide.subline || ''}>
          {(val) => (val ? <p className="mt-6 max-w-2xl text-lg text-neutral-200 sm:text-xl">{val}</p> : null)}
        </EditableElement>

        <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center">
          <a href={link.startsWith('#') ? link : href(link)} className={`${PRIMARY} px-8 py-4 text-lg`}>
            <EditableElement targetId={target('buttonText')} label={`Slide ${at + 1} button`} defaultValue={button} inline>{(val) => <span>{val}</span>}</EditableElement>
          </a>
          <form role="search" onSubmit={(e) => { e.preventDefault(); onSearch(text.trim()); }} className="flex w-full max-w-md items-center rounded-xl bg-white text-neutral-900">
            <label className="sr-only" htmlFor="gym-search">Find a class or trainer</label>
            <input id="gym-search" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Find a class or trainer" className="w-full rounded-l-xl bg-transparent px-4 py-4 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[var(--gym)]" />
            <button type="submit" aria-label="Search classes" className="rounded-r-xl p-4 hover:bg-neutral-200"><MagnifyingGlassIcon className="h-5 w-5" /></button>
          </form>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/20 pt-5">
          {nextClass ? <p>Next class: <a href="#classes" className="font-bold underline underline-offset-4">{nextClass.title}, {formatDay(nextClass.startTime)} {formatTime(nextClass.startTime)}</a></p> : <span />}
          {slides.length > 1 && (
            <div className="flex gap-1" role="group" aria-label="Choose a slide">
              {slides.map((_, i) => (
                <button key={i} type="button" aria-label={`Slide ${i + 1}`} aria-current={i === at} onClick={() => { setPaused(true); setCurrent(i); }} className="p-2"><span className={`block h-1.5 rounded-full transition-all ${i === at ? 'w-10 bg-[var(--gym)]' : 'w-4 bg-white/50'}`} /></button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
