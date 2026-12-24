import MaintenanceClient from "./MaintenanceClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

export default async function LibraryMaintenancePage({ params }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const slug = resolvedParams?.slug;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "library-maintenance");

  const companyId = company.id;

  let raw: any[] = [];
  try {
    raw = await prisma.libraryBook.findMany({
      where: { companyId },
      include: { category: true },
      orderBy: { updatedAt: "desc" },
    });
  } catch (err: any) {
    console.error("[LibraryMaintenancePage] Query error:", err?.message || err);
    try {
      raw = await prisma.libraryBook.findMany({
        where: { companyId },
        orderBy: { updatedAt: "desc" },
      });
    } catch (fallbackErr: any) {
      console.error("[LibraryMaintenancePage] Total query error:", fallbackErr);
      raw = [];
    }
  }

  const initialBooks = (raw || []).map((b) => ({
    id: b.id,
    title: b.title,
    author: b.author,
    isbn: b.isbn || "N/A",
    shelfLocation: b.shelfLocation || b.location || "Unassigned",
    integrity: b.integrity ?? 100,
    condition: b.condition || "Good",
    status: b.status,
    lastAudit: b.lastAudit ? new Date(b.lastAudit).toLocaleDateString() : new Date().toLocaleDateString(),
  }));

  return <MaintenanceClient schoolId={companyId} initialBooks={JSON.parse(JSON.stringify(initialBooks))} />;
}
