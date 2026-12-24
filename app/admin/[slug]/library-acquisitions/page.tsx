import LibraryAcquisitionsClient from "./LibraryAcquisitionsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

export default async function LibraryAcquisitionsPage({ params }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const slug = resolvedParams?.slug;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "library-acquisitions");

  const companyId = company.id;

  let raw: any[] = [];
  try {
    raw = await prisma.libraryAcquisition.findMany({
      where: { companyId },
      orderBy: { updatedAt: "desc" },
    });
  } catch (err: any) {
    console.error("[LibraryAcquisitionsPage] Query error:", err?.message || err);
    raw = [];
  }

  const initialOrders = (raw || []).map((o) => ({
    id: o.id,
    title: o.title,
    qty: o.qty,
    cost: o.cost,
    status: o.status,
    vendor: o.vendor,
    date: o.updatedAt ? new Date(o.updatedAt).toLocaleDateString() : new Date().toLocaleDateString(),
  }));

  return <LibraryAcquisitionsClient initialOrders={JSON.parse(JSON.stringify(initialOrders))} schoolId={companyId} />;
}
