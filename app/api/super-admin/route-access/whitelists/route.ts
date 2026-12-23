import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { objectIdSchema, parseJsonBody } from "@/lib/api/parseBody";
import {
  assertNoPrivilegeEscalation,
  requireRouteAccessSuperAdmin,
  RouteAccessAdminError,
} from "@/lib/route-access/adminAuth";
import { recordRouteAccessAudit } from "@/lib/route-access/audit";
import { invalidateRouteAccessCache } from "@/lib/route-access/cache";
import { getRouteAccessRepository } from "@/lib/route-access/repository";
import { TenantWhitelistRecord } from "@/lib/route-access/types";
import { isUnset } from "@/lib/isUnset";

export const dynamic = "force-dynamic";

const grantWhitelistSchema = z.object({
  targetType: z.enum(["ROUTE", "FEATURE_FLAG", "MODULE"]).default("ROUTE"),
  targetKey: z.string().trim().min(1),
  companyIds: z.array(objectIdSchema).min(1).max(100),
  allowedUserIds: z.array(z.string()).default([]),
  allowedRoles: z.array(z.string()).default([]),
  allowedEnvironments: z
    .array(z.enum(["development", "staging", "production"]))
    .default(["development", "staging", "production"]),
  startsAt: z.string().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
  testingReason: z.string().min(2).max(500),
  featureVersion: z.string().max(50).optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    await requireRouteAccessSuperAdmin(req, { isMutation: false });

    const { searchParams } = new URL(req.url);
    const targetType = (searchParams.get("targetType") || "").toUpperCase() as any;
    const targetKey = searchParams.get("targetKey") || undefined;
    const companyId = searchParams.get("companyId") || undefined;
    const activeOnly = searchParams.get("activeOnly") === "true";

    const repo = getRouteAccessRepository();
    const list = await repo.listWhitelists({
      targetType: targetType || undefined,
      targetKey,
      companyId,
      activeOnly,
    });

    const nowMs = Date.now();
    const enriched = list.map((w) => {
      const expired = Boolean(w.expiresAt && Date.parse(w.expiresAt) < nowMs);
      const notStarted = Boolean(w.startsAt && Date.parse(w.startsAt) > nowMs);
      return {
        ...w,
        isCurrentlyAuthorized: w.isActive && !expired && !notStarted,
        isExpired: expired,
      };
    });

    return NextResponse.json({
      success: true,
      data: {
        whitelists: enriched,
        total: enriched.length,
      },
    });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to list tenant whitelists" },
      { status }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireRouteAccessSuperAdmin(req, { isMutation: true });
    const parsed = await parseJsonBody(req, grantWhitelistSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;
    assertNoPrivilegeEscalation({ actorRole: admin.role });

    const companies = await prisma.company.findMany({
      where: { id: { in: body.companyIds }, AND: isUnset("deletedAt") },
      select: {
        id: true,
        slug: true,
        name: true,
        userId: true,
        user: { select: { id: true, role: true } },
      },
    });

    const companyMap = new Map(companies.map((c) => [c.id, c]));
    const missingIds = body.companyIds.filter((id) => !companyMap.has(id));
    if (missingIds.length > 0) {
      return NextResponse.json(
        { success: false, error: `Unknown company IDs: ${missingIds.join(", ")}` },
        { status: 404 }
      );
    }

    const repo = getRouteAccessRepository();
    const createdOrUpdated: TenantWhitelistRecord[] = [];

    for (const cid of body.companyIds) {
      const company = companyMap.get(cid)!;
      const isSuperAdminOwned = company.user?.role === "SUPER_ADMIN";

      const record: TenantWhitelistRecord = {
        targetType: body.targetType ?? "ROUTE",
        targetKey: body.targetKey,
        companyId: company.id,
        companySlug: company.slug,
        companyName: company.name,
        isSuperAdminOwnedStore: isSuperAdminOwned,
        allowedUserIds: body.allowedUserIds ?? [],
        allowedRoles: (body.allowedRoles ?? []).map((r) => r.toUpperCase()),
        allowedEnvironments: body.allowedEnvironments ?? ["development", "staging", "production"],
        isActive: true,
        startsAt: body.startsAt || new Date().toISOString(),
        expiresAt: body.expiresAt ?? null,
        testingReason: body.testingReason,
        featureVersion: body.featureVersion ?? null,
        approvalStatus: "APPROVED",
        grantedById: admin.id,
        grantedByEmail: admin.email,
      };

      const saved = await repo.upsertWhitelist(record);
      createdOrUpdated.push(saved);

      await recordRouteAccessAudit(repo, {
        actorId: admin.id,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: "GRANT_TENANT_WHITELIST",
        targetType: "WHITELIST",
        targetId: `${body.targetType}:${body.targetKey}`,
        newConfig: saved,
        targetCompanyId: company.id,
        reason: body.testingReason,
        expiresAt: saved.expiresAt,
        ipAddress: admin.ipAddress,
        userAgent: admin.userAgent,
        correlationId: admin.correlationId,
        requestPath: "/api/super-admin/route-access/whitelists",
      });
    }

    await repo.updateConfig({ updatedById: admin.id, updatedByEmail: admin.email });
    await invalidateRouteAccessCache(`whitelist_grant:${body.targetKey}`);

    return NextResponse.json({
      success: true,
      data: {
        grantedCount: createdOrUpdated.length,
        whitelists: createdOrUpdated,
      },
    }, { status: 201 });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to grant tenant whitelist" },
      { status }
    );
  }
}
