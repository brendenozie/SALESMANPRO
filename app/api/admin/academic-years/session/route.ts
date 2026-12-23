import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { cacheGet, cacheSet, buildTenantCacheKey } from "@/lib/cache";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req: Request, context) => {
    const { searchParams } = new URL(req.url);
    const companyId = context.companyId;
    const type = searchParams.get("type");

    if (!companyId) return formatResponse(false, null, "Authorized company ID required", 400);

    const isOnlyActiveQuery = type === "active";
    const cacheKey = buildTenantCacheKey(companyId, "academic_session", {
      type: isOnlyActiveQuery ? "active" : "all",
    });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (cached)", 200);
    } catch { }

    try {
      if (isOnlyActiveQuery) {
        const activeYear = await prisma.academicYear.findFirst({
          where: { companyId, isActive: true },
          select: {
            id: true,
            name: true,
            startDate: true,
            endDate: true,
            terms: {
              where: { isActive: true },
              take: 1,
              select: {
                id: true,
                name: true,
                termNumber: true,
                startDate: true,
                endDate: true,
              },
            },
          },
        });

        if (!activeYear) return formatResponse(false, null, "No active year assigned", 404);

        const result = {
          academicYear: { id: activeYear.id, name: activeYear.name },
          term: activeYear.terms[0] ?? null,
        };

        await cacheSet(cacheKey, result, 120);
        return formatResponse(true, result, "Active context configurations set", 200);
      }

      const academicYears = await prisma.academicYear.findMany({
        where: { companyId },
        select: {
          id: true,
          name: true,
          isActive: true,
          terms: {
            select: { id: true, name: true, termNumber: true, isActive: true },
            orderBy: { termNumber: "asc" },
          },
        },
        orderBy: { startDate: "desc" },
        take: 50,
      });

      const activeYear = academicYears.find((y) => y.isActive);
      const result = {
        activeAcademicYearId: activeYear?.id ?? null,
        activeTermId: activeYear?.terms.find((t) => t.isActive)?.id ?? null,
        academicYears,
      };

      await cacheSet(cacheKey, result, 120);
      return formatResponse(true, result, "Academic sessions fetched", 200);
    } catch (error) {
      return formatResponse(false, null, "Failed payload parsing lookup", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["school.view", "school.manage"] },
);
