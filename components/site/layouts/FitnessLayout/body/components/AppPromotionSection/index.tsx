'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, SECONDARY, SectionHeading, SectionShell, type SectionProps } from '../../../shared';

/** The gym's own app. Hidden until it has one, so visitors are never sent to an app that does not exist. */
export default function AppPromotionSection({ promo, title, subtitle }: SectionProps & { promo?: any }) {
  const { isEditorMode } = useEditableContent();
  const buttons = (Array.isArray(promo?.buttons) ? promo.buttons : []).filter((b: any) => /^https:\/\//.test(b?.href || '') && b?.label);
  if (buttons.length === 0) return isEditorMode ? <SectionShell><EmptyInEditor>Your mobile app appears here once it has a download link</EmptyInEditor></SectionShell> : null;
  return (
    <SectionShell>
      <SectionHeading id="appPromotion" title={title} subtitle={subtitle} defaults={{ title: promo.headline || 'Get our app', subtitle: promo.subheading || '' }}>
        <div className="flex flex-wrap gap-3">{buttons.map((b: any) => <a key={b.href} href={b.href} target="_blank" rel="noopener noreferrer" className={SECONDARY}>{b.label}</a>)}</div>
      </SectionHeading>
    </SectionShell>
  );
}
