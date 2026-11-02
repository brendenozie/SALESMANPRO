import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { ensureDefaultCapacityPackages } from "@/lib/marketplace/listingCapacityService";

export const dynamic = "force-dynamic";

function isAuthorizedSuperadmin(user: any): boolean {
  if (!user) return false;
  return (
    user.role === "SUPER_ADMIN" ||
    user.role === "ADMIN" ||
    user.role === "admin" ||
    user.email === process.env.ADMIN_EMAIL
  );
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    if (!isAuthorizedSuperadmin(user)) {
      return NextResponse.json({ error: "Superadmin access required" }, { status: 403 });
    }

    let packages = await (prisma as any).listingCapacityPackage.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        _count: {
          select: { purchases: true },
        },
      },
    });

    if (!packages || packages.length === 0) {
      await ensureDefaultCapacityPackages();
      packages = await (prisma as any).listingCapacityPackage.findMany({
        orderBy: { sortOrder: "asc" },
        include: {
          _count: {
            select: { purchases: true },
          },
        },
      });
    }

    return NextResponse.json({ success: true, packages });
  } catch (error: any) {
    console.error("Error in superadmin GET capacity packages:", error);
    return NextResponse.json({ error: error?.message || "Failed to load packages" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    if (!isAuthorizedSuperadmin(user)) {
      return NextResponse.json({ error: "Superadmin access required" }, { status: 403 });
    }

    const body = await req.json();
    const { name, listingSlots, price, currency = "KES", description, features = [], isPromotional = false, promoPrice, isActive = true, sortOrder = 0 } = body;

    if (!name || !listingSlots || price == null) {
      return NextResponse.json({ error: "Name, listingSlots, and price are required" }, { status: 400 });
    }

    const slug = name
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "");

    const newPackage = await (prisma as any).listingCapacityPackage.create({
      data: {
        name,
        slug: `${slug}-${Date.now().toString(36)}`,
        listingSlots: Number(listingSlots),
        price: Number(price),
        currency,
        description,
        features: Array.isArray(features) ? features : [],
        isPromotional: Boolean(isPromotional),
        promoPrice: promoPrice != null ? Number(promoPrice) : null,
        isActive: Boolean(isActive),
        sortOrder: Number(sortOrder),
      },
    });

    return NextResponse.json({ success: true, package: newPackage }, { status: 201 });
  } catch (error: any) {
    console.error("Error in superadmin POST capacity package:", error);
    return NextResponse.json({ error: error?.message || "Failed to create package" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    if (!isAuthorizedSuperadmin(user)) {
      return NextResponse.json({ error: "Superadmin access required" }, { status: 403 });
    }

    const body = await req.json();
    const { id, name, listingSlots, price, currency, description, features, isPromotional, promoPrice, isActive, sortOrder } = body;

    if (!id) {
      return NextResponse.json({ error: "Package ID is required" }, { status: 400 });
    }

    const updateData: any = {};
    if (name) updateData.name = name;
    if (listingSlots != null) updateData.listingSlots = Number(listingSlots);
    if (price != null) updateData.price = Number(price);
    if (currency) updateData.currency = currency;
    if (description !== undefined) updateData.description = description;
    if (Array.isArray(features)) updateData.features = features;
    if (typeof isPromotional === "boolean") updateData.isPromotional = isPromotional;
    if (promoPrice !== undefined) updateData.promoPrice = promoPrice != null ? Number(promoPrice) : null;
    if (typeof isActive === "boolean") updateData.isActive = isActive;
    if (sortOrder != null) updateData.sortOrder = Number(sortOrder);

    const updated = await (prisma as any).listingCapacityPackage.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ success: true, package: updated });
  } catch (error: any) {
    console.error("Error in superadmin PATCH capacity package:", error);
    return NextResponse.json({ error: error?.message || "Failed to update package" }, { status: 500 });
  }
}

