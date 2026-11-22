import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { objectIdSchema, parseJsonBody } from "@/lib/api/parseBody";
import {
  assertNoPrivilegeEscalation,
  requireRouteAccessSuperAdmin,
  RouteAccessAdminError,
} from "@/lib/route-access/adminAuth";
import { recordRouteAccessAudit } from "@/lib/route-access/audit";
import { invalidateRouteAccessCache } from "@/lib/route-access/cache";
import { getRouteAccessRepository } from "@/lib/route-access/repository";

export const dynamic = "force-dynamic";

const patchWhitelistSchema = z.object({
  action: z.enum(["UPDATE", "EXTEND", "REVOKE", "REACTIVATE"]).default("UPDATE"),
  allowedUserIds: z.array(z.string()).optional(),
  allowedRoles: z.array(z.string()).optional(),
  allowedEnvironments: z.array(z.enum(["development", "staging", "production"])).optional(),
  expiresAt: z.string().nullable().optional(),
  extendDays: z.number().min(1).max(365).optional(),
  testingReason: z.string().max(500).optional(),
  featureVersion: z.string().max(50).nullable().optional(),
  revokeReason: z.string().max(500).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireRouteAccessSuperAdmin(req, { isMutation: true });
    const { id } = await context.params;
    const idCheck = objectIdSchema.safeParse(id);
    if (!idCheck.success) {
      return NextResponse.json({ success: false, error: "Invalid whitelist id" }, { status: 400 });
    }

    const parsed = await parseJsonBody(req, patchWhitelistSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;
    assertNoPrivilegeEscalation({ actorRole: admin.role });

    const repo = getRouteAccessRepository();
    const existing = await repo.findWhitelistById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: "Whitelist entry not found" }, { status: 404 });
    }

    const next = { ...existing };
    if (body.action === "REVOKE") {
      next.isActive = false;
      next.revokedById = admin.id;
      next.revokedAt = new Date().toISOString();
      next.revokeReason = body.revokeReason || "Revoked by Super Admin";
    } else if (body.action === "REACTIVATE") {
      next.isActive = true;
      next.revokedById = null;
      next.revokedAt = null;
      next.revokeReason = null;
    } else if (body.action === "EXTEND") {
      const base =
        existing.expiresAt && Date.parse(existing.expiresAt) > Date.now()
          ? new Date(existing.expiresAt)
          : new Date();
      base.setDate(base.getDate() + (body.extendDays ?? 14));
      next.expiresAt = base.toISOString();
      next.isActive = true;
    }

    if (body.allowedUserIds !== undefined) next.allowedUserIds = body.allowedUserIds;
    if (body.allowedRoles !== undefined) next.allowedRoles = body.allowedRoles.map((r) => r.toUpperCase());
    if (body.allowedEnvironments !== undefined) next.allowedEnvironments = body.allowedEnvironments;
    if (body.expiresAt !== undefined && body.action !== "EXTEND") next.expiresAt = body.expiresAt;
    if (body.testingReason !== undefined) next.testingReason = body.testingReason;
    if (body.featureVersion !== undefined) next.featureVersion = body.featureVersion;

    const saved = await repo.upsertWhitelist(next);
    await repo.updateConfig({ updatedById: admin.id, updatedByEmail: admin.email });
    await invalidateRouteAccessCache(`whitelist_${body.action}:${id}`);

    await recordRouteAccessAudit(repo, {
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action: `WHITELIST_${body.action}`,
      targetType: "WHITELIST",
      targetId: `${saved.targetType}:${saved.targetKey}`,
      previousConfig: existing,
      newConfig: saved,
      targetCompanyId: saved.companyId,
      reason: body.revokeReason || body.testingReason || `Whitelist ${body.action}`,
      expiresAt: saved.expiresAt,
      ipAddress: admin.ipAddress,
      userAgent: admin.userAgent,
      correlationId: admin.correlationId,
      requestPath: `/api/super-admin/route-access/whitelists/${id}`,
    });

    return NextResponse.json({ success: true, data: saved });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update whitelist" },
      { status }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireRouteAccessSuperAdmin(req, { isMutation: true });
    const { id } = await context.params;
    const idCheck = objectIdSchema.safeParse(id);
    if (!idCheck.success) {
      return NextResponse.json({ success: false, error: "Invalid whitelist id" }, { status: 400 });
    }
    assertNoPrivilegeEscalation({ actorRole: admin.role });

    const repo = getRouteAccessRepository();
    const existing = await repo.findWhitelistById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: "Whitelist entry not found" }, { status: 404 });
    }

    const revoked = await repo.upsertWhitelist({
      ...existing,
      isActive: false,
      revokedById: admin.id,
      revokedAt: new Date().toISOString(),
      revokeReason: "Revoked via Super Admin Console",
    });

    await repo.updateConfig({ updatedById: admin.id, updatedByEmail: admin.email });
    await invalidateRouteAccessCache(`whitelist_revoke:${id}`);

    await recordRouteAccessAudit(repo, {
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action: "REVOKE_TENANT_WHITELIST",
      targetType: "WHITELIST",
      targetId: `${revoked.targetType}:${revoked.targetKey}`,
      previousConfig: existing,
      newConfig: revoked,
      targetCompanyId: revoked.companyId,
      reason: revoked.revokeReason || "Revoked",
      ipAddress: admin.ipAddress,
      userAgent: admin.userAgent,
      correlationId: admin.correlationId,
      requestPath: `/api/super-admin/route-access/whitelists/${id}`,
    });

    return NextResponse.json({ success: true, data: revoked });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to revoke whitelist" },
      { status }
    );
  }
}
