/**
 * app/api/admin/marketplace-gh/payments/route.ts
 *
 * Dedicated Ghuba Marketplace Payment Intelligence API.
 * Provides GMV, gross store sales, Ghuba commissions/fees, net store amounts,
 * and store breakdown for marketplace operators.
 */

import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { getGhubaAdminMetrics, DatePeriod } from "@/lib/payments/reportingService";
import { formatResponse } from "@/lib/formatResponse";

    export const GET = withApiHandler(
      async (request: NextRequest) => {
        try {
          const { searchParams } = new URL(request.url);
          const period = (searchParams.get("period") as DatePeriod) || "30days";
          const startDate = searchParams.get("startDate") || undefined;
          const endDate = searchParams.get("endDate") || undefined;

            const metrics = await getGhubaAdminMetrics({
              period,
              startDate,
              endDate,
            });

            return formatResponse(true, metrics, "Ghuba payment intelligence retrieved successfully");
          } catch (error: any) {
            console.error("[GHUBA_PAYMENTS_API_ERROR]", error);
            return formatResponse(
              false,
              null,
        "Failed to retrieve Ghuba payment metrics",
              500
            );
          }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["ADMIN", "SUPER_ADMIN"] }
);
