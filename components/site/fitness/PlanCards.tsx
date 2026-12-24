'use client';

import React, { useState } from 'react';
import { CheckIcon } from '@heroicons/react/24/solid';
import type { PublicPlan } from '@/lib/fitness/publicFitness';
import JoinDialog from './JoinDialog';
import { formatMoney, planLength, PRIMARY } from './ui';

/** What the plan opens, then the gym's own list, each thing once. */
const covers = (p: PublicPlan) => {
  const all = ([p.hasGymAccess && 'Gym floor', p.hasClassAccess && (p.credits ? `${p.credits} classes` : 'All classes'), p.hasDigitalAccess && 'Online programmes', ...p.features].filter(Boolean) as string[]).map((x) => x.trim());
  return all.filter((x, i) => all.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i);
};

export default function PlanCards({ slug, plans, methods, branches = [] }: { slug: string; plans: PublicPlan[]; methods: { card: boolean; mpesa: boolean }; branches?: Array<{ id: string; name: string }> }) {
  const [chosen, setChosen] = useState<PublicPlan | null>(null);
  return (
    <>
      <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {plans.map((plan) => {
          const only = branches.filter((b) => plan.branches.includes(b.id)).map((b) => b.name);
          return (
            <li key={plan.id} className="flex flex-col rounded-3xl border border-neutral-200 bg-white p-8 dark:border-neutral-800 dark:bg-neutral-900">
              <h3 className="text-2xl font-black uppercase italic tracking-tight">{plan.name}</h3>
              <p className="mt-4"><span className="text-4xl font-black tracking-tight">{plan.price > 0 ? formatMoney(plan.currency, plan.price) : 'Free'}</span></p>
              <p className="text-neutral-600 dark:text-neutral-300">{planLength(plan)}</p>
              {plan.description && <p className="mt-4 text-neutral-600 dark:text-neutral-300">{plan.description}</p>}
              <ul className="my-6 flex-1 space-y-2">
                {covers(plan).map((text, i) => <li key={i} className="flex items-start gap-2"><CheckIcon aria-hidden className="mt-1 h-4 w-4 shrink-0 text-[color:var(--gym)]" /><span>{text}</span></li>)}
                {only.length > 0 && <li className="text-sm text-neutral-600 dark:text-neutral-300">At {only.join(', ')} only</li>}
              </ul>
              <button type="button" onClick={() => setChosen(plan)} className={`${PRIMARY} w-full`}>Join {plan.name}</button>
            </li>
          );
        })}
      </ul>
      {chosen && <JoinDialog slug={slug} plan={chosen} methods={methods} onClose={() => setChosen(null)} />}
    </>
  );
}
