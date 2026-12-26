'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRightIcon } from '@heroicons/react/24/outline';
import { EditableElement, useEditableContent } from '@/components/website-builder/EditableElement';
import { Dialog } from '@/components/site/services/siteParts';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { useWork } from '@/components/site/services/usePackages';
import { Heading, LINE, MUTED, PAGE, WRAP } from '../../../parts';

/** Tall, square, wide: the wall repeats every five photos. */
const SHAPE = ['row-span-2', '', '', 'col-span-2', ''];

/** The shop's own work, from the Gallery in the dashboard. Each photo can also be set in the builder. */
export default function StyleGallery({ sectionContent, galleries }: { sectionContent?: any; galleries?: any[] | null }) {
  const { page, editing } = useBookingSite();
  const { componentOverrides } = useEditableContent();
  const work = useWork(galleries);
  const [group, setGroup] = useState('');
  const [open, setOpen] = useState<{ src: string; title: string } | null>(null);
  const groups = [...new Set(work.map((w) => w.group).filter(Boolean))];
  const chosen = Object.keys(componentOverrides || {}).filter((k) => /^barbershop\.home\.gallery\.image\d+\.src$/.test(k)).length;
  const count = editing ? Math.max(5, Math.min(work.length, 10)) : Math.max(Math.min(work.length, 10), chosen ? 5 : 0);
  if (!count) return null;
  return (
    <section id="gallery" className={`relative scroll-mt-20 overflow-hidden py-14 sm:py-20 lg:py-28 ${PAGE}`}>
      <div aria-hidden className="pointer-events-none absolute right-0 top-0 h-full w-1/3 translate-x-1/2 -skew-x-12 bg-[color:var(--brand)] opacity-[0.06]" />
      <div className={`relative ${WRAP}`}>
        <div className="mb-14 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <Heading name="gallery" label="Fresh from the chair" outline sectionContent={sectionContent} />
          {groups.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
              {['', ...groups].map((g) => <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={`rounded-full border px-5 py-2.5 text-xs font-black uppercase tracking-widest ${group === g ? 'border-transparent bg-[color:var(--btn)] text-[color:var(--ink)]' : `${LINE} ${MUTED}`}`}>{g || 'All'}</button>)}
            </div>
          )}
        </div>
        <div className="grid auto-rows-[170px] grid-cols-2 gap-3 sm:auto-rows-[280px] sm:gap-5 [grid-auto-flow:dense] lg:grid-cols-3">
          {Array.from({ length: count }, (_, i) => {
            const w = work[i] || { src: '', title: '', group: '' };
            if (group && w.group !== group) return null;
            return (
              <EditableElement key={i} targetId={`barbershop.home.gallery.image${i + 1}.src`} label={`Photo ${i + 1}`} type="image" defaultValue={w.src} className={group ? '' : SHAPE[i % 5]}>
                {(v) => {
                  const src = v || w.src;
                  if (!src) return editing ? <div className={`flex h-full min-h-[170px] items-center justify-center border border-dashed ${LINE} ${MUTED}`}>Add a photo</div> : null;
                  return (
                    <EditableElement targetId={`barbershop.home.gallery.image${i + 1}.title`} label={`Photo ${i + 1} Caption`} defaultValue={w.title} className="h-full">
                      {(title) => (
                        <button type="button" onClick={() => !editing && setOpen({ src, title })} aria-label={title ? `View ${title}` : `View photo ${i + 1}`} className={`group relative block h-full w-full overflow-hidden rounded-sm bg-zinc-200 dark:bg-zinc-900 ${group ? '' : SHAPE[i % 5]}`}>
                          <img src={src} alt={title || ''} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                          {title && <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-12 text-left text-base sm:p-6 sm:pt-16 sm:text-2xl font-black uppercase leading-none tracking-tighter text-white">{title}</span>}
                        </button>
                      )}
                    </EditableElement>
                  );
                }}
              </EditableElement>
            );
          })}
        </div>
        <div className="relative mt-20 text-center">
          <span aria-hidden className={`absolute inset-x-0 top-1/2 border-t ${LINE}`} />
          <Link href={page('services')} className="group relative inline-flex items-center gap-6 bg-white px-8 dark:bg-[#050505] sm:px-12">
            <EditableElement targetId="barbershop.home.gallery.cta" label="Gallery Button" inline defaultValue="Get the Cut">{(v) => <span className="text-4xl font-bold uppercase tracking-tighter sm:text-6xl">{v}</span>}</EditableElement>
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[color:var(--brand)] text-[color:var(--accent)] transition group-hover:bg-[color:var(--btn)] group-hover:text-[color:var(--ink)]"><ArrowUpRightIcon className="h-7 w-7" aria-hidden /></span>
          </Link>
        </div>
      </div>
      {open && (
        <Dialog label={open.title || 'Photo'} onClose={() => setOpen(null)} className="bg-black sm:max-w-4xl">
          <img src={open.src} alt={open.title} className="max-h-[80dvh] w-full object-contain" />
          {open.title && <p className="p-5 text-center text-2xl font-black uppercase tracking-tighter text-white">{open.title}</p>}
        </Dialog>
      )}
    </section>
  );
}
