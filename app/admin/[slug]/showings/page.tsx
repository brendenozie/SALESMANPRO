// app/admin/[slug]/showings/page.tsx
import React from 'react';
import { CalendarDaysIcon } from '@heroicons/react/24/outline';
import prisma from '@/server/db/prismadb';
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from '@/lib/rbac/adminPageGuard';
import { isVehicleBusiness } from '@/lib/automotive/business';
import { loadCustomers, loadTeam, loadVehicleOptions } from '@/lib/automotive/adminPages';
import { leadPageScope } from '@/lib/properties/pageAccess';
import ShowingsClientPage, { type Showing } from '../properties-showings/ShowingsClientPage';
import ShowingsClient from './ShowingsClient';

interface ShowingsPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function ShowingsPage({ params, searchParams }: ShowingsPageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  // 1. Safely resolve the exact same identifier used across admin layouts
  const identifier = slug || session?.user?.id || '';

  // 2. Retrieve the memoized company data (no extra DB cost)
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-red-500 font-sans">Company not found</div>;
  }
  await requireAdminPage(company, 'showings');
  if (!isVehicleBusiness(company)) return <ShowingsClient companyId={company.id} slug={slug} />;

  const query = await searchParams;
  const scope = await leadPageScope(session?.user, company.id, 'showing');
  const [rows, vehicles, customers, team] = await Promise.all([
    prisma.showing.findMany({ where: { companyId: company.id, ...scope.where }, orderBy: { dateTime: 'desc' }, take: 300 }),
    loadVehicleOptions(company.id), loadCustomers(company.id), loadTeam(company.id),
  ]);
  return (
    <div className="p-4 sm:p-6 lg:p-8 bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-100">
      <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
        <CalendarDaysIcon className="h-8 w-8 text-indigo-600 dark:text-indigo-400" /> Test drives
      </h1>
      <p className="mt-2 mb-4 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
        Customers ask for a time on your website. Confirm it, or change it, and they are told. Reminders go out the day before.
      </p>
      <ShowingsClientPage
        adminSlug={company.id} initialShowings={JSON.parse(JSON.stringify(rows)) as Showing[]} isInitialLoadSuccessful serverLoadError={null}
        allProperties={vehicles} allClients={customers} allAgents={team}
        words={{ listing: 'Vehicle', visit: 'Test drive', allowNewClient: true }}
        draft={query.new === '1' ? { propertyId: query.vehicleId, clientName: query.clientName, clientEmail: query.clientEmail, clientPhone: query.clientPhone } : null}
      />
    </div>
  );
}
