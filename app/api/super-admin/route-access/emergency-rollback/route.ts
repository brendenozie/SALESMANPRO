import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { objectIdSchema, parseJsonBody } from "@/lib/api/parseBody";
import {
  assertNoPrivilegeEscalation,
  requireRouteAccessSuperAdmin,
  RouteAccessAdminError,
} from "@/lib/route-access/adminAuth";
import { invalidateRouteAccessCache } from "@/lib/route-access/cache";
import { getRouteAccessRepository } from "@/lib/route-access/repository";

export const dynamic = "force-dynamic";

const rollbackSchema = z.object({
  snapshotId: objectIdSchema,
  confirmRollback: z.literal(true),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireRouteAccessSuperAdmin(req, { isMutation: true });
    const parsed = await parseJsonBody(req, rollbackSchema);
    if (!parsed.success) return parsed.response;
    assertNoPrivilegeEscalation({ actorRole: admin.role });

    const repo = getRouteAccessRepository();
    const restored = await repo.restoreSnapshot(parsed.data.snapshotId, {
      id: admin.id,
      email: admin.email,
    });

    await invalidateRouteAccessCache(`emergency_rollback:${parsed.data.snapshotId}`);

    return NextResponse.json({
      success: true,
      data: {
        restoredSnapshotId: restored.id,
        label: restored.label,
        restoredAt: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to restore snapshot" },
      { status }
    );
  }
}
