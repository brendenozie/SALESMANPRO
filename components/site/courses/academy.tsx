'use client';

/**
 * components/site/courses/academy.tsx
 *
 * What the three course themes share when the store is an online academy. Schools use the same themes and get `null`
 * from `useAcademy`, so their pages stay as they are.
 */
import React from 'react';
import { useRouter } from 'next/navigation';
import { useEditableContent } from '@/contexts/EditableContentContext';
import type { PublicCourse } from '@/lib/lms/publicCourses';

export { EmptySection } from '@/components/site/layouts/PropertyManagementLayout/sectionText';
export { goToSignIn } from '@/components/site/fitness/ui';

export const money = (currency: string | null | undefined, amount: number) => (amount > 0 ? `${currency || 'KES'} ${Number(amount).toLocaleString('en-US')}` : 'Free');
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** A business's own colour, used for words and icons. In dark mode it becomes a light tint of itself, so a dark brand colour stays readable. */
export const BRAND_TEXT = 'dark:!text-[color:color-mix(in_srgb,var(--brand)_45%,white)]';
export const brandText = (color: string) => ({ color, '--brand': color }) as React.CSSProperties;

export function useAcademy(store: any) {
  const router = useRouter();
  const { buildUrl, isEditorMode, isPreviewMode } = useEditableContent();
  if (!store?.isCourseBusiness) return null;
  const courses: PublicCourse[] = Array.isArray(store.courses) ? store.courses : [];
  const teachers = new Set(courses.flatMap((c) => (c.instructors || []).map((i) => i.name)));
  const sum = (key: 'learners' | 'lessonsCount') => courses.reduce((total, c) => total + Number(c[key] || 0), 0);
  // Counted from the academy's own records. A figure of zero is left out rather than shown.
  const figures = [
    { label: 'Courses', value: courses.length }, { label: 'Lessons', value: sum('lessonsCount') },
    { label: 'Enrolments', value: sum('learners') }, { label: 'Instructors', value: teachers.size },
  ].filter((f) => f.value > 0).map((f) => ({ label: f.label, value: f.value.toLocaleString('en-US') }));
  const url = (path: string) => buildUrl(path);
  return {
    courses, figures, url,
    currency: store.currency || 'KES',
    courseUrl: (id: string) => url(`/courses/products/${id}`),
    catalogueUrl: url('/courses/products'),
    /** Buttons do nothing while the page is being edited, so they can be selected. */
    go: (path: string) => { if (!isEditorMode || isPreviewMode) router.push(url(path)); },
  };
}
export type Academy = NonNullable<ReturnType<typeof useAcademy>>;

/** Stars from real reviews, or nothing. */
export function Rating({ course, className = '' }: { course: { rating: number; reviewCount: number }; className?: string }) {
  if (!course.reviewCount) return null;
  return <span className={className} aria-label={`${course.rating.toFixed(1)} out of 5`}>★ {course.rating.toFixed(1)} ({course.reviewCount})</span>;
}
