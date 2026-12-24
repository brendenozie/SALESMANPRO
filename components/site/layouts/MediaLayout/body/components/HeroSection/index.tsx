'use client';

import React, { useEffect, useState } from 'react';
import { PlayIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/solid';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement, useEditableContent } from '@/components/site/EditableElement';
import { kindOf, mediaText, useMediaHref, usePrimaryColor, type MediaCardData } from '../../../shared';

interface Slide {
  id: string;
  image: string;
  badge: string;
  headline: string;
  subline: string;
  cta: string;
  link: string;
}

/** Links that starter content and older builder versions saved. None of these pages exists for a media store. */
const OLD_LINKS: Record<string, string> = {
  '/products': '/media/products',
  '/trailer': '/media/products',
  '/shop': '/media/products',
  '/subscribe': '/media/subscriptions',
  '/contact': '/media/contact',
};

/** The builder's stand-in picture of a clothes shop. */
const STOCK_IMAGE = /photo-1441986300917-64674bd600d8/;

export default function MediaHeroSection({ heroSlides, items = [] }: { heroSlides?: any[]; items?: MediaCardData[] }) {
  const { storeFormData } = useStoreContext() || {};
  const store = storeFormData as any;
  const { isEditorMode, isPreviewMode } = useEditableContent();
  const editing = isEditorMode && !isPreviewMode;
  const href = useMediaHref();
  const primary = usePrimaryColor();
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);

  const slides: Slide[] = [...(heroSlides || [])]
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((s, i) => ({
      id: s.id || `slide-${i}`,
      image: [s.productImageUrl, s.imageUrl].find((src) => src && !STOCK_IMAGE.test(src)) || '',
      badge: mediaText(s.badgeText, ''),
      headline: mediaText(s.headline, ''),
      subline: mediaText(s.subline, ''),
      cta: mediaText(s.ctaText, 'Browse'),
      link: OLD_LINKS[s.ctaLink] || s.ctaLink || '/media/products',
    }))
    // A slide that only repeats the store's name with no picture is a placeholder too.
    .filter((s) => s.image || (s.headline && s.headline !== store?.name));

  if (slides.length === 0) {
    // No slides yet: lead with what the store features, or introduce the store in its own words.
    const lead = items.find((i) => i.isFeatured && i.thumbnailUrl) || items.find((i) => i.thumbnailUrl);
    slides.push(
      lead
        ? {
            id: lead.id,
            image: lead.thumbnailUrl,
            badge: lead.isFeatured ? 'Featured' : 'New',
            headline: lead.title,
            subline: lead.description,
            cta: `${kindOf(lead.contentType).action} now`,
            link: lead.path,
          }
        : {
            id: 'store',
            image: store?.bannerUrl || '',
            badge: '',
            headline: store?.name || '',
            subline: store?.tagline?.replace(/\*\*/g, '') || store?.description || '',
            cta: 'Browse',
            link: '/media/products',
          },
    );
  }

  const count = slides.length;
  const index = current % count;
  const slide = slides[index];
  const go = (step: number) => setCurrent((n) => (n + step + count) % count);

  useEffect(() => {
    if (editing || paused || count < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => setCurrent((n) => (n + 1) % count), 8000);
    return () => clearTimeout(timer);
  }, [index, count, editing, paused]);

  const target = (key: string) => `home.hero-slider.slides.${index}.${key}`;
  return (
    <section
      aria-label="Featured"
      className="relative flex min-h-[70vh] items-end overflow-hidden bg-slate-900 text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <EditableElement targetId={target('imageUrl')} componentKey="HeroSlider" elementKey="imageUrl" label="Hero image" type="image" defaultValue={slide.image}>
        {(src: string) =>
          src || slide.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={slide.id} src={src || slide.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <span />
          )
        }
      </EditableElement>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-slate-950/30" />

      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-16 pt-32 sm:px-6 lg:px-8 lg:pb-20">
        <div className="max-w-3xl" aria-live={paused ? 'polite' : 'off'}>
          {(slide.badge || editing) && (
            <EditableElement targetId={target('badgeText')} componentKey="HeroSlider" elementKey="badgeText" label="Hero label" defaultValue={slide.badge}>
              <span className="inline-block rounded bg-white/15 px-2.5 py-1 text-xs font-semibold backdrop-blur-sm">{slide.badge}</span>
            </EditableElement>
          )}
          <EditableElement targetId={target('headline')} componentKey="HeroSlider" elementKey="headline" label="Hero headline" type="textarea" defaultValue={slide.headline}>
            {(value: string) => <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">{value || slide.headline}</h1>}
          </EditableElement>
          <EditableElement targetId={target('subline')} componentKey="HeroSlider" elementKey="subline" label="Hero text" type="textarea" defaultValue={slide.subline}>
            <p className="mt-4 line-clamp-3 max-w-2xl text-base text-slate-200 sm:text-lg">{slide.subline}</p>
          </EditableElement>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={href(slide.link)} className="inline-flex items-center gap-2 rounded-lg px-6 py-3 font-semibold text-white hover:brightness-110" style={{ backgroundColor: primary }}>
              <PlayIcon className="h-5 w-5" aria-hidden="true" />
              <EditableElement targetId={target('ctaText')} componentKey="HeroSlider" elementKey="ctaText" label="Hero button" defaultValue={slide.cta} inline>
                <span>{slide.cta}</span>
              </EditableElement>
            </a>
            {slide.link !== '/media/products' && (
              <a href={href('/media/products')} className="inline-flex items-center rounded-lg border border-white/40 px-6 py-3 font-semibold hover:bg-white/10">
                Browse everything
              </a>
            )}
          </div>
        </div>
        {count > 1 && (
          <div className="mt-10 flex items-center gap-3">
            <button type="button" onClick={() => go(-1)} aria-label="Previous slide" className="rounded-full border border-white/40 p-2 hover:bg-white/10">
              <ChevronLeftIcon className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Next slide" className="rounded-full border border-white/40 p-2 hover:bg-white/10">
              <ChevronRightIcon className="h-5 w-5" />
            </button>
            <span className="text-sm text-slate-300">
              {index + 1} of {count}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
