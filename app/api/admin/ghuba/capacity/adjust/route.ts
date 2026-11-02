import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { adjustCapacityManually } from "@/lib/marketplace/listingCapacityService";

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

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    if (!isAuthorizedSuperadmin(user)) {
      return NextResponse.json({ error: "Superadmin access required" }, { status: 403 });
    }

    const body = await req.json();
    const { companyId, slotsDelta, reason, notes } = body;

    if (!companyId || slotsDelta == null || !reason) {
      return NextResponse.json(
        { error: "companyId, slotsDelta, and reason are required." },
        { status: 400 }
      );
    }

    const targetCompany = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, name: true },
    });

    if (!targetCompany) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const result = await adjustCapacityManually({
      companyId,
      adminUserId: user.id || "SUPERADMIN",
      slotsDelta: Number(slotsDelta),
      reason: String(reason).trim(),
      notes: notes ? String(notes).trim() : undefined,
    });

    return NextResponse.json({
      success: true,
      message: `Successfully adjusted capacity by ${slotsDelta > 0 ? `+${slotsDelta}` : slotsDelta} slots for ${targetCompany.name}.`,
      result,
    });
  } catch (error: any) {
    console.error("Error in superadmin manual capacity adjustment:", error);
    return NextResponse.json({ error: error?.message || "Failed to adjust capacity" }, { status: 500 });
  }
}

