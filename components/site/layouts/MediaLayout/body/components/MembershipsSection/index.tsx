'use client';

import React from 'react';
import useSWR from 'swr';
import { CheckIcon } from '@heroicons/react/24/solid';
import { useEditableContent } from '@/components/site/EditableElement';
import { SectionHeading, SectionShell, formatPrice, useMediaHref, usePrimaryColor, type SectionTextProps } from '../../../shared';

const SAMPLE = [{ id: 'sample', name: 'Sample plan', price: 0, durationDays: 30, features: ['Plans you create under Subscriptions appear here'] }];

/** The store's membership plans. Hidden until it has one. */
export default function MembershipsSection({ slug, title, subtitle }: SectionTextProps & { slug?: string }) {
  const href = useMediaHref();
  const primary = usePrimaryColor();
  const { isEditorMode } = useEditableContent();
  const { data } = useSWR(
    slug ? `/api/site/${encodeURIComponent(slug)}/media/subscriptions` : null,
    (url: string) => fetch(url).then((r) => (r.ok ? r.json() : null)),
    { revalidateOnFocus: false },
  );
  const plans: any[] = data?.plans?.length ? data.plans.slice(0, 3) : isEditorMode ? SAMPLE : [];
  if (plans.length === 0) return null;
  const currency = data?.currency || 'KES';
  return (
    <SectionShell>
      <SectionHeading
        id="memberships"
        component="MembershipsSection"
        title={title}
        subtitle={subtitle}
        defaults={{ title: 'Become a member', subtitle: 'One membership opens everything we charge for.' }}
        action={{ label: 'Compare plans', href: href('/media/subscriptions') }}
      />
      <ul className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {plans.map((plan) => (
          <li key={plan.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-semibold text-slate-900 dark:text-white">{plan.name}</h3>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {plan.price > 0 ? formatPrice(currency, plan.price) : 'Free'}
              <span className="text-sm font-normal text-slate-500 dark:text-slate-400"> for {plan.durationDays} days</span>
            </p>
            <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-600 dark:text-slate-300">
              {(plan.features || []).slice(0, 5).map((feature: string) => (
                <li key={feature} className="flex gap-2">
                  <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>
            <a href={href(`/media/subscriptions?plan=${plan.id}`)} className="mt-6 rounded-lg px-4 py-2.5 text-center text-sm font-semibold text-white hover:brightness-110" style={{ backgroundColor: primary }}>
              Join
            </a>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}
