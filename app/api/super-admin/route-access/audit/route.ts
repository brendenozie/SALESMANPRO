import { NextRequest, NextResponse } from "next/server";
import { requireRouteAccessSuperAdmin, RouteAccessAdminError } from "@/lib/route-access/adminAuth";
import { verifyAuditEntryIntegrity } from "@/lib/route-access/audit";
import { getRouteAccessRepository } from "@/lib/route-access/repository";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireRouteAccessSuperAdmin(req, { isMutation: false });

    const { searchParams } = new URL(req.url);
    const targetId = searchParams.get("targetId") || undefined;
    const actorId = searchParams.get("actorId") || undefined;
    const action = searchParams.get("action") || undefined;
    const targetCompanyId = searchParams.get("companyId") || undefined;
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(100, Math.max(10, parseInt(searchParams.get("limit") || "50", 10) || 50));
    const offset = (page - 1) * limit;

    const repo = getRouteAccessRepository();
    const { logs, total } = await repo.listAuditLogs({
      targetId,
      actorId,
      action,
      targetCompanyId,
      limit,
      offset,
    });

    const verifiedLogs = logs.map((l) => ({
      ...l,
      integrityValid: verifyAuditEntryIntegrity(l),
    }));

    return NextResponse.json({
      success: true,
      data: {
        logs: verifiedLogs,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch audit logs" },
      { status }
    );
  }
}
