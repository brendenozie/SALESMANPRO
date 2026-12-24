import CategoryManagerClient from "./CategoryManagerClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

export default async function LibrarySuppliersCategoryPage({ params }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const slug = resolvedParams?.slug;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "library-suppliers-categories");

  const companyId = company.id;

  let categoriesRaw: any[] = [];
  try {
    categoriesRaw = await prisma.librarySupplierCategory.findMany({
      where: { companyId },
      orderBy: { name: "asc" },
    });
  } catch (err: any) {
    console.error("[LibrarySuppliersCategoryPage] Query error:", err?.message || err);
    categoriesRaw = [];
  }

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
    <CategoryManagerClient 
      initialCategories={JSON.parse(JSON.stringify(initialCategories))} 
      schoolId={companyId} 
    />
  );
}
