'use client';

import React from 'react';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, SectionShell, travelText, type SectionProps } from '../../../shared';

/** The store's own app. Hidden until it has one, so visitors are never sent to an app that does not exist. */
export default function MobileAppPromo({ promo, title, subtitle }: SectionProps & { promo?: any }) {
  const { isEditorMode } = useEditableContent();
  const buttons = (Array.isArray(promo?.buttons) ? promo.buttons : []).filter((b: any) => /^https:\/\//.test(b?.href || '') && b?.label);
  if (buttons.length === 0) return isEditorMode ? <SectionShell><EmptyInEditor>Your mobile app appears here once it has a download link</EmptyInEditor></SectionShell> : null;
  return (
    <section className="bg-slate-950 px-4 py-20 text-white">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2">
        <div>
          <EditableElement targetId="travel.home.appPromo.headline" label="Section Headline" defaultValue={travelText(title, promo.headline)}>
            {(val) => <h2 className="font-serif text-4xl font-bold leading-tight md:text-5xl">{val}</h2>}
          </EditableElement>
          <EditableElement targetId="travel.home.appPromo.description" label="Section Description" defaultValue={travelText(subtitle, promo.subheading)}>
            {(val) => <p className="mt-4 text-lg text-slate-300">{val}</p>}
          </EditableElement>
          <div className="mt-8 flex flex-wrap gap-4">
            {buttons.map((b: any) => <a key={b.href} href={b.href} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-white px-6 py-3 font-bold text-slate-900 hover:bg-slate-200">{b.label}</a>)}
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {promo.screenshots?.[0] && <img src={promo.screenshots[0]} alt="" loading="lazy" className="mx-auto max-h-[520px] rounded-[2rem]" />}
      </div>
    </section>
  );
}
