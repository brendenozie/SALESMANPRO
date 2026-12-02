import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import PackageDetailClient from "@/components/site/packages/PackageDetailClient";

export default async function StorePackageDetailPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  const company = await prisma.company.findUnique({
    where: { slug },
    select: { id: true, name: true, slug: true, currency: true },
  });

  if (!company) {
    return <div className="p-12 text-center">Store not found.</div>;
  }

  const pkg = await prisma.storePackage.findFirst({
    where: {
      companyId: company.id,
      isPublished: true,
      status: { in: ["ACTIVE", "FEATURED"] },
      ...(isValidObjectId(id) ? { OR: [{ id }, { marketplaceListingId: id }] } : { slug: id }),
    },
    include: {
      tiers: { orderBy: { sortOrder: "asc" } },
      components: { orderBy: { sortOrder: "asc" } },
      addons: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
    },
  });

  if (!pkg) {
    return <div className="p-12 text-center">Package not found or no longer available.</div>;
  }

  return (
    <PackageDetailClient
      slug={slug}
      pkg={JSON.parse(JSON.stringify(pkg))}
      store={{
        id: company.id,
        name: company.name,
        slug: company.slug,
        currency: company.currency || "KES",
      }}
    />
  );
}
