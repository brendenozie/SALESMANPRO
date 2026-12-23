/**
 * app/api/admin/payments/route.ts
 *
 * Primary Store Payments API.
 * Secure multi-tenant endpoint for store administrators to query their authoritative
 * payment metrics and paginated transaction history.
 */

import prisma from "@/server/db/prismadb";
import {
  getStorePaymentMetrics,
  getStorePaymentTransactions,
  DatePeriod,
} from "@/lib/payments/reportingService";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Missing required companyId parameter", 400);
      }

      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true, slug: true },
      });

      if (!company) {
        return formatResponse(false, null, "Store not found", 404);
      }

      const { searchParams } = new URL(request.url);
      const period = (searchParams.get("period") as DatePeriod) || "30days";
      const startDate = searchParams.get("startDate") || undefined;
      const endDate = searchParams.get("endDate") || undefined;
      const status = searchParams.get("status") || undefined;
      const channel = searchParams.get("channel") || undefined;
      const provider = searchParams.get("provider") || undefined;
      const search = searchParams.get("search") || undefined;
      const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
      const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get("pageSize") || "25", 10) || 25));

      const filter = { period, startDate, endDate };

      const [metrics, transactionData] = await Promise.all([
        getStorePaymentMetrics(company.id, filter),
        getStorePaymentTransactions({
          companyId: company.id,
          period,
          startDate,
          endDate,
          status,
          channel,
          provider,
          search,
          page,
          pageSize,
        }),
      ]);

      return formatResponse(
        true,
        {
          company: {
            id: company.id,
            name: company.name,
            slug: company.slug,
          },
          metrics,
          transactions: transactionData.transactions,
          pagination: transactionData.pagination,
        },
        "Store payment data retrieved successfully"
      );
    } catch (error) {
      console.error("[STORE_PAYMENTS_API_ERROR]", error);
      return formatResponse(false, null, "Failed to retrieve store payments", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);
