'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import { useFeatured, useShowroom } from '@/components/site/automotive/home';
import { listingsUrl } from '@/components/site/automotive/ui';
import AutomotiveCard from '../AutomotiveCard';
import { BUTTON, Section } from '../../../shared';

const WORDS = { id: 'automotive2.home.featured', badge: 'Chosen by our team', title: 'Featured vehicles' };

/** The vehicles staff marked for the home page, or the newest ones when none are marked. */
export default function FeaturedListings({ title, limit }: { title?: string; limit?: number }) {
  const { isEditorMode } = useEditableContent();
  const { facets, total, isLoading: starting } = useShowroom();
  const [chosen, setChosen] = useState<'SALE' | 'RENT' | null>(null);
  const kind = chosen || (facets && !facets.hasSales && facets.hasRentals ? 'RENT' : 'SALE');
  const { vehicles, isLoading, error } = useFeatured(kind, Math.min(12, Math.max(3, Number(limit) || 6)));
  if (!starting && !total && !isEditorMode) return null;
  const tabs = facets?.hasRentals && facets.hasSales && (
    <div className="inline-flex w-fit rounded-xl border border-slate-300 bg-slate-200 p-1 dark:border-slate-800 dark:bg-[#0F141C]" role="group" aria-label="For sale or rent">
      {(['SALE', 'RENT'] as const).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setChosen(k)} className={`rounded-lg px-6 py-2 text-sm font-bold ${kind === k ? 'bg-amber-500 text-slate-950' : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'}`}>{k === 'SALE' ? 'For sale' : 'For rent'}</button>)}
    </div>
  );
  return (
    <Section words={WORDS} title={title} aside={tabs || <span />}>
      {error ? <p role="alert" className="text-slate-600 dark:text-slate-400">The vehicles could not be loaded. Please refresh the page.</p> : isLoading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">{Array.from({ length: 3 }, (_, i) => <div key={i} className="h-96 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />)}</div>
      ) : vehicles.length === 0 ? <p className="text-slate-600 dark:text-slate-400">Your vehicles will appear here once they are on sale.</p> : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{vehicles.map((v) => <AutomotiveCard key={v.id} item={v} />)}</div>
      )}
      <div className="mt-12 text-center">
        <Link href={listingsUrl({ transactionType: facets?.hasRentals ? kind : undefined })} className={BUTTON}><EditableElement targetId="automotive2.home.featured.ctaText" label="Button text" defaultValue="See all vehicles" inline>{(val) => <span>{val}</span>}</EditableElement></Link>
      </div>
    </Section>
  );
}
