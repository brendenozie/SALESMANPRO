import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { ensureDefaultCapacityPackages } from "@/lib/marketplace/listingCapacityService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    let packages = await (prisma as any).listingCapacityPackage.findMany({
      where: { isActive: true },
      take: 50,
      orderBy: { sortOrder: "asc" },
    });

    if (!packages || packages.length === 0) {
      await ensureDefaultCapacityPackages();
      packages = await (prisma as any).listingCapacityPackage.findMany({
        where: { isActive: true },
      take: 50,
        orderBy: { sortOrder: "asc" },
      });
    }

    return NextResponse.json({
      success: true,
      packages,
    });
  } catch (error: any) {
    console.error("Error fetching capacity packages:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to fetch capacity packages" },
      { status: 500 }
    );
  }
}

