import LibrarySuppliersClient from "./LibrarySuppliersClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

export default async function LibrarySuppliersPage({ params }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const slug = resolvedParams?.slug;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "library-suppliers");

  const companyId = company.id;

  let suppliersRaw: any[] = [];
  let categoriesRaw: any[] = [];

  try {
    const results = await Promise.all([
      prisma.librarySupplier.findMany({
        where: { companyId },
        include: { category: true },
        orderBy: { name: "asc" },
      }).catch((e) => {
        console.error("[LibrarySuppliersPage] suppliers query error:", e);
        return [];
      }),
      prisma.librarySupplierCategory.findMany({
        where: { companyId },
        orderBy: { name: "asc" },
      }).catch((e) => {
        console.error("[LibrarySuppliersPage] categories query error:", e);
        return [];
      }),
    ]);
    suppliersRaw = results[0];
    categoriesRaw = results[1];
  } catch (err: any) {
    console.error("[LibrarySuppliersPage] Overall query error:", err);
  }

  const initialSuppliers = (suppliersRaw || []).map((s) => ({
    id: s.id,
    name: s.name,
    phone: s.phone || "N/A",
    category: s.category?.name || "General",
    contact: s.contactEmail || "",
    leadTime: s.leadTime || "7 Days",
    status: s.status || "Active",
    reliability: s.reliability ?? 100,
  }));

  const initialCategories = (categoriesRaw || []).map((c) => ({
    id: c.id,
    name: c.name,
    phone: "N/A",
    category: c.name,
    contact: "",
    leadTime: "7 Days",
    status: "Active",
    reliability: 100,
  }));

  return (
    <LibrarySuppliersClient
      initialSuppliers={JSON.parse(JSON.stringify(initialSuppliers))}
      initialCategories={JSON.parse(JSON.stringify(initialCategories))}
      schoolId={companyId}
    />
  );
}
