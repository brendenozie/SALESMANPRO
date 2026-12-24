import LibraryInventoryClient from "./LibraryInventoryClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

export default async function LibraryInventoryPage({ params }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const slug = resolvedParams?.slug;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "library-inventory");

  const companyId = company.id;

  let raw: any[] = [];
  try {
    raw = await prisma.libraryBook.findMany({
      where: { companyId },
      include: { category: true },
      orderBy: { title: "asc" },
    });
  } catch (err: any) {
    console.error("[LibraryInventoryPage] Query error:", err?.message || err);
    try {
      raw = await prisma.libraryBook.findMany({
        where: { companyId },
        orderBy: { title: "asc" },
      });
    } catch (fallbackErr: any) {
      console.error("[LibraryInventoryPage] Total query error:", fallbackErr);
      raw = [];
    }
  }

  const initialItems = (raw || []).map((b) => ({
    id: b.id,
    title: b.title,
    author: b.author,
    isbn: b.isbn || "N/A",
    category: b.category?.name || "Uncategorized",
    shelfLocation: b.shelfLocation || b.location || "Unassigned",
    status: b.status,
    integrity: b.integrity ?? 100,
    condition: b.condition || "Good",
    lastAudit: b.lastAudit ? new Date(b.lastAudit).toLocaleDateString() : new Date().toLocaleDateString(),
  }));

  return <LibraryInventoryClient initialItems={JSON.parse(JSON.stringify(initialItems))} schoolId={companyId} />;
}
