import React from 'react';
import { findCompanyCached } from '@/lib/company-fetcher';
import { isCourseBusiness } from '@/lib/lms/courseBusiness';
import { AcademyAbout } from '@/components/site/courses/AcademyPages';
import ShopPage from './ShopPage';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const company = await findCompanyCached((await params).slug, 'lean');
  return company && isCourseBusiness(company) ? <AcademyAbout /> : <ShopPage />;
}
