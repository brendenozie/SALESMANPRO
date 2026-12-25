"use client";

import React from "react";
import { EditableElement, useEditableContent } from "@/contexts/EditableContentContext";
import type { SectionText } from "../RealEstateLayout/sectionText";

export type { SectionText };

/** A heading whose last words keep the section's accent colour, also after its text is changed in the website builder. */
export function Accent({ text, className, words = 1 }: { text: string; className: string; words?: number }) {
  const parts = text.trim().split(/\s+/);
  if (parts.length <= words) return <span className={className}>{text}</span>;
  return <>{parts.slice(0, -words).join(" ")} <span className={className}>{parts.slice(-words).join(" ")}</span></>;
}

/**
 * Text the business can change: by clicking it in the builder, or in the section's settings (`value`).
 * `children` is how it looks while nobody has changed it.
 */
export function Words({ id, section, name, label, value, text, accent, words, long }: {
  id: string; section: string; name: string; label: string; value?: string; text: string; accent?: string; words?: number; long?: boolean;
}) {
  const shown = value?.trim() || text;
  return (
    <EditableElement targetId={id} componentKey={section} elementKey={name} label={label} type={long ? "textarea" : "text"} defaultValue={shown} inline>
      {(edited) => (accent ? <Accent text={String(edited || shown)} className={accent} words={words} /> : <>{edited || shown}</>)}
    </EditableElement>
  );
}

/** A section with nothing to show stays off the website. The builder says why, so it can still be selected. */
export function EmptySection({ children }: { children: React.ReactNode }) {
  const { isEditorMode, isPreviewMode } = useEditableContent();
  if (!isEditorMode || isPreviewMode) return null;
  return <section className="bg-gray-50 dark:bg-gray-950 py-12 px-6 text-center text-sm text-gray-500 dark:text-gray-400">{children}</section>;
}
