/**
 * app/api/super-admin/payments/route.ts
 *
 * SalesmanPro Platform Super Admin Payment Intelligence API.
 * Provides global visibility across all stores, channels, providers, and Ghuba.
 * Strictly restricted to platform SUPER_ADMIN role.
 */

import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { getPlatformPaymentMetrics, DatePeriod } from "@/lib/payments/reportingService";
import { formatResponse } from "@/lib/formatResponse";

export const GET = withApiHandler(
  async (request: NextRequest) => {
    try {
      const { searchParams } = new URL(request.url);
      const period = (searchParams.get("period") as DatePeriod) || "30days";
      const startDate = searchParams.get("startDate") || undefined;
      const endDate = searchParams.get("endDate") || undefined;

      const metrics = await getPlatformPaymentMetrics({
        period,
        startDate,
        endDate,
      });

      return formatResponse(true, metrics, "Global platform payment metrics retrieved successfully");
    } catch (error: any) {
      console.error("[SUPER_ADMIN_PAYMENTS_API_ERROR]", error);
      return formatResponse(false, null, "Failed to retrieve platform payment intelligence", 500);
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
