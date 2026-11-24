/**
 * app/api/super-admin/benefits/audit/route.ts
 *
 * Paginated immutable BenefitAuditLog viewer for SUPER_ADMIN / GHUBA_ADMIN.
 */

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isObjectId } from "@/lib/benefits/types";

export const GET = withApiHandler(
  async (request: Request) => {
    const url = new URL(request.url);
    const entityType = url.searchParams.get("entityType");
    const action = url.searchParams.get("action");
    const companyId = url.searchParams.get("companyId");
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "40", 10) || 40));

    const where: any = {};
    if (entityType && entityType !== "ALL") where.entityType = entityType.toUpperCase();
    if (action) where.action = { contains: action, mode: "insensitive" };
    if (isObjectId(companyId)) where.companyId = companyId;

    const [logs, total] = await Promise.all([
      prisma.benefitAuditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.benefitAuditLog.count({ where }),
    ]);

    return formatResponse(
      true,
      { logs, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
      "Benefit audit logs retrieved",
      200
    );
  },
  {
    requireAuth: true,
    requireTenant: false,
    allowedRoles: ["SUPER_ADMIN", "GHUBA_ADMIN"],
  }
);
