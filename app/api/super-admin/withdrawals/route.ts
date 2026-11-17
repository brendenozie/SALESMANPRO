/**
 * app/api/super-admin/withdrawals/route.ts
 *
 * Platform Super Admin Global Withdrawal Queue & Settlement Management API.
 * Provides platform-wide queue of withdrawal requests with multi-store filtering,
 * aggregation metrics, and audit tracking.
 * Strictly restricted to SalesmanPro SUPER_ADMIN.
 */

import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { WithdrawalStatus } from "@prisma/client";

export const GET = withApiHandler(
  async (request) => {
    try {
      const { searchParams } = new URL(request.url);
      const statusParam = searchParams.get("status") || "ALL";
      const companyId = searchParams.get("companyId");
      const search = searchParams.get("search");
      const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
      const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get("pageSize") || "25", 10) || 25));

      const where: any = {};

      if (statusParam !== "ALL") {
        where.status = statusParam as WithdrawalStatus;
      }

      if (companyId && companyId !== "ALL") {
        if (!isValidObjectId(companyId)) {
          return formatResponse(false, null, "Invalid companyId", 400);
        }
        where.companyId = companyId;
      }

      if (search && search.trim()) {
        const q = search.trim();
        where.OR = [
          { reference: { contains: q, mode: "insensitive" } },
          { providerReference: { contains: q, mode: "insensitive" } },
          { company: { name: { contains: q, mode: "insensitive" } } },
          { requestedBy: { name: { contains: q, mode: "insensitive" } } },
          { requestedBy: { email: { contains: q, mode: "insensitive" } } },
        ];
      }

      const [totalCount, records, groupedStats] = await Promise.all([
        prisma.withdrawalRequest.count({ where }),
        prisma.withdrawalRequest.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          include: {
            company: { select: { id: true, name: true, slug: true } },
            requestedBy: { select: { id: true, name: true, email: true, phone: true } },
            reviewedBy: { select: { id: true, name: true, email: true } },
          },
        }),
        prisma.withdrawalRequest.groupBy({
          by: ["status"],
          _count: { _all: true },
          _sum: { amount: true },
        }),
      ]);

      let totalPendingAmount = 0;
      let totalPaidAmount = 0;
      let pendingCount = 0;
      let approvedCount = 0;
      let paidCount = 0;
      let rejectedCount = 0;
      let totalRequests = 0;

      for (const g of groupedStats) {
        const count = g._count._all || 0;
        const amount = Number(g._sum.amount || 0);
        totalRequests += count;

        if (g.status === WithdrawalStatus.REQUESTED || g.status === WithdrawalStatus.UNDER_REVIEW) {
          pendingCount += count;
          totalPendingAmount += amount;
        } else if (g.status === WithdrawalStatus.APPROVED || g.status === WithdrawalStatus.PROCESSING) {
          approvedCount += count;
          totalPendingAmount += amount;
        } else if (g.status === WithdrawalStatus.PAID) {
          paidCount += count;
          totalPaidAmount += amount;
        } else if (g.status === WithdrawalStatus.REJECTED || g.status === WithdrawalStatus.CANCELLED) {
          rejectedCount += count;
        }
      }

      return formatResponse(
        true,
        {
          withdrawals: records,
          pagination: {
            page,
            pageSize,
            totalCount,
            totalPages: Math.ceil(totalCount / pageSize) || 1,
          },
          stats: {
            totalPendingAmount: Math.round(totalPendingAmount * 100) / 100,
            totalPaidAmount: Math.round(totalPaidAmount * 100) / 100,
            pendingCount,
            approvedCount,
            paidCount,
            rejectedCount,
            totalRequests,
          },
        },
        "Global withdrawal queue retrieved successfully"
      );
    } catch (error) {
      console.error("[SUPER_ADMIN_WITHDRAWALS_GET_ERROR]", error);
      return formatResponse(
        false,
        null,
        "Failed to retrieve global withdrawal queue",
        500
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
