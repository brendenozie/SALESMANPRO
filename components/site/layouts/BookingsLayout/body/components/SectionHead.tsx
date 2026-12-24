'use client';

import React from 'react';
import { EditableElement, useEditableContent } from '@/components/website-builder/EditableElement';

/** Heading and intro of a section, with the builder's edit targets. */
export default function SectionHead({ target, label, title, description, descriptionKey = 'description', light = false }: { target: string; label: string; title: string; description?: string; descriptionKey?: string; light?: boolean }) {
  const { isEditorMode, isPreviewMode } = useEditableContent();
  return (
    <div className="max-w-2xl">
      {/* Optional. Empty unless the owner writes one. */}
      <EditableElement targetId={`${target}.badge`} label={`${label} Small Heading`} defaultValue="">
        {(v) => (v || (isEditorMode && !isPreviewMode) ? <p className={`mb-2 font-semibold ${light ? 'text-white/85' : 'text-neutral-700 dark:text-neutral-300'}`}>{v || 'Small heading (optional)'}</p> : null)}
      </EditableElement>
      <EditableElement targetId={`${target}.title`} label={`${label} Title`} defaultValue={title}>
        {(v) => <h2 className={`text-balance text-3xl font-extrabold tracking-tight sm:text-4xl ${light ? 'text-white' : 'text-neutral-950 dark:text-white'}`}>{v}</h2>}
      </EditableElement>
      {description !== undefined && (
        <EditableElement targetId={`${target}.${descriptionKey}`} label={`${label} Description`} type="textarea" defaultValue={description}>
          {(v) => <p className={`mt-3 text-lg leading-relaxed ${light ? 'text-white/85' : 'text-neutral-700 dark:text-neutral-300'}`}>{v}</p>}
        </EditableElement>
      )}
    </div>
  );
}
