// app/admin/[adminSlug]/ebooks/page.tsx
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import EbooksClient from './EbooksClient';
import DigitalAssetsManagerPanel from '@/components/admin/DigitalAssetsManagerPanel';
import ComplimentaryAccessPanel from '@/components/admin/ComplimentaryAccessPanel';

interface EbookManagementPageProps {
  params: Promise<{ adminSlug?: string; slug?: string }>;
}

export default async function EbookManagementPage({ params }: EbookManagementPageProps) {
  const resolvedParams = await params;
  const slug = resolvedParams.adminSlug || resolvedParams.slug || '';

  const session = await getAuthSession();

  // Safely resolve the exact same identifier used in AdminStoreLayout
  const identifier = slug || session?.user?.id || '';

  // Retrieve the memoized company data (no extra DB cost)
  const company = await findCompanyCached(identifier, 'page');

  if (!company) {
    return (
      <div className="p-8 text-center text-gray-600 font-semibold">
        Company not found
      </div>
    );
  }

  // Pass companyId down to both the private DigitalProductAsset uploader and legacy EbooksClient
  return (
    <div className="space-y-6">
      <DigitalAssetsManagerPanel companyId={company.id} />
      <ComplimentaryAccessPanel companyId={company.id} />
      <EbooksClient companyId={company.id} />
    </div>
  );
}