import PromotionsClient, { Promotion } from "./PromotionsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export default async function PromotionsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-sm text-gray-500">Company not found</div>;
  }
  await requireAdminPage(company, "promotions");

  const companyId = company.id;
  const now = new Date();
  let promotionsData: Promotion[] = [];

  try {
    const rawPromotions = await prisma.promotion.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    promotionsData = rawPromotions.map((p) => {
      const startsAt = p.startsAt ? new Date(p.startsAt) : now;
      const endsAt = p.endsAt ? new Date(p.endsAt) : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      const status: Promotion["status"] =
        endsAt < now ? "expired" : startsAt > now ? "scheduled" : "active";

      return {
        id: p.id,
        title: p.title,
        type: p.badgeText?.toLowerCase().includes("flash")
          ? "Flash Sale"
          : p.badgeText?.toLowerCase().includes("season")
          ? "Seasonal"
          : "Discount",
        discountValue: p.price || p.badgeText || p.code || "Promo",
        startDate: startsAt.toISOString(),
        endDate: endsAt.toISOString(),
        status,
        targetProductCount: 0,
      };
    });
  } catch (error) {
    console.error("Failed to fetch promotions:", error);
  }

  return (
    <PromotionsClient
      initialPromotions={promotionsData}
      companyId={companyId}
      slug={slug || company.slug}
      category={company.category || null}
      variant={company.variant || null}
    />
  );
}
