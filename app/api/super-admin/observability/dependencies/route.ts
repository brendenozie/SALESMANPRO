/**
 * app/api/super-admin/observability/dependencies/route.ts
 *
 * External API & Dependency Health Status API.
 */

import { NextResponse } from "next/server";
import { probeExternalServices } from "@/lib/observability/serviceMonitor";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  async () => {
    try {
      const dependencies = await probeExternalServices();
      return NextResponse.json({ success: true, data: { dependencies } });
    } catch (err) {
      console.error("[OBSERVABILITY_DEPENDENCIES_ERROR]", err);
      return NextResponse.json(
        { success: false, error: "Failed to probe external dependencies" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
