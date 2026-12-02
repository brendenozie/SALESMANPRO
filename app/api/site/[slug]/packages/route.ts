import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { listStorePackages, syncCompanyPricingTiersToStorePackages } from "@/lib/packages/packageService";
import { StorePackageType } from "@prisma/client";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await params;
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, name: true, slug: true, currency: true, category: true, pricingTiers: true },
    });
    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const packageType = searchParams.get("packageType") as StorePackageType | null;
    const vertical = searchParams.get("vertical") || undefined;
    const search = searchParams.get("search") || undefined;

    let packages = await listStorePackages(company.id, {
      publishedOnly: true,
      packageType: packageType || undefined,
      vertical,
      search,
    });

    // If store has onboarding/edit pricingTiers not yet synced to StorePackage, auto-sync once
    if (
      packages.length === 0 &&
      !search &&
      !packageType &&
      Array.isArray(company.pricingTiers) &&
      company.pricingTiers.length > 0
    ) {
      await syncCompanyPricingTiersToStorePackages(company.id, company.pricingTiers as any[], {
        currency: company.currency || "KES",
        vertical: company.category || undefined,
      }).catch(() => {});
      packages = await listStorePackages(company.id, { publishedOnly: true, vertical });
    }

    return NextResponse.json({
      success: true,
      data: packages,
      store: { id: company.id, name: company.name, slug: company.slug, currency: company.currency || "KES" },
    });
  } catch (error: any) {
    console.error("[PUBLIC_STORE_PACKAGES_GET_ERROR]", error);
    return NextResponse.json({ success: false, message: "Failed to load packages" }, { status: 500 });
  }
}
