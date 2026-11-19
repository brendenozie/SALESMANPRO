// app/api/plans/route.ts
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { clampLimit } from "@/lib/api/pagination";
// =================================================================================================
// PLANS API ROUTES
// These routes handle fetching, creating, updating, and deleting plans.
// =================================================================================================

/**
 * GET /api/plans
 * Fetch all plans with support for pagination and filtering by companyId.
 */
const getHandler = async (request: Request) => {

  const { searchParams } = new URL(request.url);

  // Pagination params
  const page = parseInt(searchParams.get("page") || "1", 10);
  const perPage = clampLimit(searchParams.get("perPage"), 10, 100);
  const skip = (page - 1) * perPage;

  // Filters
  const companyId = searchParams.get("companyId");
  const where: any = {};
  if (companyId) where.companyId = companyId;

  const totalItems = await prisma.plan.count({ where });
  const plans = await prisma.plan.findMany({
    skip,
    take: perPage,
    where,
    orderBy: { createdAt: "desc" },
  });

  const totalPages = Math.ceil(totalItems / perPage);

  return NextResponse.json(
    {
      plans,
      totalItems,
      totalPages,
      currentPage: page,
      perPage,
    },
    { status: 200 }
  );
};

export const GET = withApiHandler(getHandler, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  allowedRoles: ["ADMIN", "SUPER_ADMIN", "STAFF", "DRIVER"],
});
