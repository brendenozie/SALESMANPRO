import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { resolveAuthorizedCompany, isValidObjectId } from "@/lib/auth/tenantScope";

const ALLOWED_STATES = new Set(["ACTIVE", "RESERVED", "SOLD", "UNDER_INSPECTION", "ARCHIVED"]);

/**
 * POST /api/admin/automotive/status
 * Controlled vehicle availability lifecycle & handover recording.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const {
      companyId: rawCompanyId,
      listingId,
      targetStatus,
      handover,
    } = body;

    const tenantScope = await resolveAuthorizedCompany(auth.user, rawCompanyId);
    if (!tenantScope.authorized || !tenantScope.companyId) {
      return NextResponse.json(
        { success: false, message: tenantScope.error || "Forbidden" },
        { status: tenantScope.status || 403 }
      );
    }

    if (!listingId || !isValidObjectId(listingId)) {
      return NextResponse.json({ success: false, message: "Valid listingId is required" }, { status: 400 });
    }

    const normalizedStatus = String(targetStatus || "").toUpperCase();
    if (!ALLOWED_STATES.has(normalizedStatus)) {
      return NextResponse.json(
        { success: false, message: `Invalid targetStatus. Allowed: ${Array.from(ALLOWED_STATES).join(", ")}` },
        { status: 400 }
      );
    }

    const existing = await prisma.marketplaceListings.findFirst({
      where: { id: listingId, companyId: tenantScope.companyId },
      select: { id: true, name: true, status: true, fulfillmentStatus: true, isAvailable: true },
    });

    if (!existing) {
      return NextResponse.json({ success: false, message: "Vehicle listing not found" }, { status: 404 });
    }

    const isAvailable = normalizedStatus === "ACTIVE";
    const fulfillmentStatus =
      normalizedStatus === "RESERVED"
        ? "RESERVED"
        : normalizedStatus === "SOLD"
          ? "SOLD"
          : normalizedStatus === "UNDER_INSPECTION"
            ? "UNDER_INSPECTION"
            : null;

    const updated = await prisma.marketplaceListings.update({
      where: { id: existing.id },
      data: {
        status: normalizedStatus === "ARCHIVED" ? "ARCHIVED" : "ACTIVE",
        fulfillmentStatus,
        isAvailable,
      },
      select: {
        id: true,
        name: true,
        status: true,
        fulfillmentStatus: true,
        isAvailable: true,
      },
    });

    await prisma.auditLog
      .create({
        data: {
          userId: auth.user.id,
          companyId: tenantScope.companyId,
          action: "VEHICLE_STATUS_CHANGE",
          entityType: "marketplaceListings",
          entityId: existing.id,
          metadata: {
            fromStatus: existing.fulfillmentStatus || existing.status,
            toStatus: normalizedStatus,
            ...(handover ? { handover } : {}),
          },
        },
      })
      .catch(() => null);

    return NextResponse.json({
      success: true,
      message: `Vehicle status updated to ${normalizedStatus}`,
      data: updated,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || "Failed to update vehicle status" },
      { status: 500 }
    );
  }
}
