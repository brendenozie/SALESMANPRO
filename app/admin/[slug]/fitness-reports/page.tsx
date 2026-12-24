// app/reports/page.tsx
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getFitnessReportData } from '@/server/services/fitnessService';
import { sumIncome } from '@/lib/fitness/reports';
import ReportsClient from './ReportsClient';

interface PageProps {
  params: Promise<{ slug?: string }>;
  searchParams: Promise<{ period?: string }>;
}

const PERIODS = ['last7days', 'last30days', 'lastyear', 'alltime'];

export default async function ReportsPage({ params, searchParams }: PageProps) {
  const asked = (await searchParams)?.period || '';
  const resolvedParams = await params;
  const slug = resolvedParams?.slug || '';

  const session = await getAuthSession();

  // 1. Safely resolve the exact same identifier used in AdminStoreLayout
  const identifier = slug || session?.user?.id || '';

  // 2. Retrieve the memoized company data (no extra DB cost)
  const company = await findCompanyCached(identifier, 'page');

  if (!company) {
    return (
      <div className="p-8 text-center text-slate-500 dark:text-gray-400 font-semibold bg-slate-50 dark:bg-zinc-950 min-h-screen">
        Company not found
      </div>
    );
  }
  await requireAdminPage(company, "fitness-reports");

  // 3. Fetch real authoritative reports directly from MongoDB via Prisma
  const { income, ...figures } = await getFitnessReportData(company.id, PERIODS.includes(asked) ? asked : 'last30days');
  const reports = {
    ...figures,
    currency: company.currency || 'KES',
    revenueBySource: (['memberships', 'sessions', 'orders'] as const).map((name) => ({ name, value: sumIncome(income.filter((x) => x.source === name)) })),
  };

  // Pass pre-fetched data directly to the Client Component
  return <ReportsClient reports={reports} />;
}