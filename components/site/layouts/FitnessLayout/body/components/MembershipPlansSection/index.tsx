'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import PlanCards from '@/components/site/fitness/PlanCards';
import { EmptyInEditor, SectionHeading, SectionShell, type GymData, type SectionProps } from '../../../shared';

/** The plans on sale, from Memberships & Plans in the admin. */
export default function MembershipPlansSection({ gym, slug, title, subtitle }: SectionProps & { gym?: GymData | null; slug?: string }) {
  const { isEditorMode } = useEditableContent();
  const plans = gym?.plans || [];
  if (plans.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell id="membership-plans" tinted>
      <SectionHeading id="memberships" title={title} subtitle={subtitle} defaults={{ title: 'Choose your membership', subtitle: 'Pick a plan, pay, and start today.' }} />
      {plans.length === 0 ? <EmptyInEditor>Plans you add under Memberships &amp; Plans appear here</EmptyInEditor> : <PlanCards slug={slug || ''} plans={plans} methods={gym!.methods} branches={gym!.branches} />}
    </SectionShell>
  );
}
