import React from 'react';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { usesLms } from '@/lib/lms/access';
import { getCoursePlayerData } from '@/lib/lms/lmsService';
import { blogLinkPrefix } from '@/lib/blog/links';
import CoursePlayerClient from '@/app/admin/[slug]/learn/[courseId]/CoursePlayerClient';
import SignInFirst from '@/components/site/courses/SignInFirst';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/** The course player for learners. The admin has the same player for the academy's own people. */
export default async function LearnPage({ params, searchParams }: { params: Promise<{ slug: string; courseId: string }>; searchParams: Promise<{ lessonId?: string }> }) {
  const [{ slug, courseId }, { lessonId }] = await Promise.all([params, searchParams]);
  const company = await findCompanyCached(slug, 'page');
  if (!company || !(await usesLms(company.id))) notFound();
  const user = (await getAuthSession())?.user as any;
  if (!user?.id) return <SignInFirst message="Sign in to open your course." />;
  const data = await getCoursePlayerData(company.id, courseId, user);
  if (!data) notFound();
  const base = blogLinkPrefix((await headers()).get('x-requested-host') || (await headers()).get('host'), company.slug);
  return (
    <div className="pt-28">
      <CoursePlayerClient
        slug={company.slug} companyId={company.id} recipientName={user.name || user.email || 'Learner'} initialLessonId={lessonId || data.lastAccessedLessonId || undefined}
        homeHref={`${base}/courses/profile`} certificatesHref={`${base}/courses/profile?tab=certificates`} courseHref={`${base}/courses/products/${courseId}`} data={data}
      />
    </div>
  );
}
