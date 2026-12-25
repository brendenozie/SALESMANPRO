'use client';

import React from 'react';
import Link from 'next/link';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import type { CourseFilter, PublicCourse } from '@/lib/lms/publicCourses';
import { COURSE_LEVELS } from '@/lib/lms/courseInfo';
import { count, money, Rating } from './academy';

const FIELD = 'w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white';

export function CourseCard({ course, currency }: { course: PublicCourse; currency: string }) {
  const { buildUrl } = useEditableContent();
  return (
    <Link href={buildUrl(`/courses/products/${course.id}`)} className="group flex h-full flex-col overflow-hidden rounded-[2rem] border border-slate-100 bg-white shadow-sm transition-shadow hover:shadow-xl dark:border-slate-800 dark:bg-slate-900">
      <div className="relative h-48 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {course.imageUrl ? <img src={course.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" /> : <span aria-hidden className="flex h-full items-center justify-center font-serif text-6xl font-bold text-slate-300 dark:text-slate-600">{course.title.charAt(0)}</span>}
        {course.level && <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-slate-900">{course.level}</span>}
      </div>
      <div className="flex flex-grow flex-col p-6">
        <h2 className="font-serif text-xl font-bold text-slate-900 dark:text-white">{course.title}</h2>
        {course.instructors[0] && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{course.instructors.map((i) => i.name).join(', ')}</p>}
        <p className="mt-3 line-clamp-2 text-sm text-slate-500 dark:text-slate-300">{course.description}</p>
        <p className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
          {course.lessonsCount > 0 && <span>{count(course.lessonsCount, 'lesson')}</span>}
          {course.duration && <span>{course.duration}</span>}
          <Rating course={course} />
        </p>
        <p className="mt-auto pt-5 text-lg font-bold text-slate-900 dark:text-white">{money(currency, course.price)}</p>
      </div>
    </Link>
  );
}

/** The course list with search, filters and pages. The form works without JavaScript and every result has its own address. */
export default function Catalogue({ courses, filter, page, pages, total, categories, currency }: {
  courses: PublicCourse[]; filter: CourseFilter; page: number; pages: number; total: number; categories: Array<{ id: string; name: string }>; currency: string;
}) {
  const { buildUrl } = useEditableContent();
  const { storeFormData } = useStoreContext() || {};
  const primary = (storeFormData as any)?.themeSettings?.primaryColor || '#1e3a8a';
  const filtered = Boolean(filter.search || filter.category || filter.level || filter.price || filter.ids);
  const pageUrl = (n: number) => buildUrl('/courses/products', Object.fromEntries(Object.entries({ ...filter, page: n > 1 ? String(n) : '' }).filter(([, v]) => v)) as Record<string, string>);
  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-24 pt-32 text-slate-900 dark:bg-slate-950 dark:text-white sm:px-6">
      <div className="mx-auto max-w-7xl">
        <EditableElement targetId="courses.catalogue.title" label="Page title" defaultValue="All Courses">{(v) => <h1 className="font-serif text-4xl font-bold sm:text-6xl">{v}</h1>}</EditableElement>
        <EditableElement targetId="courses.catalogue.intro" label="Page introduction" type="textarea" defaultValue="Open a course to see every lesson in it before you enrol.">{(v) => <p className="mt-4 max-w-2xl text-slate-600 dark:text-slate-300">{v}</p>}</EditableElement>

        <form method="get" className="mt-10 grid gap-3 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-6">
          <label className="relative sm:col-span-2">
            <span className="sr-only">Search courses</span>
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input name="search" type="search" defaultValue={filter.search} placeholder="Search courses or instructors" className={`${FIELD} pl-9`} />
          </label>
          {categories.length > 0 && (
            <select name="category" aria-label="Category" defaultValue={filter.category || ''} className={FIELD}><option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          )}
          <select name="level" aria-label="Level" defaultValue={filter.level || ''} className={FIELD}><option value="">Any level</option>{COURSE_LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
          <select name="price" aria-label="Price" defaultValue={filter.price || ''} className={FIELD}><option value="">Any price</option><option value="free">Free</option><option value="paid">Paid</option></select>
          <select name="sort" aria-label="Sort by" defaultValue={filter.sort || ''} className={FIELD}><option value="">Newest</option><option value="popular">Most learners</option><option value="rating">Best rated</option><option value="priceAsc">Price: low to high</option><option value="priceDesc">Price: high to low</option></select>
          <button type="submit" className="rounded-xl px-5 py-2.5 text-sm font-bold text-white" style={{ backgroundColor: primary }}>Show courses</button>
        </form>

        <p className="mt-6 text-sm text-slate-500 dark:text-slate-400" role="status">
          {count(total, 'course')}{filtered && <> found. <Link href={buildUrl('/courses/products')} className="font-semibold underline">Clear filters</Link></>}
        </p>

        {courses.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-slate-300 p-12 text-center text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {filtered ? 'No course matches. Try fewer filters.' : 'New courses are being prepared. Please check back soon.'}
          </div>
        ) : (
          <div className="mt-6 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">{courses.map((c) => <CourseCard key={c.id} course={c} currency={currency} />)}</div>
        )}

        {pages > 1 && (
          <nav aria-label="Pages" className="mt-12 flex flex-wrap items-center justify-center gap-2 text-sm font-semibold">
            {page > 1 && <Link href={pageUrl(page - 1)} className="rounded-lg border border-slate-200 px-4 py-2 dark:border-slate-700">Previous</Link>}
            <span className="px-3 text-slate-500 dark:text-slate-400">Page {page} of {pages}</span>
            {page < pages && <Link href={pageUrl(page + 1)} className="rounded-lg border border-slate-200 px-4 py-2 dark:border-slate-700">Next</Link>}
          </nav>
        )}
      </div>
    </main>
  );
}
