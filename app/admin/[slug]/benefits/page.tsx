import React from "react";
import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { MerchantBenefitsDashboard, type BenefitCatalogItem } from "@/components/benefits/MerchantBenefitsDashboard";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";

export default async function AdminBenefitsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await getAuthSession();
  if (!session?.user) {
    redirect(`/signin?callbackUrl=/admin/${slug}/benefits`);
  }

  const company = await prisma.company.findUnique({
    where: { slug },
    select: { userId: true, id: true, name: true, category: true, currency: true },
  });
  if (!company) {
    redirect("/dashboards");
  }
  await requireAdminPage(company, "benefits");

  const scope = await resolveAuthorizedCompany(session.user as any, company.id);
  if (!scope.authorized) {
    redirect("/unauthorized");
  }

  // Load ALL store-specific items (matching /services & /packages — no restrictive status filter)
  const [listings, packages, standaloneServices, products, courses] = await Promise.all([
    prisma.marketplaceListings.findMany({
      where: { companyId: company.id },
      select: { id: true, name: true, itemType: true, finalPrice: true, sellingPrice: true, productId: true, status: true },
      orderBy: { name: "asc" },
      take: 400,
    }),
    prisma.storePackage.findMany({
      where: { companyId: company.id, status: { not: "ARCHIVED" } },
      select: { id: true, name: true, marketplaceListingId: true, basePrice: true, packageType: true },
      orderBy: { name: "asc" },
      take: 150,
    }),
    prisma.service.findMany({
      where: { companyId: company.id },
      select: { id: true, name: true, price: true },
      orderBy: { name: "asc" },
      take: 150,
    }),
    prisma.product.findMany({
      where: { companyId: company.id, active: true },
      select: { id: true, name: true, finalPrice: true, sellingPrice: true },
      orderBy: { name: "asc" },
      take: 250,
    }),
    prisma.course.findMany({
      where: { companyId: company.id },
      select: { id: true, title: true, price: true },
      orderBy: { title: "asc" },
      take: 150,
    }).catch(() => []),
  ]);

  const seenListingIds = new Set<string>();
  const linkedProductIds = new Set<string>();
  const catalogItems: BenefitCatalogItem[] = [];

  for (const pkg of packages) {
    const targetId = pkg.marketplaceListingId || pkg.id;
    if (pkg.marketplaceListingId) seenListingIds.add(pkg.marketplaceListingId);
    catalogItems.push({
      id: targetId,
      name: pkg.name,
      kind: "PACKAGE",
      price: Number(pkg.basePrice || 0),
      targetField: "eligibleListingIds",
    });
  }

  for (const ml of listings) {
    if (seenListingIds.has(ml.id) || ml.status === "REJECTED") continue;
    if (ml.productId) linkedProductIds.add(ml.productId);
    const normType = String(ml.itemType || "PRODUCT").toUpperCase();
    if (normType === "PACKAGE") continue;
    catalogItems.push({
      id: ml.id,
      name: ml.name,
      kind: normType === "SERVICE" ? "SERVICE" : "PRODUCT",
      price: Number(ml.finalPrice ?? ml.sellingPrice ?? 0),
      targetField: "eligibleListingIds",
    });
  }

  for (const svc of standaloneServices) {
    catalogItems.push({
      id: svc.id,
      name: svc.name,
      kind: "SERVICE",
      price: Number(svc.price || 0),
      targetField: "eligibleListingIds",
    });
  }

  for (const prod of products) {
    if (linkedProductIds.has(prod.id)) continue;
    catalogItems.push({
      id: prod.id,
      name: prod.name,
      kind: "PRODUCT",
      price: Number(prod.finalPrice ?? prod.sellingPrice ?? 0),
      targetField: "eligibleListingIds",
    });
  }

  for (const c of courses as any[]) {
    catalogItems.push({
      id: c.id,
      name: c.title || "Course",
      kind: "COURSE",
      price: Number(c.price || 0),
      targetField: "eligibleCourseIds",
    });
  }

  return (
    <MerchantBenefitsDashboard
      slug={slug}
      companyId={company.id}
      companyName={company.name}
      storeCategory={company.category || undefined}
      currency={company.currency || "KES"}
      catalogItems={catalogItems}
    />
  );
}
