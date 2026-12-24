'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import Timetable from '@/components/site/fitness/Timetable';
import { EmptyInEditor, SectionHeading, SectionShell, useStoreHref, type GymData, type SectionProps } from '../../../shared';

/** The next classes, from Bookings & Schedule in the admin, with the places that are left. */
export default function ClassesGrid({ gym, slug, onBooked, title, subtitle }: SectionProps & { gym?: GymData | null; slug?: string; onBooked?: () => void }) {
  const href = useStoreHref(slug);
  const { isEditorMode } = useEditableContent();
  const classes = gym?.classes || [];
  if (classes.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell id="classes">
      <SectionHeading id="classes" title={title} subtitle={subtitle} defaults={{ title: 'Next classes' }}>
        <a href={href('/fitness/classes')} className="font-bold underline underline-offset-4">Full timetable</a>
      </SectionHeading>
      {classes.length === 0 ? <EmptyInEditor>Classes you add under Bookings &amp; Schedule appear here</EmptyInEditor> : <Timetable slug={slug || ''} classes={classes} methods={gym!.methods} limit={6} onBooked={onBooked} />}
    </SectionShell>
  );
}
