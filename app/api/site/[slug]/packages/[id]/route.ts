import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  try {
    const { slug, id } = await params;
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, name: true, slug: true, currency: true },
    });
    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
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
      return NextResponse.json({ success: false, message: "Package not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: pkg, store: company });
  } catch (error: any) {
    console.error("[PUBLIC_STORE_PACKAGE_DETAIL_ERROR]", error);
    return NextResponse.json({ success: false, message: "Failed to fetch package" }, { status: 500 });
  }
}
