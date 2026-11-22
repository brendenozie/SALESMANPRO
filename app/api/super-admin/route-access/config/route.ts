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

const configPatchSchema = z.object({
  superAdminOwnedStoresPolicy: z
    .enum(["EXPLICIT_OPT_IN", "ALLOW_IN_NON_PROD", "ALLOW_ALL_SUPER_ADMIN_STORES"])
    .optional(),
  superAdminStoreIds: z.array(objectIdSchema).optional(),
  unmanagedRouteMode: z.enum(["ALLOW_AND_LOG", "RESTRICT_NON_PUBLIC"]).optional(),
  failClosedForPrivileged: z.boolean().optional(),
  failOpenForPublic: z.boolean().optional(),
  emergencyFreezeMode: z.boolean().optional(),
  reason: z.string().max(500).optional(),
});

export async function GET(req: NextRequest) {
  try {
    await requireRouteAccessSuperAdmin(req, { isMutation: false });
    const bundle = await getRouteAccessRepository().getPolicyBundle();
    return NextResponse.json({ success: true, data: bundle.config });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch configuration" },
      { status }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireRouteAccessSuperAdmin(req, { isMutation: true });
    const parsed = await parseJsonBody(req, configPatchSchema);
    if (!parsed.success) return parsed.response;
    const body = parsed.data;
    assertNoPrivilegeEscalation({ actorRole: admin.role });

    const repo = getRouteAccessRepository();
    const prevBundle = await repo.getPolicyBundle();

    const updated = await repo.updateConfig({
      superAdminOwnedStoresPolicy: body.superAdminOwnedStoresPolicy,
      superAdminStoreIds: body.superAdminStoreIds,
      unmanagedRouteMode: body.unmanagedRouteMode,
      failClosedForPrivileged: body.failClosedForPrivileged,
      failOpenForPublic: body.failOpenForPublic,
      emergencyFreezeMode: body.emergencyFreezeMode,
      updatedById: admin.id,
      updatedByEmail: admin.email,
    });

    await invalidateRouteAccessCache("config_updated", updated.policyVersion);

    await recordRouteAccessAudit(repo, {
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action: "UPDATE_GLOBAL_CONFIG",
      targetType: "CONFIG",
      targetId: "default",
      previousConfig: prevBundle.config,
      newConfig: updated,
      reason: body.reason || "Updated Route & Feature Access global policy settings",
      ipAddress: admin.ipAddress,
      userAgent: admin.userAgent,
      correlationId: admin.correlationId,
      requestPath: "/api/super-admin/route-access/config",
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update configuration" },
      { status }
    );
  }
}
