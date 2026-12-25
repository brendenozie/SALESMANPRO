import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from '@/lib/rbac/adminPageGuard';
import { hasPermission, holdsEverything } from '@/lib/rbac';
import { isLogisticsCompany } from '@/lib/logistics/shipmentNotifier';
import StoreDriverDashboard from '@/components/admin/StoreDriverDashboard';
import DeliveriesClient from './DeliveriesClient';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function DeliveriesPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const company = await findCompanyCached(slug || session?.user?.id || '', 'page');

  if (!company) {
    return (
      <div className="flex items-center justify-center min-h-screen text-gray-600 font-medium">
        Company not found
      </div>
    );
  }

  // Drivers work from their own list. It loads only what is assigned to the person signed in.
  const isDriver = (session?.user as any)?.role === 'STORE_DRIVER' && (session?.user as any)?.companyId === company.id;
  if (isDriver) return <StoreDriverDashboard companyId={company.id} currentUserId={session!.user!.id} />;
  const access = await requireAdminPage(company, 'deliveries');
  if (isLogisticsCompany(company as any) && access.accessScope === 'OWN_RECORDS' && !holdsEverything(access) && !hasPermission(access, 'logistics.manage')) {
    return <StoreDriverDashboard companyId={company.id} currentUserId={session!.user!.id} />;
  }

  return <DeliveriesClient companyId={company.id} canManage={hasPermission(access, 'logistics.manage')} currency={(company as any).currency || 'KES'} />;
}
