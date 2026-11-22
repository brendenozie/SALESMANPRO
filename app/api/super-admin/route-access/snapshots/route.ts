import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import {
  assertNoPrivilegeEscalation,
  requireRouteAccessSuperAdmin,
  RouteAccessAdminError,
} from "@/lib/route-access/adminAuth";
import { recordRouteAccessAudit } from "@/lib/route-access/audit";
import { getRouteAccessRepository } from "@/lib/route-access/repository";

export const dynamic = "force-dynamic";

const createSnapshotSchema = z.object({
  label: z.string().trim().min(2).max(120),
  reason: z.string().max(500).optional(),
});

export async function GET(req: NextRequest) {
  try {
    await requireRouteAccessSuperAdmin(req, { isMutation: false });
    const snapshots = await getRouteAccessRepository().listSnapshots(25);
    return NextResponse.json({ success: true, data: { snapshots } });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load snapshots" },
      { status }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireRouteAccessSuperAdmin(req, { isMutation: true });
    const parsed = await parseJsonBody(req, createSnapshotSchema);
    if (!parsed.success) return parsed.response;
    assertNoPrivilegeEscalation({ actorRole: admin.role });

    const repo = getRouteAccessRepository();
    const bundle = await repo.getPolicyBundle();
    const managedOverrides = bundle.routes.filter((r) => Boolean(r.id) || r.status !== "ACTIVE");

    const snapshot = await repo.createSnapshot({
      label: parsed.data.label,
      reason: parsed.data.reason || "Manual Super Admin policy snapshot",
      createdById: admin.id,
      createdByEmail: admin.email,
      policyVersion: bundle.config.policyVersion,
      routesCount: managedOverrides.length,
      flagsCount: bundle.flags.length,
      whitelistsCount: bundle.whitelists.length,
      routesSnapshot: managedOverrides,
      flagsSnapshot: bundle.flags,
      whitelistsSnapshot: bundle.whitelists,
      configSnapshot: bundle.config,
      createdAt: new Date().toISOString(),
    });

    await recordRouteAccessAudit(repo, {
      actorId: admin.id,
      actorEmail: admin.email,
      actorRole: admin.role,
      action: "CREATE_POLICY_SNAPSHOT",
      targetType: "SNAPSHOT",
      targetId: snapshot.id || snapshot.label,
      newConfig: { label: snapshot.label, policyVersion: snapshot.policyVersion },
      reason: snapshot.reason,
      ipAddress: admin.ipAddress,
      userAgent: admin.userAgent,
      correlationId: admin.correlationId,
      requestPath: "/api/super-admin/route-access/snapshots",
    });

    return NextResponse.json({ success: true, data: snapshot }, { status: 201 });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create snapshot" },
      { status }
    );
  }
}
