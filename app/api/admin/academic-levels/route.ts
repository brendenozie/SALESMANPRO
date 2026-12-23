import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { cacheGet, cacheSet, cacheDel, buildTenantCacheKey } from "@/lib/cache";
import { Prisma } from "@prisma/client";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(
  async (_request, context) => {
    const companyId = context.companyId;

    if (!companyId) {
      return formatResponse(false, null, "Company ID required", 400);
    }

    const cacheKey = buildTenantCacheKey(companyId, "academic-levels", {});

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) {
        const response = formatResponse(true, cached, "Fetched (Cached)", 200);
        response.headers.set(
          "Cache-Control",
          "private, s-maxage=30, stale-while-revalidate=15",
        );
        return response;
      }
    } catch (e) {
      // Log error internally if needed, don't crash
    }

    const academicLevels = await prisma.academicLevel.findMany({
      where: { companyId },
      select: {
        id: true,
        name: true,
        sortOrder: true,
      },
      orderBy: { sortOrder: "asc" },
      take: 100,
    });

    try {
      if (academicLevels?.length) {
        await cacheSet(cacheKey, academicLevels, 60);
      }
    } catch (e) { }

    const response = formatResponse(true, academicLevels, "Fetched", 200);
    response.headers.set(
      "Cache-Control",
      "private, s-maxage=30, stale-while-revalidate=15",
    );

    return response;
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage"] },
);

export const POST = withApiHandler(
  async (request, context) => {
    const parsed_body = await parseJsonBody(request, portalPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { name, description, sortOrder } = body;
    const companyId = context.companyId;

    if (!name || !companyId) {
      return formatResponse(false, null, "Required fields missing", 400);
    }

    try {
      const newAcademicLevel = await prisma.academicLevel.create({
        data: {
          name,
          description,
          sortOrder: sortOrder ?? 0,
          companyId,
        },
      });

      // Explicitly invalidate the list cache
      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:academic-levels:*`),
          cacheDel(`admin:academic-levels:*`),
        ]);
      } catch (e) { }

      return formatResponse(true, newAcademicLevel, "Created", 201);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return formatResponse(
          false,
          null,
          "Level name already exists for this company",
          409,
        );
      }
      throw error;
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.manage"] },
);
