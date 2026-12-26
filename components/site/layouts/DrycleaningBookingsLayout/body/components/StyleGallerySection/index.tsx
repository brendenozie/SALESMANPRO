'use client';

import React, { useEffect, useState } from 'react';
import { ArrowUpRightIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { EditableElement, useEditableContent } from '@/components/website-builder/EditableElement';
import { Dialog } from '@/components/site/services/siteParts';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { useWork } from '@/components/site/services/usePackages';
import { CARD, Heading, LINE, MUTED, PLAIN, WRAP } from '../../../parts';

/** Finished work, from the Gallery in the dashboard. Each photo can also be set in the builder. */
export default function FabricGallery({ sectionContent, galleries }: { sectionContent?: any; galleries?: any[] | null }) {
  const { editing } = useBookingSite();
  const { getOverride, componentOverrides } = useEditableContent();
  const work = useWork(galleries).slice(0, 8);
  const [group, setGroup] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const groups = [...new Set(work.map((w) => w.group).filter(Boolean))];
  const chosen = Object.keys(componentOverrides || {}).filter((k) => /^drycleaning\.home\.gallery\.image\d+\.src$/.test(k)).length;
  const count = editing ? Math.max(5, work.length) : Math.max(work.length, chosen ? 5 : 0);
  const photos = Array.from({ length: count }, (_, i) => ({ n: i + 1, ...(work[i] || { src: '', title: '', group: '' }) })).map((p) => ({ ...p, src: getOverride(`drycleaning.home.gallery.image${p.n}.src`, p.src), title: getOverride(`drycleaning.home.gallery.image${p.n}.title`, p.title) })).filter((p) => (editing || p.src) && (!group || p.group === group));
  const view = open === null ? null : photos[open];
  useEffect(() => {
    if (open === null) return;
    const move = (e: KeyboardEvent) => { const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (by) setOpen((open + by + photos.length) % photos.length); };
    window.addEventListener('keydown', move);
    return () => window.removeEventListener('keydown', move);
  }, [open, photos.length]);
  if (!photos.length && !group) return null;
  return (
    <section id="gallery" className={`scroll-mt-24 py-14 sm:py-20 lg:py-28 ${PLAIN}`}>
      <div className={WRAP}>
        <div className="mb-12 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <Heading name="gallery" label="Our work" sectionContent={sectionContent} />
          {groups.length > 1 && <div className="flex flex-wrap gap-2" role="group" aria-label="Show">{['', ...groups].map((g) => <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={`rounded-xl border px-5 py-2.5 font-bold ${group === g ? 'border-transparent bg-[color:var(--btn)] text-[color:var(--ink)]' : LINE}`}>{g || 'All'}</button>)}</div>}
        </div>
        <div className="grid auto-rows-[290px] gap-6 [grid-auto-flow:dense] sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((p, i) => (
            <EditableElement key={p.n} targetId={`drycleaning.home.gallery.image${p.n}.src`} label={`Photo ${p.n}`} type="image" defaultValue={p.src} className={i === 0 ? 'sm:row-span-2' : ''}>
              {(v) => (v ? (
                <button type="button" onClick={() => !editing && setOpen(i)} aria-label={p.title ? `View ${p.title}` : `View photo ${p.n}`} className={`group relative h-full w-full overflow-hidden text-left ${CARD} ${i === 0 ? 'sm:row-span-2' : ''}`}>
                  <img src={v} alt={p.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                  <span className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-slate-900"><ArrowUpRightIcon className="h-4 w-4" aria-hidden /></span>
                  <EditableElement targetId={`drycleaning.home.gallery.image${p.n}.title`} label={`Photo ${p.n} Caption`} defaultValue={p.title} className="!absolute inset-x-0 bottom-0">{(t) => (t ? <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 to-transparent p-6 pt-16 text-xl font-bold text-white">{t}</span> : null)}</EditableElement>
                </button>
              ) : <div className={`flex h-full items-center justify-center rounded-3xl border border-dashed ${LINE} ${MUTED}`}>Add a photo</div>)}
            </EditableElement>
          ))}
        </div>
      </div>
      {view && (
        <Dialog label={view.title || 'Photo'} onClose={() => setOpen(null)} className="rounded-t-3xl bg-slate-950 text-white sm:max-w-4xl sm:rounded-3xl">
          <img src={view.src} alt={view.title} className="max-h-[75dvh] w-full object-contain" />
          <div className="flex items-center justify-between gap-4 p-5"><p className="text-xl font-bold">{view.title}</p>{photos.length > 1 && <p className="flex gap-2">{([['Previous', -1, ChevronLeftIcon], ['Next', 1, ChevronRightIcon]] as const).map(([label, by, Icon]) => <button key={label} type="button" aria-label={label} onClick={() => setOpen(((open || 0) + by + photos.length) % photos.length)} className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15"><Icon className="h-5 w-5" /></button>)}</p>}</div>
        </Dialog>
      )}
    </section>
  );
}
