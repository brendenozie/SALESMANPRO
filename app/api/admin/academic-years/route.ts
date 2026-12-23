import { cacheGet, cacheSet, cacheDel, buildTenantCacheKey } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (_req, context) => {
    const companyId = context.companyId;

    if (!companyId) {
      return formatResponse(false, null, "Company ID is required", 400);
    }

    const cacheKey = buildTenantCacheKey(companyId, "academic_years", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    const academicYears = await prisma.academicYear.findMany({
      where: { companyId },
      select: {
        id: true,
        name: true,
        startDate: true,
        endDate: true,
        isActive: true,
        terms: {
          select: {
            id: true,
            name: true,
            startDate: true,
            endDate: true,
            termNumber: true,
            isActive: true,
          },
          orderBy: { termNumber: "asc" },
        },
      },
      orderBy: { startDate: "desc" },
      take: 50,
    });

    try {
      await cacheSet(cacheKey, academicYears, 60);
    } catch (e) { }

    return formatResponse(true, academicYears, "Fetched academic years", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage"] },
);

export const POST = withApiHandler(
  async (req, context) => {
    const parsed_body = await parseJsonBody(req, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, startDate, endDate } = body;
    const companyId = context.companyId;

    if (!companyId || !name || !startDate || !endDate) {
      return formatResponse(false, null, "Missing required fields", 400);
    }

    const academicYear = await prisma.academicYear.create({
      data: {
        name,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        companyId,
        isActive: false,
      },
    });

    // Evacuate list and overall dynamic session layouts
    try {
      await Promise.all([
        cacheDel(`tenant:${companyId}:academic_years:*`),
        cacheDel(`tenant:${companyId}:academic_session:*`),
        cacheDel(`tenant:${companyId}:academicYears:*`),
        cacheDel(`admin:academicYears:*`),
        cacheDel(`tenant:${companyId}:academicSession:*`),
        cacheDel(`admin:academicSession:*`),
      ]);
    } catch (e) { }

    return formatResponse(true, academicYear, "Academic year created", 201);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"] },
);
