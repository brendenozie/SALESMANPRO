'use client';

import React from 'react';
import { EditableElement, useEditableContent } from '@/components/website-builder/EditableElement';

/** Serif heading of a salon section, with the builder's edit targets. */
export default function SectionHead({ target, label, title, description, descriptionKey = 'description', center = false }: { target: string; label: string; title: string; description?: string; descriptionKey?: string; center?: boolean }) {
  const { isEditorMode, isPreviewMode } = useEditableContent();
  return (
    <div className={`max-w-2xl ${center ? 'mx-auto text-center' : ''}`}>
      {/* Optional. Empty unless the owner writes one. */}
      <EditableElement targetId={`${target}.badge`} label={`${label} Small Heading`} defaultValue="">
        {(v) => (v || (isEditorMode && !isPreviewMode) ? <p className="mb-3 text-stone-600 dark:text-stone-400">{v || 'Small heading (optional)'}</p> : null)}
      </EditableElement>
      <EditableElement targetId={`${target}.title`} label={`${label} Title`} defaultValue={title}>
        {(v) => <h2 className="text-balance font-serif text-4xl font-medium leading-tight tracking-tight text-stone-900 dark:text-stone-50 sm:text-5xl">{v}</h2>}
      </EditableElement>
      {description !== undefined && (
        <EditableElement targetId={`${target}.${descriptionKey}`} label={`${label} Description`} type="textarea" defaultValue={description}>
          {(v) => <p className="mt-4 text-lg leading-relaxed text-stone-700 dark:text-stone-300">{v}</p>}
        </EditableElement>
      )}
    </div>
  );
}
