import React from 'react';
import { redirect } from 'next/navigation';
import { findCompanyCached } from '@/lib/company-fetcher';
import { isCourseBusiness } from '@/lib/lms/courseBusiness';
import { blogLinkPrefix } from '@/lib/blog/links';
import { headers } from 'next/headers';
import ShopPage from './ShopPage';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const company = await findCompanyCached((await params).slug, 'lean');
  if (company && isCourseBusiness(company)) {
    // Courses are paid for one at a time and nothing is shipped.
    const h = await headers();
    redirect(`${blogLinkPrefix(h.get('x-requested-host') || h.get('host'), company.slug)}/courses/profile?tab=payments`);
  }
  return <ShopPage />;
}
