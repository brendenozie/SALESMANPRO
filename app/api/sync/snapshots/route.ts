import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyRegisteredDeviceAccess } from "@/lib/sync/offlineGrantService";
import { fetchCompanyDomainSnapshots } from "@/lib/sync/verticalSnapshotService";
import { getCorsHeaders } from "@/lib/cors";
import { resolveStaffCompany } from "@/lib/rbac/requireStaffOf";
import { resolveAuthorizationContext } from "@/lib/rbac/authorize";
import { forDevice, maySyncRead } from "@/lib/sync/entityAccess";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-POS-Device-Id, X-POS-Company-Id, X-POS-Store-Id, X-Offline-Grant",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * GET /api/sync/snapshots
 * Downloads all vertical domain data for an authorized store (blogs, schools, clinics,
 * hospitality, property, fitness, travel, nonprofit, CRM, HR, finance, CMS) so
 * every store module works offline in SalesmanPro Desktop.
 */
export const GET = withApiHandler(async (req, context) => {
  try {
    const { searchParams } = new URL(req.url);
    const requestedCompanyId =
      searchParams.get("companyId") ||
      req.headers.get("x-pos-company-id") ||
      undefined;
    const deviceId = (
      searchParams.get("deviceId") ||
      req.headers.get("x-pos-device-id") ||
      `DEV_${context.user?.id?.slice(-6) || "POS"}`
    ).trim();

    const tenantScope = await resolveStaffCompany(
      context.user,
      requestedCompanyId
    );
    if (!tenantScope.authorized || !tenantScope.companyId) {
      return NextResponse.json(
        {
          success: false,
          code: "TENANT_ISOLATION_VIOLATION",
          error: tenantScope.error || "Forbidden: Unauthorized tenant scope",
        },
        { status: tenantScope.status || 403, headers: CORS_HEADERS }
      );
    }

    const companyId = tenantScope.companyId;
    const accessCheck = await verifyRegisteredDeviceAccess({
      companyId,
      deviceId,
    });
    if (!accessCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          code: accessCheck.code || "DEVICE_REVOKED",
          error: accessCheck.reason || "Device access denied",
        },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, category: true },
    });

    const collection = searchParams.get("collection") || undefined;
    const cursor = searchParams.get("cursor") || undefined;
    const takeRaw = searchParams.get("take");
    const take = takeRaw ? Math.min(Math.max(parseInt(takeRaw, 10) || 500, 1), 1000) : undefined;

    const auth = await resolveAuthorizationContext(context.user as any, companyId);
    const result = await fetchCompanyDomainSnapshots(companyId, company?.category, {
      collection,
      cursor,
      take,
      mayRead: (key) => maySyncRead(auth, `ENTITY:${key}`),
      clean: (key, row) => forDevice(auth, `ENTITY:${key}`, row),
    });

    return NextResponse.json(
      {
        success: true,
        companyId,
        category: company?.category || "e-commerce",
        ...result,
      },
      { headers: CORS_HEADERS }
    );
  } catch (error: any) {
    console.error("[SYNC_SNAPSHOTS_ERROR]", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "Failed to fetch vertical snapshots",
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}, { timeoutMs: 60000 });
