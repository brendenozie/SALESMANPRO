/**
 * app/api/admin/entitlements/grant/route.ts
 *
 * Admin Complimentary Access Grant & Revoke API across:
 *   - Digital Products (DownloadEntitlement)
 *   - Online Courses (CourseEnrollment)
 *   - Fitness Programs / Classes (FitnessEntitlement)
 *   - Gym Memberships (FitnessMembership)
 *
 * Strictly guarded by canAccessCompanyAdmin(user, companyId).
 */

import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";
import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import prisma from "@/server/db/prismadb";
import {
  grantComplimentaryAccess,
  revokeComplimentaryAccess,
  UnifiedGrantTargetType,
} from "@/lib/digital-products/unified-access-service";

async function authorizeAdmin(companyId: string | null) {
  const session = await getAuthSession();
  const user = session?.user as any;
  if (!user?.id) {
    return { ok: false as const, status: 401, message: "Authentication required." };
  }
  if (!companyId || !/^[0-9a-fA-F]{24}$/.test(companyId)) {
    return { ok: false as const, status: 400, message: "Valid companyId is required." };
  }
  const scope = await resolveAuthorizedCompany(user, companyId);
  if (!scope.authorized || !scope.companyId) {
    return { ok: false as const, status: scope.status || 403, message: scope.error || "Forbidden: store admin access required." };
  }
  const access = await resolveAuthorizationContext(user, companyId);
  if (!hasAnyPermission(access, ["products.edit", "cms.publish", "customers.edit"])) {
    return { ok: false as const, status: 403, message: "You do not have permission to do this." };
  }

  return { ok: true as const, user, companyId: scope.companyId };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    const auth = await authorizeAdmin(companyId);
    if (!auth.ok) {
      return NextResponse.json({ success: false, message: auth.message }, { status: auth.status });
    }

    const [
      digitalAssets,
      courses,
      membershipPlans,
      recentDownloads,
      recentEnrollments,
      recentFitnessEnts,
      recentMemberships,
    ] = await Promise.all([
      (prisma as any).digitalProductAsset.findMany({
        where: { companyId: companyId!, isActive: true },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, title: true, listingId: true, fileName: true },
      }),
      prisma.course.findMany({
        where: { companyId: companyId! },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, title: true, price: true, status: true },
      }),
      prisma.membershipPlan.findMany({
        where: { companyId: companyId! },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, name: true, price: true, durationDays: true },
      }),
      (prisma as any).downloadEntitlement.findMany({
        where: { companyId: companyId! },
        orderBy: { createdAt: "desc" },
        take: 40,
        include: { asset: { select: { title: true, fileName: true } } },
      }),
      prisma.courseEnrollment.findMany({
        where: { companyId: companyId! },
        orderBy: { createdAt: "desc" },
        take: 40,
        include: { course: { select: { title: true } } },
      }),
      prisma.fitnessEntitlement.findMany({
        where: { companyId: companyId! },
        orderBy: { createdAt: "desc" },
        take: 40,
        include: { consumer: { select: { user: { select: { email: true, name: true } } } } },
      }),
      prisma.fitnessMembership.findMany({
        where: { companyId: companyId! },
        orderBy: { createdAt: "desc" },
        take: 40,
        include: {
          plan: { select: { name: true } },
          consumer: { select: { user: { select: { email: true, name: true } } } },
        },
      }),
    ]);

    const grants = [
      ...recentDownloads.map((d: any) => ({
        id: d.id,
        targetType: "DIGITAL" as const,
        targetTitle: d.asset?.title || d.asset?.fileName || "Digital Download",
        customerEmail: d.customerEmail,
        status: d.status,
        grantSource: d.grantSource || "PURCHASE",
        note: d.grantNote || "",
        expiresAt: d.expiresAt,
        createdAt: d.createdAt,
      })),
      ...recentEnrollments.map((e: any) => ({
        id: e.id,
        targetType: "COURSE" as const,
        targetTitle: e.course?.title || "Online Course",
        customerEmail: e.userId || e.consumerId || "Enrolled Learner",
        status: e.status,
        grantSource: e.orderId ? "PURCHASE" : "ADMIN_GRANT",
        note: "",
        expiresAt: null,
        createdAt: e.createdAt,
      })),
      ...recentFitnessEnts.map((f: any) => ({
        id: f.id,
        targetType: "FITNESS_PROGRAM" as const,
        targetTitle: `Fitness Program (${f.targetId.slice(-6)})`,
        customerEmail: f.consumer?.user?.email || f.consumer?.user?.name || "Member",
        status: f.status,
        grantSource: f.source,
        note: "",
        expiresAt: f.validUntil,
        createdAt: f.createdAt,
      })),
      ...recentMemberships.map((m: any) => ({
        id: m.id,
        targetType: "FITNESS_MEMBERSHIP" as const,
        targetTitle: m.plan?.name || "Gym Membership",
        customerEmail: m.consumer?.user?.email || m.consumer?.user?.name || "Member",
        status: m.status,
        grantSource: m.notes?.includes("ADMIN_GRANT") ? "ADMIN_GRANT" : "PURCHASE",
        note: m.notes || "",
        expiresAt: m.endDate,
        createdAt: m.createdAt,
      })),
    ].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    return NextResponse.json({
      success: true,
      targets: {
        digitalAssets,
        courses,
        membershipPlans,
      },
      grants: grants.slice(0, 60),
    });
  } catch (err: any) {
    console.error("[admin/entitlements/grant] GET error:", err);
    return NextResponse.json({ success: false, message: "Failed to load grants." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const companyId = body.companyId || null;
    const auth = await authorizeAdmin(companyId);
    if (!auth.ok) {
      return NextResponse.json({ success: false, message: auth.message }, { status: auth.status });
    }

    const targetType = String(body.targetType || "").toUpperCase() as UnifiedGrantTargetType;
    if (!["DIGITAL", "COURSE", "FITNESS_PROGRAM", "FITNESS_MEMBERSHIP"].includes(targetType)) {
      return NextResponse.json({ success: false, message: "Invalid targetType." }, { status: 400 });
    }

    const result = await grantComplimentaryAccess({
      companyId: companyId!,
      targetType,
      targetId: String(body.targetId || ""),
      customerEmail: String(body.customerEmail || ""),
      customerName: body.customerName || null,
      grantedByUserId: auth.user.id,
      grantSource: "ADMIN_GRANT",
      expiresInDays:
        body.expiresInDays !== undefined && body.expiresInDays !== null && body.expiresInDays !== ""
          ? Number(body.expiresInDays)
          : null,
      maxDownloads:
        body.maxDownloads !== undefined && body.maxDownloads !== null && body.maxDownloads !== ""
          ? Number(body.maxDownloads)
          : null,
      note: body.note ? String(body.note).slice(0, 240) : null,
    });

    if (!result.ok) {
      return NextResponse.json({ success: false, message: result.message }, { status: result.status });
    }

    return NextResponse.json(
      {
        success: true,
        entitlementIds: result.createdIds,
        message: "Complimentary access granted successfully.",
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("[admin/entitlements/grant] POST error:", err);
    return NextResponse.json({ success: false, message: "Failed to grant access." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    const entitlementId = searchParams.get("entitlementId") || "";
    const targetType = String(searchParams.get("targetType") || "").toUpperCase() as UnifiedGrantTargetType;
    const reason = searchParams.get("reason") || "ADMIN_REVOKED";

    const auth = await authorizeAdmin(companyId);
    if (!auth.ok) {
      return NextResponse.json({ success: false, message: auth.message }, { status: auth.status });
    }

    const res = await revokeComplimentaryAccess({
      companyId: companyId!,
      targetType,
      entitlementId,
      reason,
    });

    if (!res.ok) {
      return NextResponse.json({ success: false, message: "Entitlement not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: "Access revoked." });
  } catch (err: any) {
    console.error("[admin/entitlements/grant] DELETE error:", err);
    return NextResponse.json({ success: false, message: "Failed to revoke access." }, { status: 500 });
  }
}
