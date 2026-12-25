// app/admin/[slug]/inquiries/page.tsx
import React from 'react';
import { ChatBubbleLeftRightIcon } from '@heroicons/react/24/outline';
import prisma from '@/server/db/prismadb';
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from '@/lib/rbac/adminPageGuard';
import { resolveVerticalTaxonomy } from '@/lib/vertical-dashboard-resolver';
import { isVehicleBusiness } from '@/lib/automotive/business';
import { isSchoolBusiness } from '@/lib/lms/courseBusiness';
import { loadTeam } from '@/lib/automotive/adminPages';
import { leadPageScope } from '@/lib/properties/pageAccess';
import InquiriesClientPage, { type Inquiry } from '../properties-inquiries/InquiriesClientPage';
import InquiriesClient from './InquiriesClient';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function InquiriesPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  // Safely resolve the exact same identifier used in AdminStoreLayout
  const identifier = slug || session?.user?.id || '';

  // Retrieve the memoized company data
  const company = await findCompanyCached(identifier, 'page');

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, 'inquiries');

  if (isSchoolBusiness(company)) {
    const scope = await leadPageScope(session?.user, company.id, 'inquiry');
    const [rows, staff] = await Promise.all([
      prisma.inquiry.findMany({ where: { companyId: company.id, ...scope.where }, orderBy: { receivedAt: 'desc' }, take: 300 }),
      loadTeam(company.id),
    ]);
    return (
      <div className="p-4 sm:p-6 lg:p-8 bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-100">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
          <ChatBubbleLeftRightIcon className="h-8 w-8 text-indigo-600 dark:text-indigo-400" /> Enquiries &amp; Applications
        </h1>
        <p className="mt-2 mb-8 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
          Questions and applications for a place from your website. Reply, assign them, and enrol a child straight from the application.
        </p>
        <InquiriesClientPage
          school slug={slug} companyId={company.id} agents={staff} canAssign={!scope.ownOnly}
          initialInquiries={JSON.parse(JSON.stringify(rows)) as Inquiry[]} isInitialLoadSuccessful serverLoadError={null}
        />
      </div>
    );
  }

  if (isVehicleBusiness(company)) {
    const scope = await leadPageScope(session?.user, company.id, 'inquiry');
    const [rows, agents] = await Promise.all([
      prisma.inquiry.findMany({ where: { companyId: company.id, ...scope.where }, orderBy: { receivedAt: 'desc' }, take: 300 }),
      loadTeam(company.id),
    ]);
    return (
      <div className="p-4 sm:p-6 lg:p-8 bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-100">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
          <ChatBubbleLeftRightIcon className="h-8 w-8 text-indigo-600 dark:text-indigo-400" /> Enquiries
        </h1>
        <p className="mt-2 mb-8 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
          Questions, quote, trade-in and financing requests from your website and Ghuba. Assign them, reply, plan a follow-up, or start a test drive or deal.
        </p>
        <InquiriesClientPage
          vehicles slug={slug} companyId={company.id} agents={agents} canAssign={!scope.ownOnly}
          initialInquiries={JSON.parse(JSON.stringify(rows)) as Inquiry[]} isInitialLoadSuccessful serverLoadError={null}
        />
      </div>
    );
  }

  const taxonomy = resolveVerticalTaxonomy(company, slug, (session?.user as any)?.role || '');

  return <InquiriesClient companyId={company.id} verticalKey={taxonomy.verticalKey} />;
}
