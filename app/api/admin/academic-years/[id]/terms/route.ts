import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

const createTermSchema = z.object({
  name: z.string().trim().min(1, "Term name is required"),
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().min(1, "End date is required"),
  termNumber: z.coerce.number().int().min(1).max(12),
  academicYearId: objectIdSchema,
});

export const GET = withApiHandler(
  async (req: Request, context) => {
    const { searchParams } = new URL(req.url);
    const companyId = context.companyId;
    const academicYearId = searchParams.get("academicYearId") || context.params?.id;

    if (!companyId) return formatResponse(false, null, "Authorized company ID is required", 400);

    const cacheKey = `admin:terms:${companyId}:${academicYearId || "all"}`;

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) {}

    try {
      const terms = await prisma.term.findMany({
        where: {
          companyId,
          ...(academicYearId ? { academicYearId } : {}),
        },
        include: {
          academicYear: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: { startDate: "asc" },
        take: 100,
      });

      try {
        await cacheSet(cacheKey, terms, 60);
      } catch (e) {}

      return formatResponse(true, terms, "Fetched terms", 200);
    } catch (error) {
      return formatResponse(false, null, "Failed to fetch terms", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);

export const POST = withApiHandler(
  async (req: Request, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) return formatResponse(false, null, "Authorized company ID is required", 400);

      const parsed = await parseJsonBody(req, createTermSchema);
      if (!parsed.success) return parsed.response;

      const { name, startDate, endDate, termNumber, academicYearId } = parsed.data;

      const year = await prisma.academicYear.findFirst({
        where: { id: academicYearId, companyId },
        select: { id: true },
      });
      if (!year) return formatResponse(false, null, "Academic year not found in this company", 404);

      const newTerm = await prisma.term.create({
        data: {
          name,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          termNumber,
          academicYearId,
          companyId,
          isActive: false,
        },
      });

      try {
        await Promise.all([
          cacheDel(`tenant:${companyId}:terms:*`),
          cacheDel(`admin:terms:${companyId}:*`),
          cacheDel(`tenant:${companyId}:academicSession:*`),
        ]);
      } catch (e) {}

      return formatResponse(true, newTerm, "Term created", 201);
    } catch (error) {
      return formatResponse(false, null, "Failed to create term", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true },
);
