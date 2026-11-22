import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import {
  assertNoPrivilegeEscalation,
  requireRouteAccessSuperAdmin,
  RouteAccessAdminError,
} from "@/lib/route-access/adminAuth";
import { applySafeReconciliation, runReconciliation } from "@/lib/route-access/reconcile";
import { getRouteAccessRepository } from "@/lib/route-access/repository";

export const dynamic = "force-dynamic";

const reconcileSchema = z.object({
  mode: z.enum(["DRY_RUN", "SYNC_SAFE"]).default("SYNC_SAFE"),
});

export async function GET(req: NextRequest) {
  try {
    await requireRouteAccessSuperAdmin(req, { isMutation: false });
    const repo = getRouteAccessRepository();
    const { report } = await runReconciliation(repo);
    return NextResponse.json({ success: true, data: { report } });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to run route reconciliation" },
      { status }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireRouteAccessSuperAdmin(req, { isMutation: true });
    const parsed = await parseJsonBody(req, reconcileSchema);
    if (!parsed.success) return parsed.response;
    assertNoPrivilegeEscalation({ actorRole: admin.role });

    const repo = getRouteAccessRepository();
    if (parsed.data.mode === "DRY_RUN") {
      const { report } = await runReconciliation(repo);
      return NextResponse.json({ success: true, data: { mode: "DRY_RUN", appliedCount: 0, report } });
    }

    const res = await applySafeReconciliation(
      { id: admin.id, email: admin.email, role: admin.role },
      repo
    );

    return NextResponse.json({
      success: true,
      data: { mode: "SYNC_SAFE", ...res },
    });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to reconcile route registry" },
      { status }
    );
  }
}
