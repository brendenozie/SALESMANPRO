'use client';

import React from 'react';
import Link from 'next/link';
import { useShowroom, useStories } from '@/components/site/automotive/home';
import { useDealership } from '@/components/site/automotive/hooks';
import { LoanCalculator } from '@/components/site/automotive/FinancingPage';
import { formatPrice, listingsUrl } from '@/components/site/automotive/ui';
import { Section } from '../../../shared';

const WORDS = { id: 'automotive2.home.insights', badge: 'Plan your purchase', title: 'What will it cost?' };

/** A payment calculator, average prices worked out from the vehicles on sale, and the dealership's own articles. */
export default function MarketInsights({ title, subtitle }: { title?: string; subtitle?: string }) {
  const { currency } = useDealership();
  const { facets } = useShowroom();
  const { articles } = useStories();
  const prices = (facets?.makes || []).filter((m) => m.avgPrice > 0).slice(0, 5);
  const box = 'rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:p-8';
  return (
    <Section words={WORDS} title={title} subtitle={subtitle}>
      <div className={`grid gap-6 text-left lg:items-start ${prices.length || articles.length ? 'lg:grid-cols-2' : 'mx-auto max-w-2xl'}`}>
        <div className={box}><h3 className="mb-5 text-xl font-bold">Monthly payment calculator</h3><LoanCalculator /><Link href="/automotive/financing" className="mt-5 inline-block font-bold underline text-amber-700 dark:text-amber-400">Ask us about financing</Link></div>
        {(prices.length > 0 || articles.length > 0) && <div className="space-y-6">
          {prices.length > 0 && <div className={box}><h3 className="mb-4 text-xl font-bold">Average prices here</h3><ul>{prices.map((m) => <li key={m.name} className="border-t border-slate-200 first:border-0 dark:border-slate-800"><Link href={listingsUrl({ make: m.name })} className="flex justify-between gap-4 py-3 hover:underline"><span>{m.name} <span className="text-sm text-slate-600 dark:text-slate-400">({m.count})</span></span><strong>{formatPrice(m.avgPrice, currency)}</strong></Link></li>)}</ul></div>}
          {articles.length > 0 && <div className={box}><h3 className="mb-4 text-xl font-bold">From our blog</h3><ul className="space-y-3">{articles.slice(0, 4).map((a) => <li key={a.id}><Link href={`/blog/${a.slug || a.id}`} className="font-semibold hover:underline">{a.title}</Link></li>)}</ul></div>}
        </div>}
      </div>
    </Section>
  );
}
