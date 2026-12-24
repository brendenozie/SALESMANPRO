'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import TrainerCards from '@/components/site/fitness/TrainerCards';
import { EmptyInEditor, SectionHeading, SectionShell, useStoreHref, type GymData, type SectionProps } from '../../../shared';

/** The gym's active trainers. */
export default function ExpertsSection({ gym, slug, title, subtitle }: SectionProps & { gym?: GymData | null; slug?: string }) {
  const href = useStoreHref(slug);
  const { isEditorMode } = useEditableContent();
  const trainers = gym?.trainers || [];
  if (trainers.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell id="trainers">
      <SectionHeading id="experts" title={title} subtitle={subtitle} defaults={{ title: 'Meet your trainers' }}>
        {trainers.length > 3 && <a href={href('/fitness/trainers')} className="font-bold underline underline-offset-4">All trainers</a>}
      </SectionHeading>
      {trainers.length === 0 ? <EmptyInEditor>People you add under Trainers &amp; Staff appear here</EmptyInEditor> : <TrainerCards slug={slug || ''} trainers={trainers.slice(0, 3)} branches={gym!.branches} />}
    </SectionShell>
  );
}
