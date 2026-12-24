import PerformanceReviewsClient from "./PerformanceReviewsClient";
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PerformanceReviewsSSRPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || '';
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "staff-performance-reviews");

  const companyId = company.id;

  // Fetch available staff members for the review modal
  let staffList: Array<{ id: string; name: string; email: string; role: string }> = [];
  try {
    const users = await prisma.user.findMany({
      where: { companyId },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: "asc" },
    });
    staffList = users.map((u) => ({
      id: u.id,
      name: u.name || u.email || "Staff Member",
      email: u.email || "",
      role: u.role,
    }));
  } catch (err) {
    console.error("[PerformanceReviewsSSRPage] staff query error", err);
  }

  return (
    <PerformanceReviewsClient 
      companyId={companyId} 
      staffList={staffList} 
      reviewerId={session?.user?.id}
    />
  );
}