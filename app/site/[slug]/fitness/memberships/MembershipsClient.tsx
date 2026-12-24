'use client';

import React from 'react';
import type { PublicPlan } from '@/lib/fitness/publicFitness';
import GymPage from '@/components/site/fitness/Page';
import PlanCards from '@/components/site/fitness/PlanCards';
import { MUTED, PRIMARY, useStoreHref } from '@/components/site/fitness/ui';

export default function MembershipsClient(props: { slug: string; plans: PublicPlan[]; branches: Array<{ id: string; name: string }>; methods: { card: boolean; mpesa: boolean } }) {
  const href = useStoreHref(props.slug);
  return (
    <GymPage id="memberships" title="Memberships" intro="Pick a plan and start today. Already a member? Buying the same plan again adds to the time you have left.">
      {props.plans.length ? <PlanCards {...props} /> : (
        <div className="space-y-4"><p className={`text-lg ${MUTED}`}>Memberships are not sold online at the moment. Ask us about joining.</p><a href={href('/fitness/contact')} className={PRIMARY}>Contact us</a></div>
      )}
    </GymPage>
  );
}
