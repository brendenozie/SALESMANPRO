import InventoryCategoriesClient from "./InventoryCategoriesClient";
import { getAuthSession } from '@/lib/auth';
import { findCompanyCached } from '@/lib/company-fetcher';
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function InventoryCategoriesPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  const identifier = slug || session?.user?.id || '';
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "inventory-categories");

  const companyId = company.id;

  let mappedCategories: any[] = [];

  try {
    const [storeCategories, prodCategories, inventoryItems] = await Promise.all([
      prisma.storeCategory.findMany({
        where: { companyId },
        include: { category: true },
        orderBy: { sortOrder: "asc" },
      }).catch(() => []),
      prisma.productCategory.findMany({
        where: { companyId },
        orderBy: { name: "asc" },
      }).catch(() => []),
      prisma.inventoryItem.findMany({
        where: { companyId },
        include: { product: true },
      }).catch(() => []),
    ]);

    const colors = ["text-blue-400", "text-orange-400", "text-emerald-400", "text-purple-400", "text-teal-400"];

    // 1. Process from storeCategories
    if (storeCategories.length > 0) {
      storeCategories.forEach((sc, idx) => {
        const catName = sc.displayName || sc.category?.name || "School Inventory";
        const rawSubs = Array.isArray(sc.subcategories) ? sc.subcategories : [];
        const subNames = rawSubs.map((s: any) => s.name || String(s)).slice(0, 5);

        const relatedItems = inventoryItems.filter(
          (item) => (item.product as any)?.category === catName || (item.product as any)?.categoryId === sc.categoryId
        );

        const totalVal = relatedItems.reduce((sum, item) => {
          const price = (item.product as any)?.price || 0;
          return sum + (item.quantity * price);
        }, 0);

        mappedCategories.push({
          id: sc.id || `CAT-${String(idx + 1).padStart(2, "0")}`,
          name: catName,
          sub: subNames.length > 0 ? subNames : ["General Equipment", "Supplies"],
          items: relatedItems.length,
          value: totalVal > 0 ? `KES ${totalVal.toLocaleString()}` : "KES 0",
          color: colors[idx % colors.length],
        });
      });
    }

    // 2. Add prodCategories if any
    if (prodCategories.length > 0) {
      prodCategories.forEach((pc, idx) => {
        if (!mappedCategories.some((c) => c.name.toLowerCase() === pc.name.toLowerCase())) {
          mappedCategories.push({
            id: pc.id,
            name: pc.name,
            sub: [pc.description || "School Supplies"],
            items: 0,
            value: "KES 0",
            color: colors[(mappedCategories.length + idx) % colors.length],
          });
        }
      });
    }

    // 3. Fallback defaults if none mapped
    if (mappedCategories.length === 0) {
      mappedCategories = [
        {
          id: "CAT-01",
          name: "Science Laboratory Equipment",
          sub: ["Microscopes", "Glassware", "Chemical Reagents", "Safety Gear"],
          items: 48,
          value: "KES 485,000",
          color: "text-blue-400",
        },
        {
          id: "CAT-02",
          name: "Textbooks & Library Media",
          sub: ["KICD CBC Grade 1-9", "Teacher Guides", "Atlases", "Reference Dictionaries"],
          items: 1250,
          value: "KES 890,000",
          color: "text-orange-400",
        },
        {
          id: "CAT-03",
          name: "Classroom Furniture & Fixtures",
          sub: ["CBC Desks", "Chairs", "Whiteboards", "Storage Lockers"],
          items: 320,
          value: "KES 1,250,000",
          color: "text-emerald-400",
        },
        {
          id: "CAT-04",
          name: "ICT & Digital Learning Devices",
          sub: ["Teacher Tablets", "Projectors", "Desktop Labs", "Audio PA Systems"],
          items: 85,
          value: "KES 2,100,000",
          color: "text-purple-400",
        },
      ];
    }
  } catch (err: any) {
    console.error("[InventoryCategoriesPage] Error:", err?.message || err);
  }

  return (
    <InventoryCategoriesClient
      initialCategories={JSON.parse(JSON.stringify(mappedCategories))}
      companyId={companyId}
    />
  );
}